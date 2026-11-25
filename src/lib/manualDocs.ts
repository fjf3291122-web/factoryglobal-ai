// EXPORTS: MANUAL_GROUPS, MANUAL_GROUP_LABEL, listManualDocs, addManualDocs, deleteManualDoc, manualDocCounts
import type { IManualDoc, IProject, ManualGroup } from './types';

/**
 * 四个分组。按 F11 的口径：手册只放文档类，图片与视频一律进侧边栏「素材库」，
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
    updatedAt: now,
  };
}

export function deleteManualDoc(project: IProject, id: string): IProject {
  return {
    ...project,
    manualDocs: listManualDocs(project).filter((d) => d.id !== id),
    updatedAt: Date.now(),
  };
}

/** 每组几份 + 总字数（正文已截断过，字数只算存下来的） */
export function manualDocCounts(docs: IManualDoc[]): Record<ManualGroup, number> & { total: number; chars: number } {
  const base: Record<ManualGroup, number> = { catalog: 0, spec: 0, cert: 0, quote: 0 };
  let chars = 0;
  for (const d of docs) {
    base[d.group] += 1;
    chars += d.text.length;
  }
  return { ...base, total: docs.length, chars };
}
