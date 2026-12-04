// EXPORTS: FACT_STATUS_META, listFactChecks, addFactCheck, updateFactCheck, setFactStatus, deleteFactCheck, factCounts, researchWarning, type FactInput
import type { FactStatus, IFactCheck, IProject } from './types';

/** 三态：待核实 / 已核实 / 判定不实（F10 定的三态清单） */
export const FACT_STATUS_META: { key: FactStatus; label: string; hint: string }[] = [
  { key: 'pending', label: '待核实', hint: '还没找到来源，报告里先按「待核实」看' },
  { key: 'verified', label: '已核实', hint: '找到来源，能追溯（链接 / 报告名 / 后台截图）' },
  { key: 'false', label: '判定不实', hint: '核过了，这个数 / 这个说法是错的' },
];

const RANK: Record<FactStatus, number> = { pending: 0, verified: 1, false: 2 };

/** 待核实排在最前，同状态下按最近改动倒序 */
export function listFactChecks(project: IProject): IFactCheck[] {
  return (project.factChecks ?? []).map((fact): IFactCheck =>
    fact.status === 'verified' && !fact.source?.trim() ? { ...fact, status: 'pending' } : fact,
  ).sort(
    (a, b) => RANK[a.status] - RANK[b.status] || b.updatedAt - a.updatedAt,
  );
}

export type FactInput = {
  claim: string;
  source?: string;
  note?: string;
  status?: FactStatus;
};

// 项目 updatedAt 是保存时校验的版本号，由 updateProject 写入成功后推进。
export function addFactCheck(project: IProject, input: FactInput): IProject {
  const now = Date.now();
  const item: IFactCheck = {
    id: `fact_${now}_${Math.random().toString(36).slice(2, 5)}`,
    claim: input.claim,
    status: input.status ?? 'pending',
    source: input.source ?? '',
    note: input.note ?? '',
    createdAt: now,
    updatedAt: now,
  };
  return { ...project, factChecks: [item, ...(project.factChecks ?? [])] };
}

export function updateFactCheck(project: IProject, id: string, patch: Partial<FactInput>): IProject {
  const now = Date.now();
  return {
    ...project,
    factChecks: (project.factChecks ?? []).map((f) =>
      f.id === id ? { ...f, ...patch, updatedAt: now } : f,
    ),
  };
}

/** 切状态：切到「已核实」但没来源时，由页面拦一下提示补来源 */
export function setFactStatus(project: IProject, id: string, status: FactStatus): IProject {
  return updateFactCheck(project, id, { status });
}

export function deleteFactCheck(project: IProject, id: string): IProject {
  return {
    ...project,
    factChecks: (project.factChecks ?? []).filter((f) => f.id !== id),
  };
}

export function factCounts(project: IProject): { total: number; pending: number; verified: number; false: number } {
  const list = listFactChecks(project);
  const pending = list.filter((f) => f.status === 'pending').length;
  const verified = list.filter((f) => f.status === 'verified').length;
  const isFalse = list.filter((f) => f.status === 'false').length;
  return { total: list.length, pending, verified, false: isFalse };
}

/** 计数只覆盖人工登记的项目清单。零条也保留核实提示。 */
export function researchWarning(project: IProject) {
  const counts = factCounts(project);
  return {
    summary: `项目清单 · 待核实 ${counts.pending} 条 · 判定不实 ${counts.false} 条`,
    guidance: '清单只统计已登记的说法。对外使用前，请逐项核对数据和结论的原始来源、统计口径与适用范围。'
      + (counts.false ? '请删除或更正已判定不实的内容。' : ''),
  };
}
