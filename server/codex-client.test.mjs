import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import test from 'node:test';
import { CodexClient } from './codex-client.mjs';

// All process and JSON-RPC I/O is simulated. These tests open no listeners,
// spawn no child processes, and never use the user's real Codex credentials.
function fixture(t, { account = { type: 'chatgpt' }, onTurn, onRequest } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xuanji-codex-client-test-'));
  const requests = [];
  const killCalls = [];
  let spawnCalls = 0;
  let spawnOptions;
  let nextThread = 1;
  const child = new EventEmitter();
  child.exitCode = null;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = (...args) => {
    killCalls.push(args);
    throw new Error('Tests must never terminate a process');
  };
  const send = (message) => child.stdout.write(`${JSON.stringify(message)}\n`);
  const reply = (id, result) => send({ id, result });
  const notify = (method, params) => send({ method, params });
  child.stdin = new Writable({
    write(chunk, _encoding, callback) {
      const message = JSON.parse(String(chunk));
      requests.push(message);
      queueMicrotask(() => {
        if (onRequest?.(message, { send, reply, notify, child }) === true) return;
        if (message.id == null) return;
        switch (message.method) {
          case 'initialize': reply(message.id, {}); break;
          case 'model/list': reply(message.id, { data: [{ model: 'test-model', isDefault: true }] }); break;
          case 'account/read': reply(message.id, { account }); break;
          case 'thread/start': reply(message.id, { thread: { id: `test-thread-${nextThread++}` } }); break;
          case 'turn/start': {
            const threadId = message.params.threadId;
            reply(message.id, { turn: { id: 'test-turn', status: 'inProgress' } });
            if (onTurn) onTurn({ threadId, send, reply, notify, child });
            else {
              notify('item/agentMessage/delta', { threadId, delta: '示例正文' });
              notify('turn/completed', { threadId, turn: { status: 'completed' } });
            }
            break;
          }
          case 'thread/unsubscribe': reply(message.id, {}); break;
          default: send({ id: message.id, error: { message: 'Unsupported simulated method' } });
        }
      });
      callback();
    },
  });
  const client = new CodexClient({
    root,
    binary: 'simulated-codex-only',
    spawnProcess(binary, flags, options) {
      spawnCalls += 1;
      spawnOptions = { binary, flags, options };
      return child;
    },
  });
  t.after(async () => {
    // Allow mock unsubscribe replies to drain; fail only clears mock promises.
    await new Promise((resolve) => setImmediate(resolve));
    client.fail(new Error('Mock test finished'));
    child.stdout.end();
    child.stderr.end();
    child.stdin.end();
    assert.equal(killCalls.length, 0, 'No recovery path may call child.kill()');
    // Only remove the exact empty directories created by this fixture.
    for (const directory of [path.join(root, 'logs', 'codex-workspace'), path.join(root, 'logs'), root]) {
      if (fs.existsSync(directory)) fs.rmdirSync(directory);
    }
  });
  return { client, child, requests, send, reply, notify, killCalls, get spawnCalls() { return spawnCalls; }, get spawnOptions() { return spawnOptions; } };
}

test('status accepts ChatGPT login and exposes no account credentials or identity', async (t) => {
  const f = fixture(t, { account: { type: 'chatgpt', email: 'private@example.invalid', accessToken: 'simulated-secret-token', planType: 'test' } });
  const status = await f.client.status();
  assert.deepEqual(status, { provider: 'codex-local', loggedIn: true, authMode: 'chatgpt', model: 'test-model', activeRequests: 0 });
  assert.doesNotMatch(JSON.stringify(status), /private@example|simulated-secret-token|accessToken|planType/);
  assert.deepEqual(f.requests.find((item) => item.method === 'account/read').params, { refreshToken: false });
  assert.equal('OPENAI_API_KEY' in f.spawnOptions.options.env, false);
  assert.equal('CODEX_API_KEY' in f.spawnOptions.options.env, false);
  assert.equal(f.spawnOptions.options.windowsHide, true);
  await f.client.status();
  assert.equal(f.spawnCalls, 1, 'Health checks reuse the same simulated App Server');
});

test('API-key account or no account cannot masquerade as local ChatGPT login', async (t) => {
  for (const account of [{ type: 'apiKey' }, null]) {
    const f = fixture(t, { account });
    assert.equal((await f.client.status()).loggedIn, false);
    await assert.rejects(f.client.generate([{ role: 'user', content: 'hello' }], () => {}), /ChatGPT.*登录/);
    assert.equal(f.requests.some((item) => item.method === 'thread/start'), false);
  }
});

test('system messages become developer instructions and conversation becomes turn input', async (t) => {
  const f = fixture(t);
  const chunks = [];
  await f.client.generate([
    { role: 'system', content: '第一份业务规范' },
    { role: 'user', content: '公司资料' },
    { role: 'system', content: '第二份业务规范' },
    { role: 'assistant', content: '已确认信息' },
    { role: 'user', content: '生成定位' },
  ], (chunk) => chunks.push(chunk));
  const thread = f.requests.find((item) => item.method === 'thread/start').params;
  const turn = f.requests.find((item) => item.method === 'turn/start').params;
  assert.equal(thread.developerInstructions, '第一份业务规范\n\n第二份业务规范');
  assert.equal(thread.modelProvider, 'openai');
  assert.equal(thread.sandbox, 'read-only');
  assert.equal(thread.ephemeral, true);
  assert.deepEqual(turn.input, [{ type: 'text', text: '[user]\n公司资料\n\n[assistant]\n已确认信息\n\n[user]\n生成定位' }]);
  assert.deepEqual(chunks, ['示例正文']);
});

test('only agentMessage output reaches the user and completed text is not duplicated', async (t) => {
  const f = fixture(t, { onTurn({ threadId, notify }) {
    notify('item/reasoning/summaryTextDelta', { threadId, delta: 'internal-reasoning' });
    notify('item/commandExecution/outputDelta', { threadId, delta: 'tool-output' });
    notify('item/completed', { threadId, item: { type: 'reasoning', text: 'private-trace' } });
    notify('item/agentMessage/delta', { threadId, delta: '业务' });
    notify('item/agentMessage/delta', { threadId, delta: '正文' });
    notify('item/completed', { threadId, item: { type: 'agentMessage', text: '业务正文' } });
    notify('turn/completed', { threadId, turn: { status: 'completed' } });
  } });
  const chunks = [];
  await f.client.generate([{ role: 'user', content: 'draft' }], (chunk) => chunks.push(chunk));
  assert.equal(chunks.join(''), '业务正文');
  assert.equal(f.client.turns.size, 0);
});

test('agentMessage completion is supported when the server supplies no deltas', async (t) => {
  const f = fixture(t, { onTurn({ threadId, notify }) {
    notify('item/completed', { threadId, item: { type: 'agentMessage', text: '完整正文' } });
    notify('turn/completed', { threadId, turn: { status: 'completed' } });
  } });
  const chunks = [];
  await f.client.generate([{ role: 'user', content: 'draft' }], (chunk) => chunks.push(chunk));
  assert.deepEqual(chunks, ['完整正文']);
});

test('failed turn rejects even after partial agentMessage output', async (t) => {
  const f = fixture(t, { onTurn({ threadId, notify }) {
    notify('item/agentMessage/delta', { threadId, delta: '部分正文' });
    notify('turn/completed', { threadId, turn: { status: 'failed', error: { message: '模拟额度不足' } } });
  } });
  const chunks = [];
  await assert.rejects(f.client.generate([{ role: 'user', content: 'draft' }], (chunk) => chunks.push(chunk)), /模拟额度不足/);
  assert.deepEqual(chunks, ['部分正文']);
  assert.equal(f.client.turns.size, 0);
  assert.equal(f.killCalls.length, 0);
});

test('terminal error notification wins over a subsequent completed status', async (t) => {
  const f = fixture(t, { onTurn({ threadId, notify }) {
    notify('item/agentMessage/delta', { threadId, delta: '部分正文' });
    notify('error', { threadId, willRetry: false, error: { message: '模拟不可恢复错误' } });
    notify('turn/completed', { threadId, turn: { status: 'completed' } });
  } });
  await assert.rejects(f.client.generate([{ role: 'user', content: 'draft' }], () => {}), /模拟不可恢复错误/);
  assert.equal(f.killCalls.length, 0);
});

test('empty completed turn rejects instead of producing false success', async (t) => {
  const f = fixture(t, { onTurn({ threadId, notify }) {
    notify('turn/completed', { threadId, turn: { status: 'completed' } });
  } });
  await assert.rejects(f.client.generate([{ role: 'user', content: 'draft' }], () => {}), /未完成|未.*内容/);
});

test('transport failure rejects the turn without killing or respawning the process', async (t) => {
  const f = fixture(t, { onTurn({ child }) {
    child.stdin.emit('error', new Error('simulated transport failure'));
  } });
  await assert.rejects(f.client.generate([{ role: 'user', content: 'draft' }], () => {}), /通道异常.*simulated transport failure/);
  assert.equal(f.killCalls.length, 0);
  assert.equal(f.spawnCalls, 1);
  assert.equal(f.client.turns.size, 0);
});

test('interactive tool requests receive an RPC rejection without executing them', async (t) => {
  const f = fixture(t, { onTurn({ threadId, send, notify }) {
    send({ id: 'tool-request', method: 'item/commandExecution/requestApproval', params: { threadId, command: 'must-not-run' } });
    notify('item/agentMessage/delta', { threadId, delta: '业务正文' });
    notify('turn/completed', { threadId, turn: { status: 'completed' } });
  } });
  await f.client.generate([{ role: 'user', content: 'draft' }], () => {});
  const denial = f.requests.find((item) => item.id === 'tool-request');
  assert.equal(denial.error.code, -32601);
  assert.equal(f.spawnCalls, 1);
});

test('a busy turn rejects a second request and remains alive until natural completion', async (t) => {
  let signalStarted;
  const started = new Promise((resolve) => { signalStarted = resolve; });
  let finish;
  const f = fixture(t, { onTurn({ threadId, notify }) {
    finish = () => {
      notify('item/agentMessage/delta', { threadId, delta: '第一份正文' });
      notify('turn/completed', { threadId, turn: { status: 'completed' } });
    };
    signalStarted();
  } });
  const first = f.client.generate([{ role: 'user', content: 'first' }], () => {});
  await started;
  try {
    await assert.rejects(f.client.generate([{ role: 'user', content: 'second' }], () => {}), /正在生成|繁忙|完成后重试/);
    assert.equal(f.client.turns.size, 1);
  } finally {
    finish();
    await first;
  }
  assert.equal(f.requests.filter((item) => item.method === 'turn/start').length, 1);
  assert.equal(f.killCalls.length, 0);
});
