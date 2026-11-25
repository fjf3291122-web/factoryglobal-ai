import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

const DEFAULT_ROOT = 'D:\\工厂出海储存';
const MAX_FILE_BYTES = 250 * 1024 * 1024;

function safeSegment(value, fallback = 'global') {
  const cleaned = String(value || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\.\./g, '_')
    .trim();
  return cleaned || fallback;
}

function extensionOf(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  return ext.length <= 12 && /^[.][a-z0-9]+$/.test(ext) ? ext : '';
}

function decodeHeader(value, fallback) {
  if (!value) return fallback;
  try {
    return decodeURIComponent(String(value));
  } catch {
    return String(value);
  }
}

export function getFileStorageRoot(env = process.env) {
  const configured = String(env.XUANJI_FILE_STORAGE_DIR || '').trim();
  return path.resolve(configured || DEFAULT_ROOT);
}

function manifestPath(root) {
  return path.join(root, 'file-index.json');
}

let manifestCache = null;
let manifestRoot = '';
let manifestWriteQueue = Promise.resolve();

async function readManifest(root) {
  if (manifestCache && manifestRoot === root) return manifestCache;
  try {
    const raw = await fsp.readFile(manifestPath(root), 'utf8');
    const parsed = JSON.parse(raw);
    manifestCache = Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    manifestCache = [];
  }
  manifestRoot = root;
  return manifestCache;
}

async function persistManifest(root) {
  const target = manifestPath(root);
  const temp = `${target}.${process.pid}.tmp`;
  await fsp.writeFile(temp, JSON.stringify(manifestCache, null, 2), 'utf8');
  await fsp.rename(temp, target);
}

async function appendManifest(root, entry) {
  const operation = manifestWriteQueue.then(async () => {
    const list = await readManifest(root);
    list.push(entry);
    await persistManifest(root);
  });
  manifestWriteQueue = operation.catch(() => undefined);
  await operation;
}

/**
 * 将请求体流式写入本机磁盘，不把整个文件读入 Node 内存。
 * 调用方应先校验来源和请求路径。
 */
export async function saveUpload(req, {
  projectId = 'global',
  originalName = '未命名文件',
  mimeType = 'application/octet-stream',
  kind = 'file',
} = {}) {
  const root = getFileStorageRoot();
  const filesRoot = path.join(root, 'uploads');
  const safeProject = safeSegment(projectId);
  const fileId = `file_${Date.now()}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const safeName = safeSegment(originalName, 'file');
  const storedName = `${fileId}${extensionOf(safeName)}`;
  const targetDir = path.join(filesRoot, safeProject);
  const targetPath = path.join(targetDir, storedName);
  const tempPath = `${targetPath}.part`;
  const contentLength = Number(req.headers['content-length'] || 0);

  if (contentLength > MAX_FILE_BYTES) {
    throw new Error(`文件超过 ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB 上限`);
  }

  await fsp.mkdir(targetDir, { recursive: true });
  let bytes = 0;
  const counter = new Transform({
    transform(chunk, encoding, callback) {
      bytes += chunk.length;
      if (bytes > MAX_FILE_BYTES) {
        callback(new Error(`文件超过 ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB 上限`));
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(req, counter, fs.createWriteStream(tempPath, { flags: 'wx' }));
    if (bytes === 0) throw new Error('不能保存空文件');
    await fsp.rename(tempPath, targetPath);
    await fsp.mkdir(root, { recursive: true });
    const entry = {
      id: fileId,
      originalName: safeName,
      mimeType: String(mimeType || 'application/octet-stream'),
      kind: String(kind || 'file'),
      projectId: safeProject,
      size: bytes,
      relativePath: path.relative(root, targetPath),
      createdAt: Date.now(),
    };
    await appendManifest(root, entry);
    return { ...entry, url: `/api/files/${encodeURIComponent(fileId)}` };
  } catch (error) {
    await fsp.rm(tempPath, { force: true }).catch(() => undefined);
    await fsp.rm(targetPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function getStoredFile(fileId) {
  const root = getFileStorageRoot();
  const list = await readManifest(root);
  const entry = list.find((item) => item.id === fileId);
  if (!entry || typeof entry.relativePath !== 'string') return null;
  const target = path.resolve(root, entry.relativePath);
  const rootPrefix = `${path.resolve(root)}${path.sep}`;
  if (!target.startsWith(rootPrefix)) return null;
  try {
    const stat = await fsp.stat(target);
    if (!stat.isFile()) return null;
    return { ...entry, path: target, size: stat.size };
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

export async function getFileStorageInfo() {
  const root = getFileStorageRoot();
  await fsp.mkdir(path.join(root, 'uploads'), { recursive: true });
  const list = await readManifest(root);
  return { root, files: list.length };
}

