// EXPORTS: ensureCategories, listAllCategories, topCategories, childrenOf, categoryOptions, subcategoryOptions, categoryPathOptions, addCategory, renameCategory, removeCategory, absorbLegacyValues, categoryPathOf, categoryLabelOf, categoryIdByPath
import { scopedStorage } from '@lark-apaas/client-toolkit-lite';
import { getCategories, saveCategories } from './storage';
import { listAssetItems, upsertAssetItem } from './assetItems';
import type { ICategory } from './types';

const MIGRATED_KEY = 'factory_oversea_categories_migrated';
/** 条目里带品类语义的字段 key */
const CATEGORY_FIELD_KEYS = ['industry', 'category'];

/** 首次使用的种子：家电 / 卫浴 / 清洁设备 / 通用，带常用子类目 */
const SEED: { name: string; children: string[] }[] = [
  { name: '家电', children: ['咖啡机', '电动扫地车', '雷达'] },
  { name: '卫浴', children: ['龙头', '淋浴系统'] },
  { name: '清洁设备', children: [] },
  { name: '通用', children: [] },
];

function newId(): string {
  return `cat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** 去掉首尾空白与空段，统一用「 · 」连接 */
function normalizePath(value: string): string {
  return value
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' · ');
}

function persist(list: ICategory[]): void {
  saveCategories(list);
}

/** 字典没建过就先铺种子；首次还会把条目里的旧写法并进来 */
export function ensureCategories(): ICategory[] {
  let list = getCategories();
  if (list.length === 0) {
    const now = Date.now();
    list = [];
    SEED.forEach((top, ti) => {
      const topId = newId();
      list.push({ id: topId, name: top.name, parentId: null, order: ti, createdAt: now, updatedAt: now });
      top.children.forEach((child, ci) => {
        list.push({
          id: newId(),
          name: child,
          parentId: topId,
          order: ci,
          createdAt: now,
          updatedAt: now,
        });
      });
    });
    persist(list);
  }
  if (!scopedStorage.getItem(MIGRATED_KEY)) {
    absorbLegacyValues();
    scopedStorage.setItem(MIGRATED_KEY, '1');
  }
  return getCategories();
}

/** 读出字典并按 order 排好（顶层在前，每层内部按 order） */
export function listAllCategories(): ICategory[] {
  return ensureCategories().slice().sort((a, b) => {
    if (a.parentId === b.parentId) return a.order - b.order;
    return (a.parentId || '').localeCompare(b.parentId || '');
  });
}

export function topCategories(): ICategory[] {
  return listAllCategories()
    .filter((c) => !c.parentId)
    .sort((a, b) => a.order - b.order);
}

export function childrenOf(parentId: string): ICategory[] {
  return listAllCategories()
    .filter((c) => c.parentId === parentId)
    .sort((a, b) => a.order - b.order);
}

/** 大行业名称，给单选/多选档位用 */
export function categoryOptions(): string[] {
  return topCategories().map((c) => c.name);
}

/** 某个大行业下的子类目名称 */
export function subcategoryOptions(parentName: string): string[] {
  if (!parentName) return [];
  const parent = listAllCategories().find((c) => !c.parentId && c.name === parentName);
  return parent ? childrenOf(parent.id).map((c) => c.name) : [];
}

/** 全路径选项：「家电 · 咖啡机」「家电」，给需要细到子类目的字段用 */
export function categoryPathOptions(): string[] {
  const out: string[] = [];
  topCategories().forEach((top) => {
    out.push(top.name);
    childrenOf(top.id).forEach((child) => out.push(`${top.name} · ${child.name}`));
  });
  return out;
}

/** 一条记录里的品类值 → 规范化路径（「家电 · 咖啡机」） */
export function categoryPathOf(value: string): string {
  return normalizePath(value);
}

/** 按字典 id 取展示名：子类目显示「大行业 · 子类目」，顶层只显示自己；空 / 失效返回 '' */
export function categoryLabelOf(id?: string | null): string {
  if (!id) return '';
  const list = listAllCategories();
  const item = list.find((c) => c.id === id);
  if (!item) return '';
  if (!item.parentId) return item.name;
  const parent = list.find((c) => c.id === item.parentId);
  return parent ? `${parent.name} · ${item.name}` : item.name;
}

/** 反查：给「家电」或「家电 · 咖啡机」这样的路径，找出字典里的 id（找不到返回空串） */
export function categoryIdByPath(path: string): string {
  const clean = normalizePath(path);
  if (!clean) return '';
  const list = listAllCategories();
  const parts = clean.split(' · ');
  if (parts.length === 1) return list.find((c) => !c.parentId && c.name === parts[0])?.id || '';
  const top = list.find((c) => !c.parentId && c.name === parts[0]);
  if (!top) return '';
  return list.find((c) => c.parentId === top.id && c.name === parts[1])?.id || '';
}

export function addCategory(
  name: string,
  parentId: string | null,
): { ok: boolean; message?: string; id?: string } {
  const clean = name.trim();
  if (!clean) return { ok: false, message: '名字不能为空' };
  const list = listAllCategories();
  const siblings = list.filter((c) => c.parentId === parentId);
  if (siblings.some((c) => c.name === clean)) {
    return { ok: false, message: `${parentId ? '这个大类下' : '顶层'}已经有「${clean}」` };
  }
  const now = Date.now();
  const item: ICategory = {
    id: newId(),
    name: clean,
    parentId,
    order: siblings.length,
    createdAt: now,
    updatedAt: now,
  };
  persist([...list, item]);
  return { ok: true, id: item.id };
}

/** 改名：字典改完同步回写已有条目里对应的那一段，避免筛选对不上 */
export function renameCategory(id: string, name: string): { ok: boolean; message?: string } {
  const clean = name.trim();
  if (!clean) return { ok: false, message: '名字不能为空' };
  const list = listAllCategories();
  const target = list.find((c) => c.id === id);
  if (!target) return { ok: false, message: '这条品类不存在' };
  const siblings = list.filter((c) => c.parentId === target.parentId && c.id !== id);
  if (siblings.some((c) => c.name === clean)) {
    return { ok: false, message: `同级已经有「${clean}」` };
  }
  const oldName = target.name;
  const newList = list.map((c) => (c.id === id ? { ...c, name: clean, updatedAt: Date.now() } : c));
  persist(newList);
  if (oldName !== clean) rewriteItemFieldValue(oldName, clean);
  return { ok: true };
}

/** 删除：顶层会连带删掉下面的子类目；条目里的旧值保留（不删用户数据） */
export function removeCategory(id: string): { ok: boolean; message?: string } {
  const list = listAllCategories();
  if (!list.some((c) => c.id === id)) return { ok: false, message: '这条品类不存在' };
  const keep = list.filter((c) => c.id !== id && c.parentId !== id);
  persist(keep);
  return { ok: true };
}

/** 把已有条目里自由输入的行业/品类写法并进字典（老的自由文本也能筛出来） */
export function absorbLegacyValues(): void {
  const items = listAssetItems();
  const list = getCategories();
  const topByName = new Map(list.filter((c) => !c.parentId).map((c) => [c.name, c]));
  const childKey = new Set(list.filter((c) => c.parentId).map((c) => `${c.parentId}::${c.name}`));
  let changed = false;
  const now = Date.now();

  items.forEach((item) => {
    CATEGORY_FIELD_KEYS.forEach((key) => {
      const raw = (item.fields[key] || '').trim();
      if (!raw) return;
      normalizePath(raw)
        .split(' · ')
        .forEach((part) => {
          if (topByName.has(part)) return;
          const top: ICategory = {
            id: newId(),
            name: part,
            parentId: null,
            order: topByName.size,
            createdAt: now,
            updatedAt: now,
          };
          list.push(top);
          topByName.set(part, top);
          changed = true;
          childKey.add(`${top.id}::${part}`);
        });
      // 「家电 · 咖啡机」这种两级写法：补挂子类目
      const parts = normalizePath(raw).split(' · ');
      if (parts.length === 2) {
        const top = topByName.get(parts[0]);
        if (top && !childKey.has(`${top.id}::${parts[1]}`)) {
          list.push({
            id: newId(),
            name: parts[1],
            parentId: top.id,
            order: 0,
            createdAt: now,
            updatedAt: now,
          });
          childKey.add(`${top.id}::${parts[1]}`);
          changed = true;
        }
      }
    });
  });

  if (changed) persist(list);
}

/** 改名后回写条目：只动 industry / category，按「 · 」分段替换 */
function rewriteItemFieldValue(oldName: string, newName: string): void {
  const items = listAssetItems();
  items.forEach((item) => {
    let changed = false;
    const fields = { ...item.fields };
    CATEGORY_FIELD_KEYS.forEach((key) => {
      const value = fields[key];
      if (!value) return;
      const parts = value.split('·').map((s) => s.trim());
      if (!parts.includes(oldName)) return;
      fields[key] = parts.map((p) => (p === oldName ? newName : p)).filter(Boolean).join(' · ');
      changed = true;
    });
    if (changed) upsertAssetItem({ id: item.id, section: item.section, fields });
  });
}
