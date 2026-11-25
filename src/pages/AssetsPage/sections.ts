import { Layers, Route, MessageSquare, Briefcase, Radar, Languages } from 'lucide-react';
import type { SpecKey } from '@/lib/specStore';
import { INDUSTRY_DIMENSIONS } from '@/lib/assetScore';

export type AssetSectionKey =
  | 'industry'
  | 'playbook'
  | 'scripts'
  | 'cases'
  | 'competitors'
  | 'glossary';

/** 话术库：语言 × 语气矩阵（一种语言一行、三种语气一列） */
export const SCRIPT_LANGS = [
  { code: 'en', label: '英' },
  { code: 'es', label: '西' },
  { code: 'ar', label: '阿' },
  { code: 'ru', label: '俄' },
] as const;

export const SCRIPT_TONES = [
  { code: 'formal', label: '正式' },
  { code: 'casual', label: '轻松' },
  { code: 'urgent', label: '催办' },
] as const;

/** 12 个变体字段的 key 与标签：表单渲染、编辑初始化、导出都用这一份 */
export const SCRIPT_VARIANTS = SCRIPT_LANGS.flatMap((l) =>
  SCRIPT_TONES.map((t) => ({
    key: `v_${l.code}_${t.code}`,
    label: `${l.label} · ${t.label}`,
    lang: l.code,
    langLabel: l.label,
    tone: t.code,
    toneLabel: t.label,
  })),
);

/** 录入表单的字段定义（文本 / 多行 / 单选 / 0–100 打分） */
export interface IAssetField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'multiselect' | 'score' | 'variants' | 'date';
  options?: string[];
  /**
   * 选项来自「品类字典」而不是写死的数组：
   * - category：只看大行业（家电 / 卫浴 / …）
   * - categoryPath：大行业 + 子类目的全路径（家电 · 咖啡机）
   * - subcategory：跟着 dependsOn 那个字段选中的大行业，列子类目
   */
  optionSource?: 'category' | 'categoryPath' | 'subcategory';
  /** subcategory 依赖哪个字段（存大行业名的那个 key） */
  dependsOn?: string;
  placeholder?: string;
  required?: boolean;
  /** 打分字段的档位提示 */
  hint?: string;
  /** 列表卡片上展示为副标题的字段 */
  preview?: boolean;
  /** 在表单里独占一整行（避免后续字段错位） */
  full?: boolean;
}

/** 时效提醒的可选更新周期（天）：行业情况快慢不一，按条挑 */
export const FRESH_CYCLE_OPTIONS = ['30 天', '60 天', '90 天', '180 天', '365 天'];

/**
 * 复核留痕三件套：四个带时效的板块共用。
 * 改「最近核实日期」时必须选结论，保存时把「日期 · 结论 · 来源」追加进留痕，谁在哪天核过都查得到。
 */
const REVIEW_FIELDS: IAssetField[] = [
  {
    key: 'reviewVerdict',
    label: '复核结论（改核实日期时必须选）',
    type: 'select',
    options: ['数据仍适用', '已变，见新记录'],
  },
  { key: 'reviewSource', label: '复核来源（可空）', type: 'text', placeholder: '新链接 / 报告第 X 节 / 谁核的' },
  {
    key: 'reviewLog',
    label: '复核留痕（自动追加，一行一次）',
    type: 'text',
    full: true,
    placeholder: '自动记录：日期 · 结论 · 来源',
  },
];

export interface IAssetSection {
  key: AssetSectionKey;
  label: string;
  short: string;
  icon: typeof Layers;
  unit: string;
  purpose: string;
  capabilities: string[];
  /** 录入字段预览：让用户先看到将来能填什么 */
  fields: string[];
  /** 录入表单真正用的字段 schema */
  formFields: IAssetField[];
  /** 列表标题取哪几个字段拼接 */
  titleKeys: string[];
  /** 操作条上的筛选器，key 指向某个 formField（多选字段按"包含"匹配） */
  filters?: { key: string; label: string }[];
  /**
   * 时效提醒：哪些板块的数据会过期。
   * dateKey = 存核实日期的字段；daysKey = 存更新周期的字段（可留空，走 defaultDays）
   */
  freshness?: { dateKey: string; daysKey?: string; defaultDays: number };
  /** 该板块的录入与维护规范（specStore 里的默认文本） */
  specKey: SpecKey;
  note?: string;
}

export const ASSET_SECTIONS: IAssetSection[] = [
  {
    key: 'industry',
    label: '行业知识库',
    short: '行业',
    icon: Layers,
    unit: '个行业',
    purpose: '判断一个行业值不值得接（对内选客户），同时给 AI 写内容时提供真实的行业背景数据。',
    capabilities: [
      '大行业 → 子类目两级嵌套（家电 → 咖啡机 / 电动扫地车 / 雷达；卫浴 → 龙头 / 淋浴系统）',
      '六维打分：市场规模 / 增长趋势 / 竞争烈度 / 利润空间 / 进入门槛 / 社媒独立站适配度',
      '六个分数自动折算 S / A / B / C / D 评级，列表按评级筛选，一眼看出先做谁',
      '六维每维都要写依据（来源链接 / 01 报告第几节 / 谁给的数），有分没依据不许保存',
      '正文以 Markdown 报告为主，支持导入 .md / .docx / 图片（解析后并入正文），可导出 .md；六维雷达图按录入分数自动生成',
      '时效提醒：每条行业自定更新周期（30 / 60 / 90 / 180 / 365 天，留空按 90 天），到期标「待更新」，还能只看待更新的',
    ],
    fields: [
      '大行业 / 子类目（两级）',
      '最近核实日期 + 更新周期（30–365 天可选，到期提醒复核）',
      '六个维度分数：市场规模 / 增长趋势 / 竞争烈度 / 利润空间 / 进入门槛 / 社媒独立站适配度',
      '自动评级 S / A / B / C / D（六维平均，百分制）',
      '报告正文（Markdown，可导入 md / Word / 图片）',
      '雷达图（按录入分数自动生成）',
    ],
    formFields: [
      { key: 'industry', label: '大行业', type: 'select', optionSource: 'category', required: true },
      {
        key: 'category',
        label: '子类目',
        type: 'select',
        optionSource: 'subcategory',
        dependsOn: 'industry',
      },
      { key: 'verifiedAt', label: '最近核实日期', type: 'date' },
      {
        key: 'refreshDays',
        label: '更新周期（留空默认 90 天）',
        type: 'select',
        options: FRESH_CYCLE_OPTIONS,
      },
      { key: 'summary', label: '一句话结论', type: 'text', placeholder: '值不值得接、为什么', preview: true, full: true },
      ...INDUSTRY_DIMENSIONS.map((d) => ({
        key: d.key,
        label: d.label,
        type: 'score' as const,
        hint: d.hint,
      })),
      ...INDUSTRY_DIMENSIONS.map((d) => ({
        key: `ev_${d.key}`,
        label: `${d.label} · 依据`,
        type: 'text' as const,
        placeholder: '来源链接 / 01 报告第 X 节 / 谁给的数',
      })),
      { key: 'report', label: '报告正文（Markdown）', type: 'textarea', placeholder: '市场、客群、渠道、竞品、结论…' },
      ...REVIEW_FIELDS,
    ],
    titleKeys: ['industry', 'category'],
    specKey: 'asset-industry',
    filters: [
      { key: 'industry', label: '大行业' },
      { key: 'category', label: '子类目' },
    ],
    freshness: { dateKey: 'verifiedAt', daysKey: 'refreshDays', defaultDays: 90 },
    note: '海外市场与客群信息（北美 / 欧洲 / 中东 / 东南亚 × 进口商 / 经销商 / 工程商 / 品牌方）不单开板块，直接写在行业报告正文里。',
  },
  {
    key: 'playbook',
    label: '渠道运营方法论库',
    short: '方法论',
    icon: Route,
    unit: '篇方法',
    purpose: '团队跨项目踩坑沉淀的平台打法，新人不用从零摸索，AI 写渠道策略时不写外行建议。',
    capabilities: [
      '按平台标签组织（一篇可同时挂多个平台）：LinkedIn / Instagram / TikTok / YouTube / 独立站 / Google Ads / 邮件营销 / WhatsApp 私域',
      '按适用阶段分类：起号 / 放量 / 维护，操作条上「平台 + 阶段」两级筛选直接收窄',
      '每篇包含：所属平台、适用阶段、方法标题、正文（步骤拆解 + 真实案例 + 效果数据）、避坑点、更新时间',
      '每条带验证状态与验证记录（项目名 / 内容编号 · 启用日期 · 一句结果），「待验证 / 已验证」两档直接筛',
      '全文搜索，搜「怎么加好友」「落地页」能直接命中对应文章；导入 / 导出 .md，正文一键复制',
      '时效提醒：平台规则变得快，每篇可自定更新周期（留空按 180 天），到期标「待更新」并可单独筛出来',
    ],
    filters: [
      { key: 'category', label: '品类' },
      { key: 'platform', label: '平台' },
      { key: 'stage', label: '阶段' },
      { key: 'verifyStatus', label: '验证状态' },
    ],
    fields: ['所属品类（大行业）', '所属平台（多选标签）', '适用阶段（起号 / 放量 / 维护）', '方法标题', '最近核实日期 + 更新周期', '正文（Markdown，步骤拆解 + 案例 + 数据）', '避坑点', '更新时间'],
    formFields: [
      {
        key: 'category',
        label: '所属品类',
        type: 'select',
        optionSource: 'category',
        preview: true,
      },
      {
        key: 'platform',
        label: '所属平台（可多选）',
        type: 'multiselect',
        options: [
          'LinkedIn',
          'Instagram',
          'TikTok',
          'YouTube',
          '独立站',
          'Google Ads',
          '邮件营销',
          'WhatsApp 私域',
        ],
        preview: true,
        full: true,
      },
      {
        key: 'stage',
        label: '适用阶段',
        type: 'select',
        options: ['起号', '放量', '维护'],
        preview: true,
      },
      { key: 'title', label: '方法标题', type: 'text', placeholder: '例：LinkedIn 找进口商的三步法', required: true },
      {
        key: 'verifyStatus',
        label: '验证状态',
        type: 'select',
        options: ['待验证', '已验证'],
        preview: true,
      },
      {
        key: 'verifyRecord',
        label: '验证记录（项目名 / 内容编号 · 启用日期 · 一句结果）',
        type: 'text',
        full: true,
        placeholder: '例：越南扫地车项目 · 2026-10-08 启用 · 两周进询盘 6 条',
      },
      { key: 'verifiedAt', label: '最近核实日期', type: 'date' },
      {
        key: 'refreshDays',
        label: '更新周期（留空默认 180 天）',
        type: 'select',
        options: FRESH_CYCLE_OPTIONS,
      },
      { key: 'steps', label: '正文（步骤拆解 + 案例 + 数据）', type: 'textarea', placeholder: '一步一步写清楚，附真实案例与效果数据' },
      { key: 'pitfalls', label: '避坑点', type: 'textarea', placeholder: '踩过的坑、别做什么' },
      ...REVIEW_FIELDS,
    ],
    titleKeys: ['title'],
    specKey: 'asset-playbook',
    freshness: { dateKey: 'verifiedAt', daysKey: 'refreshDays', defaultDays: 180 },
  },
  {
    key: 'scripts',
    label: '话术库',
    short: '话术',
    icon: MessageSquare,
    unit: '条话术',
    purpose: '两条沟通线的模板库：对海外客户怎么说，对我们自己的工厂老板怎么说。',
    capabilities: [
      '子标签 A ｜ 海外客户：开发信破冰 / 询盘回复 / 报价跟进 / 催单 / WhatsApp 日常 / 售后',
      '子标签 B ｜ 工厂老板：首次调研提问清单 / 方案汇报 / 资料催收 / 预期管理 / 异议应对',
      '一条话术 = 一个场景 + 一句中文原意 + 英 / 西 / 阿 / 俄 × 正式 / 轻松 / 催办 共十二格变体，改一句不用翻十二条',
      '按「给谁说」筛选；导出 .md 逐语言逐语气展开，可直接复制',
    ],
    filters: [
      { key: 'category', label: '品类' },
      { key: 'audience', label: '人群' },
    ],
    fields: [
      '给谁说（海外客户 / 工厂老板）',
      '场景（开发信破冰 / 询盘回复 / 催单…）',
      '中文原意（基准版，所有变体都对着它改）',
      '变体矩阵：英 / 西 / 阿 / 俄 × 正式 / 轻松 / 催办，共 12 格',
    ],
    formFields: [
      {
        key: 'audience',
        label: '给谁说',
        type: 'select',
        options: ['海外客户', '工厂老板'],
        required: true,
        preview: true,
      },
      {
        key: 'category',
        label: '所属品类',
        type: 'select',
        optionSource: 'category',
      },
      { key: 'scene', label: '场景', type: 'text', placeholder: '开发信破冰 / 询盘回复 / 报价跟进 / 催单 / 售后…', required: true, full: true },
      { key: 'zh', label: '中文原意（基准版）', type: 'textarea', placeholder: '先把这句话要表达什么写清楚，翻译和变体都对着它改' },
      { key: 'variants', label: '多语言 · 多语气变体', type: 'variants', full: true },
    ],
    titleKeys: ['scene', 'audience'],
    specKey: 'asset-scripts',
  },
  {
    key: 'cases',
    label: '客户案例库',
    short: '案例',
    icon: Briefcase,
    unit: '个案例',
    purpose: '谈新老板时拿过往案例背书，也作为 AI 写新方案时参考的写法样本。',
    capabilities: [
      '客户档案：客户类型 / 国家地区 / 成交阶段 / 可公开范围，谈单前先看这四样再翻细节',
      '结果数据尽量用数字：询盘数、打样数、首单金额、复购次数，比“效果好”有用',
      '两个筛选（客户类型、可公开范围），给客户看时直接切到「可对外」那批',
      '关联项目只存项目名做标记，不复制项目内容（资产库全局唯一，项目只引用）',
      '时效提醒：案例结果会随时间变，每条可自定更新周期（留空按 180 天），到期标「待更新」',
    ],
    filters: [
      { key: 'industry', label: '行业' },
      { key: 'customerType', label: '客户类型' },
      { key: 'disclosure', label: '公开范围' },
    ],
    fields: [
      '所属行业（从品类字典选大行业，可多选）',
      '工厂名 + 品类',
      '客户类型（进口商 / 品牌商 / 渠道商 / 终端工厂 / 其他待定）',
      '国家地区',
      '成交阶段（初接触 / 打样中 / 试单 / 已成交 / 长期复购）',
      '可公开范围（可对外 / 需脱敏 / 仅内部）',
      '最近核实日期 + 更新周期（留空默认 180 天）',
      '做了什么（策略 / 执行 / 交付物）',
      '结果数据（询盘 / 打样 / 首单 / 复购 / 客户反馈）',
      '关联项目名（只做标记，不复制内容）',
    ],
    formFields: [
      {
        key: 'industry',
        label: '所属行业（可多选）',
        type: 'multiselect',
        optionSource: 'category',
        preview: true,
        full: true,
      },
      { key: 'factory', label: '工厂名 + 品类', type: 'text', placeholder: '例：XX 电器 · 咖啡机', required: true },
      {
        key: 'customerType',
        label: '客户类型',
        type: 'select',
        options: ['进口商', '品牌商', '渠道商', '终端工厂', '其他待定'],
        preview: true,
      },
      { key: 'country', label: '国家 / 地区', type: 'text', placeholder: '美国 / 德国 / 中东 / 东南亚…', preview: true },
      {
        key: 'dealStage',
        label: '成交阶段',
        type: 'select',
        options: ['初接触', '打样中', '试单', '已成交', '长期复购'],
        preview: true,
      },
      {
        key: 'disclosure',
        label: '可公开范围',
        type: 'select',
        options: ['可对外', '需脱敏', '仅内部'],
        required: true,
        preview: true,
      },
      { key: 'project', label: '关联项目名（只做标记）', type: 'text', placeholder: '填工作台里的项目名，方便回去看进度' },
      { key: 'verifiedAt', label: '最近核实日期', type: 'date' },
      {
        key: 'refreshDays',
        label: '更新周期（留空默认 180 天）',
        type: 'select',
        options: FRESH_CYCLE_OPTIONS,
      },
      { key: 'work', label: '做了什么（策略 / 执行 / 交付物）', type: 'textarea', placeholder: '调研、定位、内容、投放…' },
      {
        key: 'result',
        label: '结果数据（尽量用数字）',
        type: 'textarea',
        placeholder: '例：3 个月询盘 42 条、打样 9 家、首单 2 个共 1.8 万美元、复购 1 次',
      },
      ...REVIEW_FIELDS,
    ],
    titleKeys: ['factory'],
    specKey: 'asset-cases',
    freshness: { dateKey: 'verifiedAt', daysKey: 'refreshDays', defaultDays: 180 },
    note: '「关联项目」按 F08 的口径只存项目名做标记，不复制项目内容；需求文档里要求跳转的「进度看板」页面还不存在，等看板做出来再接。',
  },
  {
    key: 'competitors',
    label: '竞品情报库',
    short: '竞品',
    icon: Radar,
    unit: '个竞品',
    purpose: '同行线上阵地的收纳盒，谁要对标直接来查，不用每次重新搜一遍。',
    capabilities: [
      '竞品档案：主战场 / 渠道（可多选）/ 价位段 / 对我们的威胁，四样先看一眼就知道要不要认真对',
      '两条筛选（价位段、渠道）叠加用，比如「中端 + Amazon」直接圈出该研究的对手',
      '「对比」视图：勾 2–4 个竞品并排放同一张表，比翻四条记录快',
      '填了「最近核实」日期的，超过更新周期（默认 90 天，可按条改）自动标「待更新」，避免拿半年前的情报下判断',
    ],
    filters: [
      { key: 'industry', label: '行业 / 子类目' },
      { key: 'priceTier', label: '价位段' },
      { key: 'channels', label: '渠道' },
    ],
    fields: [
      '所属行业 / 子类目',
      '竞品名称',
      '主战场（美国 / 欧洲 / 中东 / 东南亚 / 全球，可多选）',
      '价位段（低端走量 / 中端 / 高端 / 未判）',
      '对我们的威胁（高 / 中 / 低）',
      '铺货渠道（独立站 / Amazon / TikTok Shop / 线下经销 / 展会 / 社媒矩阵，可多选）',
      '独立站链接',
      '社媒链接（一行一条）',
      '打法（怎么获客、主推什么卖点）',
      '优缺点分析（Markdown）',
      '最近核实日期（周期可设 30–365 天，到期标待更新）',
    ],
    formFields: [
      {
        key: 'industry',
        label: '所属行业 / 子类目',
        type: 'select',
        optionSource: 'categoryPath',
        preview: true,
      },
      {
        key: 'priceTier',
        label: '价位段',
        type: 'select',
        options: ['低端走量', '中端', '高端', '未判'],
        preview: true,
      },
      { key: 'name', label: '竞品名称', type: 'text', placeholder: '品牌名 / 店铺名', required: true, preview: true },
      {
        key: 'threat',
        label: '对我们的威胁',
        type: 'select',
        options: ['高', '中', '低'],
        required: true,
        preview: true,
      },
      {
        key: 'market',
        label: '主战场',
        type: 'multiselect',
        options: ['美国', '欧洲', '中东', '东南亚', '全球'],
        preview: true,
        full: true,
      },
      {
        key: 'channels',
        label: '铺货渠道（可多选）',
        type: 'multiselect',
        options: ['独立站', 'Amazon', 'TikTok Shop', '线下经销', '展会', '社媒矩阵'],
        preview: true,
        full: true,
      },
      { key: 'site', label: '独立站链接', type: 'text', placeholder: 'https://…', full: true },
      { key: 'verifiedAt', label: '最近核实日期', type: 'date' },
      {
        key: 'refreshDays',
        label: '更新周期（留空默认 90 天）',
        type: 'select',
        options: FRESH_CYCLE_OPTIONS,
      },
      { key: 'social', label: '社媒链接（一行一条）', type: 'textarea', placeholder: 'Instagram: https://…\nLinkedIn: https://…' },
      { key: 'playbook', label: '打法（怎么获客、主推什么卖点）', type: 'textarea', placeholder: '例：靠 TikTok 达人铺量、主打 5 年质保、价格带 12–18 美元' },
      { key: 'analysis', label: '优缺点分析（Markdown）', type: 'textarea', placeholder: '网站体验 / 内容策略 / 可借鉴点 / 踩坑点' },
      ...REVIEW_FIELDS,
    ],
    titleKeys: ['name'],
    specKey: 'asset-competitors',
    freshness: { dateKey: 'verifiedAt', daysKey: 'refreshDays', defaultDays: 90 },
    note: '不做爬虫自动抓取，人工调研后手动录入或导入 md。',
  },
  {
    key: 'glossary',
    label: '多语言术语库',
    short: '术语',
    icon: Languages,
    unit: '条术语',
    purpose: '统一叫法、保证小语种地道：同一个产品名不能这篇叫 concealed shower、下篇叫 hidden shower。',
    capabilities: [
      '一条术语 = 中文 + 英 / 西 / 阿 / 俄 四语对照，同一行核对，不用来回翻文件',
      '「禁用译法」单独记（一行一条），容易踩的错叫法集中提醒译员',
      '按品类筛选，咖啡机与卫浴术语分开维护；还能只看「四语没填齐」的',
      '导出成 Markdown 术语表（表格形态），可直接交译员或贴进文档',
    ],
    filters: [{ key: 'category', label: '品类' }],
    fields: [
      '品类（从「管理品类」字典选大行业）',
      '中文术语（必填）',
      'English / Español / العربية / Русский 四语对照',
      '禁用译法（一行一条）',
      '用法说明（语境、搭配、缩写）',
    ],
    formFields: [
      {
        key: 'category',
        label: '品类',
        type: 'select',
        optionSource: 'category',
        preview: true,
      },
      { key: 'zh', label: '中文术语', type: 'text', placeholder: '暗装淋浴系统', required: true },
      { key: 'en', label: 'English', type: 'text', placeholder: 'concealed shower system' },
      { key: 'es', label: 'Español', type: 'text' },
      { key: 'ar', label: 'العربية', type: 'text' },
      { key: 'ru', label: 'Русский', type: 'text' },
      {
        key: 'banned',
        label: '禁用译法（一行一条）',
        type: 'textarea',
        placeholder: 'hidden shower\nbuilt-in shower',
      },
      { key: 'note', label: '用法说明', type: 'textarea', placeholder: '语境、搭配、缩写（如「3 功能分水器」缩写 3F）' },
    ],
    titleKeys: ['zh'],
    specKey: 'asset-glossary',
    note: '翻译时自动检索术语并注入提示词属于 AI 联动（T16），本期先做到「查得到、导得出」。',
  },
];

export const ASSET_SECTION_MAP: Record<string, IAssetSection> = ASSET_SECTIONS.reduce(
  (acc, s) => {
    acc[s.key] = s;
    return acc;
  },
  {} as Record<string, IAssetSection>,
);

/** 用 titleKeys 拼出一条记录的列表标题 */
export function assetItemTitle(meta: IAssetSection, values: Record<string, string>): string {
  const parts = meta.titleKeys
    .map((k) => (values[k] || '').trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '未命名';
}
