// EXPORTS: getAssetBrief, hasAnyAsset, getAssetSummary
import { getAssets } from './storage';
import type { IAssetLibrary } from './types';

const ASSET_LABELS: { key: keyof IAssetLibrary; label: string }[] = [
  { key: 'brandTone', label: '品牌调性' },
  { key: 'productSellingPoints', label: '产品与卖点' },
  { key: 'customerPersonas', label: '客户画像' },
  { key: 'scriptLibrary', label: '话术库' },
  { key: 'historicalContent', label: '历史优质内容' },
];

function normalizeItem(item: unknown): string {
  if (typeof item === 'string') return item.trim();
  if (item && typeof item === 'object') {
    try {
      return JSON.stringify(item);
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * 把资产库压缩成一段可注入 AI 的上下文。
 * 只取有内容的分类；单条过长时截断，避免把上下文撑爆。
 */
export function getAssetBrief(limitPerCategory = 6, maxCharsPerItem = 240): string {
  const assets = getAssets();
  if (!assets) return '';

  const blocks: string[] = [];
  for (const { key, label } of ASSET_LABELS) {
    const category = assets[key];
    if (!category || !Array.isArray(category.items)) continue;
    const items = category.items
      .map(normalizeItem)
      .filter(Boolean)
      .slice(0, limitPerCategory)
      .map((item) => (item.length > maxCharsPerItem ? `${item.slice(0, maxCharsPerItem)}…` : item));
    if (items.length === 0) continue;
    blocks.push(`【${label}】\n${items.map((item) => `- ${item}`).join('\n')}`);
  }

  return blocks.join('\n\n');
}

export function hasAnyAsset(): boolean {
  return getAssetBrief(1, 1).length > 0;
}

/** 资产库已录入的条目总数，用于在页面上提示「已引用 N 条资产」 */
export function getAssetSummary(): { categories: number; items: number } {
  const assets = getAssets();
  if (!assets) return { categories: 0, items: 0 };
  let categories = 0;
  let items = 0;
  for (const { key } of ASSET_LABELS) {
    const category = assets[key];
    if (!category || !Array.isArray(category.items)) continue;
    const count = category.items.map(normalizeItem).filter(Boolean).length;
    if (count > 0) {
      categories += 1;
      items += count;
    }
  }
  return { categories, items };
}

/** 追加到 system 提示词末尾的资产段落；没有资产时返回空串 */
export function buildAssetSystemSuffix(): string {
  const brief = getAssetBrief();
  if (!brief) return '';
  return `\n\n以下是这家企业已建档的品牌资料，生成内容时必须与之保持一致，不要编造与资料冲突的信息：\n${brief}`;
}
