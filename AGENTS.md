# 工厂出海 AI 智能体工作台 - 需求拆解文档

## 产品概述

- **产品类型**: Web 工作台 / AI 智能体工作流系统
- **场景类型**: <scene_type>prototype-app</scene_type>
- **目标用户**: 工厂出海业务负责人 / 社媒运营人员（个人自用，第一版单人场景）
- **核心价值**: 以项目为单元，将市场调研→拍摄脚本→剪辑脚本→视频封面→多语言翻译的整条社媒获客流水线 AI 化，解决多语种并行的产能瓶颈
- **界面语言**: 中文
- **主题偏好**: 浅色
- **导航模式**: 路径导航
- **导航布局**: Sidebar（左侧导航栏 + 主内容区的工作台样式，参考供应商寻源工作台形态）

---

## 页面结构总览

> **说明**：此表为页面生成的唯一数据源，包含所有页面（一级+二级）

| 页面名称 | 文件名 | 路由 | 页面类型 | 入口来源 |
|---------|-------|------|---------|---------|
| 工作台概况（首页） | `DashboardPage.tsx` | `/` | 一级 | 导航 |
| 项目详情页 | `ProjectDetailPage.tsx` | `/projects/:id` | 二级 | 工作台概况 → 点击项目卡片 / 新建项目成功后跳转 |
| 市场调研报告工作台 | `MarketResearchPage.tsx` | `/projects/:id/market-research` | 二级 | 项目详情页 → 点击「01 市场调研报告」卡片 |
| 拍摄脚本工作台 | `ShootingScriptPage.tsx` | `/projects/:id/shooting-script` | 二级 | 项目详情页 → 点击「02 拍摄脚本」卡片 |
| 剪辑脚本工作台 | `EditingScriptPage.tsx` | `/projects/:id/editing-script` | 二级 | 项目详情页 → 点击「03 剪辑脚本」卡片 |
| 视频封面工作台 | `VideoCoverPage.tsx` | `/projects/:id/video-cover` | 二级 | 项目详情页 → 点击「04 视频封面」卡片 |
| 多语言翻译工作台 | `TranslationPage.tsx` | `/projects/:id/translation` | 二级 | 项目详情页 → 点击「05 多语言翻译」卡片 |
| 资产库（预留） | `AssetLibraryPage.tsx` | `/assets` | 一级 | 导航 |

> **二级页面说明**：5 个板块工作台均为二级页面，从项目详情页进入；不直接放入 Sidebar 导航，因为它们是「项目内」的子功能，依赖项目上下文 `:id`。

---

## 页面布局建议

### 全局布局
- **布局模式**: Sidebar + 主内容区的经典工作台布局 —— 符合"供应商寻源工作台"形态，左侧一级导航，右侧内容区承载项目和工作台
- **视觉重心**: 内容区为主，导航区仅做功能切换入口

### 工作台概况页（/）
- **布局模式**: 上下分区（顶部统计卡片 + 下方项目列表）
- **视觉重心**: 项目列表（用户的核心入口）
- **结果承载区**: 项目列表网格；初始态为空状态（提示"创建第一个项目开始使用"）+ 新建项目按钮

### 项目详情页（/projects/:id）
- **布局模式**: 网格卡片布局（6 张板块入口卡片 + 扩展位占位卡）
- **视觉重心**: 5 个工作台板块入口卡片
- **结果承载区**: 各板块卡片显示最近生成内容摘要（如有）；初始态为空状态提示"开始生成"

### 5 个工作台板块页（统一模式）
- **布局模式**: 左右分栏（桌面端）/ 上下堆叠（移动端）—— 左侧输入配置区，右侧生成结果编辑区
- **视觉重心**: 右侧结果编辑区（AI 生成后用户需要编辑、确认、导出）
- **结果承载区**: 右侧可编辑文档区（支持富文本/Markdown 编辑）；初始态为占位骨架 + 引导文案
- **源材料承载区**: 左侧输入表单 + 项目资产引用入口（第一版预留）

---

## 插件规划

| 插件实例名称 | 基于官方插件 | 业务用途 | 输出模式 | 所属页面 |
|------------|-----------|---------|---------|---------|
| market-research-generator | `ai-text-generate` | 根据公司资料按模板生成市场调研报告（市场大盘、出海环境、目标用户、竞品拆解、切入机会） | stream | 市场调研报告工作台 |
| shooting-script-generator | `ai-text-generate` | 根据选题、平台、目标市场生成分平台拍摄脚本（分镜/画面/台词/时长） | stream | 拍摄脚本工作台 |
| editing-script-generator | `ai-text-generate` | 根据拍摄脚本或素材描述生成剪辑脚本（节奏/转场/字幕点） | stream | 剪辑脚本工作台 |
| video-cover-generator | `ai-text-generate` | 根据选题/视频内容生成封面文案 + 视觉建议（风格、配色、构图） | stream | 视频封面工作台 |
| multilingual-translator | `ai-translate` | 多语言本地化与重新创作翻译（非直译，贴合目标受众习惯） | stream | 多语言翻译工作台 |

---

## 导航配置

- **导航布局**: Sidebar（左侧固定）
- **导航项**（仅一级页面）:

| 导航文字 | 路由 | 图标(可选) |
|---------|------|-----------|
| 工作台概况 | `/` | Home |
| 资产库 | `/assets` | FolderOpen |

> **说明**：Sidebar 下方预留「扩展位」区域（灰色占位），用于后续新增功能模块（如互动承接、线索管理、数据复盘等）。5 个工作台板块是项目内部功能，不在全局导航中出现。

---

## 数据来源声明

| 数据/操作 | 来源类型 | 实现要求 | mock 兜底 |
|---|---|---|---|
| 项目列表与项目数据 | local-persist | localStorage key=`__app_factory出海_projects`，存储全部项目及各板块内容 | 初始 1 条 source='mock' 示例项目，帮助用户快速理解结构 |
| 市场调研报告生成 | real-plugin | capabilityClient.callStream 调 market-research-generator 实例，传入用户输入的公司资料文本，流式输出调研报告内容 | 失败提示 (toast "AI 生成服务暂不可用") |
| 拍摄脚本生成 | real-plugin | capabilityClient.callStream 调 shooting-script-generator 实例，传入选题、平台、目标市场等信息，流式输出分平台拍摄脚本 | 失败提示 (toast "AI 生成服务暂不可用") |
| 剪辑脚本生成 | real-plugin | capabilityClient.callStream 调 editing-script-generator 实例，传入拍摄脚本或素材描述，流式输出剪辑脚本 | 失败提示 (toast "AI 生成服务暂不可用") |
| 视频封面生成 | real-plugin | capabilityClient.callStream 调 video-cover-generator 实例，传入选题/视频内容描述，流式输出封面文案 + 视觉建议 | 失败提示 (toast "AI 生成服务暂不可用") |
| 多语言翻译生成 | real-plugin | capabilityClient.callStream 调 multilingual-translator 实例，传入原文内容和目标语种，流式输出本地化翻译结果 | 失败提示 (toast "AI 翻译服务暂不可用") |
| AI 生成内容编辑与保存 | local-persist | 各板块生成内容保存在对应项目下，结构为项目→板块→内容版本，写入 localStorage | 无 |
| 内容复制导出 | import-export | 使用 navigator.clipboard 实现一键复制；支持导出为 .md / .txt 文件（Blob + a.click） | 无 |
| 资产库数据 | local-persist | localStorage key=`__app_factory出海_assets`，存储产品卖点库、客户画像、品牌调性等（第一版预留入口和空结构） | 初始为空，提示"后续导入" |

> **插件约束说明**：以上 5 个 real-plugin 行均遵循插件铁律，mock 兜底为"失败提示"而非具体生成内容。插件输入输出的具体 schema 由 design-agent 阶段按官方插件定义确定。

---

## 功能列表

### 页面: 工作台概况（/）
- **页面目标**: 项目总览与入口，用户从这里创建项目或进入已有项目
- **功能点**:
  - **展示项目统计**: 顶部展示已保存项目数量、最近更新时间等基础统计卡片
  - **项目列表展示**: 以卡片网格形式展示所有项目，显示项目名称、创建时间、最近更新板块、完成进度等信息
  - **新建项目**:
    - 触发: 点击「新建项目」按钮
    - 交互: 弹出 Dialog，输入项目名称
    - 提交: 创建项目并自动生成标准目录（5 个板块 + 扩展位占位），写入 localStorage
    - 反馈: toast.success('项目创建成功') + 跳转至项目详情页
    - 数据契约: IProject 必须含 id、name、createdAt、updatedAt、modules（5 个板块数据结构）
  - **打开已有项目**: 点击项目卡片跳转至项目详情页
  - **删除项目**: 项目卡片操作菜单中「删除」，二次确认后从 localStorage 移除

### 页面: 项目详情页（/projects/:id）
- **页面目标**: 展示项目下 5 个工作台板块入口 + 扩展位，作为项目内的导航枢纽
- **功能点**:
  - **项目信息展示**: 顶部显示项目名称、创建时间、面包屑导航（返回工作台概况）
  - **5 大板块入口卡片**: 展示 01 市场调研报告 / 02 拍摄脚本 / 03 剪辑脚本 / 04 视频封面 / 05 多语言翻译，每张卡片显示板块名称、最近生成内容摘要（如有）、状态（未开始/进行中/已完成）
  - **扩展位占位**: 预留「+ 新增板块」灰色占位卡，hover 显示"后续按需扩展（互动承接/线索管理/数据复盘等）"提示（第一版不可点击或点击弹出来路提示）
  - **跳转板块工作台**: 点击板块卡片进入对应的工作台页面

### 页面: 市场调研报告工作台（/projects/:id/market-research）
- **页面目标**: 走完「资料建档 → 调研报告 → 第一次见面 → 会议纪要 → 复盘修订 → 90 天计划」6 环节流水线，核心是 AI 生成调研报告
- **功能点**:
  - **6 环节流水线导航**: 顶部步骤条展示 6 个环节，点击可切换查看对应环节内容；当前环节高亮
  - **公司资料输入（环节 1）**: 表单输入公司名称、产品、产能、认证、案例、团队等字段，支持保存草稿
  - **AI 生成调研报告（环节 2，核心）**:
    - 触发: 输入完成后点击「生成调研报告」按钮
    - 交互: 调用 market-research-generator 插件，传入公司资料，右侧结果区流式展示生成过程
    - 生成内容结构: 严格按模板输出 5 大章节（市场大盘、出海环境、目标用户、竞品拆解、切入机会）
    - 提交: 生成完成后可编辑、保存到项目
    - 反馈: 流式输出 + 生成完成 toast
  - **其余环节内容编辑**: 环节 3（第一次见面）、环节 4（会议纪要）、环节 5（复盘修订）、环节 6（90 天计划）均为可编辑文本区，用户手动填写或基于上一步内容修改
  - **报告编辑与保存**: 生成后支持富文本/Markdown 编辑，手动修改后保存到项目 localStorage
  - **复制与导出**: 一键复制全文、导出为 .md 文件
  - **面包屑导航**: 返回项目详情页 / 工作台概况

### 页面: 拍摄脚本工作台（/projects/:id/shooting-script）
- **页面目标**: 输入选题与平台信息，AI 生成分平台拍摄脚本
- **功能点**:
  - **输入配置区**: 选题输入框、平台选择（TikTok / Instagram Reels / LinkedIn / Facebook / YouTube 多选）、目标市场/语种选择
  - **AI 生成拍摄脚本**:
    - 触发: 点击「生成拍摄脚本」按钮
    - 交互: 调用 shooting-script-generator 插件，传入选题、平台、目标市场，右侧结果区流式输出
    - 生成内容结构: 分平台输出，每个平台包含分镜序号、画面描述、台词、时长建议
    - 反馈: 流式输出 + 生成完成 toast
  - **脚本编辑**: 生成后支持逐分镜编辑（分镜表格形式，可增减行、修改内容）
  - **保存到项目**: 保存当前版本到项目 localStorage，支持查看历史版本（第一版可只保留最新版）
  - **复制与导出**: 一键复制、导出为 .md / 表格格式

### 页面: 剪辑脚本工作台（/projects/:id/editing-script）
- **页面目标**: 基于拍摄脚本或素材描述，AI 生成剪辑脚本
- **功能点**:
  - **输入配置区**: 支持两种输入方式——① 从项目中引用已有的拍摄脚本（下拉选择）；② 手动输入素材描述
  - **AI 生成剪辑脚本**:
    - 触发: 点击「生成剪辑脚本」按钮
    - 交互: 调用 editing-script-generator 插件，传入拍摄脚本/素材描述，右侧结果区流式输出
    - 生成内容结构: 节奏设计、转场方案、字幕时间点、BGM 建议
    - 反馈: 流式输出 + 生成完成 toast
  - **脚本编辑**: 生成后可编辑剪辑节奏、转场类型、字幕点等
  - **保存到项目**: 保存到项目 localStorage
  - **复制与导出**: 一键复制、导出为 .md 文件

### 页面: 视频封面工作台（/projects/:id/video-cover）
- **页面目标**: 输入视频选题/内容，AI 生成封面文案与视觉建议
- **功能点**:
  - **输入配置区**: 选题/视频内容描述输入框、平台选择（可选，影响封面风格建议）
  - **AI 生成封面方案**:
    - 触发: 点击「生成封面方案」按钮
    - 交互: 调用 video-cover-generator 插件，传入选题与平台信息，右侧结果区流式输出
    - 生成内容结构: 封面主标题、副标题、hook 文案 + 视觉建议（风格、配色、构图、元素建议）
    - 反馈: 流式输出 + 生成完成 toast
  - **方案编辑**: 生成后可编辑文案和视觉建议描述
  - **多方案生成**: 可选生成 3 套不同风格方案供选择（第一版可简化为单方案）
  - **保存到项目**: 保存到项目 localStorage
  - **复制与导出**: 一键复制封面文案

### 页面: 多语言翻译工作台（/projects/:id/translation）
- **页面目标**: 将原文内容本地化翻译为目标语种（重新创作而非直译）
- **功能点**:
  - **输入配置区**: 原文内容输入框（或从项目其他板块引用）、源语种自动识别/手动选择、目标语种多选（英语 / 西语 / 葡语 / 阿语 / 俄语等）
  - **AI 本地化翻译**:
    - 触发: 点击「生成本地化版本」按钮
    - 交互: 调用 multilingual-translator 插件，传入原文和目标语种，右侧结果区流式输出各语种版本
    - 生成原则: 贴合目标受众语言习惯与文化背景，非直译
    - 反馈: 流式输出 + 生成完成 toast
  - **多语种结果对比展示**: 以 tab 或分栏形式展示各语种翻译结果，方便对照
  - **翻译结果编辑**: 每个语种版本均可独立编辑调整
  - **保存到项目**: 保存各语种版本到项目 localStorage
  - **复制与导出**: 单语种一键复制、批量导出多语种字幕文件（.srt 或 .txt）

### 页面: 资产库（预留）（/assets）
- **页面目标**: 资产库入口与预留结构，第一版展示占位与说明
- **功能点**:
  - **资产分类展示**: 以卡片或列表形式展示 5 类资产（产品与卖点库、客户画像、品牌调性说明、历史优质内容、话术库）
  - **预留入口**: 每个分类显示"待导入"状态，点击弹出提示「资产库资料后续导入，敬请期待」
  - **占位说明**: 页面顶部说明资产库的作用和后续规划

---

## 数据共享配置

| 存储键名 | 数据说明 | 使用页面 |
|---------|---------|---------|
| `__app_factory出海_projects` | 全部项目列表及其各板块数据，类型为 `IProject[]` | 工作台概况页、项目详情页、5 个工作台板块页 |
| `__app_factory出海_assets` | 资产库数据（第一版预留空结构），类型为 `IAssetLibrary` | 资产库页面、各工作台页面（引用资产时） |
| `__app_factory出海_currentProjectId` | 当前选中/打开的项目 ID，类型为 `string` | 项目详情页、5 个工作台板块页 |

```ts
// 项目主数据结构
interface IProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  modules: IProjectModules;
}

// 5 大板块数据容器
interface IProjectModules {
  marketResearch: IMarketResearchModule;
  shootingScript: IShootingScriptModule;
  editingScript: IEditingScriptModule;
  videoCover: IVideoCoverModule;
  translation: ITranslationModule;
}

// 市场调研报告模块
interface IMarketResearchModule {
  status: 'not_started' | 'in_progress' | 'completed';
  companyProfile: ICompanyProfile; // 环节1：公司资料
  report: string; // 环节2：调研报告内容（Markdown）
  firstMeeting: string; // 环节3：第一次见面
  meetingMinutes: string; // 环节4：会议纪要
  reviewRevision: string; // 环节5：复盘修订
  plan90days: string; // 环节6：90天计划
  currentStep: number; // 当前环节 1-6
}

// 公司资料
interface ICompanyProfile {
  companyName: string;
  products: string;
  capacity: string;
  certifications: string;
  cases: string;
  team: string;
  [key: string]: string; // 其他自定义字段
}

// 拍摄脚本模块
interface IShootingScriptModule {
  status: 'not_started' | 'in_progress' | 'completed';
  topic: string;
  platforms: string[]; // TikTok/Instagram Reels/LinkedIn/Facebook/YouTube
  targetMarket: string;
  scripts: IShootingScript[]; // 各平台脚本
}

interface IShootingScript {
  platform: string;
  scenes: IScene[];
}

interface IScene {
  index: number;
  visual: string; // 画面描述
  dialogue: string; // 台词
  duration: string; // 时长
}

// 剪辑脚本模块
interface IEditingScriptModule {
  status: 'not_started' | 'in_progress' | 'completed';
  sourceType: 'shooting_script' | 'manual';
  sourceId?: string; // 引用的拍摄脚本ID
  sourceDescription: string; // 素材描述
  content: string; // 剪辑脚本内容（Markdown 或结构化）
}

// 视频封面模块
interface IVideoCoverModule {
  status: 'not_started' | 'in_progress' | 'completed';
  topic: string;
  platform?: string;
  covers: ICoverDesign[];
}

interface ICoverDesign {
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

// 多语言翻译模块
interface ITranslationModule {
  status: 'not_started' | 'in_progress' | 'completed';
  sourceContent: string;
  sourceLanguage: string;
  translations: ITranslationItem[];
}

interface ITranslationItem {
  targetLanguage: string;
  content: string;
  editedAt?: number;
}

// 资产库（第一版预留结构）
interface IAssetLibrary {
  productSellingPoints: IAssetCategory;
  customerPersonas: IAssetCategory;
  brandTone: IAssetCategory;
  historicalContent: IAssetCategory;
  scriptLibrary: IAssetCategory;
}

interface IAssetCategory {
  id: string;
  name: string;
  description: string;
  items: any[]; // 第一版为空数组
  imported: boolean;
}

-------

<scene_type>prototype-app</scene_type>

# UI 设计指南

## 1. 设计推导依据

- **参考意图**: Free Direction —— 无视觉参考材料，参考"供应商寻源工作台"仅作为左侧导航+主内容区的布局形态启发，视觉方向完全由工厂出海社媒获客业务语义推导。
- **核心情绪 / 应用类型**: 精准、务实、全球化视野的单人生产力工具，服务于工厂出海社媒内容生产全流程。
- **独特记忆点**: 左侧导航用"项目文件夹 + 编号板块"的层级隐喻，每个工作流板块用"输入区 → 生成动作 → 可编辑结果面板"的三段式卡片布局，强化 AI 协作中人的把关角色。

## 2. Art Direction

- **方向名**: 工业精准工作台
- **Design Style**: Swiss Minimalist 瑞士极简 + Editorial 编辑排版 —— 瑞士极简保证高密度信息的秩序感，Editorial 提升调研报告和脚本内容的阅读品质，契合"AI 生成 + 人改确认"的工作模式。
- **DNA 参数**: 圆角 subtle（rounded-md） / 阴影 subtle（shadow-sm） / 间距 standard（gap-4 / p-6） / 字体方向：等宽标题 + 无衬线正文 / 装饰手法：细线分隔、编号标识、板块色标条
- **应用类型**: Workflow —— 左侧导航 + 主内容区三栏（输入/动作/结果）或两栏（列表/详情）布局。

## 3. Color System

**色彩关系**: 深海蓝主色 + 冷灰中性基底 + 琥珀色强调（用于 AI 生成状态与提示），整体克制专业，符合工业出海 B2B 调性。
**配色设计理由**: 深海蓝传达信任、全球化与专业度，用于主交互与品牌锚点；冷灰背景降低长时间工作的视觉疲劳；琥珀色作为 AI 生成过程的状态提示，区别于 primary 且保留工业温度感。
**主色推导**: 从"工厂出海"的全球化、B2B 信任、工业精密感出发，选择偏深的蓝青色系（而非通用 SaaS 亮蓝），传达稳重与执行力。
**使用比例**: 65% 中性 / 25% 辅助 / 10% primary；primary 仅用于主按钮、当前导航项、关键状态标签，不用于 tab 底色、边框、图标常态。

| 角色 | CSS 变量 | Tailwind Class | HSL 值 | 设计说明 |
|---|---|---|---|---|
| bg | `--background` | `bg-background` | hsl(210 20% 98%) | 页面背景，冷调灰白 |
| card | `--card` | `bg-card` | hsl(0 0% 100%) | 卡片、表单、结果面板，纯白承载内容 |
| text | `--foreground` | `text-foreground` | hsl(215 28% 17%) | 标题正文，深墨蓝灰 |
| textMuted | `--muted-foreground` | `text-muted-foreground` | hsl(215 12% 45%) | 辅助说明、占位符、元信息 |
| primary | `--primary` | `bg-primary` / `text-primary` | hsl(210 100% 25%) | 深海蓝，主交互与品牌锚点 |
| primaryForeground | `--primary-foreground` | `text-primary-foreground` | hsl(0 0% 100%) | primary 上的文字 |
| accent | `--accent` | `bg-accent` | hsl(210 20% 96%) | hover/focus 浅底、选中态、菜单项背景 |
| accentForeground | `--accent-foreground` | `text-accent-foreground` | hsl(210 28% 20%) | accent 上的文字与图标 |
| border | `--border` | `border-border` | hsl(214 15% 90%) | 输入框、卡片、菜单边界 |

**语义色提示**:
- 成功（保存/生成完成）：bg hsl(142 55% 96%) / border hsl(142 40% 85%) / text hsl(142 65% 25%) —— 低饱和绿，与主色温一致偏冷
- 警告（待确认/需修订）：bg hsl(38 90% 96%) / border hsl(38 80% 85%) / text hsl(32 95% 30%) —— 琥珀色，AI 生成中与待确认状态共用
- 错误（生成失败/输入无效）：bg hsl(0 75% 97%) / border hsl(0 60% 88%) / text hsl(0 70% 35%) —— 低饱和红，饱和度与 primary 对齐

## 4. 字体与节奏

- **font-display**: IBM Plex Mono —— 等宽字体赋予编号、板块序号、AI 工作流标识以精密工业感，用于 H1、板块编号、步骤序号、状态标签
- **font-body**: Inter + Noto Sans SC —— 清晰中立的无衬线体，服务长文本阅读与表单填写，保证中英文混排舒适度
- **字号**: H1 text-3xl；H2 text-xl；H3 text-lg；body text-base；muted text-sm；等宽编号 text-xs / text-sm
- **圆角**: 小 —— rounded-md，体现工业工具的利落感，避免过度圆润削弱专业度

## 5. 全局布局契约

- **Reference Layout Use**: 按需求结构推导，左侧导航 + 主内容区的工作台形态来自"供应商寻源工作台"的功能隐喻，视觉与密度按本产品语义重建。
- **Page / Section Order**: 首页（项目列表）→ 新建项目 → 项目详情（5 板块入口 + 扩展位）→ 各板块工作流页面。
- **Standard Content Zone**: 后台 max-w-[1280px] + `mx-auto`，容纳三栏工作流与左侧导航的整体骨架。
- **Shell / Frame Alignment**: 左侧固定导航 + 右侧内容区独立滚动，内容容器内边距与导航顶部标题对齐。
- **Padding & Rhythm**: 内容区 `px-6 py-8`，卡片内 `p-6`，板块间距 `gap-6`，保持 8px 倍数节奏。
- **Full-bleed Zones**: 无全宽区域，所有内容受 Standard Content Zone 约束。
- **Local Narrowing**: 新建项目表单、资产库设置页可局部收窄至 `max-w-2xl`；调研报告长文编辑区可放宽至 `max-w-3xl` 提升阅读舒适度。
- **Overflow Strategy**: 6 环节流水线步骤条、多语种标签行、脚本分镜表格使用 `overflow-x-auto`。
- **Flexibility Boundary**: 允许移动端折叠侧栏、卡片内边距减半、工作流三栏改为纵向堆叠；不允许切换主色、圆角或阴影语言。

## 6. 视觉与动效

- **装饰**: 细线分隔 + 左侧色标条（每个板块一种低饱和色标，蓝/青/绿/橙/紫）+ 等宽编号标识
- **阴影/边界**: 轻 —— 卡片用 1px border + shadow-sm，聚焦时 border 色加深；不使用重阴影或浮起感
- **动效**: 克制 —— hover 用背景色微变 + 边框色加深；AI 生成按钮 loading 用左侧色标条呼吸动画；页面切换无过渡，聚焦内容产出效率

## 7. 组件原则

- 工作流页面统一三段式：左输入表单 / 中生成动作区 / 右结果编辑面板，移动端纵向堆叠。
- AI 生成结果默认可编辑（textarea 或 contenteditable），顶部显示"AI 生成 · 待确认"琥珀色标签，保存后变绿色"已保存"。
- 左侧导航：项目为一级，板块为二级（带 01-05 编号 + 色标条），扩展位为虚线占位项。
- 按钮、输入框、菜单必须有 Default / Hover / Active / Focus-visible / Disabled 五态。
- 空状态与加载状态延续色标条 + 等宽编号的视觉语言，不使用默认插画。

## 8. Image Direction

- **Image Role**: 无强制图片需求，优先通过排版、色标条、编号标识和细线分隔建立视觉记忆点。
- **Image Art Direction**: 无强制图片需求。
- **Image Prompt Keywords**: 无
- **Image Avoidance**: 避免通用科技感插图、商务人物握手素材图、无意义地球/数据抽象图、炫光渐变背景。

## 9. Anti-patterns

- **Split personality**: 首页用卡片栅格、工作流页又换成深色控制台；全站共享同一套冷灰底 + 深海蓝主色 + 浅圆角系统。
- **Phantom tokens**: 编造 shadcn/ui 不存在的 CSS 变量；只使用已定义的 9 个基础 token + 语义色，或在主题里补齐。
- **Default SaaS drift**: 回到亮蓝按钮、紫渐变、悬浮大卡片；用深海蓝 + 细线 + 编号的工业精密感取而代之。
- **Invisible interaction**: 只做 hover 不做 focus-visible；每个可交互元素必须有键盘可见的 outline 或边框高亮。
- **Mono-hue tyranny**: primary 同时用于按钮、tab、图标、边框、链接；按 65-25-10 把 primary 收回到 CTA 与当前导航，其余用 accent / border / textMuted 分层。
- **Status color drift**: 成功/警告/错误色饱和度过高，与主色脱节；语义色饱和度控制在 primary ±15% 以内，保持冷调统一。