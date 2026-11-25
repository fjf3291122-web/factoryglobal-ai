// EXPORTS: INDUSTRY_DIMENSIONS, GRADE_META, industryScore, gradeOf, gradeBadgeVariant

/** 行业知识库六个评分维度（全部统一为"得分"，越高越好；反向维度已在标题里说明） */
export interface IIndustryDimension {
  key: string;
  label: string;
  hint: string;
}

export const INDUSTRY_DIMENSIONS: IIndustryDimension[] = [
  { key: 'scoreMarketSize', label: '市场规模', hint: '0–20 极小 · 40–60 中等 · 80–100 巨大' },
  { key: 'scoreGrowth', label: '增长趋势', hint: '0–20 萎缩 · 40–60 平稳 · 80–100 高速增长' },
  { key: 'scoreCompetition', label: '竞争强度得分', hint: '分数越高竞争越小：0–20 极度内卷 · 80–100 竞争温和' },
  { key: 'scoreMargin', label: '利润空间', hint: '0–20 极薄 · 40–60 一般 · 80–100 很厚' },
  { key: 'scoreBarrier', label: '进入门槛得分', hint: '分数越高越好进：0–20 门槛极高 · 80–100 门槛很低' },
  { key: 'scoreFit', label: '社媒独立站适配度', hint: '0–20 难视觉化 · 40–60 一般 · 80–100 很好做内容与投放' },
];

export type IndustryGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export const GRADE_META: Record<IndustryGrade, { range: string; meaning: string; className: string }> = {
  S: { range: '≥ 85', meaning: '优先做', className: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' },
  A: { range: '70 – 85', meaning: '值得做，补短板', className: 'bg-sky-500/10 text-sky-600 border-sky-500/30' },
  B: { range: '55 – 70', meaning: '可做，先解风险', className: 'bg-amber-500/10 text-amber-600 border-amber-500/30' },
  C: { range: '40 – 55', meaning: '谨慎', className: 'bg-orange-500/10 text-orange-600 border-orange-500/30' },
  D: { range: '< 40', meaning: '不接', className: 'bg-muted text-muted-foreground border-border' },
};

/** 百分制阈值：含下限、不含上限 */
export function gradeOf(avg: number): IndustryGrade {
  if (avg >= 85) return 'S';
  if (avg >= 70) return 'A';
  if (avg >= 55) return 'B';
  if (avg >= 40) return 'C';
  return 'D';
}

/** 读出六维分数：只对已填维度求平均，未填的按 0 画在雷达图上但不参与总分 */
export function industryScore(values: Record<string, string>): {
  filled: number;
  complete: boolean;
  total: number | null;
  grade: IndustryGrade | null;
  values: number[];
} {
  const valuesArr: number[] = [];
  const scored: number[] = [];
  for (const d of INDUSTRY_DIMENSIONS) {
    const raw = (values[d.key] || '').trim();
    const num = raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(num)) {
      valuesArr.push(0);
      continue;
    }
    const clamped = Math.max(0, Math.min(100, num));
    valuesArr.push(clamped);
    scored.push(clamped);
  }
  const filled = scored.length;
  if (filled === 0) {
    return { filled: 0, complete: false, total: null, grade: null, values: valuesArr };
  }
  const avg = scored.reduce((a, b) => a + b, 0) / filled;
  const rounded = Math.round(avg * 10) / 10;
  return {
    filled,
    complete: filled === INDUSTRY_DIMENSIONS.length,
    total: rounded,
    grade: gradeOf(rounded),
    values: valuesArr,
  };
}
