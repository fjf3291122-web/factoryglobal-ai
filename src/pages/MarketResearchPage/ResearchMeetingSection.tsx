import { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Link2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ATTACH_ACCEPT, AUX_FILE_LABEL, fileToAuxFile } from '@/lib/attachFiles';
import { resolveFileUrl } from '@/lib/fileStorage';
import { cn } from '@/lib/utils';
import {
  buildMeetingsForPrompt,
  createMeetingRecord,
  deleteMeeting,
  linkMeeting,
  listMeetings,
  listResearchMeetings,
  MEETING_TITLE_PRESETS,
  toggleMeetingAction,
  upsertMeeting,
} from '@/lib/meetings';
import type { IAuxFile, IAuxRecord, IMeetingAction, IProject } from '@/lib/types';

interface IProps {
  project: IProject;
  onChange: (next: IProject) => void;
}

function today(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const emptyForm = () => ({
  title: '',
  date: today(),
  attendees: '',
  minutes: '',
  ownerVoice: '',
});

/** 01 第 4 环节：调研沟通记录（本次调研相关的多次会议） */
export default function ResearchMeetingSection({ project, onChange }: IProps) {
  const records = listResearchMeetings(project);
  const ledgerCandidates = listMeetings(project).filter((m) => m.linkedModule !== 'marketResearch');
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [actions, setActions] = useState<IMeetingAction[]>([]);
  const [actionInput, setActionInput] = useState('');
  const [files, setFiles] = useState<IAuxFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [showCandidates, setShowCandidates] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setForm(emptyForm());
    setActions([]);
    setActionInput('');
    setFiles([]);
    setEditing(false);
    setEditingId(null);
  };

  const startCreate = () => {
    resetForm();
    setEditing(true);
  };

  const startEdit = (r: IAuxRecord) => {
    setForm({
      title: r.values.title ?? '',
      date: r.values.date ?? '',
      attendees: r.values.attendees ?? '',
      minutes: r.values.minutes ?? '',
      ownerVoice: r.values.ownerVoice ?? '',
    });
    setActions(r.actions ?? []);
    setFiles(r.files ?? []);
    setEditingId(r.id);
    setEditing(true);
    setExpandedId(null);
  };

  const addAction = () => {
    const text = actionInput.trim();
    if (!text) return;
    setActions((prev) => [
      ...prev,
      { id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text, done: false },
    ]);
    setActionInput('');
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    try {
      for (const f of Array.from(list)) {
        const { file, error } = await fileToAuxFile(f, { projectId: project.id });
        if (error) toast.error(error);
        if (!file) continue;
        setFiles((prev) => [...prev, file]);
        if (file.text?.trim()) {
          const text = file.text;
          setForm((v) => ({
            ...v,
            minutes: v.minutes.trim() ? `${v.minutes}\n\n${text}` : text,
          }));
        } else {
          toast.info(`${file.name} 未能提取文字（图片仅存档），请手动补充纪要`);
        }
      }
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = () => {
    if (!form.title.trim() && !form.minutes.trim() && files.length === 0 && actions.length === 0) {
      toast.error('至少填会议主题或纪要');
      return;
    }
    const prev = editingId ? listMeetings(project).find((m) => m.id === editingId) : undefined;
    const record = createMeetingRecord(
      form,
      prev?.origin ?? 'marketResearch',
      true,
      actions.filter((a) => a.text.trim()).map((a) => ({ ...a, text: a.text.trim() })),
    );
    onChange(
      upsertMeeting(project, {
        ...record,
        id: editingId ?? record.id,
        createdAt: prev?.createdAt ?? record.createdAt,
        files,
      }),
    );
    toast.success(editingId ? '会议记录已更新' : '会议记录已保存');
    resetForm();
  };

  const promptText = buildMeetingsForPrompt(records);

  return (
    <Card>
      <CardHeader className="pb-3 space-y-2">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <CalendarDays className="size-4" />
            </div>
            <CardTitle className="text-base flex items-center gap-2 flex-wrap">
              调研沟通记录
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {records.length} 次会
              </span>
            </CardTitle>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                if (ledgerCandidates.length === 0) {
                  toast.info('「需求与会议台账」里还没有未关联的会，先去那边记一场，回来再点这里');
                  return;
                }
                setShowCandidates((v) => !v);
              }}
            >
              <Link2 className="size-4" />
              从台账引入{ledgerCandidates.length > 0 ? `（${ledgerCandidates.length}）` : ''}
            </Button>
            <Button
              size="sm"
              variant={editing ? 'ghost' : 'default'}
              className="gap-1.5"
              onClick={() => (editing ? resetForm() : startCreate())}
            >
              {editing ? <X className="size-4" /> : <Plus className="size-4" />}
              {editing ? '取消' : '新建会议'}
            </Button>
          </div>
        </div>
        <CardDescription className="max-w-none">
          这次调研开的会：第一次见面、汇报初稿、定稿确认……每次会的纪要与「要改报告的哪几处」都会带进下一步「复盘修订」。
          老板日常提的需求请记在「需求与会议台账」，那边的会也可以用右上角「从台账引入」关联过来。
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-0 space-y-4">
        {showCandidates && ledgerCandidates.length > 0 && (
          <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 space-y-2">
            <p className="text-xs text-muted-foreground">
              这些会记在「需求与会议台账」里。关联后这里也能看到同一条，不用重复录入（编辑仍在台账那边）。
            </p>
            {ledgerCandidates.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-md bg-card border border-border/50 px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm truncate">{m.values.title || m.values.agenda || '未命名会议'}</p>
                  <p className="text-[11px] text-muted-foreground">{m.values.date || '未填日期'}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 shrink-0"
                  onClick={() => {
                    onChange(linkMeeting(project, m.id, true));
                    toast.success('已关联到本次调研');
                  }}
                >
                  <Link2 className="size-3.5" />
                  关联
                </Button>
              </div>
            ))}
          </div>
        )}

        {editing && (
          <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <Label className="text-xs">会议主题</Label>
                {MEETING_TITLE_PRESETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={cn(
                      'text-[11px] px-2 py-0.5 rounded-full border transition-colors',
                      form.title === t
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-primary/50',
                    )}
                    onClick={() => setForm((v) => ({ ...v, title: t }))}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <Input
                value={form.title}
                placeholder="第一次见面 / 汇报初稿 / 定稿确认…"
                className="h-9 text-sm"
                onChange={(e) => setForm((v) => ({ ...v, title: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">日期</Label>
                <Input
                  type="date"
                  value={form.date}
                  className="h-9 text-sm"
                  onChange={(e) => setForm((v) => ({ ...v, date: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">参会人</Label>
                <Input
                  value={form.attendees}
                  placeholder="老板 / 我 / 运营…"
                  className="h-9 text-sm"
                  onChange={(e) => setForm((v) => ({ ...v, attendees: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">纪要正文</Label>
              <Textarea
                value={form.minutes}
                placeholder="会上聊了什么、定了什么、谁说了什么"
                rows={5}
                className="resize-y text-sm"
                onChange={(e) => setForm((v) => ({ ...v, minutes: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">老板原话与关键诉求</Label>
              <Textarea
                value={form.ownerVoice}
                placeholder="能直接引用的话最好，例如「我不做低价，要做认证和交期」"
                rows={2}
                className="resize-y text-sm"
                onChange={(e) => setForm((v) => ({ ...v, ownerVoice: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs">这次要改报告的哪几处（带动进度）</Label>
              {actions.length > 0 && (
                <div className="space-y-1">
                  {actions.map((a, i) => (
                    <div
                      key={a.id}
                      className="flex items-center gap-2 rounded-md border border-border/50 bg-card px-2.5 py-1.5"
                    >
                      <Check className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm flex-1 min-w-0 break-words">{a.text}</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() => setActions((prev) => prev.filter((_, idx) => idx !== i))}
                        aria-label="移除这条修改点"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  value={actionInput}
                  placeholder="例如：补充认证与交期章节、把目标市场改成北美"
                  className="h-9 text-sm"
                  onChange={(e) => setActionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addAction();
                    }
                  }}
                />
                <Button size="sm" variant="outline" className="gap-1 shrink-0" onClick={addAction}>
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">导入会议记录文件（可选）</Label>
                <span className="text-[11px] text-muted-foreground">导入后自动填进纪要正文</span>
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
                <div className="py-3 flex items-center justify-center gap-2 text-sm text-muted-foreground pointer-events-none">
                  <ArrowDownToLine className="size-4" />
                  {busy ? '解析中…' : '点击选择文件（.md / .docx / txt / 图片）'}
                </div>
              </div>
              {files.length > 0 && (
                <div className="space-y-1.5">
                  {files.map((f, i) => (
                    <div
                      key={`${f.name}-${i}`}
                      className="flex items-center gap-2 rounded-md border border-border/60 bg-card px-2.5 py-1.5"
                    >
                      {f.kind === 'image' && (resolveFileUrl(f.fileUrl) || f.dataUrl) ? (
                        <img
                          src={resolveFileUrl(f.fileUrl) || f.dataUrl}
                          alt={f.name}
                          className="size-7 rounded object-cover border border-border/50 shrink-0"
                        />
                      ) : (
                        <FileText className="size-3.5 text-muted-foreground shrink-0" />
                      )}
                      <p className="text-xs truncate flex-1 min-w-0">{f.name}</p>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {f.text ? `已提取 ${f.text.length} 字` : AUX_FILE_LABEL[f.kind]}
                      </span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                        aria-label={`移除 ${f.name}`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" className="gap-1.5" onClick={handleSave}>
                <Save className="size-4" />
                {editingId ? '保存修改' : '保存会议'}
              </Button>
              <Button size="sm" variant="ghost" onClick={resetForm}>
                取消
              </Button>
            </div>
          </div>
        )}

        {records.length === 0 && !editing && (
          <div className="rounded-lg border border-dashed border-border/60 py-8 text-center text-sm text-muted-foreground">
            还没有调研会议记录 · 点右上「新建会议」记第一次见面
          </div>
        )}

        {records.map((r) => {
          const open = expandedId === r.id;
          const fromLedger = r.origin !== 'marketResearch';
          const acts = r.actions ?? [];
          const doneCount = acts.filter((a) => a.done).length;
          return (
            <div key={r.id} className="rounded-lg border border-border/60">
              <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                <button
                  type="button"
                  className="text-left flex-1 min-w-0"
                  onClick={() => setExpandedId(open ? null : r.id)}
                >
                  <p className="text-sm font-medium truncate">
                    {r.values.title?.trim() || '未命名会议'}
                    {r.values.date ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">{r.values.date}</span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap">
                    {fromLedger ? (
                      <Badge variant="outline" className="text-[10px] font-normal">
                        来自需求与会议台账
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px] font-normal">
                        在本次调研录入
                      </Badge>
                    )}
                    {r.values.attendees ? <span>参会人 {r.values.attendees}</span> : null}
                    {acts.length > 0 ? (
                      <span>
                        待改点 {doneCount}/{acts.length}
                      </span>
                    ) : null}
                    {r.files.length > 0 ? <span>{r.files.length} 个附件</span> : null}
                  </p>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  {!fromLedger && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      onClick={() => startEdit(r)}
                      aria-label="编辑"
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
                  {!fromLedger && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        if (window.confirm('删除这条会议记录？')) onChange(deleteMeeting(project, r.id));
                      }}
                      aria-label="删除"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {open && (
                <div className="border-t border-border/60 px-3 py-3 space-y-3">
                  {r.values.ownerVoice?.trim() && (
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">老板原话与关键诉求</p>
                      <p className="text-sm whitespace-pre-wrap leading-relaxed text-foreground/90">
                        {r.values.ownerVoice}
                      </p>
                    </div>
                  )}
                  {r.values.minutes?.trim() && (
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">纪要正文</p>
                      <p className="text-sm whitespace-pre-wrap leading-relaxed text-foreground/90">
                        {r.values.minutes}
                      </p>
                    </div>
                  )}
                  {acts.length > 0 && (
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-1">
                        要改报告的几处 · 已完成 {doneCount}/{acts.length}
                        {!fromLedger && <span className="ml-1">（点一下勾选进度）</span>}
                      </p>
                      <div className="space-y-1">
                        {acts.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            disabled={fromLedger}
                            onClick={() => onChange(toggleMeetingAction(project, r.id, a.id))}
                            className={cn(
                              'w-full flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-left text-sm transition-colors',
                              a.done
                                ? 'border-success/40 bg-success/5 text-muted-foreground'
                                : 'border-border/60 bg-card',
                              fromLedger ? 'cursor-default' : 'hover:border-primary/50',
                            )}
                          >
                            <span
                              className={cn(
                                'mt-0.5 size-3.5 rounded border shrink-0 flex items-center justify-center',
                                a.done ? 'border-success bg-success text-white' : 'border-border',
                              )}
                            >
                              {a.done && <Check className="size-3" />}
                            </span>
                            <span className={cn('min-w-0 break-words', a.done && 'line-through')}>
                              {a.text}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {fromLedger && (
                    <p className="text-[11px] text-muted-foreground">
                      这条会记在「需求与会议台账」里，要修改请到台账页面；这里只读显示。
                    </p>
                  )}
                  {r.files.length > 0 && (
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-1">附件</p>
                      <div className="space-y-1.5">
                        {r.files.map((f, i) => (
                          <div
                            key={`${f.name}-${i}`}
                            className="flex items-center gap-2 rounded-md border border-border/50 bg-muted/20 px-2.5 py-1.5"
                          >
                            {f.kind === 'image' && (resolveFileUrl(f.fileUrl) || f.dataUrl) ? (
                              <img
                                src={resolveFileUrl(f.fileUrl) || f.dataUrl}
                                alt={f.name}
                                className="size-7 rounded object-cover border border-border/50 shrink-0"
                              />
                            ) : (
                              <FileText className="size-3.5 text-muted-foreground shrink-0" />
                            )}
                            <p className="text-xs truncate flex-1 min-w-0">{f.name}</p>
                            <span className="text-[11px] text-muted-foreground shrink-0">
                              {f.text ? `${f.text.length} 字` : AUX_FILE_LABEL[f.kind]}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {promptText && (
          <p className="text-[11px] text-muted-foreground">
            这些内容会作为「调研沟通记录」带入下一步复盘修订，草稿共 {promptText.length} 字。
          </p>
        )}
      </CardContent>
    </Card>
  );
}
