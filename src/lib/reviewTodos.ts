import type { IProject, IReviewWeek } from './types';
import { addCalendarDays, weekLabel } from './reviews.ts';
import { addTodo, listTodos } from './todos.ts';

/** Transfer the saved actions without changing the review or any daily metrics. */
export function transferReviewActions(project: IProject, week: IReviewWeek): { project: IProject; added: number } {
  const source = `05 复盘 · ${weekLabel(week.weekStart)}`;
  const judgment = week.judgment?.trim();
  const improve = week.improve?.trim();
  const note = [
    judgment && '复盘结论：' + judgment,
    improve && improve !== judgment && (judgment ? '下次改进：' : '复盘结论：') + improve,
  ].filter(Boolean).join('\n');
  const actions = [
    { text: week.nextAction, followingWeek: false },
    ...(week.nextWeekActions ?? []).map(text => ({ text, followingWeek: true })),
  ];
  let updated = project;
  let added = 0;
  // addTodo prepends each item. Iterate backwards to retain the review's action order.
  for (const action of actions.reverse()) {
    const title = action.text?.trim();
    if (!title) continue;
    const reviewActionKey = JSON.stringify([week.id, action.followingWeek, title]);
    const exists = listTodos(updated).some(todo =>
      todo.reviewActionKey === reviewActionKey ||
      (!action.followingWeek && !todo.reviewActionKey && todo.source === source && todo.title.trim() === title),
    );
    if (exists) continue;
    updated = addTodo(updated, {
      reviewActionKey, title, source,
      dueAt: addCalendarDays(week.weekStart, action.followingWeek ? 13 : 6),
      owner: '', status: 'todo', note,
    });
    added += 1;
  }
  return { project: updated, added };
}
