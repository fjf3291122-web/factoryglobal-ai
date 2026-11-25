/** Official Codex App Server JSON-RPC client. Authentication stays inside Codex. */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

export function findCodexExecutable(override = process.env.CODEX_BIN) {
  if (override) return override;
  if (process.platform !== 'win32') return 'codex';
  const found = spawnSync('where.exe', ['codex.exe'], { encoding: 'utf8', windowsHide: true });
  const candidate = found.stdout?.trim().split(/\r?\n/).find((file) => fs.existsSync(file));
  if (!candidate) throw new Error('未找到本机 Codex，请先安装或打开 Codex 桌面应用。');
  return candidate;
}

export class CodexClient {
  constructor({ root, binary, spawnProcess = spawn } = {}) {
    this.root = root;
    this.binary = binary;
    this.spawnProcess = spawnProcess;
    this.pending = new Map();
    this.turns = new Map();
    this.nextId = 1;
    this.ready = null;
    this.child = null;
    this.model = null;
    this.lastError = null;
    this.starting = false;
  }

  async connect() {
    if (this.ready) return this.ready;
    this.ready = this.initialize().catch((error) => {
      this.lastError = error.message;
      // Never terminate or restart a running process to recover from an error.
      if (!this.child || this.child.exitCode !== null) this.ready = null;
      throw error;
    });
    return this.ready;
  }

  async initialize() {
    const workspace = path.join(this.root, 'logs', 'codex-workspace');
    fs.mkdirSync(workspace, { recursive: true });
    const flags = [
      'app-server', '--listen', 'stdio://',
      '-c', 'model_provider="openai"',
      '-c', 'approval_policy="never"',
      '-c', 'sandbox_mode="read-only"',
      '-c', 'project_doc_max_bytes=0',
      '-c', 'mcp_servers={}',
      '-c', 'web_search="disabled"',
      '-c', 'features.shell_tool=false',
      '-c', 'features.apps=false',
      '-c', 'features.plugins=false',
      '-c', 'features.multi_agent=false',
      '-c', 'features.multi_agent_v2=false',
      '-c', 'features.code_mode_host=false',
      '-c', 'features.browser_use=false',
      '-c', 'features.computer_use=false',
      '-c', 'features.image_generation=false',
      '-c', 'features.view_image=false',
      '-c', 'features.hooks=false',
    ];
    const childEnv = { ...process.env };
    delete childEnv.OPENAI_API_KEY;
    delete childEnv.CODEX_API_KEY;
    this.child = this.spawnProcess(this.binary || findCodexExecutable(), flags, {
      cwd: workspace, env: childEnv, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    });
    const child = this.child;
    child.on('error', (error) => this.fail(new Error(`本机 Codex 无法启动：${error.message}`)));
    child.on('exit', (code) => {
      this.fail(new Error(`本机 Codex 连接已结束（${code ?? '未知退出状态'}）`));
      this.ready = null;
      this.child = null;
    });
    child.stdin.on('error', (error) => this.fail(new Error(`Codex 通道异常：${error.message}`)));
    // Keep diagnostics out of HTTP responses; never read auth files or print tokens.
    child.stderr.on('data', () => {});
    readline.createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
      try { this.onMessage(JSON.parse(line)); } catch (error) { this.fail(error); }
    });
    await this.rpc('initialize', { clientInfo: { name: 'xuanji_workbench', title: '璇玑工作台', version: '0.1.0' } });
    this.send({ method: 'initialized', params: {} });
    const models = await this.rpc('model/list', {});
    this.model = models.data?.find((item) => item.isDefault)?.model || models.data?.[0]?.model || null;
    return true;
  }

  send(message) {
    if (!this.child?.stdin.writable) throw new Error('本机 Codex 通道尚未就绪');
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  rpc(method, params, timeoutMs = 30000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Codex ${method} 响应超时，请稍后重试`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.send({ method, params, id }); } catch (error) {
        clearTimeout(timer); this.pending.delete(id); reject(error);
      }
    });
  }

  onMessage(message) {
    if (message.id != null && !message.method) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer); this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message || 'Codex 请求失败'));
      else pending.resolve(message.result);
      return;
    }
    if (message.id != null && message.method) {
      // Text generation never authorizes shell, file writes, tools, or new account access.
      this.send({ id: message.id, error: { code: -32601, message: 'This workbench accepts text generation only; interactive tools are not available.' } });
      return;
    }
    const params = message.params || {};
    const turn = this.turns.get(params.threadId);
    if (!turn) return;
    if (message.method === 'item/agentMessage/delta' && params.delta) {
      turn.received = true;
      turn.onChunk(params.delta);
    } else if (message.method === 'item/completed' && params.item?.type === 'agentMessage' && !turn.received) {
      if (params.item.text) { turn.received = true; turn.onChunk(params.item.text); }
    } else if (message.method === 'turn/completed') {
      this.turns.delete(params.threadId);
      clearTimeout(turn.timer);
      if (turn.error) turn.reject(new Error(turn.error));
      else if (params.turn?.status === 'completed' && turn.received) turn.resolve();
      else turn.reject(new Error(params.turn?.error?.message || 'Codex 未完成生成，请稍后重试'));
      // Release thread memory, while preserving the app-server process.
      this.rpc('thread/unsubscribe', { threadId: params.threadId }).catch(() => {});
    } else if (message.method === 'error' && params.willRetry === false) {
      turn.error = params.error?.message || 'Codex 生成遇到错误';
    }
  }

  fail(error) {
    this.lastError = error.message;
    for (const item of this.pending.values()) { clearTimeout(item.timer); item.reject(error); }
    this.pending.clear();
    for (const item of this.turns.values()) { clearTimeout(item.timer); item.reject(error); }
    this.turns.clear();
  }

  async status() {
    await this.connect();
    const result = await this.rpc('account/read', { refreshToken: false });
    return {
      provider: 'codex-local',
      loggedIn: result.account?.type === 'chatgpt',
      authMode: result.account?.type || null,
      model: this.model,
      activeRequests: this.turns.size,
    };
  }

  async generate(messages, onChunk) {
    if (this.starting || this.turns.size) throw new Error('Codex 正在生成另一份内容，请待完成后重试。');
    this.starting = true;
    try {
    const status = await this.status();
    if (!status.loggedIn) throw new Error('请先在本机 Codex 中使用 ChatGPT 账号登录，再回来重试。');
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const input = messages.filter((m) => m.role !== 'system').map((m) => `[${m.role}]\n${m.content}`).join('\n\n');
    const started = await this.rpc('thread/start', {
      cwd: path.join(this.root, 'logs', 'codex-workspace'),
      modelProvider: 'openai',
      approvalPolicy: 'never', sandbox: 'read-only', ephemeral: true,
      serviceName: 'xuanji_workbench',
      baseInstructions: '你是璇玑工厂出海工作台的文本生成助手。仅依据本次输入完成文档，不执行命令、不访问本机文件或其他应用、不更改任何文件。不要解释编程或工作区操作。不得声称联网检索过资料；未经证实的事实、市场数字及来源应明确标为待核实。只返回业务正文。',
      developerInstructions: system,
    });
    const threadId = started.thread.id;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        // Keep the busy marker until Codex actually finishes; never kill a process on timeout.
        reject(new Error('Codex 本次生成等待超过 10 分钟；后台任务继续保留，请稍后再查看状态。'));
      }, 10 * 60 * 1000);
      this.turns.set(threadId, { resolve, reject, onChunk, received: false, timer });
      this.rpc('turn/start', { threadId, input: [{ type: 'text', text: input }] }).catch((error) => {
        clearTimeout(timer);
        this.turns.delete(threadId); reject(error);
      });
    });
    } finally {
      this.starting = false;
    }
  }
}
