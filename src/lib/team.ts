// EXPORTS: ITeamMember, MEMBER_ROLE_OPTIONS, ITaskLog, ITask, TaskStatus, TaskPriority, TASK_COLUMNS, TASK_PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, todayText, listMembers, addMember, setMemberRoles, renameMember, deleteMember, listTasks, getTask, createTask, updateTask, deleteTask, setTaskStatus, addTaskLog, deleteTaskLog, nextTaskCode, isOverdue, projectTaskStats, latestProjectLog, memberProgress, memberName
import { getMembers, getTasks, saveMembers, saveTasks } from './storage';
import { SAMPLE_MEMBER_IDS, SAMPLE_MEMBERS, SAMPLE_TASKS, isSampleProjectId } from './sample';

/** 名册里的角色候选：常用口径，名册里也能自己加 */
export const MEMBER_ROLE_OPTIONS = [
  '调研信息',
  '品牌与策略',
  '脚本与文案',
  '拍摄剪辑',
  '设计与制图',
  '独立站搭建',
  '账号运营与投放',
  '翻译与多语种',
  'AI 中台',
  '客户对接与跟单',
];

/** 成员名册：只记名字与角色标签，不是登录账号（第二刀接后端后才谈权限） */
export interface ITeamMember {
  id: string;
  name: string;
  /** 角色标签：第一个当主职，往后是兼岗；空 = 还没标 */
  roles: string[];
  /** 站点自带的示例成员：只读，删不掉也改不了 */
  isSample?: boolean;
  createdAt: number;
}

/** 角色标签清洗：去空、去重、最多 12 个；老数据里写成字符串的按顿号/逗号拆开 */
function normRoles(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : str(v).split(/[、,，/]/);
  const out: string[] = [];
  for (const item of raw) {
    const t = str(item).trim();
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 12) break;
  }
  return out;
}

/** 一条进展记录：日期 + 一句话 */
export interface ITaskLog {
  id: string;
  /** yyyy-mm-dd */
  at: string;
  text: string;
  createdAt: number;
}

export type TaskStatus = 'todo' | 'doing' | 'review' | 'done';
export type TaskPriority = 'high' | 'mid' | 'low';

/** 一条任务：挂在某个项目下，编号全站递增 */
export interface ITask {
  meetingTodoId?: string;
  id: string;
  /** TP-001 */
  code: string;
  projectId: string;
  title: string;
  desc: string;
  /**
   * 完成标准：别人凭什么判断这件活做完了。
   * 写数量 / 交付物 / 通过条件，空 = 还没写（待验收列会提示补）
   */
  acceptance?: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** 负责人：成员名册 id，空 = 未指派 */
  ownerId: string;
  /** 开始 / 截止日期 yyyy-mm-dd */
  startAt: string;
  dueAt: string;
  logs: ITaskLog[];
  createdAt: number;
  updatedAt: number;
}

/** 四列看板：待开始 / 进行中 / 待验收 / 已完成（待验收单独一列，把「我干完了」和「别人看过」分开） */
export const TASK_COLUMNS: { key: TaskStatus; label: string; hint: string; dot: string }[] = [
  { key: 'todo', label: '待开始', hint: '还没动', dot: 'bg-slate-400' },
  { key: 'doing', label: '进行中', hint: '正在做', dot: 'bg-blue-500' },
  { key: 'review', label: '待验收', hint: '做完等确认', dot: 'bg-violet-500' },
  { key: 'done', label: '已完成', hint: '确认过了', dot: 'bg-emerald-500' },
];

export const TASK_PRIORITIES: TaskPriority[] = ['high', 'mid', 'low'];

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: '高',
  mid: '中',
  low: '低',
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: '待开始',
  doing: '进行中',
  review: '待验收',
  done: '已完成',
};

/** 本机今天（yyyy-mm-dd），不用 toISOString 以免被 UTC 拉到前一天 */
export function todayText(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeLog(raw: unknown): ITaskLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const text = str(o.text).trim();
  if (!text) return null;
  return {
    id: typeof o.id === 'string' && o.id ? o.id : newId('log'),
    at: str(o.at) || todayText(),
    text,
    createdAt: num(o.createdAt, Date.now()),
  };
}

function normalizeTask(raw: unknown): ITask | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.projectId !== 'string') return null;
  const status: TaskStatus = ['todo', 'doing', 'review', 'done'].includes(o.status as string)
    ? (o.status as TaskStatus)
    : 'todo';
  const priority: TaskPriority = ['high', 'mid', 'low'].includes(o.priority as string)
    ? (o.priority as TaskPriority)
    : 'mid';
  const createdAt = num(o.createdAt, Date.now());
  const logs = Array.isArray(o.logs)
    ? o.logs.map(normalizeLog).filter((x): x is ITaskLog => x !== null)
    : [];
  return {
    id: o.id,
    code: str(o.code),
    meetingTodoId: str(o.meetingTodoId) || undefined,
    projectId: o.projectId,
    title: str(o.title),
    desc: str(o.desc),
    acceptance: str(o.acceptance),
    status,
    priority,
    ownerId: str(o.ownerId),
    startAt: str(o.startAt),
    dueAt: str(o.dueAt),
    logs,
    createdAt,
    updatedAt: num(o.updatedAt, createdAt),
  };
}

/** 成员名册：示例成员来自代码常量（站点自带），后面接本地真实成员 */
export function listMembers(): ITeamMember[] {
  const local = getMembers()
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const o = raw as Record<string, unknown>;
      if (typeof o.id !== 'string') return null;
      const name = str(o.name).trim();
      if (!name) return null;
      return {
        id: o.id,
        name,
        roles: normRoles(o.roles ?? o.role),
        createdAt: num(o.createdAt, Date.now()),
      };
    })
    .filter((x): x is ITeamMember => x !== null)
    .filter((m) => !SAMPLE_MEMBER_IDS.includes(m.id))
    .sort((a, b) => a.createdAt - b.createdAt);
  return [...SAMPLE_MEMBERS.map((m) => ({ ...m, isSample: true })), ...local];
}

export function memberName(id: string): string {
  if (!id) return '';
  return listMembers().find((m) => m.id === id)?.name || '';
}

export function addMember(name: string, roles: string[] = []): ITeamMember | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const sampleHit = SAMPLE_MEMBERS.find((m) => m.name === trimmed);
  if (sampleHit) return { ...sampleHit, isSample: true };
  const all = getMembers().filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  const exists = all.find((m) => str(m.name).trim() === trimmed);
  if (exists) return listMembers().find((m) => m.id === exists.id) || null;
  const member: ITeamMember = {
    id: newId('mem'),
    name: trimmed,
    roles: normRoles(roles),
    createdAt: Date.now(),
  };
  saveMembers([...all, member]);
  return member;
}

/** 改角色标签：整体覆盖，第一个即主职 */
export function setMemberRoles(id: string, roles: string[]): void {
  const cleaned = normRoles(roles);
  const all = getMembers().filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  saveMembers(all.map((m) => (m.id === id ? { ...m, roles: cleaned } : m)));
}

export function renameMember(id: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const all = getMembers().filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  const next = all.map((m) => (m.id === id ? { ...m, name: trimmed } : m));
  saveMembers(next);
}

/**
 * 删成员：从名册移除，并把他在各项目的成员位、以及他名下的任务负责人一起清掉。
 * 任务本身不删 —— 活还在，只是变成「未指派」。
 */
export function deleteMember(id: string): void {
  const all = getMembers().filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  saveMembers(all.filter((m) => m.id !== id));

  const tasks = getTasks()
    .map(normalizeTask)
    .filter((x): x is ITask => x !== null)
    .map((t) => (t.ownerId === id ? { ...t, ownerId: '' } : t));
  saveTasks(tasks);
}

/** 任务列表：传 projectId 只看这个项目的，不传看全部 */
export function listTasks(projectId?: string): ITask[] {
  // 示例项目的任务来自代码常量，不进本地存储
  if (isSampleProjectId(projectId)) return SAMPLE_TASKS;
  return getTasks()
    .map(normalizeTask)
    .filter((x): x is ITask => x !== null && (!projectId || x.projectId === projectId))
    .sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (b.status === 'done' && a.status !== 'done') return -1;
      return b.updatedAt - a.updatedAt;
    });
}

export function getTask(id: string): ITask | undefined {
  return listTasks().find((t) => t.id === id);
}

/** 编号全站递增：TP-001、TP-002… */
export function nextTaskCode(tasks: Pick<ITask, 'code'>[] = listTasks()): string {
  const max = tasks.reduce((n, t) => {
    const m = /^TP-(\d+)$/.exec(t.code);
    return m ? Math.max(n, Number(m[1])) : n;
  }, 0);
  return `TP-${String(max + 1).padStart(3, '0')}`;
}

interface TaskInput {
  projectId: string;
  title: string;
  desc?: string;
  acceptance?: string;
  priority?: TaskPriority;
  ownerId?: string;
  startAt?: string;
  dueAt?: string;
}

export function buildTask(input: TaskInput, code: string): ITask | null {
  const title = input.title.trim();
  if (!title) return null;
  const now = Date.now();
  const task: ITask = {
    id: newId('task'),
    code,
    projectId: input.projectId,
    title,
    desc: input.desc?.trim() || '',
    acceptance: input.acceptance?.trim() || '',
    status: 'todo',
    priority: input.priority || 'mid',
    ownerId: input.ownerId || '',
    startAt: input.startAt || todayText(),
    dueAt: input.dueAt || '',
    logs: [],
    createdAt: now,
    updatedAt: now,
  };
  return task;
}

export function createTask(input: TaskInput): ITask | null {
  const task = buildTask(input, nextTaskCode());
  if (!task) return null;
  const all = getTasks();
  saveTasks([task, ...all]);
  return task;
}

export function updateTask(updated: ITask): void {
  const all = getTasks()
    .map(normalizeTask)
    .filter((x): x is ITask => x !== null);
  const idx = all.findIndex((t) => t.id === updated.id);
  if (idx < 0) return;
  all[idx] = { ...updated, updatedAt: Date.now() };
  saveTasks(all);
}

export function setTaskStatus(id: string, status: TaskStatus): void {
  const task = getTask(id);
  if (!task) return;
  updateTask({ ...task, status });
}

export function deleteTask(id: string): void {
  const all = getTasks()
    .map(normalizeTask)
    .filter((x): x is ITask => x !== null && x.id !== id);
  saveTasks(all);
}

/** 加一条进展记录；记录为空不写 */
export function addTaskLog(taskId: string, at: string, text: string): ITask | null {
  const task = getTask(taskId);
  const trimmed = text.trim();
  if (!task || !trimmed) return null;
  const log: ITaskLog = { id: newId('log'), at: at || todayText(), text: trimmed, createdAt: Date.now() };
  const next: ITask = { ...task, logs: [log, ...task.logs] };
  updateTask(next);
  return next;
}

export function deleteTaskLog(taskId: string, logId: string): ITask | null {
  const task = getTask(taskId);
  if (!task) return null;
  const next: ITask = { ...task, logs: task.logs.filter((l) => l.id !== logId) };
  updateTask(next);
  return next;
}

export function isOverdue(task: ITask): boolean {
  if (!task.dueAt || task.status === 'done') return false;
  return task.dueAt < todayText();
}

export interface ITaskStats {
  total: number;
  todo: number;
  doing: number;
  review: number;
  done: number;
  overdue: number;
  pct: number;
}

export function projectTaskStats(projectId: string): ITaskStats {
  const tasks = listTasks(projectId);
  const todo = tasks.filter((t) => t.status === 'todo').length;
  const doing = tasks.filter((t) => t.status === 'doing').length;
  const review = tasks.filter((t) => t.status === 'review').length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter(isOverdue).length;
  return {
    total: tasks.length,
    todo,
    doing,
    review,
    done,
    overdue,
    pct: tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100),
  };
}

/** 项目「最近进展」：取该项目所有任务里最新的一条记录 */
export function latestProjectLog(projectId: string): ITaskLog | null {
  const logs = listTasks(projectId).flatMap((t) => t.logs);
  if (logs.length === 0) return null;
  return logs.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
}

/** 某个成员在某项目里的分工：负责几项、完成几项 */
export function memberProgress(projectId: string, memberId: string): { assigned: number; done: number } {
  const tasks = listTasks(projectId).filter((t) => t.ownerId === memberId);
  return { assigned: tasks.length, done: tasks.filter((t) => t.status === 'done').length };
}
