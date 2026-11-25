import { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Copy,
  ExternalLink,
  Check,
  ChevronDown,
  ChevronUp,
  AtSign,
  ClipboardList,
  Settings2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ACCOUNT_PLATFORMS,
  ACCOUNT_STATUS,
  deleteAccountCard,
  listAccountCards,
  listChecklist,
  saveChecklist,
  upsertAccountCard,
  type AccountStatus,
  type IAccountCard,
  type IChecklistItem,
  type IMaintenanceLog,
} from '@/lib/accounts';
import { uploadLocalFile } from '@/lib/fileStorage';

/** 本机今天，给「维护记录」的日期默认值 */
function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const STATUS_CLASS: Record<AccountStatus, string> = {
  已开通: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600',
  未开通: 'border-border bg-muted/40 text-muted-foreground',
  受限: 'border-amber-500/40 bg-amber-500/10 text-amber-600',
  停用: 'border-rose-500/40 bg-rose-500/10 text-rose-600',
};

type Draft = {
  platform: string;
  handle: string;
  url: string;
  avatarUrl: string;
  bio: string;
  owner: string;
  openedAt: string;
  status: AccountStatus;
};

const emptyDraft = (): Draft => ({
  platform: '',
  handle: '',
  url: '',
  avatarUrl: '',
  bio: '',
  owner: '',
  openedAt: '',
  status: '未开通',
});

/** 03 账号搭建与维护 · 账号资料 tab */
export default function ProfileTab({ projectId }: { projectId: string }) {
  const [cards, setCards] = useState<IAccountCard[]>(() => listAccountCards(projectId));
  const [checklist, setChecklist] = useState<IChecklistItem[]>(() => listChecklist(projectId));
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [manageOpen, setManageOpen] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [draftItems, setDraftItems] = useState<IChecklistItem[]>([]);
  /** 每张卡一条待记的维护记录草稿（日期 + 一句话） */
  const [maintDraft, setMaintDraft] = useState<Record<string, { date: string; text: string }>>({});

  const maintOf = (id: string) => maintDraft[id] || { date: todayLocal(), text: '' };
  const setMaint = (id: string, patch: Partial<{ date: string; text: string }>) =>
    setMaintDraft((prev) => ({ ...prev, [id]: { ...maintOf(id), ...patch } }));

  const refresh = () => {
    setCards(listAccountCards(projectId));
    setChecklist(listChecklist(projectId));
  };

  const opened = cards.filter((c) => c.status === '已开通').length;
  const openChecklist = cards.reduce(
    (n, c) => n + Math.max(0, checklist.length - c.checklist.filter((k) => checklist.some((i) => i.key === k)).length),
    0,
  );

  const openManage = () => {
    setDraftItems(listChecklist(projectId).map((i) => ({ ...i })));
    setManageOpen(true);
  };

  const addDraftItem = () => {
    setDraftItems((items) => [
      ...items,
      { key: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, label: '', hint: '' },
    ]);
  };

  const saveManaged = () => {
    const finalItems = draftItems
      .filter((i) => i.label.trim())
      .map((i) => ({ ...i, label: i.label.trim(), hint: i.hint.trim() }));
    if (finalItems.length === 0) {
      toast.error('清单至少要留一项');
      return;
    }
    saveChecklist(projectId, finalItems);
    const keepKeys = finalItems.map((i) => i.key);
    cards.forEach((c) => {
      const next = c.checklist.filter((k) => keepKeys.includes(k));
      if (next.length !== c.checklist.length) upsertAccountCard({ ...c, checklist: next });
    });
    setManageOpen(false);
    refresh();
    toast.success('清单已更新');
  };

  const openCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormOpen(true);
  };

  const openEdit = (card: IAccountCard) => {
    setEditingId(card.id);
    setDraft({
      platform: card.platform,
      handle: card.handle,
      url: card.url,
      avatarUrl: card.avatarUrl,
      bio: card.bio,
      owner: card.owner,
      openedAt: card.openedAt,
      status: card.status,
    });
    setFormOpen(true);
  };

  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    setAvatarUploading(true);
    try {
      const stored = await uploadLocalFile(file, { projectId, kind: 'account-avatar' });
      setDraft((prev) => ({ ...prev, avatarUrl: stored.url }));
      toast.success('头像已保存到本机文件库');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '头像上传失败');
    } finally {
      setAvatarUploading(false);
    }
  };

  const save = () => {
    if (!draft.platform.trim()) {
      toast.error('先填平台');
      return;
    }
    if (!draft.handle.trim()) {
      toast.error('先填账号名');
      return;
    }
    const old = editingId ? cards.find((c) => c.id === editingId) : undefined;
    upsertAccountCard({
      id: editingId || undefined,
      projectId,
      platform: draft.platform.trim(),
      handle: draft.handle.trim(),
      url: draft.url.trim(),
      avatarUrl: draft.avatarUrl.trim(),
      bio: draft.bio.trim(),
      owner: draft.owner.trim(),
      openedAt: draft.openedAt,
      status: draft.status,
      checklist: old?.checklist || [],
      maintenanceLogs: old?.maintenanceLogs || [],
      maintenance: old?.maintenance || '',
    });
    setFormOpen(false);
    refresh();
    toast.success(editingId ? '已更新资料卡' : '已新建资料卡');
  };

  const remove = (card: IAccountCard) => {
    if (!window.confirm(`删除「${card.platform} · ${card.handle}」这张资料卡？`)) return;
    deleteAccountCard(card.id);
    refresh();
    toast.success('已删除');
  };

  const toggleCheck = (card: IAccountCard, key: string) => {
    const next = card.checklist.includes(key)
      ? card.checklist.filter((k) => k !== key)
      : [...card.checklist, key];
    upsertAccountCard({ ...card, checklist: next });
    refresh();
  };

  const addMaint = (card: IAccountCard) => {
    const d = maintOf(card.id);
    const text = d.text.trim();
    if (!text) {
      toast.error('写一句再记');
      return;
    }
    const log: IMaintenanceLog = {
      id: `mnt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      date: d.date || todayLocal(),
      text,
    };
    upsertAccountCard({ ...card, maintenanceLogs: [log, ...card.maintenanceLogs] });
    setMaint(card.id, { text: '' });
    refresh();
    toast.success('已记一条');
  };

  const removeMaint = (card: IAccountCard, logId: string) => {
    upsertAccountCard({ ...card, maintenanceLogs: card.maintenanceLogs.filter((l) => l.id !== logId) });
    refresh();
  };

  const copy = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success('已复制'))
      .catch(() => toast.error('复制失败，手动选中吧'));
  };

  const toggleExpand = (id: string) =>
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div className="space-y-5">
      {/* 统计 + 新建 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          { label: '账号卡', value: `${cards.length}`, unit: '张' },
          { label: '已开通', value: `${opened}`, unit: '个' },
          { label: '待补清单项', value: `${openChecklist}`, unit: '项' },
        ].map((c) => (
          <Card key={c.label}>
            <CardContent className="p-3.5">
              <p className="text-lg font-bold tabular-nums leading-tight">
                {c.value}
                <span className="text-xs font-normal text-muted-foreground ml-1">{c.unit}</span>
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{c.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-muted-foreground">
          一个平台一张卡：资料填一次，主页搭建清单逐项勾，维护记录留痕，交接时不用口头传。
        </p>
        <Button size="sm" className="gap-1.5" onClick={openCreate}>
          <Plus className="size-3.5" />
          新建账号卡
        </Button>
      </div>

      {cards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 py-12 flex flex-col items-center gap-2 text-center">
          <AtSign className="size-7 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">还没有账号卡，先建第一张</p>
          <Button size="sm" variant="outline" className="mt-1 gap-1.5" onClick={openCreate}>
            <Plus className="size-3.5" />
            新建账号卡
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {cards.map((card) => {
            const done = card.checklist.filter((k) => checklist.some((i) => i.key === k)).length;
            const isOpen = expanded.includes(card.id);
            return (
              <Card key={card.id} className="h-full">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-foreground truncate max-w-[180px]">
                          {card.platform}
                        </span>
                        <Badge variant="outline" className={`text-[11px] ${STATUS_CLASS[card.status]}`}>
                          {card.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{card.handle}</p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-muted-foreground"
                        title="复制账号名"
                        onClick={() => copy(card.handle)}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      {card.url && (
                        <Button size="sm" variant="ghost" className="h-7 px-1.5 text-muted-foreground" title="打开主页" asChild>
                          <a href={card.url} target="_blank" rel="noreferrer">
                            <ExternalLink className="size-3.5" />
                          </a>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-muted-foreground"
                        title="编辑"
                        onClick={() => openEdit(card)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-muted-foreground hover:text-destructive"
                        title="删除"
                        onClick={() => remove(card)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {card.bio && (
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{card.bio}</p>
                  )}

                  <div className="flex items-center gap-3 flex-wrap text-[11px] text-muted-foreground">
                    {card.owner && <span>负责人：{card.owner}</span>}
                    {card.openedAt && <span>开通：{card.openedAt}</span>}
                    {card.url && (
                      <a
                        href={card.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline truncate max-w-[220px]"
                      >
                        {card.url}
                      </a>
                    )}
                  </div>

                  {/* 搭建清单 */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-primary transition-colors"
                          onClick={() => toggleExpand(card.id)}
                        >
                          <ClipboardList className="size-3.5" />
                          搭建清单 {done}/{checklist.length}
                          {isOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                        </button>
                        <button
                          type="button"
                          className="text-[11px] text-muted-foreground hover:text-primary transition-colors"
                          onClick={openManage}
                          title="改这套清单（项目内共用）"
                        >
                          <Settings2 className="size-3.5" />
                        </button>
                      </div>
                      <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${(done / Math.max(1, checklist.length)) * 100}%` }}
                        />
                      </div>
                    </div>

                    {isOpen && (
                      <div className="mt-2.5 space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                        {checklist.map((item) => {
                          const checked = card.checklist.includes(item.key);
                          return (
                            <label key={item.key} className="flex items-start gap-2 cursor-pointer">
                              <button
                                type="button"
                                onClick={() => toggleCheck(card, item.key)}
                                className={`mt-0.5 size-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                  checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background'
                                }`}
                                aria-pressed={checked}
                              >
                                {checked && <Check className="size-2.5" />}
                              </button>
                              <span className="min-w-0">
                                <span className={`block text-xs ${checked ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                                  {item.label}
                                </span>
                                <span className="block text-[11px] text-muted-foreground/80">{item.hint}</span>
                              </span>
                            </label>
                          );
                        })}

                        <div className="pt-1 border-t border-border/50 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] text-muted-foreground">维护记录（日期 + 这次做了什么）</p>
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {card.maintenanceLogs.length} 条
                            </span>
                          </div>

                          <div className="flex items-end gap-1.5">
                            <Input
                              type="date"
                              value={maintOf(card.id).date}
                              className="h-8 w-[128px] shrink-0 text-[11px]"
                              onChange={(e) => setMaint(card.id, { date: e.target.value })}
                            />
                            <Input
                              value={maintOf(card.id).text}
                              placeholder="例：封面换成双语版，主标题上移"
                              className="h-8 text-xs"
                              onChange={(e) => setMaint(card.id, { text: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addMaint(card);
                                }
                              }}
                            />
                            <Button size="sm" className="h-8 px-2 gap-1 shrink-0" onClick={() => addMaint(card)}>
                              <Plus className="size-3" />
                              记一条
                            </Button>
                          </div>

                          {card.maintenanceLogs.length === 0 ? (
                            <p className="text-[11px] text-muted-foreground">
                              还没记录。换封面、改简介、发内容，顺手记一条，交接时不用口头讲。
                            </p>
                          ) : (
                            <div className="space-y-1.5 max-h-[156px] overflow-y-auto pr-0.5">
                              {card.maintenanceLogs.map((l) => (
                                <div key={l.id} className="flex items-start gap-2 text-xs">
                                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                                    {l.date || '—'}
                                  </span>
                                  <span className="flex-1 text-foreground break-words">{l.text}</span>
                                  <button
                                    type="button"
                                    title="删掉这条"
                                    className="shrink-0 text-muted-foreground hover:text-destructive transition-colors"
                                    onClick={() => removeMaint(card, l.id)}
                                  >
                                    <Trash2 className="size-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* 管理清单 */}
      {manageOpen && (
        <Dialog open onOpenChange={(open) => !open && setManageOpen(false)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>管理搭建清单</DialogTitle>
              <DialogDescription>
                这套清单只属于当前项目，所有账号卡共用。可以改名、加项、删项；删掉的项会从各卡的勾选里一并移除，已勾的其他项不受影响。
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-1">
              {draftItems.map((item, idx) => (
                <div key={item.key} className="flex items-start gap-2 rounded-lg border border-border/60 p-2.5">
                  <span className="text-[11px] text-muted-foreground w-5 shrink-0 mt-2 text-right tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <Input
                      value={item.label}
                      placeholder="清单名，例：WhatsApp 商业号已开通"
                      className="h-8 text-sm"
                      onChange={(e) =>
                        setDraftItems((items) =>
                          items.map((x) => (x.key === item.key ? { ...x, label: e.target.value } : x)),
                        )
                      }
                    />
                    <Input
                      value={item.hint}
                      placeholder="提示（可选）：一句话说清怎么算达标"
                      className="h-8 text-xs text-muted-foreground"
                      onChange={(e) =>
                        setDraftItems((items) =>
                          items.map((x) => (x.key === item.key ? { ...x, hint: e.target.value } : x)),
                        )
                      }
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-1.5 text-muted-foreground hover:text-destructive shrink-0"
                    title="删除这一项"
                    onClick={() => setDraftItems((items) => items.filter((x) => x.key !== item.key))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}

              <Button size="sm" variant="outline" className="gap-1.5 w-full" onClick={addDraftItem}>
                <Plus className="size-3.5" />
                新增一项
              </Button>
              <p className="text-[11px] text-muted-foreground">
                名字留空的项，保存时会被丢掉；想暂时不用某条，直接删也行，以后再加回来。
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setManageOpen(false)}>
                取消
              </Button>
              <Button onClick={saveManaged}>保存清单</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* 新建 / 编辑 */}
      {formOpen && (
        <Dialog open onOpenChange={(open) => !open && setFormOpen(false)}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{editingId ? '编辑账号卡' : '新建账号卡'}</DialogTitle>
              <DialogDescription>
                一个平台一张卡。头像可以上传到本机文件库，也可以登记外部链接，简介按目标市场的语言写，方便直接复制到主页。
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">平台 *</Label>
                  <Input
                    value={draft.platform}
                    list="account-platform-options"
                    placeholder="LinkedIn / TikTok / 独立站…"
                    onChange={(e) => setDraft((d) => ({ ...d, platform: e.target.value }))}
                  />
                  <datalist id="account-platform-options">
                    {ACCOUNT_PLATFORMS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">账号名 / handle *</Label>
                  <Input
                    value={draft.handle}
                    placeholder="@coffee.factory 或 主页显示名"
                    onChange={(e) => setDraft((d) => ({ ...d, handle: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">主页链接</Label>
                  <Input
                    value={draft.url}
                    placeholder="https://…"
                    onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">头像（可选）</Label>
                  <Input
                    value={draft.avatarUrl}
                    placeholder="上传后自动填入，也可以粘贴链接"
                    onChange={(e) => setDraft((d) => ({ ...d, avatarUrl: e.target.value }))}
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs hover:bg-muted/50">
                    <Upload className="size-3.5" />
                    {avatarUploading ? '保存中…' : '选择头像文件'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={avatarUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void uploadAvatar(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">简介</Label>
                <Textarea
                  value={draft.bio}
                  placeholder="含产品关键词 + 联系方式 + 一句信任背书"
                  className="min-h-[72px] text-sm"
                  onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">负责人</Label>
                  <Input
                    value={draft.owner}
                    placeholder="谁在管"
                    onChange={(e) => setDraft((d) => ({ ...d, owner: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">开通日期</Label>
                  <Input
                    type="date"
                    value={draft.openedAt}
                    onChange={(e) => setDraft((d) => ({ ...d, openedAt: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">开通状态</Label>
                  <select
                    value={draft.status}
                    onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value as AccountStatus }))}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {ACCOUNT_STATUS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={() => setFormOpen(false)}>
                  取消
                </Button>
                <Button onClick={save}>{editingId ? '保存修改' : '创建'}</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
