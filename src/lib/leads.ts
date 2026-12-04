// EXPORTS: LEAD_STAGES, LEAD_STAGE_LABEL, LEAD_SORT_LABEL, CURRENCIES, listLeads, addLead, updateLead, deleteLead, leadCounts, followUpState, stageCounts, filterLeads, channelList, sortLeads, leadAmountSummary, findSimilarLeads, leadsToCsv, formatAmount
import type { ILead, IProject, LeadStage } from './types';

/** 阶段按外贸询盘真实推进顺序排；open=false 的两档是归档位，不再催跟进 */
export const LEAD_STAGES: { key: LeadStage; label: string; hint: string; open: boolean }[] = [
  { key: 'new', label: '新询盘', hint: '刚来、还没回', open: true },
  { key: 'contacted', label: '已联系', hint: '回过了，在聊需求', open: true },
  { key: 'quoted', label: '已报价', hint: '价格发过去，等反馈', open: true },
  { key: 'sampling', label: '打样中', hint: '样品 / 小单在试', open: true },
  { key: 'negotiating', label: '谈判中', hint: '条款、付款方式在磨', open: true },
  { key: 'won', label: '已成单', hint: '收定金 / 出 PI', open: false },
  { key: 'lost', label: '搁置', hint: '暂时不动，留档', open: false },
];

export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  new: '新询盘',
  contacted: '已联系',
  quoted: '已报价',
  sampling: '打样中',
  negotiating: '谈判中',
  won: '已成单',
  lost: '搁置',
};

export const LEAD_SORT_LABEL = {
  followup: '按跟进日',
  created: '最近创建',
  stage: '按阶段',
} as const;

export type LeadSort = keyof typeof LEAD_SORT_LABEL;

/** 常用币种：金额合计按币种分开算，不折算 */
export const CURRENCIES = ['USD', 'EUR', 'CNY', 'AED', 'SAR', 'GBP'];

export type FollowUpState = 'none' | 'overdue' | 'today' | 'soon' | 'ok' | 'closed';

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

function isOpen(stage: LeadStage): boolean {
  return LEAD_STAGES.find((s) => s.key === stage)?.open ?? true;
}

export function listLeads(project: IProject): ILead[] {
  return project.leads ?? [];
}

/** 只替换 leads，其它字段原样保留 */
function withLeads(project: IProject, leads: ILead[]): IProject {
  return { ...project, leads };
}

export type LeadInput = Pick<
  ILead,
  | 'company'
  | 'contact'
  | 'email'
  | 'phone'
  | 'country'
  | 'channel'
  | 'product'
  | 'demand'
  | 'amount'
  | 'currency'
  | 'stage'
  | 'nextFollowUp'
  | 'nextAction'
  | 'owner'
  | 'note'
>;

export function addLead(project: IProject, input: LeadInput): IProject {
  const now = Date.now();
  const lead: ILead = {
    id: `lead_${now}_${Math.random().toString(36).slice(2, 6)}`,
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  return withLeads(project, [lead, ...listLeads(project)]);
}

export function updateLead(project: IProject, id: string, patch: Partial<LeadInput>): IProject {
  return withLeads(
    project,
    listLeads(project).map((l) => (l.id === id ? { ...l, ...patch, updatedAt: Date.now() } : l)),
  );
}

export function deleteLead(project: IProject, id: string): IProject {
  return withLeads(
    project,
    listLeads(project).filter((l) => l.id !== id),
  );
}

/**
 * 跟进时效：已成单 / 搁置的不催；没定日期算 none；
 * 过了日期 = overdue，当天 = today，三天内 = soon。
 */
export function followUpState(lead: ILead, today = todayLocal()): FollowUpState {
  if (!isOpen(lead.stage)) return 'closed';
  if (!lead.nextFollowUp) return 'none';
  if (lead.nextFollowUp < today) return 'overdue';
  if (lead.nextFollowUp === today) return 'today';
  if (lead.nextFollowUp <= shiftDay(today, 3)) return 'soon';
  return 'ok';
}

export function leadCounts(leads: ILead[], today = todayLocal()): {
  total: number;
  open: number;
  won: number;
  lost: number;
  overdue: number;
  dueSoon: number;
  /** 进行中但还没定跟进日：这批最容易烂尾 */
  undated: number;
} {
  return {
    total: leads.length,
    open: leads.filter((l) => isOpen(l.stage)).length,
    won: leads.filter((l) => l.stage === 'won').length,
    lost: leads.filter((l) => l.stage === 'lost').length,
    overdue: leads.filter((l) => followUpState(l, today) === 'overdue').length,
    dueSoon: leads.filter((l) => {
      const s = followUpState(l, today);
      return s === 'today' || s === 'soon';
    }).length,
    undated: leads.filter((l) => followUpState(l, today) === 'none').length,
  };
}

export function stageCounts(leads: ILead[]): Record<LeadStage, number> {
  const base = { new: 0, contacted: 0, quoted: 0, sampling: 0, negotiating: 0, won: 0, lost: 0 };
  for (const l of leads) base[l.stage] += 1;
  return base;
}

/** 渠道去重，给筛选下拉用 */
export function channelList(leads: ILead[]): string[] {
  const set = new Set<string>();
  for (const l of leads) {
    const c = l.channel?.trim();
    if (c) set.add(c);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

/**
 * 「该跟进」= 进行中、且（逾期 / 今天 / 三天内 / 还没定日期）。
 * 没定日期的一并算进来，否则刚进来的新询盘会被藏在筛掉的名单里。
 */
export function filterLeads(
  leads: ILead[],
  opts: { query?: string; stage?: LeadStage | ''; channel?: string; onlyDue?: boolean },
  today = todayLocal(),
): ILead[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  return leads.filter((l) => {
    if (opts.stage && l.stage !== opts.stage) return false;
    if (opts.channel && l.channel?.trim() !== opts.channel) return false;
    if (opts.onlyDue) {
      const s = followUpState(l, today);
      if (s === 'closed' || s === 'ok') return false;
    }
    if (!q) return true;
    const hay = [
      l.company,
      l.contact,
      l.email,
      l.phone,
      l.country,
      l.channel,
      l.product,
      l.demand,
      l.nextAction,
      l.owner,
      l.note,
      LEAD_STAGE_LABEL[l.stage],
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

/** 排序：按跟进日（逾期 → 今天 → 三天内 → 更远 → 待定日期 → 已结） / 最近创建 / 按阶段 */
export function sortLeads(leads: ILead[], mode: LeadSort = 'followup', today = todayLocal()): ILead[] {
  const copy = [...leads];
  if (mode === 'created') {
    return copy.sort((a, b) => b.createdAt - a.createdAt);
  }
  const byDateThenCreated = (a: ILead, b: ILead) => {
    const first = a.nextFollowUp || '9999-99-99';
    const second = b.nextFollowUp || '9999-99-99';
    if (first !== second) return first < second ? -1 : 1;
    return b.createdAt - a.createdAt;
  };
  if (mode === 'stage') {
    const order = LEAD_STAGES.map((s) => s.key);
    return copy.sort((a, b) => {
      const d = order.indexOf(a.stage) - order.indexOf(b.stage);
      return d || byDateThenCreated(a, b);
    });
  }
  const rank = (l: ILead) => {
    const s = followUpState(l, today);
    if (s === 'overdue') return 0;
    if (s === 'today') return 1;
    if (s === 'soon') return 2;
    if (s === 'ok') return 3;
    if (s === 'none') return 4;
    return 5;
  };
  return copy.sort((a, b) => {
    const d = rank(a) - rank(b);
    return d || byDateThenCreated(a, b);
  });
}

/** 进行中线索的预计金额，按币种分开合计（不折算汇率） */
export function leadAmountSummary(leads: ILead[]): { currency: string; total: number; count: number }[] {
  const map = new Map<string, { total: number; count: number }>();
  for (const l of leads) {
    if (!isOpen(l.stage)) continue;
    const amt = typeof l.amount === 'number' && Number.isFinite(l.amount) ? l.amount : 0;
    if (amt <= 0) continue;
    const cur = (l.currency?.trim() || 'USD').toUpperCase();
    const entry = map.get(cur) ?? { total: 0, count: 0 };
    entry.total += amt;
    entry.count += 1;
    map.set(cur, entry);
  }
  return Array.from(map.entries())
    .map(([currency, v]) => ({ currency, ...v }))
    .sort((a, b) => b.total - a.total);
}

export function formatAmount(amount: number, currency?: string): string {
  const cur = (currency?.trim() || 'USD').toUpperCase();
  return `${cur} ${amount.toLocaleString('zh-CN')}`;
}

/** 公司名归一化：去括号注释、去 Co/Ltd 等后缀、去空格与标点，用来找重名 */
function normalizeCompany(name: string): string {
  return name
    .toLowerCase()
    .replace(/[（(].*?[)）]/g, '')
    .replace(/\b(co|ltd|limited|llc|inc|corp|company|trading|group|gmbh|enterprises?|industries?)\b\.?/gi, '')
    .replace(/[\s\-.,'’&_/]+/g, '');
}

/** 保存前找疑似同一家：不做拦截，只提醒 */
export function findSimilarLeads(leads: ILead[], company: string, excludeId?: string): ILead[] {
  const key = normalizeCompany(company);
  if (!key) return [];
  return leads.filter((l) => l.id !== excludeId && normalizeCompany(l.company) === key);
}

/** 导出 CSV：一行一个客户，Excel 直接打开（换行用 CRLF，调用方补 BOM） */
export function leadsToCsv(leads: ILead[]): string {
  const head = [
    '公司',
    '联系人',
    '邮箱',
    '电话 / WhatsApp',
    '国家 / 地区',
    '来源渠道',
    '意向产品',
    '需求量',
    '预估金额',
    '币种',
    '阶段',
    '下次跟进',
    '下一步',
    '负责人',
    '备注',
    '创建时间',
    '更新时间',
  ];
  const esc = (v: string | number | undefined, index: number) => {
    let s = String(v ?? '');
    // 电话保留原始区号、分隔符及前导零；用表格软件导入时应将电话列设为文本。
    const phone = index === 3 && /^\+?\s*\(?\d[\d ().-]*(?:(?:ext\.?|x|转|#)\s*\d+)?$/i.test(s.trim());
    if (typeof v === 'string' && !phone && /^\s*[=+@-]/u.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const stamp = (ts: number) => Number.isFinite(ts) ? new Date(ts).toLocaleString('zh-CN') : '';
  const rows = leads.map((l) =>
    [
      l.company,
      l.contact ?? '',
      l.email ?? '',
      l.phone ?? '',
      l.country,
      l.channel,
      l.product,
      l.demand,
      Number.isFinite(l.amount) ? l.amount : '',
      l.currency?.trim().toUpperCase() || (Number.isFinite(l.amount) ? 'USD' : ''),
      LEAD_STAGE_LABEL[l.stage],
      l.nextFollowUp,
      l.nextAction,
      l.owner,
      l.note,
      stamp(l.createdAt),
      stamp(l.updatedAt),
    ]
      .map(esc)
      .join(','),
  );
  return [head.map(esc).join(','), ...rows].join('\r\n');
}
