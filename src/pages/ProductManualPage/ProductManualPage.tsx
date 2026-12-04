import ProductCardsPanel from './ProductCardsPanel';
import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  FileSpreadsheet,
  BadgeCheck,
  ReceiptText,
  Info,
  Check,
  ArrowLeft,
  Upload,
  Pencil,
  Trash2,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getProjectById, updateProject } from '@/lib/projects';
import { extractFileContent } from '@/lib/fileExtract';
import { uploadLocalFile } from '@/lib/fileStorage';
import {
  MANUAL_GROUPS,
  addManualDocs,
  deleteManualDoc,
  listManualDocs,
  ManualNoteConflict,
  setManualNote,
  manualDocCounts,
} from '@/lib/manualDocs';
import type { IManualDoc, IProject, ManualGroup } from '@/lib/types';

const GROUP_ICON: Record<ManualGroup, typeof FileText> = {
  catalog: FileText,
  spec: FileSpreadsheet,
  cert: BadgeCheck,
  quote: ReceiptText,
};

/** 每组收什么格式：只收文档；图片视频按 F11 归素材库 */
const GROUP_ACCEPT: Record<ManualGroup, string> = {
  catalog: '.pdf,.docx,.doc,.md,.txt',
  spec: '.pdf,.xlsx,.xls,.csv,.docx,.doc,.txt',
  cert: '.pdf,.docx,.doc',
  quote: '.pdf,.xlsx,.xls,.docx,.doc,.md,.txt',
};

const KIND_LABEL: Record<IManualDoc['kind'], string> = {
  image: '图片',
  pdf: 'PDF',
  excel: '表格',
  word: 'Word',
  text: '文本',
};

function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function dateText(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 搜索命中在正文里时，抓前后 20 / 40 字作为摘要 */
function matchSnippet(doc: IManualDoc, q: string): string | null {
  if (!q || doc.name.toLowerCase().includes(q)) return null;
  const idx = doc.text.toLowerCase().indexOf(q);
  if (idx < 0) return null;
  const start = Math.max(0, idx - 20);
  const end = Math.min(doc.text.length, idx + q.length + 40);
  const body = doc.text.slice(start, end).replace(/\s+/g, ' ');
  return `${start > 0 ? '…' : ''}${body}${end < doc.text.length ? '…' : ''}`;
}

/** 辅助板块：产品资料手册（文档上传 + 提取正文 + 计数 + 分组） */
export default function ProductManualPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [busy, setBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteBase, setNoteBase] = useState('');
  const [conflict, setConflict] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
  }, [id, navigate]);

  const apply = (next: IProject) => {
    updateProject(next);
    setProject(next);
  };

  const upload = async (group: ManualGroup, files: FileList | null) => {
    if (!project || !files?.length) return;
    setBusy(true);
    const accepted: Omit<IManualDoc, 'id' | 'createdAt'>[] = [];
    const skipped: string[] = [];
    const failed: string[] = [];
    const storageFailed: string[] = [];
    for (const f of Array.from(files)) {
      try {
        const ex = await extractFileContent(f);
        if (ex.kind === 'image' || ex.kind === 'unsupported') {
          skipped.push(f.name);
          continue;
        }
        let stored: Awaited<ReturnType<typeof uploadLocalFile>> | undefined;
        try {
          stored = await uploadLocalFile(f, { projectId: project.id, kind: 'manual' });
        } catch (error) {
          storageFailed.push(f.name);
          console.error('manual file upload failed:', error);
        }
        accepted.push({
          name: ex.name,
          size: ex.size,
          kind: ex.kind as IManualDoc['kind'],
          fileId: stored?.id,
          fileUrl: stored?.url,
          mimeType: stored?.mimeType,
          group,
          text: ex.text,
          note: '',
        });
      } catch {
        failed.push(f.name);
      }
    }
    if (accepted.length) {
      try {
        apply(addManualDocs(project, accepted));
        const noText = accepted.filter(d => !d.text.trim()).length;
        toast.success('已保存 ' + accepted.length + ' 份资料' + (noText ? '，其中 ' + noText + ' 份无正文' : ''));
        if (storageFailed.length) toast.warning('原件未存档，已保留可提取的文字：' + storageFailed.join('、'));
      } catch (e) {
        toast.error('资料未保存。' + (e instanceof Error ? e.message : '请重试'));
      }
    }
    if (skipped.length) toast.error(`跳过 ${skipped.length} 个图片 / 不支持的格式：图片和视频请放侧边栏「素材库」`);
    if (failed.length) toast.error(`${failed.length} 个文件解析失败：${failed.join('、')}`);
    setBusy(false);
  };

  const saveNote = async (docId: string) => {
    if (!project || savingNote || conflict !== null) return;
    setSavingNote(true);
    try {
      const save = () => {
        const latest = getProjectById(project.id);
        if (!latest) throw new Error('项目已不存在，请先复制草稿。');
        apply(setManualNote(latest, docId, noteBase, noteDraft));
      };
      if (navigator.locks) await navigator.locks.request('factory_oversea_product_manual', save);
      else save();
      setNoteId(null);
    } catch (e) {
      if (e instanceof ManualNoteConflict) setConflict(e.current);
      else toast.error(e instanceof Error ? e.message : '备注保存失败');
    } finally { setSavingNote(false); }
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const docs = listManualDocs(project);
  const counts = manualDocCounts(docs);
  const q = query.trim().toLowerCase();
  const visibleDocs = q
    ? docs.filter(
        (d) =>
          d.id === noteId || d.name.toLowerCase().includes(q) ||
          d.text.toLowerCase().includes(q) ||
          d.note.toLowerCase().includes(q),
      )
    : docs;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm flex-wrap">
        <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
          工作台概况
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <NavLink
          to={`/projects/${id}`}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          {project.name}
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <span className="text-foreground font-medium">产品资料手册</span>
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-4">
          <div className="size-10 rounded-lg bg-muted/70 text-foreground/70 flex items-center justify-center">
            <BookOpen className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">产品资料手册</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              这个工厂的目录册、参数表、认证证书与报价单集中放这里。上传后自动把正文抽出来，同事查参数、搭独立站取数，直接在这里搜原文，不用满群翻文件。
            </p>
            <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
              共 {counts.total} 份 · 已提取 {counts.chars} 字 · 原件不占空间，只存抽出来的正文
            </p>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <div className="relative min-w-[220px] max-w-sm flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  placeholder="搜文件名、正文关键词、备注（例：S6A）"
                  className="h-8 pl-8 text-xs"
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {q && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  命中 {visibleDocs.length} / {counts.total} 份
                </span>
              )}
              {q && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px] text-muted-foreground"
                  onClick={() => setQuery('')}
                >
                  清除
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Badge variant="outline" className="text-[11px] font-normal">
            辅助板块 · 不计入主流程
          </Badge>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${id}`)}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </div>

      <ProductCardsPanel project={project} apply={apply} />
      {/* 四个分组 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {MANUAL_GROUPS.map((g) => {
          const Icon = GROUP_ICON[g.key];
          const items = visibleDocs.filter((d) => d.group === g.key);
          return (
            <Card key={g.key} className="border-border/60">
              <CardHeader className="pb-2.5">
                <div className="flex items-start gap-3">
                  <div className="size-9 rounded-lg bg-muted/70 text-foreground/70 flex items-center justify-center shrink-0">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold">{g.label}</CardTitle>
                      <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                        {items.length} 项
                      </span>
                    </div>
                    <CardDescription className="text-xs mt-1 leading-relaxed">{g.hint}</CardDescription>
                    <div className="mt-1.5">
                      <label
                        htmlFor={`doc-${g.key}`}
                        className={`inline-flex items-center gap-1 text-[11px] border border-border rounded-md px-2 py-1 transition-colors ${
                          busy
                            ? 'text-muted-foreground/60 cursor-wait'
                            : 'text-muted-foreground hover:text-foreground hover:border-primary/40 cursor-pointer'
                        }`}
                      >
                        <Upload className="size-3" />
                        {busy ? '解析中…' : '上传'}
                      </label>
                      <input
                        id={`doc-${g.key}`}
                        type="file"
                        multiple
                        accept={GROUP_ACCEPT[g.key]}
                        className="hidden"
                        disabled={busy}
                        onChange={(e) => {
                          const files = e.target.files;
                          e.target.value = '';
                          void upload(g.key, files);
                        }}
                      />
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0 space-y-2">
                {items.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border/60 py-6 text-center text-xs text-muted-foreground">
                    {q ? `这组里没有匹配「${query.trim()}」的资料` : `暂无${g.label}，点上面「上传」放第一份`}
                  </div>
                ) : (
                  items.map((d) => (
                    <div key={d.id} className="rounded-lg border border-border/70 bg-background p-2.5 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                        <button
                          type="button"
                          className="flex-1 min-w-0 text-left text-[13px] font-medium truncate hover:text-primary transition-colors"
                          title="展开看提取出来的正文"
                          onClick={() => setExpandedId(expandedId === d.id ? null : d.id)}
                        >
                          {d.name}
                        </button>
                        <span className="text-[10px] text-muted-foreground border border-border/60 rounded px-1 shrink-0">
                          {KIND_LABEL[d.kind]}
                        </span>
                        <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                          {sizeText(d.size)} · {dateText(d.createdAt)}
                        </span>
                        <button
                          type="button"
                          title="改备注"
                          disabled={savingNote}
                          className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                          onClick={() => {
                            setNoteId(noteId === d.id ? null : d.id);
                            setNoteBase(d.note ?? '');
                            setNoteDraft(d.note ?? '');
                            setConflict(null);
                          }}
                        >
                          <Pencil className="size-3" />
                        </button>
                        <button
                          type="button"
                          title="删除"
                          className="shrink-0 text-muted-foreground hover:text-destructive transition-colors"
                          onClick={() => {
                            if (!window.confirm(`删掉「${d.name}」？原件还在你电脑上，只是不在这里存档了`)) return;
                            apply(deleteManualDoc(project, d.id));
                            toast.success('已删除');
                          }}
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>

                      {noteId === d.id ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Input
                            autoFocus
                            readOnly={savingNote}
                            value={noteDraft}
                            placeholder="文件名之外的提示：哪个型号 / 哪国语言 / 给谁看"
                            className="h-7 text-xs"
                            onChange={(e) => setNoteDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveNote(d.id);
                              if (e.key === 'Escape') setNoteId(null);
                            }}
                          />
                          <Button size="sm" disabled={savingNote || conflict !== null} className="h-7 px-2 text-[11px]" onClick={() => saveNote(d.id)}>
                            保存
                          </Button>
                          {conflict !== null && (
                            <div role="alert" className="w-full rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                              <p className="break-words">备注已在其他页面更改，草稿尚未保存。最新备注：{conflict || '（空）'}</p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" onClick={() => {
                                  setNoteBase(conflict);
                                  setConflict(null);
                                }}>保留草稿，核对后再保存</Button>
                                <Button size="sm" variant="outline" onClick={() => {
                                  setNoteDraft(conflict);
                                  setNoteBase(conflict);
                                  setConflict(null);
                                }}>采用最新备注</Button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        d.note && <p className="text-[11px] text-muted-foreground break-words">备注：{d.note}</p>
                      )}

                      {q && matchSnippet(d, q) && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/60 rounded px-1.5 py-0.5 break-words">
                          命中：{matchSnippet(d, q)}
                        </p>
                      )}

                      {expandedId === d.id && (
                        <div className="rounded-md bg-muted/30 border border-border/40 p-2">
                          {d.text.trim() ? (
                            <pre className="text-[11px] leading-relaxed text-foreground/85 whitespace-pre-wrap break-words max-h-72 overflow-auto font-sans">
                              {d.text}
                            </pre>
                          ) : (
                            <p className="text-[11px] text-muted-foreground">
                              这份文件里没提取到文字（可能是扫描件或纯图片 PDF）。要能被检索，建议上传带文字的版本。
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 边界说明 */}
      <div className="rounded-lg bg-muted/40 border border-border/40 px-4 py-3 flex items-start gap-2.5">
        <Info className="size-4 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground/80 mb-1">和侧边栏「资产库」「素材库」的分工</p>
          这里放的是<strong className="text-foreground/80">这个工厂自己的原始文档</strong>，跟着项目走，换客户就是另一套；
          图片与视频按 F11 一律进「素材库」，所以这一页不收图；
          侧边栏「资产库」放跨项目复用的行业知识、话术、术语。三者不重复存同一份文件。
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">这个板块要做什么</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <ul className="space-y-2">
            {[
              '按目录册 / 参数表 / 证书 / 报价单四组归档，每组各传各的，不会混在一起',
              '上传 PDF、Word、Excel、CSV、Markdown 后自动抽出正文（单份上限 2 万字，超出只存前 2 万字并标注）',
              '点文件名展开看抽出来的正文，查参数能直接定位到原文；扫描件没文字会明确提示',
              '每份可加一句备注（型号 / 语言版本 / 给谁看），点铅笔改',
              '图片和视频按 F11 不进这里，统一放侧边栏「素材库」',
              '还没做：按系列一键打包导出、按型号归档成树（等素材库 D07 一起收口）',
            ].map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
                <Check className="size-3.5 text-primary shrink-0 mt-1" />
                <span className="text-foreground/90">{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
