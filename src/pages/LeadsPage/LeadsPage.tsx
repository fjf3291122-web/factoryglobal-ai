import InquiryPanel from './InquiryPanel';
import { useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  Globe2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
  AlertTriangle,
  Info,
  Download,
  Mail,
  Phone,
  Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getProjectById, updateProject } from '@/lib/projects';
import { downloadTextFile } from '@/lib/export';
import {
  CURRENCIES,
  LEAD_SORT_LABEL,
  LEAD_STAGES,
  LEAD_STAGE_LABEL,
  addLead,
  channelList,
  deleteLead,
  filterLeads,
  findSimilarLeads,
  followUpState,
  formatAmount,
  leadAmountSummary,
  leadCounts,
  leadsToCsv,
  listLeads,
  sortLeads,
  stageCounts,
  updateLead,
  type LeadInput,
  type LeadSort,
} from '@/lib/leads';
import type { ILead, IProject, LeadStage } from '@/lib/types';

const STAGE_BADGE: Record<LeadStage, string> = {
  new: 'bg-sky-50 text-sky-700 border-sky-200',
  contacted: 'bg-teal-50 text-teal-700 border-teal-200',
  quoted: 'bg-amber-50 text-amber-700 border-amber-200',
  sampling: 'bg-violet-50 text-violet-700 border-violet-200',
  negotiating: 'bg-orange-50 text-orange-700 border-orange-200',
  won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-muted text-muted-foreground border-border',
};

const EMPTY_FORM: LeadInput = {
  company: '',
  contact: '',
  email: '',
  phone: '',
  country: '',
  channel: '',
  product: '',
  demand: '',
  amount: undefined,
  currency: 'USD',
  stage: 'new',
  nextFollowUp: '',
  nextAction: '',
  owner: '',
  note: '',
};

const CHANNEL_SUGGESTIONS = ['阿里国际站', '环球资源', '广交会', '领英', 'TikTok 私信', 'Facebook', '老客户转介', '官网询盘'];

function dateOfTs(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function todayLocal(): string {
  return dateOfTs(Date.now());
}

/** 还差几天：正数为未来，负数为逾期 */
function daysUntil(day: string): number | null {
  if (!day) return null;
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86400000);
}

const STAGE_OPEN = (stage: LeadStage) => LEAD_STAGES.find((s) => s.key === stage)?.open ?? true;

function leadForm(lead: ILead): LeadInput {
  return {
    company: lead.company, contact: lead.contact ?? '', email: lead.email ?? '', phone: lead.phone ?? '',
    country: lead.country ?? '', channel: lead.channel ?? '', product: lead.product ?? '', demand: lead.demand ?? '',
    amount: lead.amount, currency: lead.currency ?? 'USD', stage: lead.stage, nextFollowUp: lead.nextFollowUp ?? '',
    nextAction: lead.nextAction ?? '', owner: lead.owner ?? '', note: lead.note ?? '',
  };
}

const formKeys = Object.keys(EMPTY_FORM) as (keyof LeadInput)[];

/** 06 扩展位·线索管理：询盘 → 跟进 → 成单 的项目内台账 */
export default function LeadsPage() {
  const { id } = useParams<{ id: string }>();
  return id ? <ProjectLeads key={id} id={id} /> : null;
}

function ProjectLeads({ id }: { id: string }) {
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<ILead | null>(null);
  const editingId = editingLead?.id;
  const [form, setForm] = useState<LeadInput>(EMPTY_FORM);
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | ''>('');
  const [channelFilter, setChannelFilter] = useState('');
  const [onlyDue, setOnlyDue] = useState(false);
  const [sortMode, setSortMode] = useState<LeadSort>('followup');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  /** 表单里有内容时点「记一条线索」要二次确认，别把草稿冲掉 */
  const [newConfirm, setNewConfirm] = useState(false);
  /** 保存前命中「重名 / 没定日期」时先提醒一次 */
  const [saveWarnings, setSaveWarnings] = useState<string[]>([]);
  const [confirmSave, setConfirmSave] = useState(false);

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
    const refresh = () => {
      const latest = getProjectById(id);
      if (latest) setProject(latest);
    };
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [id, navigate]);

  const apply = (next: IProject) => {
    updateProject(next);
    setProject(next);
  };

  const leads = project ? listLeads(project) : [];
  const counts = leadCounts(leads);
  const stages = stageCounts(leads);
  const channels = channelList(leads);
  const amounts = leadAmountSummary(leads);
  const filtered = useMemo(
    () => sortLeads(filterLeads(leads, { query, stage: stageFilter, channel: channelFilter, onlyDue }), sortMode),
    [leads, query, stageFilter, channelFilter, onlyDue, sortMode],
  );

  const original = editingLead ? leadForm(editingLead) : EMPTY_FORM;
  const formDirty = formOpen && formKeys.some(key => form[key] !== original[key]);

  const resetWarnings = () => {
    setSaveWarnings([]);
    setConfirmSave(false);
  };

  const openCreate = () => {
    setEditingLead(null);
    setForm({ ...EMPTY_FORM });
    setFormOpen(true);
    setNewConfirm(false);
    resetWarnings();
  };

  const requestCreate = () => {
    if (formDirty && !newConfirm) {
      setNewConfirm(true);
      return;
    }
    openCreate();
  };

  const openEdit = (lead: ILead) => {
    if (formDirty && !window.confirm('放弃尚未保存的修改，重新打开这条线索？')) return;
    setEditingLead(lead);
    setForm(leadForm(lead));
    setFormOpen(true);
    setNewConfirm(false);
    resetWarnings();
  };

  const save = () => {
    const latest = getProjectById(id);
    if (!latest) { toast.error('项目不存在'); return; }
    let input: LeadInput = { ...form, company: form.company.trim() };
    if (editingLead) {
      const saved = listLeads(latest).find(l => l.id === editingId);
      if (!saved) { toast.error('这条线索已删除，无法保存修改'); return; }
      const current = leadForm(saved);
      const changed = formKeys.filter(key => input[key] !== original[key]);
      if (changed.some(key => current[key] !== original[key] && current[key] !== input[key])) {
        setProject(latest);
        toast.error('同一字段已有更新，请核对最新卡片后再保存。');
        return;
      }
      input = { ...current, ...Object.fromEntries(changed.map(key => [key, input[key]])) };
    }
    if (!input.company) {
      toast.error('客户 / 公司名不能空');
      return;
    }
    if (input.amount != null && (!Number.isFinite(input.amount) || input.amount < 0)) {
      toast.error('预估金额须为零或正数');
      return;
    }
    setSaveWarnings([]);
    if (!confirmSave) {
      const warnings: string[] = [];
      const dups = findSimilarLeads(listLeads(latest), input.company, editingId);
      if (dups.length > 0) {
        warnings.push(
          `已经有一条同名线索「${dups[0].company}」（${LEAD_STAGE_LABEL[dups[0].stage]}），是同一家的话改那条就行`,
        );
      }
      if (STAGE_OPEN(input.stage) && !input.nextFollowUp) {
        warnings.push('这条还没定跟进日，不填容易跟丢');
      }
      if (warnings.length > 0) {
        setSaveWarnings(warnings);
        setConfirmSave(true);
        return;
      }
    }
    if (editingId) {
      apply(updateLead(latest, editingId, input));
      toast.success('线索已更新');
    } else {
      apply(addLead(latest, input));
      toast.success('线索已记下');
    }
    setFormOpen(false);
    setEditingLead(null);
    setForm(EMPTY_FORM);
    setNewConfirm(false);
    resetWarnings();
  };

  const quickStage = (lead: ILead, stage: LeadStage) => {
    const latest = getProjectById(id);
    if (!latest) return;
    const current = listLeads(latest).find(l => l.id === lead.id);
    if (!current) { setProject(latest); toast.error('这条线索已删除'); return; }
    if (current.stage === stage) { setProject(latest); return; }
    if (current.stage !== lead.stage) {
      setProject(latest);
      toast.error('其他页面已修改跟进阶段，请核对最新状态后再选择。');
      return;
    }
    apply(updateLead(latest, lead.id, { stage }));
    toast.success(`「${lead.company}」已改为${LEAD_STAGE_LABEL[stage]}`);
  };

  const remove = (lead: ILead) => {
    if (!project) return;
    if (!window.confirm(`删除「${lead.company}」这条线索？沟通记录会一起没掉，不能恢复。`)) return;
    const latest = getProjectById(id);
    if (!latest) return;
    apply(deleteLead(latest, lead.id));
    if (editingId === lead.id) { setEditingLead(null); setFormOpen(false); }
    if (expandedId === lead.id) setExpandedId(null);
    toast.success('已删除');
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label}已复制`);
    } catch {
      toast.error('复制失败，手动选中复制一下');
    }
  };

  const hasFilters = Boolean(query.trim() || stageFilter || channelFilter || onlyDue);
  const exportCsv = (selection: 'all' | 'filtered') => {
    const latest = getProjectById(id);
    if (!latest) return;
    const all = listLeads(latest);
    const rows = sortLeads(selection === 'filtered' ? filterLeads(all, { query, stage: stageFilter, channel: channelFilter, onlyDue }) : all, sortMode);
    if (rows.length === 0) {
      toast.error('当前范围内没有可导出的线索');
      return;
    }
    const filename = `${latest.name}-客户线索${selection === 'filtered' ? '-筛选结果' : ''}-${todayLocal()}.csv`;
    downloadTextFile(`\ufeff${leadsToCsv(rows)}`, filename, 'text/csv;charset=utf-8');
    toast.success(`已发起下载，共 ${rows.length} 条线索`);
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const dueText = (lead: ILead) => {
    const s = followUpState(lead);
    if (s === 'closed') return { text: '', cls: '' };
    if (s === 'none') return { text: '待定日期', cls: 'text-amber-700' };
    const d = daysUntil(lead.nextFollowUp);
    if (s === 'overdue') return { text: `逾期 ${Math.abs(d ?? 0)} 天（${lead.nextFollowUp}）`, cls: 'text-rose-600 font-medium' };
    if (s === 'today') return { text: `今天跟进（${lead.nextFollowUp}）`, cls: 'text-amber-600 font-medium' };
    if (s === 'soon') return { text: `还有 ${d} 天（${lead.nextFollowUp}）`, cls: 'text-amber-600' };
    return { text: `${lead.nextFollowUp}（还有 ${d} 天）`, cls: 'text-muted-foreground' };
  };

  const missingParts = (lead: ILead) => {
    const parts: string[] = [];
    if (!lead.contact?.trim() && !lead.email?.trim() && !lead.phone?.trim()) parts.push('联系人');
    if (!lead.product?.trim()) parts.push('产品');
    if (lead.amount == null) parts.push('金额');
    if (STAGE_OPEN(lead.stage) && !lead.nextFollowUp) parts.push('跟进日');
    return parts;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm">
        <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
          工作台概况
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <NavLink to={`/projects/${project.id}`} className="text-muted-foreground hover:text-foreground transition-colors">
          {project.name}
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <span className="text-foreground font-medium">客户线索</span>
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            客户线索管理
            <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
              06 扩展位
            </Badge>
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            询盘进来先记一条，走「新询盘 → 已联系 → 已报价 → 打样 / 谈判 → 成单」，谁跟、下一步做什么、哪天要跟，一眼看到。
          </p>
          <div className="flex items-center gap-4 mt-2.5 text-xs text-muted-foreground flex-wrap">
            <span>
              共 <span className="text-foreground font-medium tabular-nums">{counts.total}</span> 条
            </span>
            <span>
              跟进中 <span className="text-foreground font-medium tabular-nums">{counts.open}</span>
            </span>
            <span>
              已成单 <span className="text-emerald-700 font-medium tabular-nums">{counts.won}</span>
            </span>
            <span>
              搁置 <span className="text-foreground font-medium tabular-nums">{counts.lost}</span>
            </span>
            {counts.overdue > 0 && (
              <span className="text-rose-600 font-medium tabular-nums">逾期未跟进 {counts.overdue}</span>
            )}
            {counts.dueSoon > 0 && (
              <span className="text-amber-700 font-medium tabular-nums">三天内要跟进 {counts.dueSoon}</span>
            )}
            {counts.undated > 0 && (
              <span className="text-amber-700 tabular-nums">
                其中 {counts.undated} 条没定跟进日
              </span>
            )}
            {amounts.length > 0 && (
              <span className="text-foreground/80 tabular-nums">
                预计合计{' '}
                {amounts
                  .slice(0, 2)
                  .map((a) => formatAmount(a.total, a.currency))
                  .join(' · ')}
                {amounts.length > 2 && ` +${amounts.length - 2} 种币`}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {hasFilters && <Button variant="outline" size="sm" className="gap-1.5" disabled={!filtered.length}
            onClick={() => exportCsv('filtered')}>
            <Download className="size-4" />导出筛选结果（{filtered.length}）
          </Button>}
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => exportCsv('all')} title="导出本项目全部客户线索">
            <Download className="size-4" />
            {hasFilters ? '导出全部 CSV' : '导出 CSV'}
          </Button>
          <Button size="sm" className={newConfirm ? 'gap-1.5 bg-amber-600 hover:bg-amber-700' : 'gap-1.5'} onClick={requestCreate}>
            <Plus className="size-4" />
            {newConfirm ? '放弃草稿，新建一条' : '记一条线索'}
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${project.id}`)}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
        <p className="text-xs text-amber-800 leading-relaxed">
          这是<strong className="font-medium">跟进台账</strong>，不是 CRM：不自动抓平台询盘、不连邮箱和店铺后台，可粘贴询盘，核对后录入。数据存在本浏览器，换电脑 / 换浏览器看不到——
          <strong className="font-medium">重要客户点右上「导出 CSV」留一份</strong>；同一个客户要跟多个项目，就在各自项目里各记一条。
        </p>
      </div>

      {/* 表单 */}
      {formOpen && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">{editingId ? '编辑线索' : '记一条线索'}</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-muted-foreground"
                onClick={() => {
                  setFormOpen(false);
                  setEditingLead(null);
                  setNewConfirm(false);
                  resetWarnings();
                }}
              >
                <X className="size-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3" onChangeCapture={() => { resetWarnings(); setNewConfirm(false); }}>
            {!editingId && <InquiryPanel today={todayLocal()} apply={draft => {
              resetWarnings();
              setNewConfirm(false);
              setForm(prev => {
                const fill = Object.fromEntries(Object.entries(draft).filter(([key]) =>
                  key !== 'currency' && (prev[key as keyof LeadInput] == null || prev[key as keyof LeadInput] === '')));
                if (fill.amount != null) fill.currency = draft.currency;
                return { ...prev, ...fill };
              });
            }} />}
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">
                  客户 / 公司名 <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={form.company}
                  placeholder="例：Al-Rashid Trading LLC"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">国家 / 地区</Label>
                <Input
                  value={form.country}
                  placeholder="阿联酋 / 沙特"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">联系人</Label>
                <Input
                  value={form.contact}
                  placeholder="Ahmed（采购经理）"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">邮箱</Label>
                <Input
                  value={form.email}
                  placeholder="ahmed@xxx.com"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">电话 / WhatsApp</Label>
                <Input
                  value={form.phone}
                  placeholder="+971 50 123 4567"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">来源渠道</Label>
                <Input
                  value={form.channel}
                  list="lead-channel-suggest"
                  placeholder="阿里国际站 / 展会 / 私信"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))}
                />
                <datalist id="lead-channel-suggest">
                  {CHANNEL_SUGGESTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">负责人</Label>
                <Input
                  value={form.owner}
                  placeholder="谁在跟"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, owner: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">意向产品</Label>
                <Input
                  value={form.product}
                  placeholder="S6A 电动扫地车 2 台"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, product: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">需求量 / 规格</Label>
                <Input
                  value={form.demand}
                  placeholder="月 200 台 / 2 个 40HQ"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, demand: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">预估金额</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.amount ?? ''}
                  placeholder="6000"
                  className="h-9"
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    setForm((f) => ({ ...f, amount: v === '' ? undefined : Number(v) }));
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">币种</Label>
                <select
                  value={form.currency ?? 'USD'}
                  onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">阶段</Label>
                <select
                  value={form.stage}
                  onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value as LeadStage }))}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {LEAD_STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">下次跟进</Label>
                <Input
                  type="date"
                  value={form.nextFollowUp}
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, nextFollowUp: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-3">
                <Label className="text-xs">下一步做什么</Label>
                <Input
                  value={form.nextAction}
                  placeholder="例：发 FOB 报价 + 车间视频"
                  className="h-9"
                  onChange={(e) => setForm((f) => ({ ...f, nextAction: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">沟通记录 / 备注</Label>
              <Textarea
                value={form.note}
                rows={3}
                placeholder="报价多少、卡在哪、对方砍价点、样品单号……写清楚下次不用翻聊天记录"
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
            </div>
            {saveWarnings.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2">
                <p className="text-[11px] font-medium text-amber-800">存之前提醒一下</p>
                <ul className="mt-1 space-y-0.5">
                  {saveWarnings.map((w) => (
                    <li key={w} className="text-[11px] text-amber-800 leading-relaxed">
                      · {w}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-[11px] text-amber-700">确认没问题，再点一次「确认保存」。</p>
              </div>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" className={confirmSave ? 'bg-amber-600 hover:bg-amber-700' : ''} onClick={save}>
                {confirmSave ? '确认保存' : editingId ? '保存修改' : '存下这条'}
              </Button>
              {confirmSave && (
                <Button size="sm" variant="ghost" className="text-xs" onClick={resetWarnings}>
                  回去改改
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setFormOpen(false);
                  setEditingLead(null);
                  setNewConfirm(false);
                  resetWarnings();
                }}
              >
                取消
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 阶段快捷筛选 */}
      {counts.total > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setStageFilter('')}
            className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
              stageFilter === '' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-input'
            }`}
          >
            全部 {counts.total}
          </button>
          {LEAD_STAGES.map((s) => (
            <button
              key={s.key}
              type="button"
              title={s.hint}
              onClick={() => setStageFilter(stageFilter === s.key ? '' : s.key)}
              className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                stageFilter === s.key
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:border-input'
              }`}
            >
              {s.label} {stages[s.key]}
            </button>
          ))}
        </div>
      )}

      {/* 搜索与筛选 */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={query}
            placeholder="搜公司、联系人、邮箱、产品、备注…"
            className="h-9 w-64 pl-8 text-sm"
            onChange={(e) => setQuery(e.target.value)}
            data-sample-live="true"
          />
        </div>
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          data-sample-live="true"
        >
          <option value="">全部渠道</option>
          {channels.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <label
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer"
          title="含逾期、今天、三天内，以及还没定跟进日的"
        >
          <input
            type="checkbox"
            checked={onlyDue}
            className="size-3.5 accent-[var(--primary)]"
            onChange={(e) => setOnlyDue(e.target.checked)}
          />
          只看该跟进的
        </label>
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as LeadSort)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          title="排序方式"
          data-sample-live="true"
        >
          {(Object.keys(LEAD_SORT_LABEL) as LeadSort[]).map((m) => (
            <option key={m} value={m}>
              {LEAD_SORT_LABEL[m]}
            </option>
          ))}
        </select>
        {(query || stageFilter || channelFilter || onlyDue) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs gap-1 text-muted-foreground"
            onClick={() => {
              setQuery('');
              setStageFilter('');
              setChannelFilter('');
              setOnlyDue(false);
            }}
          >
            <X className="size-3" />
            清除
          </Button>
        )}
        <span className="text-xs text-muted-foreground ml-auto tabular-nums">
          命中 {filtered.length} / {counts.total} 条
        </span>
      </div>

      {/* 列表 */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <UserRound className="size-7 mx-auto text-muted-foreground/50" />
            <p className="mt-2.5 text-sm font-medium">{counts.total === 0 ? '还没有线索' : '没有命中'}</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto leading-relaxed">
              {counts.total === 0
                ? '阿里、展会、私信里来的第一个询盘，先在这一条条记下——比留在微信收藏里靠谱。'
                : onlyDue
                  ? `「只看该跟进的」还开着，另外 ${counts.total - filterLeads(leads, { onlyDue: true }).length} 条被它挡住了；把勾去掉再搜一次。`
                  : '换个关键词，或把筛选条件清掉再试。'}
            </p>
            {counts.total === 0 ? (
              <Button size="sm" variant="outline" className="mt-3 gap-1.5" onClick={requestCreate}>
                <Plus className="size-3.5" />
                记第一条
              </Button>
            ) : (
              (query || stageFilter || channelFilter || onlyDue) && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3 gap-1.5"
                  onClick={() => {
                    setQuery('');
                    setStageFilter('');
                    setChannelFilter('');
                    setOnlyDue(false);
                  }}
                >
                  <X className="size-3.5" />
                  清掉全部筛选
                </Button>
              )
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((lead) => {
            const due = dueText(lead);
            const expanded = expandedId === lead.id;
            const missing = missingParts(lead);
            const amountText = lead.amount != null ? formatAmount(lead.amount, lead.currency) : '';
            const needsToggle = (lead.note ?? '').length > 60 || (lead.note ?? '').includes('\n');
            return (
              <div
                key={lead.id}
                onClick={() => setExpandedId(expanded ? null : lead.id)}
                className={`rounded-xl border bg-card p-3.5 transition-shadow cursor-pointer ${
                  expanded ? 'shadow-sm border-primary/30' : 'hover:shadow-sm'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm truncate max-w-full">{lead.company}</span>
                      <Badge variant="outline" className={`text-[11px] font-normal ${STAGE_BADGE[lead.stage]}`}>
                        {LEAD_STAGE_LABEL[lead.stage]}
                      </Badge>
                      {lead.country && (
                        <span className="text-[11px] text-muted-foreground inline-flex items-center gap-0.5">
                          <Globe2 className="size-3" />
                          {lead.country}
                        </span>
                      )}
                      {lead.channel && <span className="text-[11px] text-muted-foreground">{lead.channel}</span>}
                    </div>

                    {(lead.contact || lead.product || lead.demand || amountText) && (
                      <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                        {[lead.contact, lead.product, [lead.demand, amountText].filter(Boolean).join(' ')]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}

                    {(lead.email || lead.phone) && (
                      <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-3 flex-wrap">
                        {lead.email && (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              void copyText(lead.email as string, '邮箱');
                            }}
                            title="点一下复制邮箱"
                          >
                            <Mail className="size-3" />
                            {lead.email}
                            <Copy className="size-2.5 opacity-50" />
                          </button>
                        )}
                        {lead.phone && (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              void copyText(lead.phone as string, '电话');
                            }}
                            title="点一下复制电话 / WhatsApp"
                          >
                            <Phone className="size-3" />
                            {lead.phone}
                            <Copy className="size-2.5 opacity-50" />
                          </button>
                        )}
                      </p>
                    )}

                    {(lead.nextAction || due.text) && (
                      <p className="text-xs mt-1.5 leading-relaxed flex items-center gap-1.5 flex-wrap">
                        <CalendarClock className="size-3 text-muted-foreground shrink-0" />
                        {lead.nextAction && <span className="text-foreground/90">{lead.nextAction}</span>}
                        {due.text && <span className={due.cls}>{due.text}</span>}
                      </p>
                    )}

                    {lead.note && (
                      <p
                        className={`text-xs text-muted-foreground mt-1.5 leading-relaxed whitespace-pre-wrap ${
                          expanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {lead.note}
                      </p>
                    )}

                    {missing.length > 0 && (
                      <p className="text-[11px] text-muted-foreground/80 mt-1.5">缺 {missing.join(' · ')}</p>
                    )}

                    <div className="flex items-center gap-3 mt-1.5 text-[11px] text-muted-foreground">
                      {lead.owner && (
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="size-3" />
                          {lead.owner}
                        </span>
                      )}
                      <span>更新于 {dateOfTs(lead.updatedAt)}</span>
                      {needsToggle && (
                        <span className="text-primary/80">{expanded ? '收起' : '展开备注'}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={lead.stage}
                      onChange={(e) => quickStage(lead, e.target.value as LeadStage)}
                      className="h-7 max-w-[86px] rounded-md border border-input bg-background px-1 text-[11px] text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      title="直接改阶段，不用进表单"
                    >
                      {LEAD_STAGES.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                      title="编辑全部字段"
                      onClick={() => openEdit(lead)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600"
                      title="删除"
                      onClick={() => remove(lead)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 口径说明 */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Info className="size-4 text-primary" />
              这个板块要做什么
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-1.5">
            <p>· 一条线索一个客户，从第一次询盘建到成单都留在这条上，别新建第二条；</p>
            <p>· 「阶段」只反映真实进展：报价发出去才算已报价，收到定金才算已成单——卡片右上能直接改阶段；</p>
            <p>· 「下次跟进 + 下一步」是这块的核心——过了日期标红，没定日期标「待定日期」，两种都算该跟进；</p>
            <p>· 页头「预计合计」只算进行中的金额、按币种分开，不折算汇率；</p>
            <p>· 成单 / 搁置不再催跟进，统计里单列，方便回头看转化率。</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              边界（先说清楚）
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-1.5">
            <p>· 不自动同步阿里 / 环球资源 / 平台私信，询盘要手动录；</p>
            <p>· 线索保存在当前浏览器。重要名单请导出 CSV 留存。用 Excel 的「从文本/CSV」导入时，将电话列设为文本，可保留国际区号和前导零。</p>
            <p>· 删除是硬删，沟通记录一起没，删前想清楚；</p>
            <p>· 还没有邮件 / 微信提醒，跟进日到了要自己看这页（提醒功能排在后一批）。</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
