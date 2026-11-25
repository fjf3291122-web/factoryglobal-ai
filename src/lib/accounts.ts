// EXPORTS: IAccountCard, IMaintenanceLog, ICredential, IChecklistItem, ACCOUNT_PLATFORMS, CREDENTIAL_PLATFORMS, TWO_FACTOR_OPTIONS, SETUP_CHECKLIST, ACCOUNT_STATUS, secretModeLabel, listAccountCards, upsertAccountCard, deleteAccountCard, listChecklist, saveChecklist, addChecklistItem, updateChecklistItem, removeChecklistItem, listCredentials, upsertCredential, deleteCredential
import {
  getAccountCards,
  getAccountChecklist,
  getCredentials,
  saveAccountCards,
  saveAccountChecklist,
  saveCredentials,
} from './storage';
import { touchProjectModule } from './projects';
import { SAMPLE_ACCOUNT_CARDS, SAMPLE_CREDENTIALS, isSampleProjectId } from './sample';

/** 维护记录的一条：日期 + 这次做了什么 */
export interface IMaintenanceLog {
  id: string;
  /** yyyy-mm-dd，可为空（旧数据没写日期） */
  date: string;
  text: string;
}

/** 03 账号资料卡：每个平台一张，按项目存 */
export interface IAccountCard {
  id: string;
  projectId: string;
  /** 平台名，可自定义 */
  platform: string;
  /** 账号名 / handle */
  handle: string;
  /** 主页链接 */
  url: string;
  /** 头像的本机文件引用或外部链接 */
  avatarUrl: string;
  /** 简介（含关键词与联系方式） */
  bio: string;
  owner: string;
  /** 开通日期 yyyy-mm-dd */
  openedAt: string;
  status: AccountStatus;
  /** 已勾选的搭建清单项 key */
  checklist: string[];
  /** 维护记录（结构化条目，新的在前） */
  maintenanceLogs: IMaintenanceLog[];
  /** 维护记录的纯文本镜像（给导出 / 旧数据留的口子） */
  maintenance: string;
  createdAt: number;
  updatedAt: number;
}

export type AccountStatus = '未开通' | '已开通' | '受限' | '停用';

export const ACCOUNT_STATUS: AccountStatus[] = ['未开通', '已开通', '受限', '停用'];

export const ACCOUNT_PLATFORMS = [
  'LinkedIn',
  'Instagram',
  'TikTok',
  'YouTube',
  'Facebook',
  'Pinterest',
  'X',
  '独立站',
  'WhatsApp Business',
  'Google 商家',
];

/** 主页搭建清单项：项目级模板，可自己加、改、删 */
export interface IChecklistItem {
  key: string;
  label: string;
  hint: string;
}

/** 默认六项：只在项目里第一次打开清单时写入，之后完全由用户自己维护 */
export const SETUP_CHECKLIST: IChecklistItem[] = [
  { key: 'avatar', label: '头像与封面符合规范', hint: '清晰 logo、同色系封面、不含侵权元素' },
  { key: 'bio', label: '简介写好', hint: '含产品关键词 + 联系方式 + 一句信任背书' },
  { key: 'pinned', label: '置顶内容设好', hint: '置顶最能证明实力的那条（案例 / 工厂实拍）' },
  { key: 'contact', label: '联系方式 / 落地页挂上', hint: '邮箱、WhatsApp、独立站链接' },
  { key: 'firstPosts', label: '首批 3 条内容已发', hint: '避免空号，先铺工厂、产品、案例各一条' },
  { key: 'verified', label: '主页信息核对无误', hint: '国家、品类、语言与目标市场一致' },
];

function checklistKey(): string {
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** 读某项目的清单模板；第一次读不到时落默认六项并保存 */
export function listChecklist(projectId: string): IChecklistItem[] {
  const map = getAccountChecklist();
  const obj = map && typeof map === 'object' ? (map as Record<string, unknown>) : {};
  const raw = obj[projectId];
  if (Array.isArray(raw)) {
    const items = raw
      .map((it) => {
        if (!it || typeof it !== 'object') return null;
        const o = it as Record<string, unknown>;
        if (typeof o.key !== 'string' || typeof o.label !== 'string') return null;
        return { key: o.key, label: o.label, hint: typeof o.hint === 'string' ? o.hint : '' };
      })
      .filter((x): x is IChecklistItem => x !== null);
    if (items.length > 0) return items;
  }
  const seeded = SETUP_CHECKLIST.map((i) => ({ ...i }));
  obj[projectId] = seeded;
  saveAccountChecklist(obj);
  return seeded;
}

export function saveChecklist(projectId: string, items: IChecklistItem[]): void {
  const map = getAccountChecklist();
  const obj = map && typeof map === 'object' ? (map as Record<string, unknown>) : {};
  obj[projectId] = items;
  saveAccountChecklist(obj);
  touchProjectModule(projectId, 'accountSetup');
}

export function addChecklistItem(projectId: string, label: string, hint = ''): IChecklistItem[] {
  const items = [...listChecklist(projectId), { key: checklistKey(), label: label.trim(), hint: hint.trim() }];
  saveChecklist(projectId, items);
  return items;
}

export function updateChecklistItem(
  projectId: string,
  key: string,
  patch: Partial<Pick<IChecklistItem, 'label' | 'hint'>>,
): IChecklistItem[] {
  const items = listChecklist(projectId).map((it) =>
    it.key === key
      ? {
          ...it,
          label: patch.label !== undefined ? patch.label : it.label,
          hint: patch.hint !== undefined ? patch.hint : it.hint,
        }
      : it,
  );
  saveChecklist(projectId, items);
  return items;
}

/** 删一项：同时把它从该项目所有账号卡的勾选记录里摘掉，避免统计虚高 */
export function removeChecklistItem(projectId: string, key: string): IChecklistItem[] {
  const items = listChecklist(projectId).filter((it) => it.key !== key);
  saveChecklist(projectId, items);

  const cards = getAccountCards()
    .map(normalizeCard)
    .filter((x): x is IAccountCard => x !== null);
  const touched = cards.map((c) =>
    c.projectId === projectId && c.checklist.includes(key)
      ? { ...c, checklist: c.checklist.filter((k) => k !== key) }
      : c,
  );
  if (touched.some((c, i) => c !== cards[i])) saveAccountCards(touched);
  return items;
}

/** 登录凭据：与资料卡分开存，凭据单独一个 key */
export interface ICredential {
  id: string;
  projectId: string;
  platform: string;
  /** 登录账号 */
  account: string;
  /** pointer = 只记密码放在哪；plain = 明文记在本机（风险自担） */
  secretMode: 'pointer' | 'plain';
  /** 密码本体的密文/明文，或取密位置说明 */
  secretValue: string;
  twoFactor: string;
  owner: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export const CREDENTIAL_PLATFORMS = [
  'LinkedIn',
  'Instagram',
  'TikTok',
  'YouTube',
  'Facebook',
  '独立站后台',
  'Google Ads',
  '企业邮箱',
  'WhatsApp Business',
  '其他',
];

export const TWO_FACTOR_OPTIONS = ['无', '短信', '邮箱', '验证器 App', '备用码', '未定'];

export function secretModeLabel(mode: 'pointer' | 'plain'): string {
  return mode === 'pointer' ? '只记位置' : '明文存本机';
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function normalizeMaintLog(raw: unknown): IMaintenanceLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const text = str(o.text).trim();
  if (!text) return null;
  return {
    id: typeof o.id === 'string' && o.id ? o.id : newId('mnt'),
    date: str(o.date),
    text,
  };
}

/** 旧版维护记录是一段多行文本，首次读取时按行拆成条目（行首有 yyyy-mm-dd 就当成日期） */
function parseLegacyMaintenance(text: string): IMaintenanceLog[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      const m = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/.exec(line);
      return {
        id: `mnt_legacy_${i}`,
        date: m ? m[1] : '',
        text: m ? m[2] : line,
      };
    });
}

/** 结构化条目 → 纯文本镜像（导出 / 兼容用） */
export function maintenanceToText(logs: IMaintenanceLog[]): string {
  return logs.map((l) => (l.date ? `${l.date} ${l.text}` : l.text)).join('\n');
}

function normalizeCard(raw: unknown): IAccountCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.projectId !== 'string') return null;
  const checklist = Array.isArray(o.checklist)
    ? o.checklist.filter((k): k is string => typeof k === 'string')
    : [];
  const status = ACCOUNT_STATUS.includes(o.status as AccountStatus)
    ? (o.status as AccountStatus)
    : '未开通';
  const createdAt = num(o.createdAt, Date.now());
  const legacyText = str(o.maintenance);
  const logs = Array.isArray(o.maintenanceLogs)
    ? o.maintenanceLogs.map(normalizeMaintLog).filter((x): x is IMaintenanceLog => x !== null)
    : parseLegacyMaintenance(legacyText);
  return {
    id: o.id,
    projectId: o.projectId,
    platform: str(o.platform),
    handle: str(o.handle),
    url: str(o.url),
    avatarUrl: str(o.avatarUrl),
    bio: str(o.bio),
    owner: str(o.owner),
    openedAt: str(o.openedAt),
    status,
    checklist,
    maintenanceLogs: logs,
    maintenance: legacyText || maintenanceToText(logs),
    createdAt,
    updatedAt: num(o.updatedAt, createdAt),
  };
}

function normalizeCredential(raw: unknown): ICredential | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.projectId !== 'string') return null;
  const createdAt = num(o.createdAt, Date.now());
  return {
    id: o.id,
    projectId: o.projectId,
    platform: str(o.platform),
    account: str(o.account),
    secretMode: o.secretMode === 'plain' ? 'plain' : 'pointer',
    secretValue: str(o.secretValue),
    twoFactor: str(o.twoFactor) || '未定',
    owner: str(o.owner),
    note: str(o.note),
    createdAt,
    updatedAt: num(o.updatedAt, createdAt),
  };
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** 某项目的账号资料卡，按平台顺序 + 更新时间排 */
export function listAccountCards(projectId: string): IAccountCard[] {
  // 示例项目的账号卡来自代码常量，不进本地存储
  if (isSampleProjectId(projectId)) return SAMPLE_ACCOUNT_CARDS;
  return getAccountCards()
    .map(normalizeCard)
    .filter((x): x is IAccountCard => x !== null && x.projectId === projectId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function upsertAccountCard(input: Omit<IAccountCard, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): IAccountCard {
  const all = getAccountCards()
    .map(normalizeCard)
    .filter((x): x is IAccountCard => x !== null);
  const now = Date.now();
  const idx = input.id ? all.findIndex((c) => c.id === input.id) : -1;
  const base: IAccountCard = {
    id: input.id || newId('acc'),
    projectId: input.projectId,
    platform: input.platform,
    handle: input.handle,
    url: input.url,
    avatarUrl: input.avatarUrl,
    bio: input.bio,
    owner: input.owner,
    openedAt: input.openedAt,
    status: input.status,
    checklist: input.checklist,
    maintenanceLogs: input.maintenanceLogs ?? [],
    maintenance: input.maintenanceLogs ? maintenanceToText(input.maintenanceLogs) : input.maintenance ?? '',
    createdAt: idx >= 0 ? all[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) all[idx] = base;
  else all.push(base);
  saveAccountCards(all);
  touchProjectModule(input.projectId, 'accountSetup');
  return base;
}

export function deleteAccountCard(id: string): void {
  const all = getAccountCards()
    .map(normalizeCard)
    .filter((x): x is IAccountCard => x !== null);
  const target = all.find((c) => c.id === id);
  saveAccountCards(all.filter((c) => c.id !== id));
  if (target) touchProjectModule(target.projectId, 'accountSetup');
}

/** 某项目的登录凭据 */
export function listCredentials(projectId: string): ICredential[] {
  // 示例项目的凭据来自代码常量（全是编的），不进本地存储
  if (isSampleProjectId(projectId)) return SAMPLE_CREDENTIALS;
  return getCredentials()
    .map(normalizeCredential)
    .filter((x): x is ICredential => x !== null && x.projectId === projectId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function upsertCredential(
  input: Omit<ICredential, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): ICredential {
  const all = getCredentials()
    .map(normalizeCredential)
    .filter((x): x is ICredential => x !== null);
  const now = Date.now();
  const idx = input.id ? all.findIndex((c) => c.id === input.id) : -1;
  const base: ICredential = {
    id: input.id || newId('cred'),
    projectId: input.projectId,
    platform: input.platform,
    account: input.account,
    secretMode: input.secretMode,
    secretValue: input.secretValue,
    twoFactor: input.twoFactor,
    owner: input.owner,
    note: input.note,
    createdAt: idx >= 0 ? all[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) all[idx] = base;
  else all.push(base);
  saveCredentials(all);
  return base;
}

export function deleteCredential(id: string): void {
  const all = getCredentials()
    .map(normalizeCredential)
    .filter((x): x is ICredential => x !== null && x.id !== id);
  saveCredentials(all);
}
