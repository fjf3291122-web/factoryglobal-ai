// EXPORTS: loadProjects, saveProjectList, createProject, getProjectById, updateProject, deleteProject, updateProjectModule, setProjectCategory, setProjectMembers, setProjectTargetDate, getProjectMemberIds
import { getProjects, saveProjects } from './storage';
import { createInitialProject } from '@/data/initialData';
import { SAMPLE_PROJECT, isSampleProjectId } from './sample';
import type { IProject, ModuleKey } from './types';

export function loadProjects(): IProject[] {
  const projects = getProjects();
  // 全新环境不再自动塞一个本地示例项目：示例只留代码内置的「示例项目 · 咖啡机出海（只读）」，
  // 免得每台机器上都多出一条既删不掉、又容易被当成真实数据的假项目。
  if (projects.length === 0) return [];
  return projects.map(withDefaults);
}

/** 老项目可能缺少后新增的模块字段，读取时补齐默认值，避免页面崩溃 */
function withDefaults(p: IProject): IProject {
  const defaults = createInitialProject('__defaults__');
  const auxiliary = p.auxiliary ?? { meetings: [], changes: [] };
  return {
    ...p,
    modules: {
      ...defaults.modules,
      ...p.modules,
      brandPositioning: {
        ...defaults.modules.brandPositioning,
        ...p.modules?.brandPositioning,
        brief: {
          ...defaults.modules.brandPositioning.brief,
          ...p.modules?.brandPositioning?.brief,
        },
      },
      accountSetup: p.modules?.accountSetup ?? defaults.modules.accountSetup,
      reviewFeedback: p.modules?.reviewFeedback ?? defaults.modules.reviewFeedback,
    },
    auxiliary: migrateLegacyMeeting(p, auxiliary),
  };
}

/**
 * 老数据迁移：01 第 4 环节以前是一条纯文本（meetingMinutes），
 * 现在统一存进项目会议池，首次读取时转成一条「第一次见面」会议记录。
 */
function migrateLegacyMeeting(p: IProject, auxiliary: IProject['auxiliary']): IProject['auxiliary'] {
  const legacy = (p.modules?.marketResearch?.meetingMinutes || '').trim();
  if (!legacy) return auxiliary;
  if (auxiliary.meetings.some((m) => m.origin === 'marketResearch')) return auxiliary;
  const record: IProject['auxiliary']['meetings'][number] = {
    id: `rec_legacy_${p.id}`,
    createdAt: Date.now(),
    values: { title: '第一次见面', date: '', attendees: '', minutes: legacy, ownerVoice: '' },
    files: [],
    origin: 'marketResearch',
    linkedModule: 'marketResearch',
    actions: [],
  };
  return { ...auxiliary, meetings: [record, ...auxiliary.meetings] };
}

export function saveProjectList(projects: IProject[]): void {
  saveProjects(projects);
  notifyProjectChanged();
}

/** 项目数据已保存：板块页头的「最近更新」靠这个事件就地刷新 */
export const PROJECT_CHANGED_EVENT = 'workbench:project-changed';

function notifyProjectChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PROJECT_CHANGED_EVENT));
}

export function createProject(name: string, categoryId?: string): IProject {
  const projects = getProjects();
  const newProject = createInitialProject(name);
  if (categoryId) newProject.categoryId = categoryId;
  projects.unshift(newProject);
  saveProjects(projects);
  return newProject;
}

export function getProjectById(id: string): IProject | undefined {
  // 示例项目：站点自带、只读，不进本地存储，任何人打开都长一样
  if (isSampleProjectId(id)) return SAMPLE_PROJECT;
  const projects = getProjects();
  const p = projects.find((p) => p.id === id);
  return p ? withDefaults(p) : undefined;
}

/**
 * 整项目写回。板块内容若走这里保存（而不是 updateProjectModule），
 * 传 moduleKey 才能把该板块的「最近更新」也刷上；辅助板块（会议 / 待办 / 线索 / 手册）不用传。
 */
export function updateProject(updated: IProject, moduleKey?: ModuleKey): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === updated.id);
  if (idx < 0 || projects[idx].updatedAt !== updated.updatedAt) {
    const message = '项目数据已变，请刷新后核对。请先复制尚未保存的内容。';
    window.dispatchEvent(new CustomEvent('workbench:storage-error', { detail: { message } }));
    throw new Error(message);
  }
  const now = Math.max(Date.now(), (updated.updatedAt || 0) + 1);
  const next = { ...updated, updatedAt: now };
  if (moduleKey) next.moduleUpdatedAt = { ...projects[idx].moduleUpdatedAt, [moduleKey]: now };
  projects[idx] = next;
  saveProjects(projects);
  Object.assign(updated, next);
  notifyProjectChanged();
}

export function deleteProject(id: string): void {
  const projects = getProjects();
  const filtered = projects.filter((p) => p.id !== id);
  saveProjects(filtered);
}

/** 给项目挂 / 换 / 清品类（传空串即清成「未归类」） */
export function setProjectCategory(projectId: string, categoryId: string): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === projectId);
  if (idx < 0) return;
  if (categoryId) projects[idx].categoryId = categoryId;
  else delete projects[idx].categoryId;
  projects[idx].updatedAt = Date.now();
  saveProjects(projects);
}

/** 团队工作台：改这个项目的成员名单（只影响「谁参与」，不代表权限） */
export function setProjectMembers(projectId: string, memberIds: string[]): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === projectId);
  if (idx < 0) return;
  projects[idx].memberIds = [...new Set(memberIds)];
  projects[idx].updatedAt = Date.now();
  saveProjects(projects);
}

export function getProjectMemberIds(projectId: string): string[] {
  return getProjects().find((p) => p.id === projectId)?.memberIds || [];
}

/** 团队工作台：项目目标日期（传空串即清掉） */
export function setProjectTargetDate(projectId: string, targetDate: string): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === projectId);
  if (idx < 0) return;
  if (targetDate) projects[idx].targetDate = targetDate;
  else delete projects[idx].targetDate;
  projects[idx].updatedAt = Date.now();
  saveProjects(projects);
}

export function updateProjectModule<K extends ModuleKey>(
  projectId: string,
  moduleKey: K,
  updates: Partial<IProject['modules'][K]>,
): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === projectId);
  if (idx >= 0) {
    const project = withDefaults(projects[idx]);
    project.modules[moduleKey] = {
      ...project.modules[moduleKey],
      ...updates,
    };
    const now = Date.now();
    project.moduleUpdatedAt = { ...(project.moduleUpdatedAt || {}), [moduleKey]: now };
    project.updatedAt = now;
    projects[idx] = project;
    saveProjects(projects);
    notifyProjectChanged();
  }
}

/** 只刷某个板块的「最近更新」时间戳：给存在别处（如账号卡）的板块用 */
export function touchProjectModule(projectId: string, moduleKey: ModuleKey): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === projectId);
  if (idx < 0) return;
  const now = Date.now();
  projects[idx].moduleUpdatedAt = { ...(projects[idx].moduleUpdatedAt || {}), [moduleKey]: now };
  projects[idx].updatedAt = now;
  saveProjects(projects);
  notifyProjectChanged();
}

/** 读取某个板块的「我的修改要求」 */
export function getProjectAdjustment(projectId: string, moduleKey: ModuleKey): string {
  const project = getProjectById(projectId);
  return project?.adjustments?.[moduleKey] || '';
}

/** 保存某个板块的「我的修改要求」；传空字符串即清除 */
export function saveProjectAdjustment(projectId: string, moduleKey: ModuleKey, text: string): void {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === projectId);
  if (idx < 0) return;
  const project = projects[idx];
  const adjustments = { ...(project.adjustments || {}) };
  const trimmed = text.trim();
  if (trimmed) adjustments[moduleKey] = text;
  else delete adjustments[moduleKey];
  project.adjustments = adjustments;
  project.updatedAt = Date.now();
  saveProjects(projects);
}
