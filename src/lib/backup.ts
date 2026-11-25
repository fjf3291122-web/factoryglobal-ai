// EXPORTS: buildBackupJson, exportBackupFile, importBackupFile, backupFileName, BACKUP_VERSION
import { downloadTextFile } from './export';
import {
  getProjects,
  saveProjects,
  getAssets,
  saveAssets,
  getCategories,
  saveCategories,
  getAssetItems,
  saveAssetItems,
  getTasks,
  saveTasks,
  getMembers,
  saveMembers,
  getMaterials,
  saveMaterials,
} from './storage';
import type { IProject, IAssetLibrary, ICategory } from './types';

const BACKUP_MARK = 'factory-oversea-workbench';

/**
 * 当前备份版本：
 * v1 = 只有项目 + 资产库 + 品类。
 * v2 = 加上六个资产板块条目、任务、成员、素材清单，恢复后不缺件。
 */
export const BACKUP_VERSION = 2;

interface BackupPayload {
  app: string;
  version: number;
  exportedAt: number;
  projects: IProject[];
  assets: IAssetLibrary | null;
  categories?: ICategory[];
  assetItems?: unknown[];
  tasks?: unknown[];
  members?: unknown[];
  materials?: unknown[];
}

/** 备份里装了哪些东西、各多少条 */
export interface IBackupStats {
  projects: number;
  assets: boolean;
  assetItems: number;
  tasks: number;
  members: number;
  materials: number;
}

export interface IBackupImportResult extends IBackupStats {
  /** true = 导入的是 v1 老备份，只恢复项目、资产库与品类 */
  migrated: boolean;
  /** 恢复前自动导出的那份快照文件名，出问题拿它回退 */
  snapshotFile: string;
}

function stamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function backupFileName(): string {
  return `出海工作台备份-${stamp()}.json`;
}

export function buildBackupJson(): string {
  const payload: BackupPayload = {
    app: BACKUP_MARK,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    projects: getProjects(),
    assets: getAssets(),
    categories: getCategories(),
    assetItems: getAssetItems(),
    tasks: getTasks(),
    members: getMembers(),
    materials: getMaterials(),
  };
  return JSON.stringify(payload, null, 2);
}

function counts(payload: Partial<BackupPayload>): IBackupStats {
  const n = (arr: unknown) => (Array.isArray(arr) ? arr.length : 0);
  return {
    projects: n(payload.projects),
    assets: Boolean(payload.assets && typeof payload.assets === 'object'),
    assetItems: n(payload.assetItems),
    tasks: n(payload.tasks),
    members: n(payload.members),
    materials: n(payload.materials),
  };
}

export function exportBackupFile(): IBackupStats {
  const stats = counts({
    projects: getProjects(),
    assets: getAssets(),
    assetItems: getAssetItems(),
    tasks: getTasks(),
    members: getMembers(),
    materials: getMaterials(),
  });
  downloadTextFile(buildBackupJson(), backupFileName(), 'application/json;charset=utf-8');
  return stats;
}

function isProjectLike(value: unknown): value is IProject {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<IProject>;
  return typeof p.id === 'string' && typeof p.name === 'string' && Boolean(p.modules && typeof p.modules === 'object');
}

/** 恢复前先自动存一份当前数据：覆盖是不可逆的，留个回退点 */
function snapshotBeforeRestore(): string {
  const name = `恢复前快照-${stamp()}.json`;
  downloadTextFile(buildBackupJson(), name, 'application/json;charset=utf-8');
  return name;
}

/**
 * 读取备份文件并写回本地存储。
 * 校验失败会抛错，由调用方 toast 提示，不覆盖现有数据。
 * 版本不一致明确报错；v1 老备份按兼容模式只恢复项目、资产库与品类。
 */
export async function importBackupFile(file: File): Promise<IBackupImportResult> {
  const snapshotFile = snapshotBeforeRestore();

  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('文件不是合法的 JSON');
  }

  const payload = parsed as Partial<BackupPayload>;
  if (!Array.isArray(payload.projects) || !payload.projects.every(isProjectLike)) {
    throw new Error('备份文件格式不正确：缺少 projects 数组');
  }

  const version = payload.version;
  if (typeof version !== 'number' || !Number.isFinite(version)) {
    throw new Error('备份缺少版本号，来源不明；请用工作台「数据备份」导出的 .json 恢复');
  }
  if (version > BACKUP_VERSION) {
    throw new Error(
      `备份来自更新版本（v${version}），当前工作台是 v${BACKUP_VERSION}，先升级工作台再恢复`,
    );
  }

  saveProjects(payload.projects as IProject[]);
  const hasAssets = Boolean(payload.assets && typeof payload.assets === 'object');
  if (hasAssets) saveAssets(payload.assets as IAssetLibrary);
  // 品类字典跟着一起恢复，否则项目上的 categoryId 会指向不存在的字典项
  if (Array.isArray(payload.categories) && payload.categories.length > 0) {
    saveCategories(payload.categories as ICategory[]);
  }
  // v2 起一起恢复：资产库条目、任务、成员、素材清单
  if (Array.isArray(payload.assetItems)) saveAssetItems(payload.assetItems);
  if (Array.isArray(payload.tasks)) saveTasks(payload.tasks);
  if (Array.isArray(payload.members)) saveMembers(payload.members);
  if (Array.isArray(payload.materials)) saveMaterials(payload.materials);

  return {
    ...counts(payload),
    migrated: version < BACKUP_VERSION,
    snapshotFile,
  };
}
