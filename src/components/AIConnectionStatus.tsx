import { useCallback, useEffect, useState } from 'react';
import { Loader2, PlugZap, RefreshCw } from 'lucide-react';
import { apiUrl } from '@/lib/localApi';

export default function AIConnectionStatus() {
  const [state, setState] = useState<'checking' | 'ready' | 'offline'>('checking');
  const [detail, setDetail] = useState('正在检查本机 Codex 登录');
  const check = useCallback(async () => {
    setState('checking');
    try {
      const response = await fetch(apiUrl('/api/health'), { signal: AbortSignal.timeout(35000) });
      const status = await response.json();
      if (!response.ok || !status.loggedIn) throw new Error(status.error || '请先在本机 Codex 中登录 ChatGPT，再点击这里重试');
      setState('ready');
      setDetail(`已连接本机 Codex${status.model ? ` · ${status.model}` : ''}，使用当前 ChatGPT 登录。点击可重新检查。`);
    } catch (error) {
      setState('offline');
      setDetail(error instanceof Error ? error.message : '本机 Codex 服务未连接，请运行 npm run dev 后重试');
    }
  }, []);

  useEffect(() => { void check(); }, [check]);

  return (
    <button type="button" title={detail} disabled={state === 'checking'} onClick={() => void check()}
      className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait">
      {state === 'checking' ? <Loader2 className="size-3.5 animate-spin" /> : state === 'ready' ? <PlugZap className="size-3.5 text-primary" /> : <RefreshCw className="size-3.5" />}
      {state === 'ready' ? 'Codex · 已登录' : state === 'checking' ? 'Codex · 连接中' : 'Codex · 点击重试'}
    </button>
  );
}
