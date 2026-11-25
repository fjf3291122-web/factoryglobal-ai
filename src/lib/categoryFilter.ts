/**
 * 品类过滤的公共层（品类中心与各板块页共用）
 * 六个板块存品类的字段不一样，匹配方式也不一样：
 * - industry：大行业 + 子类目两个字段（industry / category）
 * - competitors：一个字段存「大行业 · 子类目」全路径
 * - playbook / scripts / cases / glossary：一个字段只存大行业（可能多值用「 · 」拼）
 */

export type CategorySectionKey =
  | 'industry'
  | 'playbook'
  | 'scripts'
  | 'cases'
  | 'competitors'
  | 'glossary';

type FieldKind = 'two' | 'path' | 'multi';

export const CATEGORY_FIELD: Record<CategorySectionKey, { key: string; kind: FieldKind }> = {
  industry: { key: 'industry', kind: 'two' },
  playbook: { key: 'category', kind: 'multi' },
  scripts: { key: 'category', kind: 'multi' },
  cases: { key: 'industry', kind: 'multi' },
  competitors: { key: 'industry', kind: 'path' },
  glossary: { key: 'category', kind: 'multi' },
};

/** 拆「家电 · 咖啡机」这种拼接值；顺带去掉空段 */
function parts(raw: string): string[] {
  return raw
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 这条记录是否属于某个品类；sub 为空表示只看大行业 */
export function itemMatchesCategory(
  section: CategorySectionKey,
  fields: Record<string, string>,
  top: string,
  sub?: string,
): boolean {
  if (!top) return false;
  const conf = CATEGORY_FIELD[section];

  if (conf.kind === 'two') {
    const topValue = (fields.industry || '').trim();
    const subValue = (fields.category || '').trim();
    if (topValue !== top) return false;
    return sub ? subValue === sub : true;
  }

  const raw = (fields[conf.key] || '').trim();
  if (!raw) return false;

  if (conf.kind === 'path') {
    // 竞品库：整串是「大行业 · 子类目」
    const segs = parts(raw);
    if (segs[0] !== top) return false;
    return sub ? segs[1] === sub : true;
  }

  // 其余板块只用大行业，多值按「 · 」拼；选子类目时退化为按大行业统计
  return parts(raw).includes(top);
}

/** 给板块页拼初始筛选值（tagFilters 的形状：字段 key → 值） */
export function categoryFilterPatch(
  section: CategorySectionKey,
  top: string,
  sub?: string,
): Record<string, string> {
  const conf = CATEGORY_FIELD[section];
  if (conf.kind === 'two') {
    return sub ? { industry: top, category: sub } : { industry: top };
  }
  if (conf.kind === 'path') {
    return { industry: sub ? `${top} · ${sub}` : top };
  }
  return { [conf.key]: top };
}

/** 从 URL 的 ?cat= 取值：兼容「家电」与「家电 · 咖啡机」 */
export function parseCatParam(cat: string): { top: string; sub: string } {
  const segs = parts(cat);
  return { top: segs[0] || '', sub: segs[1] || '' };
}
