// EXPORTS: TODO_COLUMNS, TODO_STATUS_LABEL, listTodos, addTodo, updateTodo, deleteTodo, setTodoStatus, todoCounts, isTodoOverdue
import type { IProject, ITodo, TodoStatus } from './types';

/** 三栏口径：待办 → 待验收 → 已办，跟会议台账写在同一个项目里 */
export const TODO_COLUMNS: { key: TodoStatus; label: string; hint: string }[] = [
  { key: 'todo', label: '待办', hint: '还没开始、等着做的事' },
  { key: 'pending', label: '待验收', hint: '做完了，等老板或客户确认' },
  { key: 'done', label: '已办', hint: '验收通过，留档备查' },
];

export const TODO_STATUS_LABEL: Record<TodoStatus, string> = {
  todo: '待办',
  pending: '待验收',
  done: '已办',
};

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function listTodos(project: IProject): ITodo[] {
  return project.auxiliary?.todos ?? [];
}

/** 只替换 todos，其余 auxiliary 字段原样保留 */
function withTodos(project: IProject, todos: ITodo[]): IProject {
  return {
    ...project,
    auxiliary: {
      ...(project.auxiliary ?? { meetings: [], changes: [] }),
      todos,
    },
    updatedAt: Date.now(),
  };
}

export type TodoInput = Pick<ITodo, 'title' | 'owner' | 'dueAt' | 'source' | 'note' | 'status' | 'taskCode'>;

export function addTodo(project: IProject, input: TodoInput): IProject {
  const now = Date.now();
  const todo: ITodo = {
    id: `todo_${now}_${Math.random().toString(36).slice(2, 6)}`,
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  return withTodos(project, [todo, ...listTodos(project)]);
}

export function updateTodo(project: IProject, id: string, patch: Partial<TodoInput>): IProject {
  return withTodos(
    project,
    listTodos(project).map((t) => (t.id === id ? { ...t, ...patch, updatedAt: Date.now() } : t)),
  );
}

export function deleteTodo(project: IProject, id: string): IProject {
  return withTodos(
    project,
    listTodos(project).filter((t) => t.id !== id),
  );
}

export function setTodoStatus(project: IProject, id: string, status: TodoStatus): IProject {
  return updateTodo(project, id, { status });
}

/** 截止日过了还没验收通过，就算逾期；已办不追责 */
export function isTodoOverdue(todo: ITodo, today = todayLocal()): boolean {
  return todo.status !== 'done' && !!todo.dueAt && todo.dueAt < today;
}

export function todoCounts(todos: ITodo[]): { todo: number; pending: number; done: number; overdue: number } {
  const today = todayLocal();
  return {
    todo: todos.filter((t) => t.status === 'todo').length,
    pending: todos.filter((t) => t.status === 'pending').length,
    done: todos.filter((t) => t.status === 'done').length,
    overdue: todos.filter((t) => isTodoOverdue(t, today)).length,
  };
}
