import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';
import OSS from 'ali-oss';
import { mayReadOssContent, openOssMaterial, readOssMaterials, uploadOssMaterial } from './oss-materials.mjs';

const settings = {
  OSS_ACCESS_KEY_ID: 'example-id', OSS_ACCESS_KEY_SECRET: 'example-secret',
  OSS_CUSTOM_DOMAIN: 'assets.example.com',
};
const local = (route) => new URL(route, 'http://localhost');

test('unconfigured library never contacts OSS', async () => {
  const result = await readOssMaterials(local('/api/oss/materials'), {}, () => assert.fail('unexpected OSS request'));
  assert.equal(result.status, 503);
  assert.equal(result.body.code, 'OSS_NOT_CONFIGURED');
});

test('V4 list signs for Guangzhou and the CNAME, preserves opaque cursors and returns decoded keys', async () => {
  const token = 'opaque+/%=';
  const request = local('/api/oss/materials');
  request.searchParams.set('cursor', token);
  const key = '嵌套/一 张 100%+%2F#.png';
  const xml = '<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>next+/=</NextContinuationToken>'
    + '<Contents><Key>folder%2F</Key><Size>0</Size></Contents>'
    + '<Contents><Key>' + encodeURIComponent(key) + '</Key><Size>1031</Size>'
    + '<LastModified>2026-10-01T12:00:00.000Z</LastModified></Contents></ListBucketResult>';
  const urllib = { async request(raw, options) {
    const target = new URL(raw);
    assert.equal(target.origin, 'https://assets.example.com');
    assert.equal(target.searchParams.get('list-type'), '2');
    assert.equal(target.searchParams.get('max-keys'), '100');
    assert.equal(target.searchParams.get('continuation-token'), token);
    assert.equal(target.searchParams.get('encoding-type'), 'url');
    assert.equal(options.method, 'GET');
    assert.match(options.headers.authorization, /^OSS4-HMAC-SHA256 /);
    assert.match(options.headers.authorization, /\/cn-guangzhou\/oss\/aliyun_v4_request/);
    return { status: 200, headers: {}, data: Buffer.from(xml) };
  } };
  const result = await readOssMaterials(request, settings, (config) => new OSS({ ...config, urllib }));
  assert.deepEqual(result, { status: 200, body: {
    items: [{ key, size: 1031, lastModified: '2026-10-01T12:00:00.000Z' }], nextCursor: 'next+/=',
  } });
});

test('private objects receive on-demand V4 GET links with signed preview/download response headers', async () => {
  const key = '嵌套/一 张 100%+%2F#.png';
  const request = local('/api/oss/material-url');
  request.searchParams.set('key', key);
  for (const download of [false, true]) {
    if (download) request.searchParams.set('download', '1');
    const result = await readOssMaterials(request, settings);
    assert.equal(result.status, 200);
    const link = new URL(result.body.url);
    assert.equal(link.origin, 'https://assets.example.com');
    assert.equal(decodeURIComponent(link.pathname.slice(1)), key);
    assert.equal(link.searchParams.get('x-oss-signature-version'), 'OSS4-HMAC-SHA256');
    assert.equal(link.searchParams.get('x-oss-expires'), '600');
    assert.equal(link.searchParams.get('response-content-disposition'), download ? 'attachment' : 'inline');
    assert.equal(link.searchParams.get('response-content-type'), download ? null : 'image/png');
    assert.ok(link.searchParams.get('x-oss-signature'));
    assert.ok(!result.body.url.includes(settings.OSS_ACCESS_KEY_SECRET));
  }
});

test('default-domain image previews use the object metadata without overriding Content-Type', async () => {
  const result = await readOssMaterials(local('/api/oss/material-url?key=photo.png'), { ...settings, OSS_CUSTOM_DOMAIN: '' });
  assert.equal(result.status, 200);
  const link = new URL(result.body.url);
  assert.equal(link.searchParams.has('response-content-type'), false);
  assert.equal(link.searchParams.get('response-content-disposition'), 'inline');
});

test('no custom domain uses the bucket endpoint and documents download by default', async () => {
  const result = await readOssMaterials(local('/api/oss/material-url?key=plan.docx'), { ...settings, OSS_CUSTOM_DOMAIN: '' });
  assert.equal(result.status, 200);
  const link = new URL(result.body.url);
  assert.equal(link.origin, 'https://bjc-factoryblogal.oss-cn-guangzhou.aliyuncs.com');
  assert.equal(link.searchParams.get('response-content-disposition'), 'attachment');
});

test('reports actionable provider errors without forwarding credentials or upstream diagnostics', async () => {
  const error = Object.assign(new Error(settings.OSS_ACCESS_KEY_SECRET), { status: 400, code: 'PublicEndpointForbidden' });
  const result = await readOssMaterials(local('/api/oss/materials'), settings, () => ({
    listV2: async () => { throw error; },
  }));
  assert.equal(result.body.code, 'OSS_DOMAIN_REQUIRED');
  assert.ok(!JSON.stringify(result).includes(settings.OSS_ACCESS_KEY_SECRET));
});

test('rejects malformed configuration or an empty object key before signing', async () => {
  const bad = await readOssMaterials(local('/api/oss/materials'), { ...settings, OSS_CUSTOM_DOMAIN: 'http://example.com' });
  assert.equal(bad.body.code, 'OSS_INVALID_CONFIG');
  const missing = await readOssMaterials(local('/api/oss/material-url'), settings);
  assert.equal(missing.body.code, 'OSS_INVALID_KEY');
});

function fileRequest(name, chunks, length) {
  const req = Readable.from(chunks);
  req.headers = { 'content-type': 'video/mp4' };
  if (name !== undefined) req.headers['x-file-name'] = encodeURIComponent(name);
  if (length !== undefined) req.headers['content-length'] = String(length);
  return req;
}

test('local preview streams the original bytes with a locally chosen media type, Range and content length', async () => {
  const key = '图片/样品+(1).png';
  const request = local('/api/oss/content');
  request.searchParams.set('key', key);
  const bytes = Readable.from([Buffer.from('abc')]);
  const urllib = { async request(raw, opts) {
    const upstream = new URL(raw);
    assert.equal(upstream.searchParams.has('response-content-type'), false);
    assert.equal(decodeURIComponent(upstream.pathname.slice(1)), key);
    assert.equal(opts.headers.Range, 'bytes=1-3');
    assert.equal(opts.headers['x-oss-range-behavior'], 'standard');
    assert.equal(opts.customResponse, true);
    return { status: 206, headers: { 'content-range': 'bytes 1-3/6', 'content-length': '3', 'content-type': 'text/html' }, res: bytes };
  } };
  const result = await openOssMaterial(request, settings, 'bytes=1-3', config => new OSS({ ...config, urllib }));
  assert.equal(result.status, 206);
  assert.equal(result.stream, bytes);
  assert.equal(result.headers['content-range'], 'bytes 1-3/6');
  assert.equal(result.headers['content-length'], '3');
  assert.equal(result.headers['Accept-Ranges'], 'bytes');
  assert.equal(result.headers['Content-Type'], 'image/png');
  assert.match(result.headers['Content-Disposition'], /^inline;/);
  assert.equal(result.headers['X-Content-Type-Options'], 'nosniff');
  bytes.destroy();
});

test('local content validates object keys and range, forces attachments and maps inaccessible files', async () => {
  for (const range of ['bytes=2-1', 'bytes=1-2,4-8', 'bytes=-0', 'bytes=-', 'garbage']) {
    const result = await openOssMaterial(local('/api/oss/content?key=video.mp4'), settings, range, () => assert.fail('unexpected request'));
    assert.equal(result.status, 416);
  }
  const missingKey = await openOssMaterial(local('/api/oss/content?key='), settings);
  assert.equal(missingKey.status, 400);
  for (const query of ['key=x.svg', 'key=a.png&download=1']) {
    const result = await openOssMaterial(local('/api/oss/content?' + query), settings, undefined, () => ({
      getStream: async () => ({ stream: Readable.from([]), res: { status: 200, headers: {} } }),
    }));
    assert.equal(result.headers['Content-Type'], 'application/octet-stream');
    assert.match(result.headers['Content-Disposition'], /^attachment;/);
    result.stream.destroy();
  }
  for (const [code, status] of [['NoSuchKey', 404], ['InvalidRange', 416], ['AccessDenied', 403]]) {
    const result = await openOssMaterial(local('/api/oss/content?key=video.mp4'), settings, 'bytes=99-', () => ({
      getStream: async () => { throw Object.assign(new Error('private diagnostics'), { code, status }); },
    }));
    assert.equal(result.status, status);
    assert.ok(!result.body.error.includes('private diagnostics'));
  }
});

test('cross-site media embeds and navigations are rejected, while local media, downloads and CORS work', () => {
  const ui = 'http://127.0.0.1:30126';
  const allowed = new Set([ui]);
  assert.equal(mayReadOssContent({ 'sec-fetch-site': 'cross-site' }, allowed), false);
  assert.equal(mayReadOssContent({ referer: 'https://outside.example/path' }, allowed), false);
  assert.equal(mayReadOssContent({ origin: 'null' }, allowed), false);
  assert.equal(mayReadOssContent({ 'sec-fetch-site': 'same-site' }, allowed), true);
  assert.equal(mayReadOssContent({ origin: ui, 'sec-fetch-site': 'cross-site' }, allowed), true);
  assert.equal(mayReadOssContent({ referer: ui + '/materials' }, allowed), true);
  assert.equal(mayReadOssContent({}, allowed), true);
});

test('SDK streams the actual bytes in a signed create-only PUT and preserves duplicate filenames', async () => {
  const chunks = [Buffer.from('part one '), Buffer.from('part two')];
  const source = Buffer.concat(chunks);
  const name = '示例 100%+#.mp4';
  const keys = [];
  const urllib = { async request(url, options) {
    const target = new URL(url);
    assert.equal(target.origin, 'https://assets.example.com');
    const key = decodeURIComponent(target.pathname.slice(1));
    assert.match(key, /^uploads\/\d{4}-\d{2}\/[0-9a-f-]{36}\//);
    assert.equal(key.split('/').at(-1), name);
    assert.equal(key.split('/').length, 4);
    keys.push(key);
    assert.equal(options.method, 'PUT');
    assert.match(options.headers.authorization, /^OSS4-HMAC-SHA256 /);
    assert.equal(options.headers['x-oss-forbid-overwrite'], 'true');
    assert.equal(Number(options.headers['Content-Length']), source.length);
    assert.equal(options.headers['Content-Type'], 'video/mp4');
    assert.equal(options.headers['Content-Disposition'], 'attachment');
    const received = [];
    for await (const chunk of options.stream) received.push(chunk);
    assert.deepEqual(Buffer.concat(received), source);
    return { status: 200, headers: {}, data: Buffer.alloc(0) };
  } };
  for (let i = 0; i < 2; i++) {
    const req = fileRequest('..\\..\\directory/' + name, chunks, source.length);
    const result = await uploadOssMaterial(req, settings, config => new OSS({ ...config, urllib }));
    assert.deepEqual(result, { status: 201, body: { key: keys[i], size: source.length } });
  }
  assert.notEqual(keys[0], keys[1]);
});

test('missing filename or length, oversized body and traversal-only names never generate an OSS request', async () => {
  const invalid = [
    [undefined, 1, 400], ['.', 1, 400], ['folder/..', 1, 400], ['invalid\n.txt', 1, 400],
    ['x', undefined, 411], ['x', 250 * 1024 * 1024 + 1, 413], ['一'.repeat(400), 1, 400],
  ];
  for (const [name, length, status] of invalid) {
    const result = await uploadOssMaterial(fileRequest(name, [], length), settings, () => assert.fail('unexpected OSS request'));
    assert.equal(result.status, status);
  }
});

test('handles empty files as an empty PUT; missing credentials and write permissions have distinct errors', async () => {
  const req = () => fileRequest('empty.txt', [], 0);
  const missing = await uploadOssMaterial(req(), {});
  assert.equal(missing.body.code, 'OSS_NOT_CONFIGURED');
  const ok = await uploadOssMaterial(req(), settings, () => ({
    put: async (_key, bytes, options) => {
      assert.equal(bytes.length, 0);
      assert.equal(options.headers['x-oss-forbid-overwrite'], 'true');
    },
  }));
  assert.equal(ok.status, 201);
  const denied = await uploadOssMaterial(req(), settings, () => ({
    put: async () => { throw Object.assign(new Error(settings.OSS_ACCESS_KEY_SECRET), { status: 403 }); },
  }));
  assert.equal(denied.status, 403);
  assert.match(denied.body.error, /oss:PutObject/);
  assert.ok(!denied.body.error.includes(settings.OSS_ACCESS_KEY_SECRET));
});
