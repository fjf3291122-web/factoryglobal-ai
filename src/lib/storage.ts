// EXPORTS: PROJECTS_KEY, ASSETS_KEY, ASSET_ITEMS_KEY, CATEGORIES_KEY, ACCOUNT_CARDS_KEY, ACCOUNT_CHECKLIST_KEY, CREDENTIALS_KEY, MEMBERS_KEY, TASKS_KEY, MATERIALS_KEY, getProjects, saveProjects, getAssets, saveAssets, getAssetItems, saveAssetItems, getCategories, saveCategories, getAccountCards, saveAccountCards, getAccountChecklist, saveAccountChecklist, getCredentials, saveCredentials, getMembers, saveMembers, getTasks, saveTasks, getMaterials, saveMaterials
import { scopedStorage } from '@lark-apaas/client-toolkit-lite';
import type { IProject, IAssetLibrary, ICategory } from './types';

const PROJECTS_KEY = 'factory_oversea_projects';
const ASSETS_KEY = 'factory_oversea_assets';
const ASSET_ITEMS_KEY = 'factory_oversea_asset_items';
const CATEGORIES_KEY = 'factory_oversea_categories';
/** 03 账号资料卡（按项目存） */
const ACCOUNT_CARDS_KEY = 'factory_oversea_account_cards';
/** 03 主页搭建清单模板（按项目存，可自己增删改） */
const ACCOUNT_CHECKLIST_KEY = 'factory_oversea_account_checklist';
/** 03 登录凭据：单独一个 key，不随项目导出、不进备份、不进 AI 上下文 */
const CREDENTIALS_KEY = 'factory_oversea_account_credentials';
/** 团队工作台 · 成员名册（全局共用，一个项目可挂多个人） */
const MEMBERS_KEY = 'factory_oversea_members';
/** 团队工作台 · 任务与进展记录（跨项目一份，按 projectId 过滤） */
const TASKS_KEY = 'factory_oversea_tasks';
/** 素材库 · 素材登记（跨项目共享；图片/视频本体由本机文件服务保存） */
const MATERIALS_KEY = 'factory_oversea_materials';

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    scopedStorage.setItem(key, value);
  } catch (error) {
    const message = '浏览器本地数据空间已满。原件已改存本机文件库，请先清理旧的图片附件或导出备份后再保存。';
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('workbench:storage-error', { detail: { message, key } }));
    }
    const wrapped = new Error(message);
    wrapped.cause = error;
    throw wrapped;
  }
}

// 转任务时同时写回任务和来源，第二次写失败则恢复第一次写入前的值。
export function restoreStorageEntries(entries: [string, unknown][]) {
  const before = entries.map(([key]) => scopedStorage.getItem(key));
  let written = 0;
  try {
    for (const [key, value] of entries) {
      writeStorage(key, JSON.stringify(value));
      written++;
    }
  } catch (error) {
    while (written > 0) {
      const i = --written;
      const value = before[i];
      if (value == null) scopedStorage.removeItem(entries[i][0]);
      else writeStorage(entries[i][0], value);
    }
    throw error;
  }
}

export function getProjects(): IProject[] {
  const raw = scopedStorage.getItem(PROJECTS_KEY);
  return safeParse<IProject[]>(raw, []);
}

export function saveProjects(projects: IProject[]): void {
  writeStorage(PROJECTS_KEY, JSON.stringify(projects));
}

export function getAssets(): IAssetLibrary | null {
  const raw = scopedStorage.getItem(ASSETS_KEY);
  return safeParse<IAssetLibrary | null>(raw, null);
}

export function saveAssets(assets: IAssetLibrary): void {
  writeStorage(ASSETS_KEY, JSON.stringify(assets));
}

/** 资产库 6 板块的统一条目列表（跨项目共享的知识型资产） */
export function getAssetItems(): unknown[] {
  const raw = scopedStorage.getItem(ASSET_ITEMS_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveAssetItems(items: unknown[]): void {
  writeStorage(ASSET_ITEMS_KEY, JSON.stringify(items));
}

/** 品类字典（两级：大行业 → 子类目），跨项目共享 */
export function getCategories(): ICategory[] {
  const raw = scopedStorage.getItem(CATEGORIES_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? (parsed as ICategory[]) : [];
}

export function saveCategories(list: ICategory[]): void {
  writeStorage(CATEGORIES_KEY, JSON.stringify(list));
}

/** 账号资料卡：按项目分组存，读取时自行按 projectId 过滤 */
export function getAccountCards(): unknown[] {
  const raw = scopedStorage.getItem(ACCOUNT_CARDS_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveAccountCards(items: unknown[]): void {
  writeStorage(ACCOUNT_CARDS_KEY, JSON.stringify(items));
}

/** 主页搭建清单模板：按项目分组存 `{ [projectId]: item[] }` */
export function getAccountChecklist(): unknown {
  const raw = scopedStorage.getItem(ACCOUNT_CHECKLIST_KEY);
  return safeParse<unknown>(raw, {});
}

export function saveAccountChecklist(map: unknown): void {
  writeStorage(ACCOUNT_CHECKLIST_KEY, JSON.stringify(map));
}

/** 登录凭据：独立 key，刻意不与项目数据混存，避免被导出逻辑带走 */
export function getCredentials(): unknown[] {
  const raw = scopedStorage.getItem(CREDENTIALS_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveCredentials(items: unknown[]): void {
  writeStorage(CREDENTIALS_KEY, JSON.stringify(items));
}

/** 成员名册 */
export function getMembers(): unknown[] {
  const raw = scopedStorage.getItem(MEMBERS_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveMembers(items: unknown[]): void {
  writeStorage(MEMBERS_KEY, JSON.stringify(items));
}

/** 任务与进展 */
export function getTasks(): unknown[] {
  const raw = scopedStorage.getItem(TASKS_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveTasks(items: unknown[]): void {
  writeStorage(TASKS_KEY, JSON.stringify(items));
}

/** 素材库：跨项目共享的素材登记（图片/视频保存文件引用） */
export function getMaterials(): unknown[] {
  const raw = scopedStorage.getItem(MATERIALS_KEY);
  const parsed = safeParse<unknown>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveMaterials(items: unknown[]): void {
  writeStorage(MATERIALS_KEY, JSON.stringify(items));
}

export {
  PROJECTS_KEY,
  ASSETS_KEY,
  ASSET_ITEMS_KEY,
  CATEGORIES_KEY,
  ACCOUNT_CARDS_KEY,
  ACCOUNT_CHECKLIST_KEY,
  CREDENTIALS_KEY,
  MEMBERS_KEY,
  TASKS_KEY,
  MATERIALS_KEY,
};
