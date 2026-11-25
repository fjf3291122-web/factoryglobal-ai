// EXPORTS: MATERIAL_KINDS, MATERIAL_LICENSES, listMaterials, addMaterial, updateMaterial, deleteMaterial, materialCounts, expiryState, expiryDays, filterMaterials, tagCounts, type MaterialInput
import { getMaterials, saveMaterials } from './storage';
import type { IMaterial, MaterialKind, MaterialLicense } from './types';

export const MATERIAL_KINDS: { key: MaterialKind; label: string; hint: string }[] = [
  { key: 'image', label: '图片', hint: '封面、产品图、场景照——可上传到本机文件库或登记链接' },
  { key: 'video', label: '视频', hint: '成片、素材片段——可上传到本机文件库或登记链接' },
  { key: 'file', label: '文件', hint: 'PDF、Word、Excel、压缩包等原文件——保存到本机文件库' },
  { key: 'text', label: '文本', hint: '文案、标题、口播稿，正文直接存在这里' },
];

/** 授权三态，对外用之前一眼能判断能不能发 */
export const MATERIAL_LICENSES: { key: MaterialLicense; label: string; hint: string }[] = [
  { key: 'commercial', label: '可商用', hint: '能对外投放、能进广告素材' },
  { key: 'internal', label: '仅内部参考', hint: '只能内部看，不对外发' },
  { key: 'unknown', label: '未确认', hint: '来源不明，用之前必须先确认' },
];

function read(): IMaterial[] {
  return getMaterials() as IMaterial[];
}

function write(list: IMaterial[]): IMaterial[] {
  saveMaterials(list);
  return list;
}

/** 最近更新的排前面（新登记的排最前） */
export function listMaterials(): IMaterial[] {
  return [...read()].sort((a, b) => b.updatedAt - a.updatedAt);
}

export type MaterialInput = Omit<IMaterial, 'id' | 'createdAt' | 'updatedAt'>;

export function addMaterial(input: MaterialInput): IMaterial[] {
  const now = Date.now();
  const item: IMaterial = { ...input, id: `mat_${now}_${Math.random().toString(36).slice(2, 5)}`, createdAt: now, updatedAt: now };
  return write([item, ...read()]);
}

export function updateMaterial(id: string, patch: Partial<MaterialInput>): IMaterial[] {
  const now = Date.now();
  return write(read().map((m) => (m.id === id ? { ...m, ...patch, updatedAt: now } : m)));
}

export function deleteMaterial(id: string): IMaterial[] {
  return write(read().filter((m) => m.id !== id));
}

export function materialCounts(list: IMaterial[]): {
  total: number;
  commercial: number;
  internal: number;
  unknown: number;
  expiring: number;
  expired: number;
} {
  let commercial = 0;
  let internal = 0;
  let unknown = 0;
  let expiring = 0;
  let expired = 0;
  for (const m of list) {
    if (m.license === 'commercial') commercial += 1;
    else if (m.license === 'internal') internal += 1;
    else unknown += 1;
    const st = expiryState(m.expiresAt);
    if (st === 'soon') expiring += 1;
    if (st === 'expired') expired += 1;
  }
  return { total: list.length, commercial, internal, unknown, expiring, expired };
}

/** 距到期还有几天：空 = NaN，已过期 = 负数 */
export function expiryDays(expiresAt: string): number {
  if (!expiresAt) return NaN;
  const today = new Date();
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((new Date(`${expiresAt}T00:00:00`).getTime() - t) / 86400000);
}

/** none = 没填到期日；ok = 还早；soon = 30 天内；expired = 已过期 */
export function expiryState(expiresAt: string): 'none' | 'ok' | 'soon' | 'expired' {
  const n = expiryDays(expiresAt);
  if (Number.isNaN(n)) return 'none';
  if (n < 0) return 'expired';
  if (n <= 30) return 'soon';
  return 'ok';
}

export type MaterialFilter = {
  q: string;
  kind: MaterialKind | 'all';
  license: MaterialLicense | 'all';
  expiringOnly: boolean;
};

export function filterMaterials(list: IMaterial[], f: MaterialFilter): IMaterial[] {
  const q = f.q.trim().toLowerCase();
  return list.filter((m) => {
    if (f.kind !== 'all' && m.kind !== f.kind) return false;
    if (f.license !== 'all' && m.license !== f.license) return false;
    if (f.expiringOnly && expiryState(m.expiresAt) !== 'soon' && expiryState(m.expiresAt) !== 'expired') return false;
    if (!q) return true;
    const hay = [m.title, m.text, m.source, m.licenseScope, m.note, m.url, ...m.tags].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

/** 标签聚合：按出现次数倒序 */
export function tagCounts(list: IMaterial[]): { tag: string; count: number }[] {
  const map = new Map<string, number>();
  for (const m of list) for (const t of m.tags) map.set(t, (map.get(t) ?? 0) + 1);
  return [...map.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
}
