import { manualBodyText } from './manualOcrText.ts';
// EXPORTS: MANUAL_GROUPS, MANUAL_GROUP_LABEL, listManualDocs, addManualDocs, deleteManualDoc, manualDocCounts
import type { IManualDoc, IProject, ManualGroup } from './types';

/**
 * 四个分组。按 F11 的口径：手册只放文档类，宣传图片与视频进侧边栏「素材库」，
 * 所以第四组不再收产品图，改成报价单 / 说明书这类也会发给客户的文档。
 */
export const MANUAL_GROUPS: { key: ManualGroup; label: string; hint: string }[] = [
  {
    key: 'catalog',
    label: '产品目录册',
    hint: '完整目录册、单系列册子',
  },
  {
    key: 'spec',
    label: '参数与选型表',
    hint: '规格参数、型号对照、安装尺寸',
  },
  {
    key: 'cert',
    label: '认证与检测证书',
    hint: 'CE / RoHS / ISO 与检测报告，合规页要用',
  },
  {
    key: 'quote',
    label: '报价单与说明书',
    hint: '报价单、安装说明、包装清单',
  },
];

export const MANUAL_GROUP_LABEL: Record<ManualGroup, string> = {
  catalog: '产品目录册',
  spec: '参数与选型表',
  cert: '认证与检测证书',
  quote: '报价单与说明书',
};

export function listManualDocs(project: IProject): IManualDoc[] {
  return project.manualDocs ?? [];
}

/** Snapshot the live FileList before clearing its input element. */
export function snapshotSelectedFiles(input: HTMLInputElement): File[] {
  const files = Array.from(input.files ?? []);
  input.value = '';
  return files;
}

export class ManualNoteConflict extends Error {
  current: string;
  constructor(current: string) {
    super('这份资料的备注已在其他页面更改，请先核对。');
    this.current = current;
  }
}

// expected 必须来自打开编辑框时的快照，不能随页面刷新一起更新。
export function setManualNote(project: IProject, id: string, expected: string, draft: string): IProject {
  const docs = listManualDocs(project);
  const target = docs.find(doc => doc.id === id);
  if (!target) throw new Error('这份资料已移除，请先复制草稿。');
  const current = target.note ?? '';
  const note = draft.trim();
  if (current !== expected && current !== note) throw new ManualNoteConflict(current);
  return { ...project, manualDocs: docs.map(doc => doc === target ? { ...doc, note } : doc) };
}

/** UTC 午夜仅用于两个日历日相减，避免本地夏令时造成一天不足 24 小时。 */
function calendarStamp(value?: string): number {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const stamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value ? stamp : NaN;
}

export function certificateDaysLeft(expiresOn: string | undefined, today: string): number | null {
  const days = (calendarStamp(expiresOn) - calendarStamp(today)) / 86400000;
  return Number.isFinite(days) ? days : null;
}

export function certificateLabel(days: number | null): string {
  if (days === null) return '有效期待核实';
  if (days < 0) return '已过期';
  if (days === 0) return '今天到期';
  return days <= 30 ? days + ' 天后到期' : '有效';
}

export function setCertificateExpiry(project: IProject, id: string, expected: string | undefined, value: string): IProject {
  const docs = listManualDocs(project);
  const cert = docs.find(doc => doc.id === id && doc.group === 'cert');
  if (!cert) throw new Error('此证书已移除，请重新打开手册。');
  if (cert.expiresOn !== expected) throw new Error('有效期已被修改，请重新打开证书核对。');
  if (value && !Number.isFinite(calendarStamp(value))) throw new Error('请填写有效的到期日期。');
  return { ...project, manualDocs: docs.map(doc => doc === cert ? { ...doc, expiresOn: value || undefined } : doc) };
}

export function manualSelection(project: IProject, today: string) {
  const models = (project.productCards ?? []).filter(card => card.reviewedAt != null && !card.discontinued);
  const certificates = listManualDocs(project).filter(doc => {
    if (doc.group !== 'cert') return false;
    const days = certificateDaysLeft(doc.expiresOn, today);
    return days !== null && days >= 0;
  });
  return { models, certificates };
}

/** 批量入库（上传多个文件时只写一次项目，避免逐条刷新） */
export function addManualDocs(
  project: IProject,
  docs: Omit<IManualDoc, 'id' | 'createdAt'>[],
): IProject {
  const now = Date.now();
  const created: IManualDoc[] = docs.map((d, i) => ({
    ...d,
    id: `doc_${now}_${i}_${Math.random().toString(36).slice(2, 5)}`,
    createdAt: now,
  }));
  return {
    ...project,
    manualDocs: [...created, ...listManualDocs(project)],
  };
}

export function deleteManualDoc(project: IProject, id: string): IProject {
  return {
    ...project,
    manualDocs: listManualDocs(project).filter((d) => d.id !== id),
  };
}

/** 每组几份 + 总字数（正文已截断过，字数只算存下来的） */
export function manualDocCounts(docs: IManualDoc[]): Record<ManualGroup, number> & { total: number; chars: number } {
  const base: Record<ManualGroup, number> = { catalog: 0, spec: 0, cert: 0, quote: 0 };
  let chars = 0;
  for (const d of docs) {
    base[d.group] += 1;
    chars += manualBodyText(d.text).length;
  }
  return { ...base, total: docs.length, chars };
}
