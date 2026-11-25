/**
 * 统一 AI 调用模块（平台无关）。
 * 通过本机 AI 服务调用已登录的 Codex，保持页面统一的流式接口。
 */
import { apiUrl } from '@/lib/localApi';

export interface AIStreamChunk {
  content?: string;
}

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIStreamOptions {
  system?: string;
  temperature?: number;
  /** 用于中断生成；中断时迭代器会抛出一个 name 为 AbortError 的错误 */
  signal?: AbortSignal;
}

/** 判断是否由用户主动中断导致（页面据此静默收尾，不弹「生成失败」） */
export function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException) return err.name === 'AbortError';
  return (
    typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError'
  );
}

/** 解析完整 SSE 事件；业务错误必须在 JSON 解析的 catch 之外抛出。 */
function parseStreamEvent(frame: string): AIStreamChunk | 'done' | null {
  const data = frame.split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''))
    .join('\n');
  if (!data.trim()) return null;
  if (data.trim() === '[DONE]') return 'done';

  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    throw new Error('AI 服务返回了无法解析的流式内容，请重试');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('AI 服务返回了无效的流式内容，请重试');
  }
  const payload = parsed as { content?: unknown; error?: unknown };
  if (payload.error != null) {
    const message = typeof payload.error === 'string'
      ? payload.error
      : typeof payload.error === 'object' && 'message' in payload.error
        ? String(payload.error.message)
        : 'AI 生成失败，请重试';
    throw new Error(message || 'AI 生成失败，请重试');
  }
  return typeof payload.content === 'string' ? { content: payload.content } : null;
}

async function* streamChat(
  messages: AIMessage[],
  options?: { temperature?: number; signal?: AbortSignal },
): AsyncGenerator<AIStreamChunk, void, undefined> {
  const res = await fetch(apiUrl('/api/ai/stream'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages,
      temperature: options?.temperature,
    }),
    signal: options?.signal,
  });

  if (!res.ok || !res.body) {
    let detail = '';
    try {
      const data = await res.json();
      detail = data?.error || '';
    } catch {
      /* ignore */
    }
    throw new Error(detail || `AI 服务请求失败（HTTP ${res.status}）`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      for (;;) {
        const separator = /\r?\n\r?\n/.exec(buffer);
        if (!separator) break;
        const frame = buffer.slice(0, separator.index);
        buffer = buffer.slice(separator.index + separator[0].length);
        const event = parseStreamEvent(frame);
        if (event === 'done') return;
        if (event) yield event;
      }
      if (done) {
        // 某些代理会在最后一个事件后直接关闭连接，仍需解析剩余缓冲。
        if (buffer.trim()) {
          const event = parseStreamEvent(buffer);
          if (event === 'done') return;
          if (event) yield event;
        }
        throw new Error('AI 生成连接已中断，未收到完成确认；请保留已有内容后重试');
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** 单轮对话生成，返回流式迭代器（chunk.content 为增量文本） */
export function aiStream(
  prompt: string,
  options?: { system?: string; temperature?: number; signal?: AbortSignal },
): AsyncIterable<AIStreamChunk> {
  const messages: AIMessage[] = [];
  if (options?.system) {
    messages.push({ role: 'system', content: options.system });
  }
  messages.push({ role: 'user', content: prompt });
  return streamChat(messages, { temperature: options?.temperature, signal: options?.signal });
}
