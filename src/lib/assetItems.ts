// EXPORTS: IAssetItem, listAssetItems, countBySection, upsertAssetItem, deleteAssetItem, exportSectionMarkdown
import { getAssetItems, saveAssetItems } from './storage';

/** 资产库单条记录：6 个板块共用一套结构，字段值按各板块的 formFields 存 */
export interface IAssetItem {
  id: string;
  /** 所属板块 key：industry / playbook / scripts / cases / competitors / glossary */
  section: string;
  /** 字段值，key 与 sections.ts 里 formFields 的 key 对应 */
  fields: Record<string, string>;
  createdAt: number;
  updatedAt: number;
}

function normalize(raw: unknown): IAssetItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.section !== 'string') return null;
  const fields: Record<string, string> = {};
  if (o.fields && typeof o.fields === 'object') {
    for (const [k, v] of Object.entries(o.fields as Record<string, unknown>)) {
      if (typeof v === 'string') fields[k] = v;
    }
  }
  const createdAt = typeof o.createdAt === 'number' ? o.createdAt : Date.now();
  const updatedAt = typeof o.updatedAt === 'number' ? o.updatedAt : createdAt;
  return { id: o.id, section: o.section, fields, createdAt, updatedAt };
}

function readAll(): IAssetItem[] {
  return getAssetItems()
    .map(normalize)
    .filter((x): x is IAssetItem => x !== null);
}

/** 某板块的条目，按更新时间倒序 */
export function listAssetItems(section?: string): IAssetItem[] {
  const all = readAll();
  const list = section ? all.filter((i) => i.section === section) : all;
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 6 个板块各自有多少条，用于资产库概览 */
export function countBySection(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of readAll()) {
    out[item.section] = (out[item.section] || 0) + 1;
  }
  return out;
}

/** 新增或更新一条（带 id 就更新），返回最终写入的条目 */
export function upsertAssetItem(input: {
  id?: string;
  section: string;
  fields: Record<string, string>;
}): IAssetItem {
  const all = readAll();
  const now = Date.now();

  if (input.id) {
    const found = all.find((i) => i.id === input.id);
    if (found) {
      found.fields = input.fields;
      found.updatedAt = now;
      saveAssetItems(all);
      return found;
    }
  }

  const item: IAssetItem = {
    id: `asset_${now}_${Math.random().toString(36).slice(2, 8)}`,
    section: input.section,
    fields: input.fields,
    createdAt: now,
    updatedAt: now,
  };
  saveAssetItems([item, ...all]);
  return item;
}

export function deleteAssetItem(id: string): void {
  saveAssetItems(readAll().filter((i) => i.id !== id));
}

/** 把一个板块的全部条目导出成 Markdown（给用户存档 / 交接） */
export function exportSectionMarkdown(
  sectionLabel: string,
  items: IAssetItem[],
  fields: { key: string; label: string }[],
  titleOf: (values: Record<string, string>) => string,
  extraLines?: (item: IAssetItem) => string[],
): string {
  const stamp = new Date().toLocaleString('zh-CN', { hour12: false });
  const lines: string[] = [`# 资产库 · ${sectionLabel}`, '', `共 ${items.length} 条 · 导出时间 ${stamp}`, ''];

  items.forEach((item, idx) => {
    lines.push(`## ${idx + 1}. ${titleOf(item.fields) || '未命名'}`);
    for (const f of fields) {
      const value = (item.fields[f.key] || '').trim();
      if (!value) continue;
      if (value.includes('\n')) {
        lines.push('', `**${f.label}**`, '', value, '');
      } else {
        lines.push(`- ${f.label}：${value}`);
      }
    }
    if (extraLines) {
      const extra = extraLines(item);
      if (extra.length > 0) {
        lines.push('');
        lines.push(...extra);
      }
    }
    lines.push('');
  });

  return lines.join('\n');
}
