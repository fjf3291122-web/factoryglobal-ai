import type { IAuxRecord, IProject, MeetingCandidate } from './types';
import { addTodo } from './todos';

export function splitMeetingText(text: string): MeetingCandidate[] {
  return [...new Set(text.split(/(?<=[。！？；!?;])|\r?\n/).map(s => s.trim()).filter(Boolean))].map(evidence => {
    const deadline = evidence.match(/(?:本周|下周|周|星期)[一二三四五六日天]前?|\d{4}-\d{2}-\d{2}前?|\d+月\d+日前?|(?:明天|后天|今天)前?/)?.[0] ?? '';
    const owner = evidence.match(/^(?:请|由|安排)([^，。；：\s]{1,16}?)(?=在|于|负责|提交|完成|跟进)/)?.[1] ?? '';
    const kind = owner || deadline || /^(请|提交|跟进|安排|完成)/.test(evidence) ? '待办' : '需求';
    return { kind, evidence, owner, deadline };
  });
}

export function appendConfirmed(project: IProject, record: IAuxRecord, items: MeetingCandidate[]) {
  const source = [record.values.date, record.values.title || record.values.agenda || record.values.after || record.id].filter(Boolean).join(' ');
  let next = project;
  for (const item of items) {
    const note = ['原文：' + item.evidence, item.deadline && '期限：' + item.deadline].filter(Boolean).join('\n');
    if (item.kind === '待办') {
      const date = item.deadline.replace(/前$/, '');
      const dueAt = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().startsWith(date) ? date : '';
      next = addTodo(next, { title:item.evidence, owner:item.owner, dueAt, source, note, status:'todo' });
    } else {
      const aux = next.auxiliary ?? { meetings:[], changes:[] };
      const change: IAuxRecord = {
        id: 'rec_' + crypto.randomUUID(), createdAt: Date.now(), files: [],
        values: { date:record.values.date, after:item.evidence, impact:'来源：' + source + '\n' + note },
      };
      next = { ...next, auxiliary:{ ...aux, changes:[change, ...aux.changes] } };
    }
  }
  return next;
}
