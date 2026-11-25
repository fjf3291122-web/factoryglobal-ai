/**
 * 示例数据（站点自带、只读）
 *
 * 规矩：
 * 1. 全部写在代码里，不进 localStorage —— 换设备、清缓存都在，也不污染真实项目；
 * 2. 一切写操作在示例项目上一律无效（各 lib 的写函数本来就找不到这个 id，自然落空）；
 * 3. 名字一律虚构，带「示例」字样，别让人把这里的东西抄进真实项目；
 * 4. 示例只负责「看得懂」，不负责「够丰富」：够展示每个字段该填什么就行。
 */
import type {
  IFactCheck,
  ILead,
  IMaterial,
  IManualDoc,
  IProject,
  IReviewDay,
  IReviewWeek,
  IWeeklyReport,
} from './types';
import type { IAccountCard, ICredential } from './accounts';
import type { IAssetItem } from './assetItems';
import type { ITask, ITeamMember } from './team';

export const SAMPLE_PROJECT_ID = 'sample_demo_project';

export function isSampleProjectId(id: string | undefined | null): boolean {
  return !!id && id.startsWith('sample_');
}

const T = 1793690000000;

/**
 * 站点自带的示例成员：和示例项目一样只读、不进本地存储，任何人打开都长一样。
 * 角色标签第一个算主职，后面算兼岗。
 */
export const SAMPLE_MEMBER_IDS = [
  'mem_sample_lina',
  'mem_sample_xufei',
  'mem_sample_naiwa',
  'mem_sample_nainong',
];

export const SAMPLE_MEMBERS: ITeamMember[] = [
  {
    id: 'mem_sample_lina',
    name: '厉娜',
    roles: ['脚本与文案', '账号运营与投放', '调研信息'],
    createdAt: T,
  },
  {
    id: 'mem_sample_xufei',
    name: '许飞',
    roles: ['拍摄剪辑', '设计与制图'],
    createdAt: T,
  },
  {
    id: 'mem_sample_naiwa',
    name: '奶娃',
    roles: ['设计与制图', '独立站搭建', 'AI 中台'],
    createdAt: T,
  },
  {
    id: 'mem_sample_nainong',
    name: '奶浓',
    roles: ['客户对接与跟单', '翻译与多语种', '品牌与策略'],
    createdAt: T,
  },
];

const SAMPLE_MODULES: IProject['modules'] = {
  marketResearch: {
    status: 'in_progress',
    companyProfile: {
      companyInfo:
        '示例客户 · 中南咖啡器具\n主营：家用半自动咖啡机、磨豆机\n产能：月 8,000 台，两条总装线\n认证：CE / ETL / RoHS\n出口经历：越南、泰国、马来，以 OEM 为主',
      catalog:
        'CM-3200 半自动咖啡机｜15 bar｜不锈钢机身｜月产能 3,000 台\nCM-5100 半自动咖啡机（带奶泡）｜20 bar｜月产能 2,500 台\nGR-880 电动磨豆机｜40 档研磨｜月产能 2,500 台',
      companyName: '',
      category: '家电·咖啡机',
      customerType: '',
      decisionQuestion: '',
      purposes: '',
      products: '',
      capacity: '',
      certifications: '',
      cases: '',
      team: '',
      targetMarket: '',
    },
    report: `# 示例 · 越南家用咖啡机市场调研（框架稿）

## 一、结论先行
越南家用半自动咖啡机年进口量约 40–50 万台，胡志明市与河内两家连锁咖啡器具店占据线下主要份额；线上以 Shopee 为主，价格带集中在 250–450 万越南盾（约合 USD 100–180）。

## 二、主要渠道
- 线下：咖啡器具专门店 + 家电连锁（占比约 6 : 4）
- 线上：Shopee 约七成，TikTok Shop 增速最快
- B 端：咖啡馆设备供应商，走批量但压价狠

## 三、我们的位置
CM-3200 在 15 bar、不锈钢机身上有优势，价格需落在 USD 120–150 才打得进主流价位。`,
    firstMeeting:
      '示例 · 第一次见面（2026-10-20）：客户希望先做越南，试单 500 台；担心售后配件跟不上。',
    meetingMinutes:
      '示例 · 会议纪要：确认先出越南市场报告；客户提供近两年出口数据；下周三前给渠道清单。',
    meetingFiles: [],
    reviewRevision: '',
    optimizedReport: '',
    plan90days: `第 1–30 天：完成越南 + 泰国市场调研，锁定 2 个渠道
第 31–60 天：拍摄 6 条产品短视频，搭 TikTok / Shopee 店铺
第 61–90 天：跑首轮投放，收 20 条询盘，成交 1–2 个小单`,
    currentStep: 2,
  },
  brandPositioning: {
    status: 'in_progress',
    brief: {
      brandName: '示例 · 中南咖啡器具',
      targetMarket: '示例 · 越南 / 泰国，先验证越南渠道',
      targetAudience: '示例 · 咖啡设备经销商；终端以家庭咖啡爱好者为主，画像待访谈验证',
      coreProducts: '示例 · CM-3200 半自动咖啡机、CM-5100 带奶泡咖啡机',
      painPoints: '示例 · 采购商关心试单成本、配件供给及售后支持',
      differentiation: '示例 · 以可展示的萃取、奶泡与清洁体验介绍产品，支持 OEM；相对同行优势待对标',
      evidence: '示例 · 参数表、目录册及生产记录；认证适用型号与售后时效待补充核实',
      tone: '示例 · 务实、专业、易理解，优先展示实际操作与已核实参数',
    },
    content: `# 示例 · 咖啡机品牌定位草案

> 以下为只读演示，不代表真实品牌结论；市场判断与差异化须进一步验证。

## 一句话品牌定位
面向越南咖啡设备经销商，提供便于向家庭用户演示的半自动咖啡机，以明确的产品参数与可验证的使用体验帮助渠道介绍产品。

## 目标市场与核心客户
- 首期市场：越南，渠道可行性待核实。
- 直接客户：咖啡设备经销商。
- 终端用户：家庭咖啡爱好者，具体画像待访谈验证。

## 客户痛点与购买理由
经销商关心试单成本、配件供应和售后支持。先补齐试单报价、备件清单与服务承诺，再确认购买理由。

## 核心产品与价值主张
以 CM-3200、CM-5100 为演示产品，展示萃取、奶泡及清洁流程。产品能力以参数表和实际测试为准。

## 差异化与证据
支持 OEM 作为已提供的服务信息；相对竞品的优势尚未证实。认证适用型号、稳定性与售后响应时效列为待验证。

## 品牌表达
建议关键词：务实、专业、易用。用操作画面、参数说明和客户问题解释产品，避免未经证实的“第一”“领先”等表述。

## 待确认事项与后续验证
核实目标渠道、试单价格、配件保障及认证适用范围，访谈经销商后修订定位。`,
  },
  shootingScript: {
    status: 'in_progress',
    topic: '咖啡机',
    platforms: ['TikTok', 'Instagram'],
    targetMarket: '越南 / 泰国',
    content:
      '示例 · 拍摄方向：以「家用也能出咖啡馆品质」为主线，拍机器出脂、奶泡、清洁三个动作。',
    scripts: [
      {
        platform: 'TikTok',
        content: '示例 · 15 秒竖版：机器特写 → 手柄压粉 → 萃取流 → 一杯成品，字幕「15 bar，家里也能出这一杯」。',
        scenes: [
          { index: 1, visual: '不锈钢机身特写，缓慢推近', dialogue: '无旁白，环境音', duration: '0–4 秒' },
          { index: 2, visual: '手柄装粉、压粉、上机', dialogue: '字幕：15 bar 压力', duration: '4–9 秒' },
          { index: 3, visual: '萃取流特写 + 成品杯', dialogue: '字幕：家里也能出这一杯', duration: '9–15 秒' },
        ],
      },
      {
        platform: 'Instagram',
        content: '示例 · 30 秒横版：车间生产线 + 质检 + 装箱，讲「月产 8000 台怎么保证一致性」。',
        scenes: [
          { index: 1, visual: '总装线全景', dialogue: '旁白：两条线，月产 8000 台', duration: '0–10 秒' },
          { index: 2, visual: '质检台逐台测试', dialogue: '旁白：每台出厂前测压力与密封', duration: '10–20 秒' },
          { index: 3, visual: '装箱、贴标、装柜', dialogue: '旁白：支持 OEM 与自有品牌', duration: '20–30 秒' },
        ],
      },
    ],
    scriptType: 'universal',
    outputMode: 'universal',
    shotList: [
      { id: 'shot_1', title: '机身特写（3 个角度）', priority: 'high', status: 'done', done: true, checkedAt: T },
      { id: 'shot_2', title: '压粉 + 萃取流程', priority: 'high', status: 'todo', done: false },
      { id: 'shot_3', title: '车间总装线', priority: 'mid', status: 'todo', done: false },
    ],
  },
  editingScript: {
    status: 'completed',
    sourceType: 'shooting_script',
    sourceDescription: '示例 · 基于 TikTok 15 秒脚本，素材为本次拍摄的 8 条原片',
    videoDuration: '15 秒',
    videoStyle: '产品特写 + 快节奏卡点',
    content:
      '示例 · 剪辑要点：0–4 秒机身推近，4–9 秒压粉萃取（卡在鼓点上），9–15 秒成品杯定格 + 字幕。字幕居中偏下，白字黑边，字号不小于画面高度 6%。',
    platforms: ['TikTok'],
    extraRequirements: '结尾留 2 秒品牌板',
  },
  videoCover: {
    status: 'in_progress',
    topic: '咖啡机',
    platform: 'TikTok',
    content: '示例 · 封面方案：主标题压在机器上半部留白区，副标题在下方。',
    covers: [
      {
        id: 'cover_1',
        mainTitle: '15 bar，家里也能出这一杯',
        subtitle: 'CM-3200 半自动咖啡机',
        hookText: '办公室同款',
        visualSuggestion: {
          style: '暗调产品特写，暖光侧打',
          colorScheme: '深棕底 + 铜色高光',
          composition: '机器居中偏右，左侧留白放主标题',
          elements: '机身、手柄、一杯成品、少量咖啡豆散落',
        },
      },
    ],
    outputType: 'video_cover',
    audience: '越南家庭用户，25–40 岁',
  },
  translation: {
    status: 'in_progress',
    sourceContent: '示例 · 15 bar 半自动咖啡机，不锈钢机身，支持 OEM / ODM，月产能 8000 台。',
    sourceLanguage: '中文',
    targetLanguages: ['英语', '越南语'],
    translations: [
      {
        targetLanguage: '英语',
        content:
          '示例 · 15-bar semi-automatic espresso machine, stainless steel body, OEM / ODM supported, monthly capacity 8,000 units.',
        editedAt: T,
      },
    ],
  },
  accountSetup: {
    status: 'in_progress',
    content: '示例 · 已开 TikTok 越南站店铺主体，待补资质；Instagram 主页已搭，简介写了三条卖点。',
  },
  reviewFeedback: {
    status: 'in_progress',
    content: '示例 · 本周复盘：TikTok 第一条视频播放 1.2 万，完播率偏低，前 3 秒需要更直接的画面。',
  },
};

const SAMPLE_LEADS: ILead[] = [
  {
    id: 'sample_lead_1',
    company: '示例客户 · Saigon Coffee Supply',
    contact: 'Minh（采购经理）',
    email: 'minh@example-saigon.com',
    phone: '+84 90 123 4567',
    amount: 12000,
    currency: 'USD',
    country: '越南',
    channel: '阿里国际站',
    product: 'CM-3200 半自动咖啡机 100 台',
    demand: '首单 100 台，后续月 50 台',
    stage: 'quoted',
    nextFollowUp: '2026-11-18',
    nextAction: '发 FOB 报价 + 萃取视频，确认包装语言',
    owner: '',
    note: '示例 · 已报价 USD 128/台 FOB，客户在比价，关注售后配件供应。',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_lead_2',
    company: '示例客户 · Bangkok Home Bar',
    contact: 'Nok（店主）',
    email: 'nok@example-bkk.com',
    phone: '+66 81 234 5678',
    amount: 3600,
    currency: 'USD',
    country: '泰国',
    channel: 'TikTok 私信',
    product: 'GR-880 磨豆机 40 台',
    demand: '试单 40 台',
    stage: 'sampling',
    nextFollowUp: '2026-11-20',
    nextAction: '寄 1 台样机，收测试反馈',
    owner: '',
    note: '示例 · 样品已发出，等对方测研磨一致性。',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_lead_3',
    company: '示例客户 · Hanoi Appliance Co.',
    contact: 'Linh（品类负责人）',
    country: '越南',
    channel: '广交会',
    product: 'CM-5100 带奶泡款 200 台',
    demand: '月 200 台，年框',
    stage: 'negotiating',
    nextFollowUp: '2026-11-16',
    nextAction: '谈年框价格阶梯与独家条款',
    owner: '',
    note: '示例 · 客户要独家，我们只给 6 个月试期；价格差 USD 6/台。',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_lead_4',
    company: '示例客户 · KL Cafe Depot',
    contact: 'Aiman（采购）',
    country: '马来西亚',
    channel: '领英',
    product: 'CM-3200 30 台',
    demand: '30 台',
    stage: 'new',
    nextFollowUp: '2026-11-15',
    nextAction: '先发目录册与认证清单',
    owner: '',
    note: '示例 · 刚加好友，问了 ETL 认证。',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_lead_5',
    company: '示例客户 · Manila Brew Trading',
    contact: 'Reyes（老板）',
    country: '菲律宾',
    channel: '老客户转介',
    product: 'CM-3200 500 台',
    demand: '500 台，分两批',
    stage: 'won',
    nextFollowUp: '2026-12-05',
    nextAction: '安排第二批生产排期',
    owner: '',
    note: '示例 · 首批 250 台已收定金，尾款见提单副本。',
    createdAt: T,
    updatedAt: T,
  },
];

const SAMPLE_FACT_CHECKS: IFactCheck[] = [
  {
    id: 'sample_fact_1',
    claim: '示例 · 越南 2024 年家用咖啡机进口额 3.2 亿美元',
    status: 'pending',
    source: '',
    note: '示例 · 待核实：数据来自一篇行业文章，未见海关原始口径。',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_fact_2',
    claim: '示例 · Shopee 越南站咖啡机类目 top10 均价 USD 150',
    status: 'verified',
    source: '示例 · Shopee 越南站类目页，2026-11-10 抓取',
    note: '示例 · 已核对：前 10 名均价 USD 142，区间 98–210。',
    createdAt: T,
    updatedAt: T,
  },
];

const SAMPLE_REVIEW_DAYS: IReviewDay[] = [
  {
    id: 'sample_day_1',
    date: '2026-11-12',
    channel: 'TikTok 越南主号',
    content: '示例 · 发「15 bar 萃取」15 秒竖版',
    views: 12400,
    likes: 386,
    comments: 41,
    dms: 6,
    leads: 2,
    note: '示例 · 完播率 21%，前 3 秒掉得快。',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_day_2',
    date: '2026-11-13',
    channel: 'Instagram',
    content: '示例 · 发车间生产线 30 秒横版',
    views: 3100,
    likes: 92,
    comments: 8,
    dms: 1,
    leads: 1,
    note: '示例 · B 端看得多，有 1 个批发咨询。',
    createdAt: T,
    updatedAt: T,
  },
];

const SAMPLE_REVIEW_WEEKS: IReviewWeek[] = [
  {
    id: 'sample_week_1',
    weekStart: '2026-11-09',
    highlight: '示例 · 本周发 5 条内容，TikTok 主号涨粉 210；跑了第一轮小额投放。',
    feedback: '示例 · 客户原话：「视频里看不到清洗，担心用久了难打理。」',
    didWell: '示例 · 产品特写拍得干净，第一条完播比上一条高一倍。',
    improve: '示例 · 前 3 秒太慢，下次直接上萃取流；补一条清洗教程。',
    nextAction: '示例 · 拍清洗教程 + 补 3 条车间实拍。',
    createdAt: T,
    updatedAt: T,
  },
];

const SAMPLE_MANUAL_DOCS: IManualDoc[] = [
  {
    id: 'sample_doc_1',
    name: '示例 · CM 系列目录册 2026.pdf',
    size: 4820000,
    kind: 'pdf',
    group: 'catalog',
    text: 'CM-3200 半自动咖啡机\n压力：15 bar\n机身：304 不锈钢\n水箱：1.5 L\n功率：1350 W\n净重：4.8 kg\n包装：1 台 / 箱',
    note: '示例 · 英文版，给东南亚客户',
    createdAt: T,
  },
  {
    id: 'sample_doc_2',
    name: '示例 · CM-3200 参数表.xlsx',
    size: 96000,
    kind: 'excel',
    group: 'spec',
    text: '型号 | 压力 | 功率 | 水箱 | 净重\nCM-3200 | 15 bar | 1350 W | 1.5 L | 4.8 kg\nCM-5100 | 20 bar | 1500 W | 2.0 L | 5.6 kg',
    note: '示例 · 内部版，比目录册多两项',
    createdAt: T,
  },
];

const SAMPLE_WEEKLY_REPORTS: IWeeklyReport[] = [
  {
    id: 'sample_wr_1',
    weekStart: '2026-11-09',
    weekEnd: '2026-11-15',
    greeting: '陈总',
    delivered:
      '示例 · 本周交付\n1. 越南市场报告框架稿已出，含渠道结构与价格带\n2. 完成 3 条产品短视频拍摄（萃取、奶泡、车间）\n3. TikTok 越南主号开通并发布首批内容',
    nextUp:
      '示例 · 下周给什么\n1. 补齐越南 + 泰国渠道清单，标注可触达的联系人\n2. 交付第一版报价表（500 台 / 1000 台两档）\n3. 出清洗教程视频',
    asks:
      '示例 · 需要您配合\n1. 请提供近两年出口越南的实际成交价区间\n2. 包装箱上的 logo 位置请确认\n3. 样品参数表如需修改，请周五前给到',
    snapshot: {
      modulesTouched: [
        { key: 'marketResearch', title: '01 市场调研报告', status: 'in_progress', date: '2026-11-11' },
        { key: 'brandPositioning', title: '02 品牌定位与策略 · 品牌定位', status: 'in_progress', date: '2026-11-12' },
        { key: 'shootingScript', title: '04 内容生产及发布 · 拍摄脚本', status: 'in_progress', date: '2026-11-12' },
        { key: 'editingScript', title: '04 内容生产及发布 · 剪辑脚本', status: 'completed', date: '2026-11-13' },
      ],
      tasksDone: 3,
      tasksDoing: 4,
      tasksOverdue: 1,
      leadsNew: 4,
      leadsTotal: 5,
      leadsWon: 1,
    },
    createdAt: T,
    updatedAt: T,
  },
];

export const SAMPLE_ACCOUNT_CARDS: IAccountCard[] = [
  {
    id: 'sample_acc_1',
    projectId: SAMPLE_PROJECT_ID,
    platform: 'TikTok',
    handle: '示例 · cmcoffee.vn',
    url: 'https://example.com/cmcoffee',
    avatarUrl: '',
    bio: '示例 · 家用半自动咖啡机｜15 bar｜支持 OEM',
    owner: '',
    openedAt: '2026-11-05',
    status: '已开通',
    checklist: ['basic_info', 'avatar'],
    maintenanceLogs: [],
    maintenance: '',
    createdAt: T,
    updatedAt: T,
  },
];

export const SAMPLE_PROJECT: IProject = {
  id: SAMPLE_PROJECT_ID,
  name: '示例项目 · 咖啡机出海（只读）',
  createdAt: T,
  updatedAt: T,
  targetDate: '2027-02-28',
  memberIds: SAMPLE_MEMBER_IDS,
  modules: SAMPLE_MODULES,
  moduleUpdatedAt: {
    marketResearch: T,
    brandPositioning: T,
    shootingScript: T,
    editingScript: T,
    videoCover: T,
    accountSetup: T,
    reviewFeedback: T,
  },
  adjustments: {},
  auxiliary: {
    meetings: [
      {
        id: 'sample_meeting_1',
        createdAt: T,
        values: {
          title: '示例 · 越南渠道对齐会',
          date: '2026-11-10',
          attendees: '客户方：Minh（采购）；我方：阿杰（项目）',
          minutes:
            '示例 · 1）先做越南，试单 500 台；2）报价走 FOB，含配件包；3）客户最担心售后配件，需给出备件清单与响应时效。',
          ownerVoice: '示例 · 「价格能压到 120 就别磨，先把量做起来。」',
        },
        files: [],
        actions: [],
        origin: 'auxiliary' as const,
      },
    ],
    changes: [
      {
        id: 'sample_change_1',
        createdAt: T,
        values: {
          title: '示例 · 首批试单数量变更',
          date: '2026-11-11',
          before: '示例 · 原方案：首批 300 台，包装按 300 台备料',
          after: '示例 · 改成 500 台，排产提前两周，包装物料按 500 台备',
          requester: '客户采购 Minh',
          impact: '排产与物料需重排，已完成的方案页要同步改数字',
        },
        files: [],
      },
    ],
    todos: [
      {
        id: 'sample_todo_1',
        title: '示例 · 出越南市场报告框架稿',
        owner: '阿杰',
        dueAt: '2026-11-12',
        source: '示例 · 越南渠道对齐会',
        status: 'done',
        note: '示例 · 已交，客户提了两处修改',
        createdAt: T,
        updatedAt: T,
      },
      {
        id: 'sample_todo_2',
        title: '示例 · 整理备件清单与响应时效',
        owner: '阿杰',
        dueAt: '2026-11-18',
        source: '示例 · 越南渠道对齐会',
        status: 'todo',
        note: '示例 · 客户最关心的一条',
        createdAt: T,
        updatedAt: T,
      },
      {
        id: 'sample_todo_3',
        title: '示例 · 报价表按 500 / 1000 台两档出',
        owner: '小敏',
        dueAt: '2026-11-16',
        source: '示例 · 越南渠道对齐会',
        status: 'pending',
        note: '',
        createdAt: T,
        updatedAt: T,
      },
    ],
  },
  manualDocs: SAMPLE_MANUAL_DOCS,
  reviewWeeks: SAMPLE_REVIEW_WEEKS,
  reviewDays: SAMPLE_REVIEW_DAYS,
  factChecks: SAMPLE_FACT_CHECKS,
  leads: SAMPLE_LEADS,
  weeklyReports: SAMPLE_WEEKLY_REPORTS,
};

export const SAMPLE_TASKS: ITask[] = [
  {
    id: 'sample_task_1',
    code: 'SP-001',
    projectId: SAMPLE_PROJECT_ID,
    title: '示例 · 补齐越南渠道清单（10 家）',
    desc: '联系人、主营价格带、是否代理竞品',
    status: 'doing',
    priority: 'high',
    ownerId: 'mem_sample_lina',
    startAt: '2026-11-10',
    dueAt: '2026-11-18',
    logs: [{ id: 'sample_log_1', at: '2026-11-13', text: '示例 · 已找到 6 家，2 家回了邮件', createdAt: T }],
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_task_2',
    code: 'SP-002',
    projectId: SAMPLE_PROJECT_ID,
    title: '示例 · 拍清洗教程',
    desc: '15 秒竖版，讲清拆洗三个步骤',
    status: 'todo',
    priority: 'mid',
    ownerId: 'mem_sample_xufei',
    startAt: '2026-11-16',
    dueAt: '2026-11-22',
    logs: [],
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_task_3',
    code: 'SP-003',
    projectId: SAMPLE_PROJECT_ID,
    title: '示例 · 报价表（500 / 1000 台两档）',
    desc: 'FOB 价，含包装与配件差异',
    status: 'review',
    priority: 'high',
    ownerId: 'mem_sample_nainong',
    startAt: '2026-11-11',
    dueAt: '2026-11-14',
    logs: [
      { id: 'sample_log_2', at: '2026-11-12', text: '示例 · 两档价差定在 USD 5', createdAt: T },
      { id: 'sample_log_3', at: '2026-11-14', text: '示例 · 已交初稿，等确认', createdAt: T },
    ],
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_task_4',
    code: 'SP-004',
    projectId: SAMPLE_PROJECT_ID,
    title: '示例 · 首条视频投放复盘',
    desc: '看完播、私信、询盘三条线',
    status: 'done',
    priority: 'mid',
    ownerId: 'mem_sample_lina',
    startAt: '2026-11-09',
    dueAt: '2026-11-12',
    logs: [{ id: 'sample_log_4', at: '2026-11-12', text: '示例 · 完播 21%，前 3 秒要改', createdAt: T }],
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_task_5',
    code: 'SP-005',
    projectId: SAMPLE_PROJECT_ID,
    title: '示例 · 样品寄送（泰国）',
    desc: '1 台 GR-880，含运费与清关资料',
    status: 'done',
    priority: 'low',
    ownerId: 'mem_sample_nainong',
    startAt: '2026-11-08',
    dueAt: '2026-11-13',
    logs: [{ id: 'sample_log_5', at: '2026-11-13', text: '示例 · 已发出，DHL 单号已给客户', createdAt: T }],
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_task_6',
    code: 'SP-006',
    projectId: SAMPLE_PROJECT_ID,
    title: '示例 · 独立站产品页上架（3 个 SKU）',
    desc: '主图、卖点、参数表齐全，英文文案先过一遍',
    status: 'doing',
    priority: 'mid',
    ownerId: 'mem_sample_naiwa',
    startAt: '2026-11-14',
    dueAt: '2026-11-20',
    logs: [{ id: 'sample_log_6', at: '2026-11-15', text: '示例 · 上架 2 个，参数表还差功率曲线', createdAt: T }],
    createdAt: T,
    updatedAt: T,
  },
];

export const SAMPLE_CREDENTIALS: ICredential[] = [
  {
    id: 'sample_cred_1',
    projectId: SAMPLE_PROJECT_ID,
    platform: 'TikTok 越南站',
    account: '示例 · cmcoffee.vn@example.com',
    secretMode: 'pointer',
    secretValue: '示例 · 密码存在客户方共享网盘「越南站账号」文件夹',
    twoFactor: '短信 + 邮箱',
    owner: '客户方 Minh',
    note: '示例 · 换密码后要同步给对接人',
    createdAt: T,
    updatedAt: T,
  },
];

/* ---------------- 全局板块示例：素材库 / 资产库 ---------------- */

/** 素材库示例（全局页，用「示例」分组展示，不进本地存储） */
export const SAMPLE_MATERIALS: IMaterial[] = [
  {
    id: 'sample_mat_1',
    title: '示例 · 咖啡机出脂特写（15 秒）',
    kind: 'video',
    url: '',
    text: '',
    tags: ['咖啡机', '车间实拍', 'TikTok 封面'],
    license: 'commercial',
    licenseScope: '全球 · 永久',
    expiresAt: '',
    source: '自拍',
    note: '示例 · 竖版 9:16，前 3 秒必须出脂',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_mat_2',
    title: '示例 · 卫浴龙头细节图（客户提供）',
    kind: 'image',
    url: '',
    text: '',
    tags: ['卫浴', '龙头', '细节图'],
    license: 'internal',
    licenseScope: '仅站内使用',
    expiresAt: '2026-12-31',
    source: '客户提供',
    note: '示例 · 客户没授权投广告，只能站内看',
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_mat_3',
    title: '示例 · 短视频口播开场 3 句',
    kind: 'text',
    url: '',
    text: '示例 ·\n1) 这台机器 15 bar，家用也能压出咖啡馆的油脂。\n2) 工厂直发，OEM 起订 500 台。\n3) 想看实机出脂？评论区留「咖啡」，我发视频。',
    tags: ['口播', '开场', '越南站'],
    license: 'commercial',
    licenseScope: '全球 · 永久',
    expiresAt: '',
    source: '自写',
    note: '示例 · 口语短句，别写书面语',
    createdAt: T,
    updatedAt: T,
  },
];

/** 资产库示例：6 个板块各 1 条 */
export const SAMPLE_ASSET_ITEMS: IAssetItem[] = [
  {
    id: 'sample_asset_industry',
    section: 'industry',
    fields: {
      industry: '家电',
      category: '咖啡机',
      verifiedAt: '2026-11-05',
      refreshDays: '90',
      summary: '示例 · 值得接：越南家用半自动年进口 40–50 万台，单价低但配件与复购利润厚',
      scoreMarketSize: '62',
      scoreGrowth: '70',
      scoreCompetition: '55',
      scoreMargin: '60',
      scoreBarrier: '65',
      scoreFit: '80',
      report:
        '示例 · 一、结论先行\n\n值得接，但只做「家用半自动 + OEM」这一段。\n\n二、市场\n\n- 越南家用半自动咖啡机年进口约 40–50 万台，2026 年增速约 12%\n- 线下主渠道：胡志明市与河内两家连锁咖啡器具店\n- 线上主渠道：Shopee、TikTok Shop\n\n三、风险\n\n售后配件供应是客户最关心的一条。',
    },
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_asset_playbook',
    section: 'playbook',
    fields: {
      title: '示例 · TikTok 起号 30 天：先做 12 条实拍再投流',
      category: '家电',
      platform: 'TikTok',
      stage: '起号',
      verifiedAt: '2026-10-20',
      refreshDays: '90',
      steps:
        '示例 ·\n1) 第 1–7 天：车间实拍 4 条，讲工艺不讲参数\n2) 第 8–14 天：出脂 / 奶泡 / 清洁 各 2 条\n3) 第 15–21 天：客户问最多的 3 个问题各 1 条\n4) 第 22–30 天：把完播最高的 1 条剪 3 版再投',
      pitfalls: '示例 · 一上来就投流；开头 3 秒放 Logo；全程念参数。',
    },
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_asset_scripts',
    section: 'scripts',
    fields: {
      scene: '示例 · 客户问「能不能便宜点」',
      audience: '进口商',
      category: '家电',
      zh: '示例 · 价格能谈，但要看你一次拿多少。500 台一个价，1000 台再让 3 个点；配件包单独算，别混进单价里。',
    },
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_asset_cases',
    section: 'cases',
    fields: {
      factory: '示例 · 中南咖啡器具（虚构）',
      industry: '家电',
      customerType: '工厂',
      country: '越南',
      dealStage: '已成交',
      disclosure: '可公开',
      verifiedAt: '2026-10-30',
      refreshDays: '180',
      work: '示例 · 重拍 12 条车间实拍，起 TikTok 越南站，改写报价页',
      result: '示例 · 60 天涨粉 1.2 万，首单 500 台，配件复购 2 次',
    },
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_asset_competitors',
    section: 'competitors',
    fields: {
      name: '示例 · Delonghi（越南渠道）',
      industry: '家电',
      priceTier: '中端',
      threat: '高',
      market: '越南',
      channels: 'Shopee、线下连锁',
      site: 'https://example.com',
      verifiedAt: '2026-11-01',
      refreshDays: '60',
      social: 'TikTok 主号 12 万粉，周更 3 条',
      analysis: '示例 · 强在品牌与售后网点，弱在价格；我们打「同配置便宜 25% + 配件现货」。',
    },
    createdAt: T,
    updatedAt: T,
  },
  {
    id: 'sample_asset_glossary',
    section: 'glossary',
    fields: {
      zh: '示例 · 拼柜',
      en: 'LCL (Less than Container Load)',
      es: 'grupaje',
      ar: '',
      ru: 'сборный груз',
      category: '家电',
      banned: '「小柜」',
      note: '示例 · 跟客户说拼柜，别说「零担」，他听不懂。',
    },
    createdAt: T,
    updatedAt: T,
  },
];
