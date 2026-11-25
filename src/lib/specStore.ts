// 执行规范存储：每个板块的规范支持在界面上查看/修改，修改存 localStorage 覆盖默认规范
import { MARKET_RESEARCH_SPEC } from './specs/marketResearch';
import { SHOOTING_SCRIPT_SPEC } from './specs/shootingScript';
import { ON_CAMERA_SPEC } from './specs/onCameraScript';
import { EDITING_BRIEF_RULES } from './specs/editingScript';
import { PHOTO_POST_SPEC } from './specs/photoPost';
import { PLAN90_DAYS_SPEC } from './specs/plan90days';
import { BRAND_POSITIONING_SPEC } from './specs/brandPositioning';
import {
  INDUSTRY_KB_SPEC,
  PLAYBOOK_LIB_SPEC,
  SCRIPTS_LIB_SPEC,
  CASES_LIB_SPEC,
  COMPETITORS_LIB_SPEC,
  GLOSSARY_LIB_SPEC,
} from './specs/assetLibrary';

/** 规范键：一个板块可能有多份规范（如 02 的通用/真人两套） */
export type SpecKey =
  | 'marketResearch'
  | 'brand-positioning'
  | 'shooting-universal'
  | 'shooting-on-camera'
  | 'editing'
  | 'cover'
  | 'translation'
  | 'plan90days'
  | 'asset-industry'
  | 'asset-playbook'
  | 'asset-scripts'
  | 'asset-cases'
  | 'asset-competitors'
  | 'asset-glossary';

const STORAGE_PREFIX = 'spec-override:';

/** 每份规范的默认文本（源码里的权威版）；translation 暂无默认规范 */
export const DEFAULT_SPECS: Record<SpecKey, string> = {
  marketResearch: MARKET_RESEARCH_SPEC,
  'brand-positioning': BRAND_POSITIONING_SPEC,
  'shooting-universal': SHOOTING_SCRIPT_SPEC,
  'shooting-on-camera': ON_CAMERA_SPEC,
  editing: EDITING_BRIEF_RULES,
  cover: PHOTO_POST_SPEC,
  translation: '',
  plan90days: PLAN90_DAYS_SPEC,
  'asset-industry': INDUSTRY_KB_SPEC,
  'asset-playbook': PLAYBOOK_LIB_SPEC,
  'asset-scripts': SCRIPTS_LIB_SPEC,
  'asset-cases': CASES_LIB_SPEC,
  'asset-competitors': COMPETITORS_LIB_SPEC,
  'asset-glossary': GLOSSARY_LIB_SPEC,
};

export const SPEC_LABELS: Record<SpecKey, string> = {
  marketResearch: '调研报告规范',
  'brand-positioning': '品牌定位规范',
  'shooting-universal': '通用素材拍摄规范',
  'shooting-on-camera': '真人出镜拍摄规范',
  editing: '剪辑脚本规范',
  cover: '视频封面 / 图文规范',
  translation: '多语言翻译规范',
  plan90days: '90 天计划规范',
  'asset-industry': '行业知识库规范',
  'asset-playbook': '渠道方法论规范',
  'asset-scripts': '话术库规范',
  'asset-cases': '客户案例库规范',
  'asset-competitors': '竞品情报库规范',
  'asset-glossary': '多语言术语规范',
};

/** 读取界面修改过的规范（无修改返回 null） */
export function getSpecOverride(key: SpecKey): string | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw == null ? null : raw;
  } catch {
    return null;
  }
}

/** 保存界面修改的规范 */
export function setSpecOverride(key: SpecKey, text: string): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, text);
  } catch {
    // localStorage 超限时静默失败（规范文本一般远小于 5MB）
  }
}

/** 清除界面修改，恢复默认规范 */
export function clearSpecOverride(key: SpecKey): void {
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // ignore
  }
}

/** 生成时使用的规范：界面修改优先，否则用默认（源码权威版） */
export function getEffectiveSpec(key: SpecKey): string {
  const override = getSpecOverride(key);
  if (override != null) return override;
  return DEFAULT_SPECS[key];
}

/** 该规范当前是否为界面修改版 */
export function isSpecOverridden(key: SpecKey): boolean {
  return getSpecOverride(key) != null;
}
