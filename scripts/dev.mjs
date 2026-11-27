#!/usr/bin/env node
/** Windows launcher: registered ports, persistent processes, no cleanup or termination. */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT_FILE = path.join(ROOT, '.codex-ports.json');
const PYTHON = 'C:/Users/Thinkpad/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
const PORTCTL = 'C:/Users/Thinkpad/Documents/Codex/2026-10-08/codex/outputs/port-center/portctl.py';
const LOG_DIR = path.join(ROOT, 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });

function portctl(args) {
  return execFileSync(PYTHON, [PORTCTL, ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).trim();
}

function listening(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.once('connect', () => { socket.end(); resolve(true); });
    socket.once('error', () => resolve(false));
    socket.setTimeout(1500, () => { socket.destroy(); resolve(false); });
  });
}

function launch(name, args) {
  const output = fs.openSync(path.join(LOG_DIR, name + '.std.log'), 'a');
  const errors = fs.openSync(path.join(LOG_DIR, name + '.err.log'), 'a');
  const child = spawn(process.execPath, args, {
    cwd: ROOT, detached: true, windowsHide: true, stdio: ['ignore', output, errors],
  });
  child.on('error', (error) => console.error('[' + name + '] ' + error.message));
  child.unref();
  fs.closeSync(output); fs.closeSync(errors);
  return child.pid;
}

const old = fs.existsSync(PORT_FILE) ? JSON.parse(fs.readFileSync(PORT_FILE, 'utf8').replace(/^\uFEFF/, '')) : { version: 1, project: ROOT, services: [] };
const backendName = old.services.filter((service) => service.name.startsWith('codex-ai')).at(-1)?.name || 'codex-ai';
const ossService = { name: 'oss-materials-v4', purpose: '璇玑素材库 OSS 上传、流式预览与下载', category: 'backend' };
const requested = process.argv.includes('--oss-only') ? [ossService] : [
  { name: 'frontend-preview', purpose: '璇玑工作台可视化预览', category: 'frontend' },
  { name: backendName, purpose: '璇玑工作台本机Codex登录AI服务', category: 'backend' },
  ossService,
];
for (const service of requested) {
  console.log('[端口中心] 核对 ' + service.name + ' 的登记与归属...');
  const saved = old.services.find((item) => item.name === service.name);
  const args = ['allocate', '--project', ROOT, '--name', service.name, '--purpose', service.purpose, '--category', service.category, '--plain'];
  if (saved?.port) {
    args.push('--port', String(saved.port));
    if (await listening(saved.port)) args.push('--register-existing');
  }
  service.port = Number(portctl(args));
  if (!Number.isInteger(service.port) || service.port <= 0) throw new Error('端口中心未能分配 ' + service.name);
}
const snapshot = JSON.parse(portctl(['list', '--project', ROOT]));
for (const service of requested) {
  const registration = snapshot.reservations.find((item) => item.name === service.name && item.port === service.port && item.status === 'reserved');
  if (!registration) throw new Error('未找到 ' + service.name + ' 的端口登记，暂不启动');
  const record = { ...service, protocol: 'TCP', registrationId: registration.id, url: 'http://127.0.0.1:' + service.port };
  const index = old.services.findIndex((item) => item.name === service.name);
  if (index < 0) old.services.push(record); else old.services[index] = { ...old.services[index], ...record };
}
old.project = ROOT;
old.portCenter = 'http://127.0.0.1:33300';
fs.writeFileSync(PORT_FILE, JSON.stringify(old, null, 2) + '\n');

for (const service of requested) {
  const record = old.services.find((item) => item.name === service.name);
  if (await listening(service.port)) {
    console.log('[' + service.name + '] 保留并复用已运行服务：' + record.url);
    continue;
  }
  const args = service.category === 'frontend'
    ? [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(service.port), '--strictPort']
    : [path.join(ROOT, 'server/ai-proxy.mjs')];
  if (service.name === ossService.name) args.push('--oss-only');
  record.pid = launch(service.name, args);
  record.startedAt = new Date().toISOString();
  console.log('[' + service.name + '] 已启动 PID=' + record.pid + '：' + record.url);
}
fs.writeFileSync(PORT_FILE, JSON.stringify(old, null, 2) + '\n');
console.log(portctl(['scan']));
console.log('所有服务持续保留；再次运行 npm run dev 会复用已运行服务。');
