import { PROJECT_CHANGED_EVENT } from './projects';
import { getProjects, getTasks, PROJECTS_KEY, restoreStorageEntries, TASKS_KEY } from './storage';
import { buildTask, listMembers, listTasks, nextTaskCode, todayText, type ITask, type TaskPriority } from './team';
import { listTodos } from './todos';

export interface MeetingTaskChoices {
  owners: Record<string, string>;
  priority: TaskPriority;
  dueAt: string;
}

export async function convertMeetingTodos(projectId: string, choices: MeetingTaskChoices): Promise<number> {
  function save() {
    const projects = getProjects();
    const project = projects.find(p => p.id === projectId);
    if (!project) throw new Error('找不到要保存的本机项目');
    const tasks = listTasks();
    const memberIds = new Set(listMembers().map(m => m.id));
    const additions: ITask[] = [];
    const today = todayText();
    let code = nextTaskCode(tasks);
    let linked = 0;
    const todos = listTodos(project).map(todo => {
      if (!Object.hasOwn(choices.owners, todo.id) || todo.taskCode || todo.status === 'done') return todo;
      let task = tasks.find(t => t.projectId === projectId && t.meetingTodoId === todo.id);
      if (!task) {
        const ownerId = choices.owners[todo.id];
        if (ownerId && !memberIds.has(ownerId)) throw new Error('所选负责人已从名册移除，请重新指派');
        const draft = buildTask({
          projectId, title: todo.title, priority: choices.priority, ownerId,
          dueAt: choices.dueAt || todo.dueAt,
          desc: [todo.source && `来源：${todo.source}`, todo.note && `备注：${todo.note}`].filter(Boolean).join('\n'),
        }, code);
        if (!draft) throw new Error('待办标题为空，请填写后再转任务');
        draft.meetingTodoId = todo.id;
        draft.logs.push({ id: draft.id + ':source', at: today, createdAt: draft.createdAt,
          text: `来自会议待办${todo.source ? `（${todo.source}）` : ''}` });
        additions.push(draft);
        code = nextTaskCode([draft]);
        task = draft;
      }
      linked++;
      return { ...todo, taskCode: task.code, updatedAt: Date.now() };
    });
    if (!linked) return 0;
    const updated = { ...project, updatedAt: Math.max(Date.now(), project.updatedAt + 1), auxiliary: { ...(project.auxiliary ?? { meetings: [], changes: [] }), todos } };
    const entries: [string, unknown][] = [];
    if (additions.length) entries.push([TASKS_KEY, [...additions, ...getTasks()]]);
    entries.push([PROJECTS_KEY, projects.map(p => p.id === projectId ? updated : p)]);
    restoreStorageEntries(entries);
    window.dispatchEvent(new Event(PROJECT_CHANGED_EVENT));
    return linked;
  }

  // 两个标签同时提交时，后拿到锁的一页根据已回写的编号跳过重复待办。
  return navigator.locks ? navigator.locks.request('factory_oversea_meeting_task_conversion', save) : save();
}
