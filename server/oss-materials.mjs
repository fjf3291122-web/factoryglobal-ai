import OSS from 'ali-oss';
import { randomUUID } from 'node:crypto';
import { PassThrough } from 'node:stream';

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;

const PREVIEW_TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  ogg: 'video/ogg', ogv: 'video/ogg',
};

function failure(status, code, error) {
  return { status, body: { code, error } };
}

function isValidKey(key) {
  return Boolean(key && Buffer.byteLength(key) <= 1023 && !key.includes('\0'));
}

function previewType(key) {
  const ext = key.split('.').at(-1).toLowerCase();
  return Object.hasOwn(PREVIEW_TYPES, ext) ? PREVIEW_TYPES[ext] : null;
}

function customEndpoint(value) {
  const endpoint = new URL(value.includes('://') ? value : 'https://' + value);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
      endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('Invalid OSS custom domain');
  }
  return endpoint.origin;
}

function upstreamFailure(error, uploading = false) {
  if (error?.code === 'PublicEndpointForbidden') {
    return failure(502, 'OSS_DOMAIN_REQUIRED', '该桶需要自定义域名。请在 OSS 绑定已备案域名并在本机填写 OSS_CUSTOM_DOMAIN。');
  }
  if (error?.code === 'NoSuchBucket') {
    return failure(502, 'OSS_BUCKET_NOT_FOUND', 'OSS 找不到这个桶，请核对桶名称和地域。');
  }
  if (error?.code === 'NoSuchKey') return failure(404, 'OSS_FILE_NOT_FOUND', 'OSS 中已找不到该文件，请刷新素材库。');
  if (error?.status === 416 || error?.code === 'InvalidRange') {
    return failure(416, 'OSS_INVALID_RANGE', '请求的文件范围无效。');
  }
  if (error?.status === 403 || error?.status === 401) {
    return failure(403, 'OSS_ACCESS_DENIED', uploading
      ? 'OSS 拒绝上传。请核对凭证，并确认工作台用户拥有此桶的 oss:PutObject 权限。'
      : 'OSS 拒绝读取。请核对凭证、地域和此桶的读取权限。');
  }
  if (uploading && error?.code === 'FileAlreadyExists') {
    return failure(409, 'OSS_KEY_EXISTS', '目标文件已存在，请重新选择文件上传。');
  }
  if (uploading) return failure(502, 'OSS_UPLOAD_FAILED', '未收到 OSS 的上传确认。请先刷新列表核对结果，再决定是否重试。');
  return failure(502, 'OSS_READ_FAILED', '读取 OSS 失败，请核对网络、地域和域名后重试。');
}

function configureClient(env, createClient = options => new OSS(options)) {
  if (!env.OSS_ACCESS_KEY_ID || !env.OSS_ACCESS_KEY_SECRET) {
    return failure(503, 'OSS_NOT_CONFIGURED', '请在项目的 .env.oss.local 填写 OSS 凭证，保存后刷新素材库。');
  }

  const region = (env.OSS_REGION || 'cn-guangzhou').replace(/^oss-/, '');
  try {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(region)) throw new Error('Invalid OSS region');
    const endpoint = env.OSS_CUSTOM_DOMAIN && customEndpoint(env.OSS_CUSTOM_DOMAIN);
    const client = createClient({
      bucket: env.OSS_BUCKET || 'bjc-factoryblogal',
      region: 'oss-' + region,
      secure: true,
      authorizationV4: true,
      accessKeyId: env.OSS_ACCESS_KEY_ID,
      accessKeySecret: env.OSS_ACCESS_KEY_SECRET,
      stsToken: env.OSS_SECURITY_TOKEN || undefined,
      timeout: 15000,
      ...(endpoint ? { endpoint, cname: true } : {}),
    });
    return { client };
  } catch {
    return failure(503, 'OSS_INVALID_CONFIG', '请核对 OSS 桶名称、地域和自定义域名。域名可填主机名或 HTTPS 地址。');
  }
}

export async function readOssMaterials(url, env, createClient) {
  const configured = configureClient(env, createClient);
  if (!configured.client) return configured;
  const { client } = configured;
  try {
    if (url.pathname === '/api/oss/materials') {
      const query = { 'max-keys': 100, 'encoding-type': 'url' };
      const cursor = url.searchParams.get('cursor');
      if (cursor) query['continuation-token'] = cursor;
      const page = await client.listV2(query);
      // OSS URL-encodes each key exactly once; continuation tokens stay opaque.
      const items = page.objects.map((object) => ({
        key: decodeURIComponent(object.name),
        size: object.size,
        lastModified: object.lastModified,
      })).filter((item) => !(item.size === 0 && item.key.endsWith('/')));
      return { status: 200, body: { items, nextCursor: page.nextContinuationToken } };
    }

    const key = url.searchParams.get('key');
    if (!isValidKey(key)) {
      return failure(400, 'OSS_INVALID_KEY', '请选择有效的 OSS 文件。');
    }
    const type = previewType(key);
    const download = url.searchParams.get('download') === '1' || !type;
    const queries = { 'response-content-disposition': download ? 'attachment' : 'inline' };
    // The default OSS domain rejects Content-Type overrides. Uploads already carry their media type.
    if (!download && env.OSS_CUSTOM_DOMAIN) queries['response-content-type'] = type;
    const signed = await client.signatureUrlV4('GET', 600, { queries }, key);
    return { status: 200, body: { url: signed } };
  } catch (error) {
    return upstreamFailure(error);
  }
}

export function mayReadOssContent(headers, allowedOrigins) {
  if (headers.origin) return allowedOrigins.has(headers.origin);
  if (headers.referer) {
    try { return allowedOrigins.has(new URL(headers.referer).origin); }
    catch { return false; }
  }
  // Local programs and direct address-bar visits send no Origin. An unrelated
  // browser page suppressing its referrer still has Sec-Fetch-Site: cross-site.
  return headers['sec-fetch-site'] !== 'cross-site';
}

export async function openOssMaterial(url, env, range, createClient) {
  const key = url.searchParams.get('key');
  if (!isValidKey(key)) return failure(400, 'OSS_INVALID_KEY', '请选择有效的 OSS 文件。');
  if (range !== undefined) {
    const parts = /^bytes=(\d{0,20})-(\d{0,20})$/.exec(range);
    if (!parts || (!parts[1] && (!parts[2] || BigInt(parts[2]) === 0n)) ||
        (parts[1] && parts[2] && BigInt(parts[1]) > BigInt(parts[2]))) {
      return failure(416, 'OSS_INVALID_RANGE', '请使用单个有效的文件范围。');
    }
  }
  const configured = configureClient(env, createClient);
  if (!configured.client) return configured;
  const type = previewType(key);
  const download = url.searchParams.get('download') === '1' || !type;
  const name = encodeURIComponent(key.split('/').at(-1) || 'download')
    .replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
  try {
    const { stream, res } = await configured.client.getStream(key, {
      headers: range ? { Range: range, 'x-oss-range-behavior': 'standard' } : {},
      timeout: 15 * 60 * 1000,
    });
    const headers = {
      'Content-Type': download ? 'application/octet-stream' : type,
      'Content-Disposition': (download ? 'attachment' : 'inline') + "; filename*=UTF-8''" + name,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Accept-Ranges': 'bytes',
    };
    for (const h of ['content-range', 'content-length']) {
      if (res.headers[h] !== undefined) headers[h] = res.headers[h];
    }
    return { status: res.status, headers, stream };
  } catch (error) {
    return upstreamFailure(error);
  }
}

export async function uploadOssMaterial(req, env, createClient) {
  // The browser sets Content-Length for a File body. Node's HTTP parser enforces
  // that exact length and aborts a truncated request instead of ending the stream.
  const length = req.headers['content-length'];
  if (typeof length !== 'string' || !/^\d+$/.test(length)) {
    return failure(411, 'OSS_LENGTH_REQUIRED', '上传时需要文件大小，请从本机选择文件。');
  }
  const size = Number(length);
  if (!Number.isSafeInteger(size) || size > MAX_UPLOAD_BYTES) {
    return failure(413, 'OSS_FILE_TOO_LARGE', '单个文件最大为 250 MB。');
  }
  let name;
  try {
    // This non-simple header is required even for requests without an Origin.
    name = decodeURIComponent(req.headers['x-file-name'] || '').split(/[\\/]/).at(-1).trim();
  } catch {
    return failure(400, 'OSS_INVALID_NAME', '文件名编码无效，请重新选择文件。');
  }
  const prefix = 'uploads/' + new Date().toISOString().slice(0, 7) + '/' + randomUUID() + '/';
  const key = prefix + name;
  if (!name || name === '.' || name === '..' || /[\u0000-\u001f\u007f]/u.test(name) || Buffer.byteLength(key) > 1023) {
    return failure(400, 'OSS_INVALID_NAME', '文件名为空、过长或含控制字符，请重新命名后上传。');
  }

  const configured = configureClient(env, createClient);
  if (!configured.client) return configured;
  const options = {
    contentLength: size,
    mime: req.headers['content-type'] || 'application/octet-stream',
    timeout: 15 * 60 * 1000,
    headers: { 'x-oss-forbid-overwrite': 'true', 'Content-Disposition': 'attachment' },
  };
  // Isolate the SDK stream from the incoming socket so upstream rejections
  // can still be reported to the browser as JSON.
  const body = new PassThrough();
  const abortBody = error => body.destroy(error);
  try {
    if (size === 0) {
      await configured.client.put(key, Buffer.alloc(0), options);
    } else {
      req.once('error', abortBody);
      const upload = configured.client.putStream(key, body, options);
      req.pipe(body);
      await upload;
    }
    return { status: 201, body: { key, size } };
  } catch (error) {
    return upstreamFailure(error, true);
  } finally {
    req.off('error', abortBody);
    req.unpipe(body);
    body.destroy();
  }
}
