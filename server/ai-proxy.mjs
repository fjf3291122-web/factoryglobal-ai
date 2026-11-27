/**
 * 本机 Codex 服务：
 * 1. /api/ai/stream —— 通过官方 App Server 复用本机 ChatGPT 登录，流式返回。
 * 2. /api/feishu/doc —— 把内容导入为飞书在线文档（需要配置飞书自建应用凭证）。
 * 3. /api/files/upload / /api/files/:id —— 本机文件保存与读取。
 * 4. /api/health / /api/feishu/status —— 状态查询。
 * 仅监听已登记的本机回环端口；登录凭据由 Codex 自行管理，不读取或转发令牌。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CodexClient } from './codex-client.mjs';
import { mayReadOssContent, openOssMaterial, readOssMaterials, uploadOssMaterial } from './oss-materials.mjs';
import { pipeline } from 'node:stream/promises';
import { createReadStream } from 'node:fs';
import { getFileStorageInfo, getStoredFile, saveUpload } from './file-storage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/** 极简 .env 解析（不引入额外依赖），并容忍 UTF-8 BOM */
function loadEnv(filename = '.env') {
  const envFile = path.join(ROOT, filename);
  const result = {};
  if (!fs.existsSync(envFile)) return result;
  const raw = fs.readFileSync(envFile, 'utf8').replace(/^\uFEFF/, '');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) result[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return result;
}

let env = { ...loadEnv(), ...process.env };
if (env.XUANJI_FILE_STORAGE_DIR) process.env.XUANJI_FILE_STORAGE_DIR = env.XUANJI_FILE_STORAGE_DIR;

function readFeishuConfig() {
  return {
    appId: env.FEISHU_APP_ID || '',
    appSecret: env.FEISHU_APP_SECRET || '',
    folderToken: env.FEISHU_FOLDER_TOKEN || '',
  };
}

/** 重新读取 .env：改完 Key / 模型不需要重启 dev server */
function refreshEnv() {
  env = { ...loadEnv(), ...process.env };
  if (env.XUANJI_FILE_STORAGE_DIR) process.env.XUANJI_FILE_STORAGE_DIR = env.XUANJI_FILE_STORAGE_DIR;
}

const ports = JSON.parse(fs.readFileSync(path.join(ROOT, '.codex-ports.json'), 'utf8').replace(/^\uFEFF/, ''));
const ossOnly = process.argv.includes('--oss-only');
const service = ossOnly ? ports.services.filter((item) => /^oss-materials(?:-v\d+)?$/.test(item.name)).at(-1)
  : ports.services.filter((item) => item.name.startsWith('codex-ai')).at(-1);
if (!service?.port || !service.registrationId) throw new Error('请先通过端口中心登记后端服务，并写入 .codex-ports.json');
const PORT = service.port;
const allowedOrigins = new Set(ports.services.filter((item) => item.category === 'frontend').flatMap((item) => [
  `http://127.0.0.1:${item.port}`, `http://localhost:${item.port}`,
]));
allowedOrigins.add(`http://127.0.0.1:${PORT}`);
const codex = new CodexClient({ root: ROOT, binary: env.CODEX_BIN });
let aiBusy = false;

const json = (res, status, obj) => {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
};

async function readJson(req) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 2 * 1024 * 1024) throw new Error('资料过大，请将本次输入缩减到 2 MB 以内。');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString('utf8');
  try { return JSON.parse(body || '{}'); } catch { throw new Error('请求格式不正确，需要 JSON。'); }
}

/** 获取飞书 tenant_access_token */
async function getFeishuTenantToken(appId, appSecret) {
  const res = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  });
  const data = await res.json();
  if (data.code !== 0) {
    throw new Error(`飞书鉴权失败（${data.code}）：${data.msg || JSON.stringify(data)}`);
  }
  return data.tenant_access_token;
}

/** 把 markdown 内容导入为飞书 docx 在线文档，返回文档链接 */
async function createFeishuDoc(title, content) {
  const { appId, appSecret, folderToken } = readFeishuConfig();
  if (!appId || !appSecret) {
    throw new Error('未配置飞书应用凭证：请在 .env 中填写 FEISHU_APP_ID / FEISHU_APP_SECRET');
  }
  if (!folderToken) {
    throw new Error('未配置飞书文件夹：请在 .env 中填写 FEISHU_FOLDER_TOKEN（飞书云空间文件夹链接末尾的 token）');
  }

  const token = await getFeishuTenantToken(appId, appSecret);
  const headers = { Authorization: `Bearer ${token}` };

  // 1. 上传 markdown 文件到云空间文件夹
  const form = new FormData();
  form.append('file_name', `${title}.md`);
  form.append('parent_type', 'explorer');
  form.append('parent_node', folderToken);
  const mdBlob = new Blob([content], { type: 'text/markdown' });
  form.append('file', mdBlob, `${title}.md`);
  form.append('size', String(mdBlob.size));

  const up = await fetch('https://open.feishu.cn/open-apis/drive/v1/files/upload_all', {
    method: 'POST',
    headers,
    body: form,
  });
  const upData = await up.json();
  if (upData.code !== 0) {
    throw new Error(`上传文件失败（${upData.code}）：${upData.msg || JSON.stringify(upData)}`);
  }
  const fileToken = upData.data.file_token;

  // 2. 创建导入任务 md -> docx
  const imp = await fetch('https://open.feishu.cn/open-apis/drive/v1/import_tasks', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      file_extension: 'md',
      file_token: fileToken,
      type: 'docx',
      file_name: title,
      point: { mount_type: 1, mount_key: folderToken },
    }),
  });
  const impData = await imp.json();
  if (impData.code !== 0) {
    throw new Error(`创建导入任务失败（${impData.code}）：${impData.msg || JSON.stringify(impData)}`);
  }
  const ticket = impData.data.ticket;

  // 3. 轮询导入结果（最长 30 秒）
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const q = await fetch(`https://open.feishu.cn/open-apis/drive/v1/import_tasks/${ticket}`, { headers });
    const qData = await q.json();
    if (qData.code !== 0) {
      throw new Error(`查询导入任务失败（${qData.code}）：${qData.msg}`);
    }
    const job = qData.data.result;
    if (job.job_status === 0) {
      return {
        url: `https://feishu.cn/docx/${job.token}`,
        token: job.token,
      };
    }
    if (job.job_status === 1) {
      throw new Error(`导入失败：${job.job_error_msg || '未知错误'}`);
    }
  }
  throw new Error('导入任务超时，请稍后在云空间查看');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const origin = req.headers.origin;
  if (![`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(req.headers.host) || (origin && !allowedOrigins.has(origin))) {
    json(res, 403, { error: '仅允许本机工作台访问。' });
    return;
  }
  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name, X-File-Kind, X-Project-Id, Range');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const ossUpload = url.pathname === '/api/oss/upload';
  const ossContent = url.pathname === '/api/oss/content';
  if (ossUpload || ossContent || url.pathname === '/api/oss/materials' || url.pathname === '/api/oss/material-url') {
    res.setHeader('Cache-Control', 'no-store');
    const method = ossUpload ? 'POST' : 'GET';
    if (req.method !== method) {
      res.setHeader('Allow', method + ', OPTIONS');
      json(res, 405, { error: '此请求方式不适用于当前 OSS 接口。' });
      return;
    }
    try {
      const settings = loadEnv();
      for (const source of [loadEnv('.env.oss.local'), process.env]) {
        for (const [name, value] of Object.entries(source)) {
          if (name.startsWith('OSS_') && value?.trim()) settings[name] = value.trim();
        }
      }
      if (ossContent) {
        res.setHeader('Vary', 'Origin, Referer, Sec-Fetch-Site');
        if (!mayReadOssContent(req.headers, allowedOrigins)) {
          json(res, 403, { error: '仅允许本机工作台访问素材。' });
          return;
        }
        res.setHeader('Cross-Origin-Resource-Policy', req.headers.origin || req.headers.referer ? 'cross-origin' : 'same-site');
        res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Length, Content-Range, Content-Disposition');
        const result = await openOssMaterial(url, settings, req.headers.range);
        if (!result.stream) {
          json(res, result.status, result.body);
          return;
        }
        if (res.destroyed) {
          result.stream.destroy();
          return;
        }
        res.writeHead(result.status, result.headers);
        // Disconnects on either side terminate the paired stream without buffering media.
        await pipeline(result.stream, res).catch(() => res.destroy());
        return;
      }
      const result = ossUpload ? await uploadOssMaterial(req, settings) : await readOssMaterials(url, settings);
      json(res, result.status, result.body);
    } catch {
      json(res, 503, { code: 'OSS_SETTINGS_UNAVAILABLE', error: '无法读取本机 OSS 设置，请检查配置文件。' });
    }
    return;
  }

  if (ossOnly) {
    json(res, 404, { error: '未知的 OSS 接口。' });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/health') {
    try {
      const storage = await getFileStorageInfo();
      json(res, 200, { ok: true, ...(await codex.status()), busy: aiBusy, storage });
    }
    catch (error) { json(res, 503, { ok: false, provider: 'codex-local', loggedIn: false, error: error.message }); }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/files/upload') {
    let originalName = '未命名文件';
    try {
      originalName = decodeURIComponent(String(req.headers['x-file-name'] || originalName));
    } catch {
      originalName = '未命名文件';
    }
    const projectId = String(req.headers['x-project-id'] || 'global');
    const kind = String(req.headers['x-file-kind'] || 'file');
    try {
      const result = await saveUpload(req, {
        projectId,
        originalName,
        mimeType: String(req.headers['content-type'] || 'application/octet-stream'),
        kind,
      });
      json(res, 201, result);
    } catch (error) {
      const message = String(error?.message || error);
      json(res, message.includes('上限') ? 413 : 400, { error: message });
    }
    return;
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/files/')) {
    const fileId = decodeURIComponent(url.pathname.slice('/api/files/'.length));
    try {
      const file = await getStoredFile(fileId);
      if (!file) {
        json(res, 404, { error: '文件不存在或已被移除。' });
        return;
      }
      res.writeHead(200, {
        'Content-Type': file.mimeType || 'application/octet-stream',
        'Content-Length': String(file.size),
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
        'Cache-Control': 'private, max-age=31536000, immutable',
      });
      const stream = createReadStream(file.path);
      stream.on('error', () => {
        if (!res.headersSent) json(res, 404, { error: '文件读取失败。' });
        else res.destroy();
      });
      stream.pipe(res);
    } catch (error) {
      json(res, 500, { error: String(error?.message || error) });
    }
    return;
  }

  if (url.pathname === '/api/feishu/status') {
    refreshEnv();
    const { appId, appSecret, folderToken } = readFeishuConfig();
    json(res, 200, {
      configured: Boolean(appId && appSecret),
      folderConfigured: Boolean(folderToken),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/feishu/doc') {
    let payload = {};
    try { payload = await readJson(req); } catch (error) { json(res, 400, { error: error.message }); return; }
    refreshEnv();
    const title = String(payload.title || '').trim();
    const content = String(payload.content || '').trim();
    if (!title || !content) {
      json(res, 400, { error: '缺少标题或内容' });
      return;
    }
    try {
      const result = await createFeishuDoc(title, content);
      json(res, 200, result);
    } catch (err) {
      json(res, 500, { error: String(err.message || err) });
    }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/ai/stream') {
    let payload = {};
    try { payload = await readJson(req); } catch (error) { json(res, 400, { error: error.message }); return; }
    const messages = payload.messages;
    if (!Array.isArray(messages) || !messages.length || !messages.every((message) =>
      message && ['system', 'user', 'assistant'].includes(message.role) && typeof message.content === 'string'
    ) || !messages.some((message) => message.role === 'user' && message.content.trim())) {
      json(res, 400, { error: '请提供有效的 messages 和用户输入。' }); return;
    }
    if (aiBusy) { json(res, 429, { error: 'Codex 正在生成另一份内容，请待完成后重试。' }); return; }
    aiBusy = true;
    let heartbeat;
    try {
      const status = await codex.status();
      if (!status.loggedIn) { json(res, 401, { error: '请先在本机 Codex 中使用 ChatGPT 账号登录，再回来重试。' }); return; }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders();
      heartbeat = setInterval(() => { if (!res.destroyed && !res.writableEnded) res.write(': waiting-for-codex\n\n'); }, 15000);
      // A closed browser stops delivery, while Codex finishes naturally; no process is killed.
      await codex.generate(messages, (content) => {
        if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify({ content })}\n\n`);
      });
      if (!res.destroyed && !res.writableEnded) { res.write('data: [DONE]\n\n'); res.end(); }
    } catch (err) {
      if (res.headersSent) {
        if (!res.destroyed && !res.writableEnded) { res.write(`data: ${JSON.stringify({ error: err.message || 'Codex 生成失败' })}\n\n`); res.end(); }
      } else json(res, 502, { error: err.message || '本机 Codex 请求失败' });
    } finally {
      clearInterval(heartbeat);
      aiBusy = false;
    }
    return;
  }

  json(res, 404, { error: 'Not Found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[ai-proxy] listening on http://127.0.0.1:${PORT}`);
  console.log('[ai-proxy] provider=codex-local; credentials managed by local Codex; no AI API Key required');
});
