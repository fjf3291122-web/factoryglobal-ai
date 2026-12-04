// EXPORTS: listMeetings, listResearchMeetings, upsertMeeting, deleteMeeting, toggleMeetingAction, linkMeeting, buildMeetingsForPrompt, createMeetingRecord, MEETING_TITLE_PRESETS

import type { IAuxRecord, IMeetingAction, IProject } from './types';

/** 常用会议主题，新建时可直接点选 */
export const MEETING_TITLE_PRESETS = ['第一次见面', '汇报初稿', '定稿确认', '临时沟通'];

export function listMeetings(project: IProject | null): IAuxRecord[] {
  return project?.auxiliary?.meetings ?? [];
}

/** 01「调研沟通记录」：只显示被标记为本次调研的会（含 01 里录的与台账里关联过来的） */
export function listResearchMeetings(project: IProject | null): IAuxRecord[] {
  return listMeetings(project).filter((m) => m.linkedModule === 'marketResearch');
}

function emptyAux(project: IProject) {
  return project.auxiliary ?? { meetings: [], changes: [] };
}

/** 新增或更新一条会议（按 id 覆盖，编辑时原地替换，不改变列表顺序） */
export function upsertMeeting(project: IProject, record: IAuxRecord): IProject {
  const meetings = listMeetings(project);
  const idx = meetings.findIndex((m) => m.id === record.id);
  const next =
    idx >= 0 ? meetings.map((m, i) => (i === idx ? record : m)) : [record, ...meetings];
  return { ...project, auxiliary: { ...emptyAux(project), meetings: next } };
}

/** 删除一条会议；若是从旧版单条纪要迁移来的，同时清空旧字段，避免再次复活 */
export function deleteMeeting(project: IProject, recordId: string): IProject {
  const aux = emptyAux(project);
  const legacy = recordId.startsWith('rec_legacy_');
  return {
    ...project,
    modules: legacy
      ? {
          ...project.modules,
          marketResearch: { ...project.modules.marketResearch, meetingMinutes: '' },
        }
      : project.modules,
    auxiliary: { ...aux, meetings: aux.meetings.filter((m) => m.id !== recordId) },
  };
}

/** 勾选 / 取消勾选某个「待改点」 */
export function toggleMeetingAction(
  project: IProject,
  recordId: string,
  actionId: string,
): IProject {
  const aux = emptyAux(project);
  return {
    ...project,
    auxiliary: {
      ...aux,
      meetings: aux.meetings.map((m) =>
        m.id === recordId
          ? {
              ...m,
              actions: (m.actions ?? []).map((a) =>
                a.id === actionId ? { ...a, done: !a.done } : a,
              ),
            }
          : m,
      ),
    },
  };
}

/** 把台账里的会关联到 / 取消关联 01 调研 */
export function linkMeeting(project: IProject, recordId: string, linked: boolean): IProject {
  const aux = emptyAux(project);
  return {
    ...project,
    auxiliary: {
      ...aux,
      meetings: aux.meetings.map((m) =>
        m.id === recordId ? { ...m, linkedModule: linked ? 'marketResearch' : undefined } : m,
      ),
    },
  };
}

export function createMeetingRecord(
  values: Record<string, string>,
  origin: IAuxRecord['origin'],
  linked: boolean,
  actions: IMeetingAction[] = [],
): IAuxRecord {
  return {
    id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    values: { ...values },
    files: [],
    origin,
    linkedModule: linked ? 'marketResearch' : undefined,
    actions,
  };
}

/** 把会议列表拼成给 AI / 导出用的结构化纯文本 */
export function buildMeetingsForPrompt(records: IAuxRecord[]): string {
  if (records.length === 0) return '';
  return records
    .map((m) => {
      const v = m.values ?? {};
      const acts = m.actions ?? [];
      const lines = [
        `## ${v.title?.trim() || '会议'}${v.date ? `（${v.date}）` : ''}`,
        v.attendees ? `参会人：${v.attendees}` : '',
        v.ownerVoice ? `老板原话与关键诉求：${v.ownerVoice}` : '',
        v.minutes ? `纪要：\n${v.minutes}` : '',
        v.agenda ? `议题：\n${v.agenda}` : '',
        v.conclusion ? `结论：\n${v.conclusion}` : '',
        v.todos ? `会议待办：\n${v.todos}` : '',
        ...(m.origin !== 'marketResearch'
          ? (m.files ?? []).filter((file) => file.text?.trim()).map((file) => `附件 ${file.name}：\n${file.text}`)
          : []),
      ].filter(Boolean);
      if (acts.length > 0) {
        const doneCount = acts.filter((a) => a.done).length;
        lines.push(
          `本次要改报告的几处（已完成 ${doneCount}/${acts.length}）：\n${acts
            .map((a) => `- [${a.done ? 'x' : ' '}] ${a.text}`)
            .join('\n')}`,
        );
      }
      return lines.join('\n');
    })
    .join('\n\n');
}
