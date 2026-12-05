// EXPORTS: IProject, IProjectModules, IMarketResearchModule, ICompanyProfile, IShootingScriptModule, IShootingScript, IScene, IEditingScriptModule, IVideoCoverModule, ICoverDesign, ITranslationModule, ITranslationItem, IAssetLibrary, IAssetCategory, ICategory, ModuleStatus, ModuleKey, AuxFileKind, IAuxFile, IAuxRecord, ITodo, TodoStatus, IAuxiliary, IManualDoc, ManualGroup, IReviewWeek, IReviewDay, IFactCheck, FactStatus, IMaterial, MaterialKind, MaterialLicense, ILead, LeadStage

/** 品类字典的一条：两级结构，parentId 为空表示顶层（大行业） */
export interface ICategory {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export type ModuleStatus = 'not_started' | 'in_progress' | 'completed';

export type ModuleKey =
  | 'marketResearch'
  | 'brandPositioning'
  | 'shootingScript'
  | 'editingScript'
  | 'videoCover'
  | 'translation'
  | 'accountSetup'
  | 'reviewFeedback';

export interface ICatalogFile {
  name: string;
  size: number;
  type: string;
  /** 自动提取的文本字数 */
  chars: number;
}

export interface ICompanyProfile {
  /** 公司信息（自由文本）：名称、网址、主营产品、产能、认证…想填啥填啥 */
  companyInfo: string;
  /** 目录册 / 产品清单提取文本（可手动编辑） */
  catalog: string;
  /** 上传的目录册文件清单 */
  catalogFiles?: ICatalogFile[];
  // 旧字段（兼容历史数据，新界面不再展示）
  companyName: string;
  category: string;
  customerType: string;
  decisionQuestion: string;
  purposes: string;
  products: string;
  capacity: string;
  certifications: string;
  cases: string;
  team: string;
  targetMarket: string;
  [key: string]: string | ICatalogFile[] | undefined;
}

export interface IMarketResearchModule {
  status: ModuleStatus;
  companyProfile: ICompanyProfile;
  report: string;
  firstMeeting: string;
  meetingMinutes: string;
  /** 会议纪要环节上传的文件清单（录音转写 / 会议记录文档） */
  meetingFiles?: ICatalogFile[];
  reviewRevision: string;
  /** 复盘修订生成的优化版市场调研报告 */
  optimizedReport?: string;
  plan90days: string;
  currentStep: number;
}

export interface IBrandPositioningBrief {
  brandName: string;
  targetMarket: string;
  targetAudience: string;
  coreProducts: string;
  painPoints: string;
  differentiation: string;
  evidence: string;
  tone: string;
}

/** 02 品牌定位：独立保存输入资料和定位方案，不与拍摄脚本混存。 */
export interface IBrandPositioningModule {
  status: ModuleStatus;
  brief: IBrandPositioningBrief;
  content: string;
}

export interface IScene {
  index: number;
  visual: string;
  dialogue: string;
  duration: string;
}

export interface IShootingScript {
  platform: string;
  content: string;
  scenes: IScene[];
}

export interface IShotItem {
  id: string;
  title: string;
  priority: string;
  status: 'todo' | 'done' | 'pending';
  note?: string;
  /** 用户勾选的实际拍摄状态 */
  done: boolean;
  checkedAt?: number;
}

export interface IShootingScriptModule {
  status: ModuleStatus;
  /** 拍摄品类（原为"选题"，位于 04 内容生产及发布） */
  topic: string;
  platforms: string[];
  targetMarket: string;
  content: string;
  scripts: IShootingScript[];
  /** 脚本类型：通用素材 / 真人出镜 */
  scriptType?: 'universal' | 'on_camera';
  /** 本次输出份数：一份或两份 */
  outputMode?: 'universal' | 'on_camera' | 'both';
  /** 待拍清单（可勾选） */
  shotList?: IShotItem[];
  brand?: string;
  skus?: string;
  compliance?: string;
  sellingPoints?: string;
  positioning?: string;
  aspect?: string;
  resources?: string;
  /* 真人出镜版（v3.9）专用 */
  companyName?: string;
  slogan?: string;
  productPool?: string;
  host?: string;
  currentState?: string;
  language?: string;
  buyerScene?: string;
}

export interface IEditingScriptModule {
  status: ModuleStatus;
  sourceType: 'shooting_script' | 'manual';
  sourceDescription: string;
  videoDuration: string;
  videoStyle: string;
  content: string;
  platforms?: string[];
  extraRequirements?: string;
  /** 用户声明素材已文件级审计、宣称已审批（解锁正式生产模式） */
  audited?: boolean;
}

export interface ICoverDesign {
  id: string;
  mainTitle: string;
  subtitle: string;
  hookText: string;
  visualSuggestion: {
    style: string;
    colorScheme: string;
    composition: string;
    elements: string;
  };
}

export interface IVideoCoverModule {
  status: ModuleStatus;
  topic: string;
  platform: string;
  content: string;
  covers: ICoverDesign[];
  /** 产出类型：视频封面 / 图片轮播（TK 图文） */
  outputType?: 'video_cover' | 'photo_post';
  /** 排版标注使用的本机底图引用 */
  backgroundUrl?: string;
  images?: string;
  material?: string;
  productState?: string;
  priceInfo?: string;
  purchasePath?: string;
  audience?: string;
  materialType?: string;
  rights?: string;
  extraPlatforms?: string[];
  decisionFirst?: boolean;
}

export interface ITranslationItem {
  targetLanguage: string;
  content: string;
  editedAt?: number;
}

export interface ITranslationModule {
  status: ModuleStatus;
  sourceContent: string;
  sourceLanguage: string;
  targetLanguages: string[];
  translations: ITranslationItem[];
}

/** 03 账号搭建与维护（骨架，功能后续填充） */
export interface IAccountSetupModule {
  status: ModuleStatus;
  content: string;
}

/** 05 复盘与反馈（骨架，功能后续填充） */
export interface IReviewFeedbackModule {
  status: ModuleStatus;
  content: string;
}

export interface IProjectModules {
  marketResearch: IMarketResearchModule;
  brandPositioning: IBrandPositioningModule;
  shootingScript: IShootingScriptModule;
  editingScript: IEditingScriptModule;
  videoCover: IVideoCoverModule;
  translation: ITranslationModule;
  accountSetup: IAccountSetupModule;
  reviewFeedback: IReviewFeedbackModule;
}

export interface IProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** 所属品类：指向品类字典里的一条（大行业或子类目），空 = 未归类 */
  categoryId?: string;
  /** 团队工作台：参与这个项目的成员名册 id（空 = 还没挂人，不是「所有人可见」） */
  memberIds?: string[];
  /** 团队工作台：项目目标日期 yyyy-mm-dd */
  targetDate?: string;
  modules: IProjectModules;
  /** 每个板块各自最近一次改动的时间戳（自动保存会刷）；老数据没有，回退到项目级 updatedAt */
  moduleUpdatedAt?: Partial<Record<ModuleKey, number>>;
  /** 每个板块的「我的修改要求」，生成时会注入提示词 */
  adjustments?: Partial<Record<ModuleKey, string>>;
  /** 辅助档案：会议纪要 / 需求变更记录（不计入主流程板块） */
  auxiliary?: IAuxiliary;
  /** 产品资料手册：这个工厂自己的文档（目录册 / 参数表 / 证书 / 报价单），跟项目走 */
  manualDocs?: IManualDoc[];
  productCards?: IProductCard[];
  /** 05 复盘：一周一条（F05 口径：手抄 5 个指标 + 每周复盘一次） */
  reviewWeeks?: IReviewWeek[];
  /** 05 复盘·每日记录：一天一个平台一条，周复盘自动汇总 */
  reviewDays?: IReviewDay[];
  /** 01 待核实项：报告里没底的数字 / 说法，三态清单 */
  factChecks?: IFactCheck[];
  /** 06 扩展位·线索管理：询盘到成单的跟进台账，跟项目走 */
  leads?: ILead[];
  /** 对外项目周报（给工厂老板）：一个项目一周一条；对内团队周报另属全局，见 T41 */
  weeklyReports?: IWeeklyReport[];
}

/** 周报里「自动带」的那部分：保存时留一份快照，之后任务 / 线索再变，已经发出去的周报不会跟着变 */
export interface IWeeklySnapshot {
  /** 本周动过的板块（01–05） */
  modulesTouched: { key: string; title: string; status: string; date: string }[];
  /** 本周完成的任务数（按进展记录日期算） */
  tasksDone: number;
  tasksDoing: number;
  tasksOverdue: number;
  /** 本周新进线索数 / 线索总数 */
  leadsNew: number;
  leadsTotal: number;
  /** 线索里成单的条数（给工厂老板看结果，不给金额明细） */
  leadsWon: number;
}

/** 对外项目周报：只放能给工厂老板看的内容，内部人名 / 卡点不进这个模型 */
export interface IWeeklyReport {
  id: string;
  /** 周一 yyyy-mm-dd */
  weekStart: string;
  /** 周日 yyyy-mm-dd */
  weekEnd: string;
  /** 开头称呼，例：王总 */
  greeting: string;
  /** 本周交付 */
  delivered: string;
  /** 下周交付 */
  nextUp: string;
  /** 需要客户配合 */
  asks: string;
  /** 自动数据快照 */
  snapshot: IWeeklySnapshot;
  createdAt: number;
  updatedAt: number;
}

/** 线索阶段：按外贸询盘真实推进顺序排，lost 是搁置 / 丢单的归档位 */
export type LeadStage = 'new' | 'contacted' | 'quoted' | 'sampling' | 'negotiating' | 'won' | 'lost';

export interface ILead {
  id: string;
  /** 客户 / 公司名，例：Al-Rashid Trading LLC */
  company: string;
  /** 联系人 + 职位，例：Ahmed（采购经理） */
  contact: string;
  /** 联系邮箱，例：ahmed@xxx.com */
  email?: string;
  /** 电话 / WhatsApp，例：+971 50 123 4567 */
  phone?: string;
  /** 预估金额（数字，配合 currency），空 = 还没估 */
  amount?: number;
  /** 金额币种，例：USD / EUR / CNY，空按 USD 算 */
  currency?: string;
  /** 国家或地区，例：阿联酋 / 沙特 */
  country: string;
  /** 来源渠道，例：阿里国际站 / 广交会 / 领英 / TikTok 私信 / 老客户转介 */
  channel: string;
  /** 意向产品，例：S6A 电动扫地车 2 台 */
  product: string;
  /** 需求量或预估金额，例：月 200 台 / USD 1.2 万 */
  demand: string;
  stage: LeadStage;
  /** 下次跟进日期 yyyy-mm-dd，空 = 还没定 */
  nextFollowUp: string;
  /** 下一步做什么，例：发 FOB 报价 + 视频 */
  nextAction: string;
  /** 跟进人 */
  owner: string;
  /** 沟通记录 / 报价 / 卡在哪 */
  note: string;
  createdAt: number;
  updatedAt: number;
}

/** 素材库：文本 / 图片 / 视频 / 普通文件（文件本体保存文件引用） */
export type MaterialKind = 'image' | 'video' | 'file' | 'text';

/** 授权状态：可商用 / 仅内部参考 / 未确认 */
export type MaterialLicense = 'commercial' | 'internal' | 'unknown';

export interface IMaterial {
  id: string;
  title: string;
  kind: MaterialKind;
  /** 图片 / 视频 / 普通文件的本机文件引用或外部链接 */
  url: string;
  /** 文本类素材正文（文案、标题、口播稿等） */
  text: string;
  /** 标签：产品 / 场景 / 用途，例：S6A、车间实拍、TikTok 封面 */
  tags: string[];
  license: MaterialLicense;
  /** 授权范围：全球·永久 / 仅站内使用 / 客户授权至 2026-12 */
  licenseScope: string;
  /** 授权到期日 yyyy-mm-dd，空 = 长期有效 */
  expiresAt: string;
  /** 来源：自拍 / 图库名 / 客户提供 / 平台下载 */
  source: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

/** 01 待核实项的三态：待核实 / 已核实（必须带来源）/ 判定不实 */
export type FactStatus = 'pending' | 'verified' | 'false';

export interface IFactCheck {
  id: string;
  /** 那条说法或数字，照抄原文，例：越南 2024 年电动工具进口额 12 亿美元 */
  claim: string;
  status: FactStatus;
  /** 来源：链接 / 报告名 / 人名 / 平台后台截图，已核实时必须写 */
  source: string;
  /** 备注：怎么核的、原值差多少、为什么判不实 */
  note: string;
  createdAt: number;
  updatedAt: number;
}

/** 05 复盘·每日记录：一天可以有多条（一个平台一条） */
export interface IReviewDay {
  id: string;
  /** 日期 yyyy-mm-dd */
  date: string;
  /** 平台 / 账号，例：TikTok 主号、FB 主页 */
  channel: string;
  /** 这天发了什么 */
  content: string;
  /** 5 个手抄指标 */
  views: number;
  likes: number;
  comments: number;
  /** 私信条数 */
  dms: number;
  /** 询盘 / 线索条数 */
  leads: number;
  /** 备注：异常、投放、置顶等 */
  note: string;
  createdAt: number;
  updatedAt: number;
}

/** 05 复盘·周复盘：只写文字结论，指标从每日记录自动汇总 */
export interface IReviewWeek {
  id: string;
  /** 周一日期 yyyy-mm-dd，用作这一周的标识 */
  weekStart: string;
  /** 本周做了什么：发了哪些内容、跑了哪些动作 */
  highlight: string;
  /** 客户反馈原话：私信、评论、当面说的都记这里 */
  feedback: string;
  /** 做对了什么 */
  didWell: string;
  /** 下次改什么 */
  improve: string;
  /** 下一步动作：可一键转成会议待办 */
  nextAction: string;
  reviewedAt?: number;
  /** 项目负责人确认并保存的本周判断 */
  judgment?: string;
  /** 下周逐项跟踪的动作，保留原有的单条手写动作 */
  nextWeekActions?: string[];
  createdAt: number;
  updatedAt: number;
}

/** 产品资料手册的一个分组 */
export type ManualGroup = 'catalog' | 'spec' | 'cert' | 'quote';

export interface IProductSource {
  docId: string;
  filename: string;
  location: string;
  text: string;
  header?: string;
  anchor?: string;
}

export interface IProductField {
  label: string;
  value: string;
  original: string;
  sources: IProductSource[];
  conflict?: boolean;
  alternatives?: string[];
  hidden?: boolean;
  manual?: boolean;
}

export type ManualLanguage = 'zh' | 'en' | 'es';

export interface PublicSpecification {
  field: string;
  sourceValue: string;
  label: string;
  value: string;
}

export interface PublicProductCopy {
  sellingPoints: string;
  specifications: PublicSpecification[];
}

export interface IProductCard {
  sourceModel: string;
  model: string;
  discontinued?: boolean;
  publicCopy?: Partial<Record<ManualLanguage, PublicProductCopy>>;
  modelSource: IProductSource;
  fields: IProductField[];
  note: string;
  reviewedAt?: number;
}

/** PDF 文字层中无法可靠对齐的物理行。页、行从 1 开始。 */
export interface ManualPdfLayout {
  reviewRows: { page: number; row: number; model?: string; header: string; lowConfidence?: boolean }[];
  ocrPages?: { page: number; status: 'recognized' | 'reviewed' | 'empty' | 'failed' }[];
}

/** 产品资料手册的文档记录，原件由本机文件服务存放。 */
export interface IManualDoc {
  id: string;
  /** 原文件名 */
  name: string;
  /** 原文件字节数 */
  size: number;
  /** 本机文件服务中的原件引用，旧项目可能没有 */
  fileId?: string;
  fileUrl?: string;
  pdfLayout?: ManualPdfLayout;
  mimeType?: string;
  /** 解析出的类型分类，沿用 fileExtract 的口径 */
  kind: 'pdf' | 'excel' | 'word' | 'text' | 'image';
  group: ManualGroup;
  /** 证书有效期的最后一个本地日历日。旧资料可能未登记。 */
  expiresOn?: string;
  /** 提取出的正文（已按 fileExtract 的 2 万字上限截断） */
  text: string;
  /** 一句话备注：哪个型号 / 哪国语言 / 给谁看 */
  note: string;
  createdAt: number;
}

/** 附件来源类型 */
export type AuxFileKind = 'markdown' | 'word' | 'image' | 'text' | 'other';

/** 会议纪要 / 需求变更记录里的附件 */
export interface IAuxFile {
  name: string;
  size: number;
  kind: AuxFileKind;
  /** 自动提取的正文（图片为 undefined） */
  text?: string;
  /** 本机文件服务返回的稳定引用，旧数据仍可能只有 dataUrl */
  fileId?: string;
  fileUrl?: string;
  mimeType?: string;
  /** 历史版本图片压缩后的 dataURL，仅用于兼容旧记录 */
  dataUrl?: string;
}

/** 会议里「这次要改报告的哪几处」，一条一个可勾选的修改点 */
export interface IMeetingAction {
  id: string;
  text: string;
  done: boolean;
}

/** 记录归属：在哪个页面录入的（决定谁能编辑） */
export type AuxRecordOrigin = 'marketResearch' | 'auxiliary';

/** 一条会议纪要或一条需求变更 */
export interface MeetingCandidate {
  kind: '需求' | '待办';
  evidence: string;
  content?: string;
  owner: string;
  deadline: string;
  manual?: boolean;
}

export interface IAuxRecord {
  confirmedItems?: MeetingCandidate[];
  id: string;
  createdAt: number;
  /** 字段值，key 与页面字段定义一致 */
  values: Record<string, string>;
  files: IAuxFile[];
  /** 在哪录入；缺省视为 auxiliary（历史数据） */
  origin?: AuxRecordOrigin;
  /** 关联到哪个主板块；01 调研相关的会标 marketResearch */
  linkedModule?: 'marketResearch';
  /** 会议待改点清单（仅会议记录使用） */
  actions?: IMeetingAction[];
}

/** 会议待办的状态：三栏流转 */
export type TodoStatus = 'todo' | 'pending' | 'done';

/** 会议台账里定下的一件事：谁、什么时候、从哪来的 */
export interface ITodo {
  id: string;
  /** 做什么 */
  title: string;
  /** 负责人（自由文本，不绑成员名册） */
  owner: string;
  /** 截止日期 yyyy-mm-dd，可空 */
  dueAt: string;
  /** 来源：哪次会议 / 谁提的 */
  source: string;
  /** 周复盘转待办时的来源标识，供再次转入时识别已存在的动作 */
  reviewActionKey?: string;
  status: TodoStatus;
  /** 备注，可空 */
  note: string;
  /** 已转成团队任务时的任务编号（TP-xxx），有值就不再重复转 */
  taskCode?: string;
  createdAt: number;
  updatedAt: number;
}

export interface IAuxiliary {
  meetings: IAuxRecord[];
  changes: IAuxRecord[];
  /** 会议待办清单；缺省视为空（历史项目没有这个字段） */
  todos?: ITodo[];
}

export interface IAssetCategory {
  id: string;
  name: string;
  description: string;
  items: unknown[];
  imported: boolean;
}

export interface IAssetLibrary {
  productSellingPoints: IAssetCategory;
  customerPersonas: IAssetCategory;
  brandTone: IAssetCategory;
  historicalContent: IAssetCategory;
  scriptLibrary: IAssetCategory;
}
