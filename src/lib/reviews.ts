// EXPORTS: METRIC_KEYS, MetricKey, Metrics, listDays, addDay, updateDay, deleteDay, listWeeks, addWeek, updateWeek, deleteWeek, mondayOf, weekLabel, weekRange, dayLabel, daysOfWeek, sumMetrics, channelBreakdown, latestWeekDelta, todayStr, daysAgo, freshnessOf, dateOfTs
import type { IProject, IReviewDay, IReviewWeek } from './types';

export type MetricKey = 'views' | 'likes' | 'comments' | 'dms' | 'leads';
export type Metrics = Record<MetricKey, number>;

/** F05 定的 5 个手抄指标 */
export const METRIC_KEYS: { key: MetricKey; label: string; hint: string }[] = [
  { key: 'views', label: '播放', hint: '视频播放 / 曝光' },
  { key: 'likes', label: '点赞', hint: '点赞 / 收藏合计' },
  { key: 'comments', label: '评论', hint: '公开评论条数' },
  { key: 'dms', label: '私信', hint: '私信条数' },
  { key: 'leads', label: '询盘', hint: '有效询盘 / 线索' },
];

export function parseMetric(value: string): number | null {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const count = Number(text);
  return Number.isSafeInteger(count) ? count : null;
}

/** 复盘持续进行，已有记录即算开始，不覆盖负责人已标记的完成状态。 */
export function reviewStatus(project: IProject) {
  const mod = project.modules.reviewFeedback;
  if (mod.status === 'completed' || mod.status === 'in_progress') return mod.status;
  return project.reviewDays?.length || project.reviewWeeks?.length || mod.content?.trim() ? 'in_progress' : 'not_started';
}

export function reviewSummary(project: IProject) {
  const latest = listWeeks(project)[0];
  const count = project.reviewDays?.length ?? 0;
  if (!latest && !count) return project.modules.reviewFeedback.content || '';
  const totals = `日记录 ${count} 条 · 周复盘 ${project.reviewWeeks?.length ?? 0} 次`;
  const conclusion = latest?.judgment?.trim() || latest?.improve?.trim() || latest?.didWell?.trim();
  return conclusion ? totals + ' · ' + conclusion : totals;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function fmt(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}

/** 任意日期 → 那一周的周一（周一为一周起点，周日算上一周） */
export function mondayOf(date: string | Date = new Date()): string {
  const d = typeof date === 'string' ? toDate(date) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = 周日
  const offset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + offset);
  return fmt(d);
}

export function previousWeekStart(weekStart: string): string {
  return addCalendarDays(weekStart, -7);
}

export function addCalendarDays(date: string, days: number): string {
  const d = toDate(date);
  d.setDate(d.getDate() + days);
  return fmt(d);
}

/** 2026-11-09 → 2026-11-09 ~ 11-15 */
export function weekLabel(weekStart: string): string {
  if (!weekStart) return '未填周次';
  const { from, to } = weekRange(weekStart);
  return `${from} ~ ${to}`;
}

/** 周的起止日期（周一 → 周日），跨周判定一律用这个区间，不靠 getDay 比 */
export function weekRange(weekStart: string): { from: string; to: string } {
  return { from: weekStart, to: addCalendarDays(weekStart, 6) };
}

/** 日记录标题：11-13 周四 */
export function dayLabel(date: string): string {
  if (!date) return '未填日期';
  const d = toDate(date);
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${week}`;
}

/* ---------------- 时效 ---------------- */

/** 今天（本地）→ 2026-11-14 */
export function todayStr(): string {
  return fmt(new Date());
}

/** 某天距今几天：今天 = 0，昨天 = 1，还没到 = 负数 */
export function daysAgo(date: string): number {
  if (!date) return NaN;
  return Math.round((toDate(todayStr()).getTime() - toDate(date).getTime()) / 86400000);
}

/** 时效文案：今天 / 昨天 / N 天前 */
export function freshnessOf(date: string): string {
  const n = daysAgo(date);
  if (Number.isNaN(n)) return '';
  if (n === 0) return '今天';
  if (n === 1) return '昨天';
  if (n < 0) return `${-n} 天后`;
  return `${n} 天前`;
}

/** 时间戳 → 2026-11-14 */
export function dateOfTs(ts: number): string {
  return fmt(new Date(ts));
}

/* ---------------- 每日记录 ---------------- */

export function listDays(project: IProject): IReviewDay[] {
  return [...(project.reviewDays ?? [])].sort((a, b) =>
    a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1,
  );
}

export type DayInput = Omit<IReviewDay, 'id' | 'createdAt' | 'updatedAt'>;

export function addDay(project: IProject, input: DayInput): IProject {
  const now = Date.now();
  const day: IReviewDay = {
    ...input,
    id: `day_${now}_${Math.random().toString(36).slice(2, 5)}`,
    createdAt: now,
    updatedAt: now,
  };
  return { ...project, reviewDays: [day, ...(project.reviewDays ?? [])] };
}

export function updateDay(project: IProject, id: string, patch: Partial<DayInput>): IProject {
  return {
    ...project,
    reviewDays: (project.reviewDays ?? []).map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Math.max(Date.now(), d.updatedAt + 1) } : d)),
  };
}

export function deleteDay(project: IProject, id: string): IProject {
  return {
    ...project,
    reviewDays: (project.reviewDays ?? []).filter((d) => d.id !== id),
  };
}

/** 该周（周一 → 周日）内的所有日记录 */
export function daysOfWeek(days: IReviewDay[], weekStart: string): IReviewDay[] {
  if (!weekStart) return [];
  const { from, to } = weekRange(weekStart);
  return days.filter((d) => d.date >= from && d.date <= to);
}

/* ---------------- 周复盘 ---------------- */

export function listWeeks(project: IProject): IReviewWeek[] {
  return [...(project.reviewWeeks ?? [])].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));
}

export type WeekInput = Omit<IReviewWeek, 'id' | 'createdAt' | 'updatedAt'>;

export function addWeek(project: IProject, input: WeekInput): IProject {
  const weekStart = mondayOf(input.weekStart);
  if ((project.reviewWeeks ?? []).some(w => w.weekStart === weekStart)) return project;
  const now = Date.now();
  const week: IReviewWeek = {
    ...input,
    weekStart,
    id: `week_${now}_${Math.random().toString(36).slice(2, 5)}`,
    createdAt: now,
    updatedAt: now,
  };
  return { ...project, reviewWeeks: [week, ...(project.reviewWeeks ?? [])] };
}

export function updateWeek(project: IProject, id: string, patch: Partial<WeekInput>): IProject {
  if (patch.weekStart) {
    const weekStart = mondayOf(patch.weekStart);
    if (project.reviewWeeks?.some(w => w.id !== id && w.weekStart === weekStart)) return project;
    patch = { ...patch, weekStart };
  }
  return {
    ...project,
    reviewWeeks: (project.reviewWeeks ?? []).map((w) => (w.id === id ? { ...w, ...patch, updatedAt: Math.max(Date.now(), w.updatedAt + 1) } : w)),
  };
}

export function deleteWeek(project: IProject, id: string): IProject {
  return {
    ...project,
    reviewWeeks: (project.reviewWeeks ?? []).filter((w) => w.id !== id),
  };
}

/* ---------------- 汇总 ---------------- */

export function sumMetrics(days: IReviewDay[]): Metrics {
  const sum: Metrics = { views: 0, likes: 0, comments: 0, dms: 0, leads: 0 };
  for (const d of days) {
    sum.views += d.views;
    sum.likes += d.likes;
    sum.comments += d.comments;
    sum.dms += d.dms;
    sum.leads += d.leads;
  }
  return sum;
}

/** 按平台拆小计，周卡上直接看到「各平台分别多少」 */
export function channelBreakdown(days: IReviewDay[]): { channel: string; count: number; metrics: Metrics }[] {
  const map = new Map<string, { count: number; metrics: Metrics }>();
  for (const d of days) {
    const key = d.channel.trim() || '未标平台';
    const cur = map.get(key) ?? { count: 0, metrics: { views: 0, likes: 0, comments: 0, dms: 0, leads: 0 } };
    cur.count += 1;
    cur.metrics.views += d.views;
    cur.metrics.likes += d.likes;
    cur.metrics.comments += d.comments;
    cur.metrics.dms += d.dms;
    cur.metrics.leads += d.leads;
    map.set(key, cur);
  }
  return [...map.entries()]
    .map(([channel, v]) => ({ channel, count: v.count, metrics: v.metrics }))
    .sort((a, b) => b.metrics.leads - a.metrics.leads || b.metrics.views - a.metrics.views);
}

/** 最近有记录的一周 vs 上一周，用于页头环比 */
export function latestWeekDelta(
  days: IReviewDay[],
  key: MetricKey,
): { value: number; weekStart: string; prevWeekStart: string } | null {
  if (days.length === 0) return null;
  const latestDate = days.reduce((latest, d) => d.date > latest ? d.date : latest, days[0].date);
  const weekStart = mondayOf(latestDate);
  const prevWeekStart = previousWeekStart(weekStart);
  const previousDays = daysOfWeek(days, prevWeekStart);
  if (previousDays.length === 0) return null;
  const cur = sumMetrics(daysOfWeek(days, weekStart));
  const prev = sumMetrics(previousDays);
  return { value: cur[key] - prev[key], weekStart, prevWeekStart };
}
