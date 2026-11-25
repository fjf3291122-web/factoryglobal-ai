// EXPORTS: weekRangeOf, shiftWeek, weekLabel, listWeeklyReports, getWeeklyReport, upsertWeeklyReport, deleteWeeklyReport, buildWeeklySnapshot, weeklyReportMarkdown, weeklyReportPlainText, weeklyReportFilename
import { getProjectById, updateProject } from './projects';
import { MODULE_TITLES } from './projectDocs';
import { isOverdue, listTasks, todayText } from './team';
import type { IProject, IWeeklyReport, IWeeklySnapshot } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

function toDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00`);
}

function toStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 某个日期落在哪一周（周一到周日） */
export function weekRangeOf(dateStr = todayText()): { weekStart: string; weekEnd: string } {
  const d = toDate(dateStr);
  const day = d.getDay(); // 0 = 周日
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + offsetToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { weekStart: toStr(monday), weekEnd: toStr(sunday) };
}

/** 挪一周：-1 上一周，+1 下一周 */
export function shiftWeek(weekStart: string, delta: number): { weekStart: string; weekEnd: string } {
  const d = toDate(weekStart);
  d.setDate(d.getDate() + delta * 7);
  return { weekStart: toStr(d), weekEnd: weekRangeOf(toStr(d)).weekEnd };
}

/** 周标签：2026-11-09 ~ 11-15 */
export function weekLabel(weekStart: string, weekEnd: string): string {
  return `${weekStart} ~ ${weekEnd.slice(5)}`;
}

/** 周报里说板块用短名，别把「内容生产及发布 · 剪辑脚本」整串塞进一句话 */
const MODULE_SHORT: Record<string, string> = {
  marketResearch: '市场调研',
  brandPositioning: '品牌定位',
  shootingScript: '拍摄脚本',
  accountSetup: '账号搭建',
  editingScript: '剪辑脚本',
  videoCover: '封面图文',
  translation: '多语言翻译',
  reviewFeedback: '复盘反馈',
};

function inRange(ts: number, weekStart: string, weekEnd: string): boolean {
  const start = toDate(weekStart).getTime();
  const end = toDate(weekEnd).getTime() + 86400000 - 1;
  return ts >= start && ts <= end;
}

function inDayRange(dateStr: string, weekStart: string, weekEnd: string): boolean {
  return !!dateStr && dateStr >= weekStart && dateStr <= weekEnd;
}

/** 自动汇总：这一周项目实际发生了什么（存成快照，之后数据再变也不动历史周报） */
export function buildWeeklySnapshot(project: IProject, weekStart: string, weekEnd: string): IWeeklySnapshot {
  const modulesTouched = (Object.keys(MODULE_TITLES) as (keyof typeof MODULE_TITLES)[])
    .filter((key) => {
      const ts = project.moduleUpdatedAt?.[key];
      return !!ts && inRange(ts, weekStart, weekEnd);
    })
    .map((key) => ({
      key: key as string,
      title: MODULE_TITLES[key],
      status: project.modules[key].status,
      date: toStr(new Date(project.moduleUpdatedAt![key] as number)),
    }));

  const tasks = listTasks(project.id);
  const touchedInWeek = (t: (typeof tasks)[number]) => {
    if (inRange(t.updatedAt, weekStart, weekEnd)) return true;
    return t.logs.some((l) => inDayRange(l.at, weekStart, weekEnd));
  };

  const tasksDone = tasks.filter((t) => t.status === 'done' && touchedInWeek(t)).length;
  const tasksDoing = tasks.filter((t) => t.status === 'doing' || t.status === 'review').length;
  const tasksOverdue = tasks.filter((t) => isOverdue(t)).length;

  const leads = project.leads || [];
  const leadsNew = leads.filter((l) => inRange(l.createdAt, weekStart, weekEnd)).length;
  const leadsWon = leads.filter((l) => l.stage === 'won').length;

  return { modulesTouched, tasksDone, tasksDoing, tasksOverdue, leadsNew, leadsTotal: leads.length, leadsWon };
}

export function listWeeklyReports(projectId: string): IWeeklyReport[] {
  const project = getProjectById(projectId);
  return [...(project?.weeklyReports || [])].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));
}

export function getWeeklyReport(projectId: string, weekStart: string): IWeeklyReport | undefined {
  return getProjectById(projectId)?.weeklyReports?.find((r) => r.weekStart === weekStart);
}

/** 新建或更新某周的周报；返回落库后的那条 */
export function upsertWeeklyReport(
  projectId: string,
  input: Pick<IWeeklyReport, 'weekStart' | 'greeting' | 'delivered' | 'nextUp' | 'asks'>,
): IWeeklyReport | undefined {
  const project = getProjectById(projectId);
  if (!project) return undefined;

  const range = weekRangeOf(input.weekStart);
  const existing = (project.weeklyReports || []).find((r) => r.weekStart === input.weekStart);
  const now = Date.now();
  const snapshot = buildWeeklySnapshot(project, range.weekStart, range.weekEnd);

  const record: IWeeklyReport = {
    id: existing?.id || `wr_${now}_${Math.random().toString(36).slice(2, 7)}`,
    weekStart: range.weekStart,
    weekEnd: range.weekEnd,
    greeting: input.greeting.trim(),
    delivered: input.delivered,
    nextUp: input.nextUp,
    asks: input.asks,
    snapshot,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const others = (project.weeklyReports || []).filter((r) => r.weekStart !== input.weekStart);
  updateProject({ ...project, weeklyReports: [...others, record] });
  return record;
}

export function deleteWeeklyReport(projectId: string, id: string): void {
  const project = getProjectById(projectId);
  if (!project) return;
  updateProject({ ...project, weeklyReports: (project.weeklyReports || []).filter((r) => r.id !== id) });
}

function statsLine(s: IWeeklySnapshot): string {
  const parts: string[] = [];
  if (s.tasksDone > 0) parts.push(`本周完成 ${s.tasksDone} 项`);
  if (s.tasksDoing > 0) parts.push(`在做 ${s.tasksDoing} 项`);
  if (s.tasksOverdue > 0) parts.push(`待跟进 ${s.tasksOverdue} 项`);
  if (s.leadsNew > 0) parts.push(`新进询盘 ${s.leadsNew} 条`);
  const leadTail = [`累计 ${s.leadsTotal} 条`];
  if (s.leadsWon > 0) leadTail.push(`已成单 ${s.leadsWon} 条`);
  if (s.leadsTotal > 0) parts.push(`询盘${leadTail.join('、')}`);
  if (s.modulesTouched.length > 0) {
    parts.push(`${s.modulesTouched.map((m) => MODULE_SHORT[m.key] || m.title).join('、')}有更新`);
  }
  return parts.join(' · ');
}

/** 对外版 Markdown：不出现内部人名、不出现卡点、不出现金额明细 */
export function weeklyReportMarkdown(report: IWeeklyReport, project: Pick<IProject, 'name'>): string {
  const lines: string[] = [];
  lines.push(`# ${project.name} · 本周进展`);
  lines.push('');
  lines.push(`**周期**：${report.weekStart} ~ ${report.weekEnd}`);
  lines.push('');
  lines.push(report.greeting ? `${report.greeting}，您好：` : '您好：');
  lines.push('');
  lines.push('**本周交付**');
  lines.push('');
  lines.push(report.delivered.trim() || '（本周暂无新交付，按原计划推进中。）');
  lines.push('');
  lines.push('**下周交付**');
  lines.push('');
  lines.push(report.nextUp.trim() || '（下周计划尚未确定，我会在开工前同步给您。）');
  lines.push('');
  if (report.asks.trim()) {
    lines.push('**需要您配合**');
    lines.push('');
    lines.push(report.asks.trim());
    lines.push('');
  }
  const stats = statsLine(report.snapshot);
  if (stats) {
    lines.push('---');
    lines.push('');
    lines.push(`本期数据：${stats}`);
    lines.push('');
  }
  lines.push(`（${project.name} · 每周更新，有需要随时找我）`);
  return lines.join('\n');
}

export function weeklyReportFilename(report: IWeeklyReport, project: Pick<IProject, 'name'>): string {
  return `${project.name}-周报-${report.weekStart}`;
}

/** 贴微信 / 邮件用的纯文本：去掉 # 与 ** 这类 Markdown 记号，粘贴出去不带符号 */
export function weeklyReportPlainText(report: IWeeklyReport, project: Pick<IProject, 'name'>): string {
  return weeklyReportMarkdown(report, project)
    .split('\n')
    .filter((line) => line.trim() !== '---')
    .map((line) => line.replace(/^#{1,6}\s+/, '').replace(/\*\*/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
