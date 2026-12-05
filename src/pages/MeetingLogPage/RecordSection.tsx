import { createManualCandidate, extractMeetingCandidates, hasGroundedCandidateEvidence, splitMeetingText } from '@/lib/meetingCandidates';
import type { MeetingCandidate } from '@/lib/types';
import { useRef, useState, type ReactNode } from 'react';
import {
  Plus,
  X,
  FileText,
  Image as ImageIcon,
  Trash2,
  ChevronDown,
  ChevronUp,
  ArrowDownToLine,
  Save,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { ATTACH_ACCEPT, AUX_FILE_LABEL, fileToAuxFile } from '@/lib/attachFiles';
import { resolveFileUrl } from '@/lib/fileStorage';
import type { IAuxFile, IAuxRecord } from '@/lib/types';

export interface IRecordFieldDef {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'date' | 'textarea';
  /** 占满整行 */
  full?: boolean;
}

interface IRecordSectionProps {
  projectId?: string;
  icon: typeof FileText;
  title: string;
  description: string;
  fields: IRecordFieldDef[];
  records: IAuxRecord[];
  emptyTitle: string;
  emptyHint: string;
  onSave: (record: IAuxRecord, original?: IAuxRecord, items?: MeetingCandidate[]) => boolean;
  onDelete: (id: string) => void;
  /** 列表标题，默认取第一个字段 */
  titleOf?: (values: Record<string, string>) => string;
  /** 行内角标（例如「已关联到 01 调研」） */
  rowBadge?: (record: IAuxRecord) => string | null;
  /** 行内额外操作（例如「关联到 01 调研」按钮） */
  rowActions?: (record: IAuxRecord) => ReactNode;
  /** 是否允许本页编辑/删除，默认全部允许 */
  canEdit?: (record: IAuxRecord) => boolean;
}

function today(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function defaultValues(fields: IRecordFieldDef[]): Record<string, string> {
  const v: Record<string, string> = {};
  fields.forEach((f) => {
    v[f.key] = f.type === 'date' ? today() : '';
  });
  return v;
}

function fileIcon(kind: IAuxFile['kind']) {
  if (kind === 'image') return ImageIcon;
  return FileText;
}

/** 会议纪要 / 需求变更记录共用的「可输入文字 + 可导入文件」区块 */
export default function RecordSection({
  projectId,
  icon: Icon,
  title,
  description,
  fields,
  records,
  emptyTitle,
  emptyHint,
  titleOf,
  onSave,
  onDelete,
  rowBadge,
  rowActions,
  canEdit,
}: IRecordSectionProps) {
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [originalRecord, setOriginalRecord] = useState<IAuxRecord | undefined>();
  const [values, setValues] = useState<Record<string, string>>(() => defaultValues(fields));
  const [files, setFiles] = useState<IAuxFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [splitBusy, setSplitBusy] = useState(false);
  const [splitError, setSplitError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const source = [...fields.filter(f => f.type === 'textarea').map(f => values[f.key]),
    ...files.map(file => file.text)].filter(Boolean).join('\n');
  const [review, setReview] = useState<{ source: string; items: MeetingCandidate[]; accepted: Set<number> }>();
  const active = review?.source === source ? review : undefined;

  const resetForm = () => {
    setReview(undefined);
    setValues(defaultValues(fields));
    setFiles([]);
    setEditing(false);
    setEditingId(null);
    setOriginalRecord(undefined);
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    try {
      for (const f of Array.from(list)) {
        const { file, error } = await fileToAuxFile(f, { projectId });
        if (file) setFiles((prev) => [...prev, file]);
        if (error) toast.error(error);
      }
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = () => {
    const hasText = fields.some((field) => field.type !== 'date' && (values[field.key] ?? '').trim() !== '');
    if (!hasText && files.length === 0) {
      toast.error('至少填一个字段，或者导入一个文件');
      return;
    }
    const previous = editingId ? records.find((record) => record.id === editingId) : undefined;
    if (editingId && !previous) {
      toast.error('记录已不存在，请刷新后重试');
      return;
    }
    const confirmed = previous?.confirmedItems ?? [];
    const items = active?.items.filter((item, i) => active.accepted.has(i) && hasGroundedCandidateEvidence(item, source) &&
      (!item.manual || Boolean(item.content?.trim())) &&
      !confirmed.some(old => old.kind === item.kind && old.evidence === item.evidence)) ?? [];
    const saved = onSave({
      ...previous,
      id: previous?.id ?? `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: previous?.createdAt ?? Date.now(),
      values: { ...values },
      files,
      confirmedItems: [...confirmed, ...items],
    }, originalRecord, items);
    if (!saved) return;
    toast.success(`${title}已保存`);
    resetForm();
  };

  const recordTitle = (r: IAuxRecord) =>
    titleOf ? titleOf(r.values) : r.values[fields[0].key]?.trim() || '（未填标题）';

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
              <Icon className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                {title}
                {records.length > 0 && (
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                    {records.length} 条
                  </span>
                )}
              </CardTitle>
              <CardDescription className="mt-1">{description}</CardDescription>
            </div>
          </div>
          <Button
            size="sm"
            variant={editing ? 'ghost' : 'default'}
            className="gap-1.5 shrink-0"
            onClick={() => (editing ? resetForm() : setEditing(true))}
          >
            {editing ? (
              <>
                <X className="size-4" />
                取消
              </>
            ) : (
              <>
                <Plus className="size-4" />
                新建
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-4">
        {editing && (
          <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fields.map((f) => (
                <div key={f.key} className={f.full ? 'sm:col-span-2 space-y-1.5' : 'space-y-1.5'}>
                  <Label className="text-xs">{f.label}</Label>
                  {f.type === 'textarea' ? (
                    <Textarea
                      value={values[f.key] ?? ''}
                      placeholder={f.placeholder}
                      rows={3}
                      className="resize-y text-sm"
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <Input
                      type={f.type === 'date' ? 'date' : 'text'}
                      value={values[f.key] ?? ''}
                      placeholder={f.placeholder}
                      className="h-9 text-sm"
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    />
                  )}
                </div>
              ))}
            </div>

            <section className="rounded-md border p-3 space-y-2 text-xs">
              <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || splitBusy} onClick={async () => {
                if (!source.trim()) return toast.error('请先粘贴原文或导入可提取文字的文件。');
                setSplitBusy(true);
                setSplitError('');
                try {
                  const items = await extractMeetingCandidates(source);
                  setReview({ source, items, accepted:new Set() });
                } catch (error) {
                  setSplitError('AI 拆分未完成，原文仍保留；可改用本机按句拆分。' + (error instanceof Error ? error.message : ''));
                } finally { setSplitBusy(false); }
              }}>{splitBusy ? 'AI 拆分中…' : 'AI 拆分候选项'}</Button>
              <Button size="sm" variant="outline" disabled={busy || splitBusy} onClick={() => {
                setSplitError('');
                const items = splitMeetingText(source);
                if (!items.length) return toast.error('没有可拆分的文字。请粘贴原文，或检查文件是否已提取正文。');
                setReview({ source, items, accepted:new Set() });
              }}>按句拆分（本机）</Button>
              </div>
              {splitError && <p role="alert">{splitError}</p>}
              <p>AI 拆分后可核对原文依据、编辑候选内容、类型、负责人和期限，再逐条确认入账。服务不可用时可按句拆分。</p>
              {review && !active && <p role="alert">原文已改变，请重新拆分并核对。</p>}
              {active && <Button size="sm" variant="outline" disabled={busy || splitBusy} onClick={() => {
                setReview({ ...active, items:[...active.items, createManualCandidate()] });
              }}>手动补充候选项</Button>}
              {active?.items.map((item, i) => <div key={i} className="border-t pt-2 space-y-1">
                {item.manual ? <Textarea aria-label={'第' + (i + 1) + '条原文依据'} rows={2} placeholder="粘贴原文中的连续片段作为依据" value={item.evidence} onChange={e => {
                  const evidence = e.target.value;
                  const items = active.items.map((v,j) => i === j ? { ...v, evidence } : v);
                  const accepted = new Set(active.accepted);
                  if (!hasGroundedCandidateEvidence(items[i], source)) accepted.delete(i);
                  setReview({ ...active, items, accepted });
                }} /> : <p className="whitespace-pre-wrap break-words">原文依据 · {item.evidence}</p>}
                {item.manual && !hasGroundedCandidateEvidence(item, source) && <p role="status">依据需对应输入原文中的连续片段，验证通过后才能确认。</p>}
                <Textarea aria-label={'第' + (i + 1) + '条候选正文'} rows={2} value={item.content ?? item.evidence} onChange={e => {
                  const content = e.target.value;
                  const items = active.items.map((v,j) => i === j ? { ...v, content } : v);
                  const accepted = new Set(active.accepted);
                  if (item.manual && !content.trim()) accepted.delete(i);
                  setReview({ ...active, items, accepted });
                }} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input aria-label={'第' + (i + 1) + '条负责人'} placeholder="负责人（原文未提及时留空）" value={item.owner} onChange={e => {
                    setReview({ ...active, items:active.items.map((v,j) => i === j ? { ...v, owner:e.target.value } : v) });
                  }} />
                  <Input aria-label={'第' + (i + 1) + '条期限'} placeholder="期限（原文未提及时留空）" value={item.deadline} onChange={e => {
                    setReview({ ...active, items:active.items.map((v,j) => i === j ? { ...v, deadline:e.target.value } : v) });
                  }} />
                </div>
                <select aria-label={'第' + (i + 1) + '条类型'} value={item.kind} onChange={e => {
                  const kind = e.target.value === '待办' ? '待办' : '需求';
                  setReview({ ...active, items:active.items.map((v,j) => i === j ? { ...v, kind } : v) });
                }}><option>需求</option><option>待办</option></select>
                <label className="ml-3"><input type="checkbox" disabled={!hasGroundedCandidateEvidence(item, source) || (item.manual && !item.content?.trim())} checked={active.accepted.has(i)} onChange={e => {
                  const accepted = new Set(active.accepted);
                  if (e.target.checked) accepted.add(i);
                  else accepted.delete(i);
                  setReview({ ...active, accepted });
                }} /> {active.accepted.has(i) ? '已确认' : '确认入账（未选则排除）'}</label>
              </div>)}
            </section>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">导入文件（可选）</Label>
                <span className="text-[11px] text-muted-foreground">
                  Markdown / Word / 图片，也可以只手动输入
                </span>
              </div>
              <div className="relative rounded-lg border border-dashed border-border hover:border-primary/50 hover:bg-muted/40 transition-colors">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ATTACH_ACCEPT}
                  disabled={busy}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  onChange={(e) => void handleFiles(e.target.files)}
                />
                <div className="py-4 flex items-center justify-center gap-2 text-sm text-muted-foreground pointer-events-none">
                  <ArrowDownToLine className="size-4" />
                  {busy ? '解析中…' : '点击选择文件（.md / .docx / 图片）'}
                </div>
              </div>

              {files.length > 0 && (
                <div className="space-y-1.5">
                  {files.map((f, i) => {
                    const FIcon = fileIcon(f.kind);
                    return (
                      <div
                        key={`${f.name}-${i}`}
                        className="flex items-center gap-2 rounded-md border border-border/60 bg-card px-2.5 py-2"
                      >
                        {f.kind === 'image' && (resolveFileUrl(f.fileUrl) || f.dataUrl) ? (
                          <img
                            src={resolveFileUrl(f.fileUrl) || f.dataUrl}
                            alt={f.name}
                            className="size-8 rounded object-cover border border-border/50 shrink-0"
                          />
                        ) : (
                          <FIcon className="size-4 text-muted-foreground shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium truncate">{f.name}</p>
                          {f.kind === 'image' && <label className="block text-xs text-muted-foreground">图片识别正文
                            <textarea className="mt-1 block min-h-16 w-full rounded border bg-background p-2 text-foreground"
                              value={f.text ?? ''} onChange={e => {
                                const text = e.target.value;
                                setFiles(items => items.map((item, j) => j === i ? { ...item, text } : item));
                              }} />
                          </label>}
                          <p className="text-[11px] text-muted-foreground">
                            {AUX_FILE_LABEL[f.kind]}
                            {f.text
                              ? ` · 已提取 ${f.text.length} 字`
                              : f.kind === 'image'
                                ? ' · 已存档'
                                : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-destructive shrink-0"
                          onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                          aria-label={`移除 ${f.name}`}
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" className="gap-1.5" onClick={handleSave}>
                <Save className="size-4" />
                保存
              </Button>
              <Button size="sm" variant="ghost" onClick={resetForm}>
                取消
              </Button>
            </div>
          </div>
        )}

        {records.length === 0 && !editing && (
          <Empty className="border border-dashed border-border/60 py-9">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon />
              </EmptyMedia>
              <EmptyTitle>{emptyTitle}</EmptyTitle>
              <EmptyDescription>{emptyHint}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {records.map((r) => {
          const open = expandedId === r.id;
          const filled = fields.filter((f) => (r.values[f.key] ?? '').trim() !== '');
          const editable = canEdit ? canEdit(r) : true;
          const badge = rowBadge?.(r) ?? null;
          return (
            <div key={r.id} className="rounded-lg border border-border/60">
              <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                <button
                  type="button"
                  className="text-left flex-1 min-w-0"
                  onClick={() => setExpandedId(open ? null : r.id)}
                >
                  <p className="text-sm font-medium truncate">{recordTitle(r)}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap">
                    {badge && (
                      <Badge variant="outline" className="text-[10px] font-normal">
                        {badge}
                      </Badge>
                    )}
                    保存于 {new Date(r.createdAt).toLocaleString('zh-CN', { hour12: false })}
                    {r.files.length > 0 ? ` · ${r.files.length} 个附件` : ''}
                  </p>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  {rowActions?.(r)}
                  {editable && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="编辑记录"
                      onClick={() => {
                        setReview(undefined);
                        setEditingId(r.id);
                        setOriginalRecord(r);
                        setValues({ ...r.values });
                        setFiles([...(r.files ?? [])]);
                        setEditing(true);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() => setExpandedId(open ? null : r.id)}
                  >
                    {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                  </Button>
                  {editable && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        if (window.confirm('删除这条记录？')) onDelete(r.id);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {open && (
                <div className="border-t border-border/60 px-3 py-3 space-y-3">
                  {filled.map((f) => (
                    <div key={f.key}>
                      <p className="text-[11px] text-muted-foreground mb-0.5">{f.label}</p>
                      <p className="text-sm whitespace-pre-wrap text-foreground/90 leading-relaxed">
                        {r.values[f.key]}
                      </p>
                    </div>
                  ))}
                  {r.confirmedItems?.map((item,i) => <div key={i} className="rounded border p-2 text-xs">
                    已确认{item.kind} · {item.owner || '负责人待确认'} · {item.deadline || '期限待确认'}
                    <p>原文依据：{item.evidence}</p>
                  </div>)}
                  {r.actions && r.actions.length > 0 && (
                    <div className="rounded-md border border-border/50 bg-muted/20 px-2.5 py-2">
                      <p className="text-[11px] text-muted-foreground mb-1">
                        要改报告的几处（进度在 01「调研沟通记录」里勾选）
                      </p>
                      <div className="space-y-1">
                        {r.actions.map((a) => (
                          <p key={a.id} className="text-sm flex items-start gap-1.5">
                            <span className="text-muted-foreground shrink-0">{a.done ? '✔' : '○'}</span>
                            <span className={a.done ? 'text-muted-foreground line-through' : ''}>{a.text}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                  {r.files.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-muted-foreground">附件</p>
                      {r.files.map((f, i) => {
                        const FIcon = fileIcon(f.kind);
                        return (
                          <div
                            key={`${f.name}-${i}`}
                            className="rounded-md border border-border/50 bg-muted/20 p-2.5"
                          >
                            <div className="flex items-center gap-2">
                              {f.kind === 'image' && (resolveFileUrl(f.fileUrl) || f.dataUrl) ? (
                                <img
                                  src={resolveFileUrl(f.fileUrl) || f.dataUrl}
                                  alt={f.name}
                                  className="size-10 rounded object-cover border border-border/50 shrink-0"
                                />
                              ) : (
                                <FIcon className="size-4 text-muted-foreground shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">{f.name}</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {AUX_FILE_LABEL[f.kind]}
                                  {f.text
                                    ? ` · ${f.text.length} 字`
                                    : f.kind === 'image'
                                      ? ' · 图片已存档'
                                      : ''}
                                </p>
                              </div>
                              <Badge variant="outline" className="text-[10px] font-normal shrink-0">
                                已导入
                              </Badge>
                            </div>
                            {f.text && (
                              <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed mt-2 max-h-52 overflow-y-auto">
                                {f.text}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
