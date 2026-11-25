// 飞书在线文档：一键把内容生成飞书在线文档并返回链接
// 后端代理实现（server/ai-proxy.mjs），凭证只存在服务端 .env
import { apiUrl } from './localApi';

export interface FeishuStatus {
  configured: boolean;
  folderConfigured: boolean;
}

export interface FeishuDocResult {
  url: string;
  token: string;
}

/** 查询飞书配置是否就绪 */
export async function getFeishuStatus(): Promise<FeishuStatus> {
  const res = await fetch(apiUrl('/api/feishu/status'));
  if (!res.ok) return { configured: false, folderConfigured: false };
  return res.json();
}

/** 把内容生成飞书在线文档，返回文档链接 */
export async function createFeishuDoc(title: string, content: string): Promise<FeishuDocResult> {
  const res = await fetch(apiUrl('/api/feishu/doc'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || '创建飞书文档失败');
  }
  return data as FeishuDocResult;
}
