import { useEffect, useRef, useState } from 'react';
import { Cloud, Download, File as FileIcon, Film, Image as ImageIcon, LoaderCircle, RefreshCw, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { apiUrl } from '@/lib/localApi';

interface OssFile {
  key: string;
  size: number;
  lastModified: string;
}

interface OssPage {
  items: OssFile[];
  nextCursor: string | null;
}

async function readOss<T>(route: string, params: URLSearchParams, signal: AbortSignal): Promise<T> {
  const response = await fetch(apiUrl('/api/oss/' + route + '?' + params), { signal, cache: 'no-store' });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('OSS 接口暂时无法访问，请检查本机工作台服务后重试。');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '读取 OSS 失败，请重试。');
  return data;
}

function fileKind(key: string) {
  if (/\.(png|jpe?g|jfif|webp|gif|bmp|avif|ico)$/i.test(key)) return 'image';
  if (/\.(mp4|webm|og[gv]|mov|m4v)$/i.test(key)) return 'video';
  return 'file';
}

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(1) + ' MB';
  return (bytes / 1024 ** 3).toFixed(1) + ' GB';
}

type FileReference = Pick<OssFile, 'key' | 'size'>;

function FileViewer({ file, onClose }: { file: FileReference; onClose: () => void }) {
  const kind = fileKind(file.key);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const params = new URLSearchParams({ key: file.key });
  if (attempt) params.set('retry', String(attempt));
  const preview = apiUrl('/api/oss/content?' + params);
  params.set('download', '1');
  const download = apiUrl('/api/oss/content?' + params);
  function retry() {
    setError('');
    setAttempt(value => value + 1);
  }
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="break-all pr-6">{file.key.split('/').pop()}</DialogTitle>
          <DialogDescription className="break-all">{file.key} · {formatSize(file.size)}</DialogDescription>
        </DialogHeader>
        {!error && kind === 'image' && (
          <img crossOrigin="anonymous" src={preview} alt={file.key} referrerPolicy="no-referrer" className="max-h-[60vh] max-w-full mx-auto object-contain"
            onError={() => setError('图片预览失败，可重试或下载原文件。')} />
        )}
        {!error && kind === 'video' && (
          <video crossOrigin="anonymous" src={preview} controls playsInline preload="metadata" className="w-full max-h-[60vh] rounded bg-black"
            onError={() => setError('视频无法播放，可重试或下载原文件。')} />
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex items-center gap-2">
          <Button asChild size="sm"><a href={download} download rel="noreferrer"><Download />下载原文件</a></Button>
          {error && <Button size="sm" variant="outline" onClick={retry}><RefreshCw />重试预览</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function OssMaterials() {
  const [items, setItems] = useState<OssFile[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [query, setQuery] = useState({ cursor: '', revision: 0 });
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<FileReference | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState('');
  const [uploaded, setUploaded] = useState<FileReference | null>(null);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (query.cursor) params.set('cursor', query.cursor);
    async function loadPage() {
      try {
        const page = await readOss<OssPage>('materials', params, controller.signal);
        if (!Array.isArray(page.items)) throw new Error('文件列表格式异常，请刷新重试。');
        if (controller.signal.aborted) return;
        setItems(previous => {
          if (!query.cursor) return page.items;
          const seen = new Set(previous.map(item => item.key));
          return [...previous, ...page.items.filter(item => !seen.has(item.key))];
        });
        setNext(page.nextCursor);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof TypeError ? '无法连接本机文件服务，请稍后刷新。' : (cause as Error).message);
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    }
    void loadPage();
    return () => controller.abort();
  }, [query]);

  const load = (cursor = '') => {
    setError('');
    setPending(true);
    setQuery(current => ({ cursor, revision: current.revision + 1 }));
  };
  async function upload(file: File) {
    setUploadError('');
    setUploaded(null);
    if (file.size > 250 * 1024 * 1024) {
      setUploadError('单个文件最大支持 250 MB。');
      return;
    }
    setUploading(file.name);
    try {
      const response = await fetch(apiUrl('/api/oss/upload'), {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('OSS 上传接口暂时无法访问，请检查本机工作台服务。');
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '上传失败，请重试。');
      if (typeof result.key !== 'string' || result.size !== file.size) throw new Error('未能确认上传结果，请刷新列表查看。');
      setUploaded({ key: result.key, size: result.size });
      load();
    } catch (cause) {
      setUploadError(cause instanceof TypeError ? '连接中断，请刷新列表确认文件是否已上传。' : (cause as Error).message);
    } finally {
      setUploading('');
    }
  }
  return (
    <section aria-label="OSS 文件" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><Cloud className="size-5 text-primary" /><h2 className="text-lg font-semibold">云端文件</h2></div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={pending} onClick={() => load()}><RefreshCw />刷新列表</Button>
          <input ref={fileInput} type="file" hidden aria-label="选择上传到 OSS 的文件" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file && !uploading) void upload(file);
          }} />
          <Button size="sm" disabled={!!uploading} onClick={() => fileInput.current?.click()}>
            {uploading ? <LoaderCircle className="animate-spin" /> : <Upload />}
            {uploading ? '上传中…' : '上传到 OSS'}
          </Button>
        </div>
      </div>
      {uploading && <p role="status" className="break-all text-sm text-muted-foreground">正在上传 {uploading}</p>}
      {uploadError && <p role="alert" className="rounded-lg border p-4 text-sm text-destructive">{uploadError}</p>}
      {uploaded && <p role="status" className="break-all text-sm">
        已上传 <button type="button" className="font-medium text-primary underline" onClick={() => setSelected(uploaded)}>{uploaded.key.split('/').pop()}</button>
      </p>}
      {error && <p role="alert" className="rounded-lg border bg-muted/30 p-4 text-sm">{error}</p>}
      {pending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />正在读取 OSS 文件…</p>}
      {!pending && !error && !items.length && !next && <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">桶里还没有文件，点「上传到 OSS」添加第一份素材。</p>}
      {items.length > 0 && <ul className="divide-y rounded-lg border bg-card">
        {items.map(file => {
          const kind = fileKind(file.key);
          const Icon = kind === 'image' ? ImageIcon : kind === 'video' ? Film : FileIcon;
          return <li key={file.key}>
            <button type="button" onClick={() => setSelected(file)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50 focus-visible:outline-primary">
              <Icon className="size-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block break-all text-sm">{file.key.split('/').pop() || file.key}</span>
                {file.key.includes('/') && <span className="block truncate text-xs text-muted-foreground" title={file.key}>
                  {file.key.slice(0, file.key.lastIndexOf('/') + 1)}
                </span>}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatSize(file.size)}</span>
              <time className="hidden shrink-0 text-xs text-muted-foreground sm:block" dateTime={file.lastModified}>{new Date(file.lastModified).toLocaleDateString('zh-CN')}</time>
            </button>
          </li>;
        })}
      </ul>}
      {next && <Button size="sm" variant="outline" disabled={pending} onClick={() => load(next)}>加载更多</Button>}
      {selected && <FileViewer key={selected.key} file={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}
