import { apiUrl } from './localApi';

export interface IStoredFile {
  id: string;
  originalName: string;
  mimeType: string;
  kind: string;
  projectId: string;
  size: number;
  createdAt: number;
  url: string;
}

function encodeFileName(name: string): string {
  return encodeURIComponent(name || '未命名文件');
}

/** 把本机文件流式交给 Node 服务，页面只持久化返回的文件引用。 */
export async function uploadLocalFile(
  file: File,
  options: { projectId?: string; kind?: string } = {},
): Promise<IStoredFile> {
  const response = await fetch(apiUrl('/api/files/upload'), {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeFileName(file.name),
      'X-File-Kind': options.kind || 'file',
      'X-Project-Id': options.projectId || 'global',
    },
    body: file,
  });
  let payload: { error?: string } & Partial<IStoredFile> = {};
  try {
    payload = await response.json();
  } catch {
    throw new Error(`文件服务返回异常（HTTP ${response.status}）`);
  }
  if (!response.ok || !payload.id || !payload.url) {
    throw new Error(payload.error || `文件上传失败（HTTP ${response.status}）`);
  }
  return payload as IStoredFile;
}

/** 将项目里保存的相对文件地址解析成当前本机服务地址。 */
export function resolveFileUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return apiUrl(url);
}

