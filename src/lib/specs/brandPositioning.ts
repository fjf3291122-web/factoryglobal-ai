import type { IBrandPositioningBrief, ICompanyProfile } from '@/lib/types';

export const BRAND_POSITIONING_SPEC = `品牌定位方案规范

目标：依据客户提供的公司资料、市场调研和品牌定位输入，说明为谁服务、解决什么问题、凭什么被选择，以及如何一致地表达品牌。

请按以下结构输出 Markdown：
1. 一句话品牌定位：为哪类客户，在什么场景，提供什么核心价值，凭什么做到。
2. 目标市场与核心客户：区分直接采购方与最终使用者，明确优先人群及待确认的人群。
3. 客户痛点与购买理由：将需求、对应产品能力和选择理由逐条关联。
4. 核心产品与价值主张：聚焦已有产品，不虚构功能、价格、产能或认证。
5. 差异化与证据：每条优势写明已有依据；无依据的写“待验证”，不得包装成已证实优势。
6. 品牌表达：品牌关键词、沟通语气、建议主张及内容表达方向，标注为建议。
7. 待确认事项与后续验证：列出会影响定位的资料缺口、客户问题和下一步验证动作。

约束：仅基于输入材料，不声称做过联网检索；调研框架稿中的数字和未经核实结论继续标为待核实。输入冲突需列明供负责人确认。资料不足时交付定位草案并指出缺口，不编造事实。不生成拍摄分镜、台词或剪辑脚本。`;

export function buildBrandPositioningPrompt(
  brief: IBrandPositioningBrief,
  profile: ICompanyProfile,
  research: string,
): string {
  const companyInfo = profile.companyInfo || [
    profile.companyName && `公司名称：${profile.companyName}`,
    profile.products && `主营产品：${profile.products}`,
    profile.capacity && `产能：${profile.capacity}`,
    profile.certifications && `认证：${profile.certifications}`,
    profile.cases && `案例：${profile.cases}`,
    profile.team && `团队：${profile.team}`,
    profile.targetMarket && `目标市场：${profile.targetMarket}`,
  ].filter(Boolean).join('\n');
  return `# 公司资料\n${companyInfo || '未提供'}
\n# 产品资料\n${profile.catalog || profile.products || '未提供'}
\n# 市场调研参考（原材料中的待核实项仍须保留）\n${research || '未提供；请仅依据公司与品牌资料起草，并列出调研缺口'}
\n# 品牌定位输入
- 品牌名称：${brief.brandName || '待确认'}
- 目标市场：${brief.targetMarket || '待确认'}
- 目标客户：${brief.targetAudience || '待确认'}
- 核心产品：${brief.coreProducts || '待确认'}
- 客户痛点：${brief.painPoints || '待确认'}
- 差异化优势：${brief.differentiation || '待确认'}
- 支撑证据：${brief.evidence || '待补充，不得视为已经证实'}
- 品牌表达偏好：${brief.tone || '未指定，请给建议并标明待确认'}
\n请按品牌定位方案规范形成一份可编辑的定位草案。`;
}

/** 不调用 AI 的人工起草入口：只整理已填字段，不替用户补写结论。 */
export function buildBrandPositioningDraft(brief: IBrandPositioningBrief): string {
  return `# ${brief.brandName || '品牌'} · 定位草稿

## 一句话品牌定位
待填写：为哪类客户，在什么场景，提供什么核心价值，凭什么做到。

## 目标市场与核心客户
- 目标市场：${brief.targetMarket || '待确认'}
- 目标客户：${brief.targetAudience || '待确认'}

## 客户痛点与购买理由
${brief.painPoints || '待补充客户真实反馈与选择理由'}

## 核心产品与价值主张
${brief.coreProducts || '待补充核心产品及其提供的价值'}

## 差异化与证据
差异化：${brief.differentiation || '待验证'}

支撑证据：${brief.evidence || '待补充；未提供证据的优势需验证'}

## 品牌表达
${brief.tone || '待确认品牌关键词、沟通语气及主张'}

## 待确认事项与后续验证
待填写：需要补充的资料、需要向客户确认的问题与下一步验证动作。
`;
}
