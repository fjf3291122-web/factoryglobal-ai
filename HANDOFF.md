# 工厂出海智能工作台 · 交接说明（HANDOFF）

> 本文件是给接手方（AI 助手 / 开发者）的完整交接说明。阅读后即可开始工作，无需回溯原对话。

## 一、项目是什么

一个「工厂出海 AI 智能体工作台」网页应用，服务工厂出海社媒获客业务。核心能力：

| 板块 | 功能 | 页面文件 |
|---|---|---|
| 01 市场调研报告 | 按公司资料生成海外市场调研报告（市场大盘/出海环境/目标用户/竞品拆解/切入机会） | `src/pages/MarketResearchPage/MarketResearchPage.tsx` |
| 02 拍摄脚本 | 按选题+平台+目标市场生成分镜拍摄脚本 | `src/pages/ShootingScriptPage/ShootingScriptPage.tsx` |
| 03 剪辑脚本 | 按素材+时长+风格生成剪辑脚本（节奏/转场/字幕点） | `src/pages/EditingScriptPage/EditingScriptPage.tsx` |
| 04 视频封面 | 按选题+平台生成封面文案+视觉建议 | `src/pages/VideoCoverPage/VideoCoverPage.tsx` |
| 05 多语言翻译 | 中文内容重新创作（非直译）为 8 种目标语言 | `src/pages/TranslationPage/TranslationPage.tsx` |

辅助：项目文件夹管理（新建项目自动生成 5 板块目录）、资产库（产品卖点/客户画像/品牌调性/历史内容/话术库，本地存储）。

## 二、技术栈

- React 19 + TypeScript + Vite 8
- Tailwind CSS v4 + shadcn/ui 组件（`@/components/ui/*`）
- 路由：react-router-dom（`src/app.tsx` 内注册路由）
- 样式变量：`src/index.css`（:root CSS 变量 + Tailwind @theme）

## 三、架构要点（重要）

1. **AI 能力是本地代理接入的，不走平台**
   - 前端统一调用：`src/lib/ai.ts` 的 `aiStream(prompt, { system, temperature })`，返回流式迭代器 `{ content }`
   - 请求打到 `/api/ai/stream`，由 vite dev server 代理到 `http://127.0.0.1:8787`
   - 本地代理：`server/ai-proxy.mjs`（Node 原生 http，转发到 DeepSeek 兼容接口，SSE 流式返回）
   - API Key 只在 `.env` 的 `DEEPSEEK_API_KEY`，代理监听 127.0.0.1 回环地址，Key 不暴露给浏览器
2. **数据存储**：浏览器 localStorage（`src/lib/projects.ts`），单机使用，换浏览器不共享
3. **启动方式**：`npm run dev` 同时启动 AI 代理 + 前端（`scripts/dev.mjs`），浏览器开 `http://localhost:8001`

## 四、如何运行

```bash
npm install          # 安装依赖
# 编辑 .env：DEEPSEEK_API_KEY=sk-xxx（必填，https://platform.deepseek.com 获取）
npm run dev          # 同时启动 AI 代理(8787) + 前端(8001)
# 打开 http://localhost:8001
```

未配置 Key 时 AI 生成会提示错误，其余功能正常。配置项见 `.env.example`（DEEPSEEK_API_KEY / DEEPSEEK_BASE_URL / DEEPSEEK_MODEL / AI_PROXY_PORT）。

## 五、常见开发任务

### 1. 调整 AI 生成效果（最常用）
改各页面 `generateXxx` 函数里的 `aiStream(...)` 调用：`system` 是角色设定，第二个参数（模板字符串）是生成要求。例如市场调研报告的模板在 `MarketResearchPage.tsx` 的 `generateReport` 中。

### 2. 新增工作台板块
1. 在 `src/pages/` 下建 `<Name>Page/` 目录，写页面组件（表单 + aiStream 调用 + 结果编辑保存）
2. 在 `src/app.tsx` 的 `<Routes>` 注册路由
3. 在项目详情页（`src/pages/ProjectDetailPage/`）加板块入口卡片
4. 在 `src/lib/types.ts` 的 `IProject['modules']` 加对应模块类型
5. 数据读写走 `src/lib/projects.ts` 的 `updateProjectModule`

### 3. 修改界面样式
Tailwind 类 + `src/index.css` 主题变量（--primary 等，HSL 空格分隔格式）。

### 4. 修改 AI 代理（如换模型供应商）
改 `server/ai-proxy.mjs`。它是 OpenAI 兼容接口的薄代理，改 `BASE_URL` / 请求体即可适配任何兼容服务。

## 六、约束（不要改）

- `src/index.tsx`（Provider 层级 + 样式引入）
- `src/components/ui/*`（shadcn/ui 内置组件）
- `.env` 里已有的 Key 配置格式

## 七、当前状态

- ✅ 已从平台导出并独立化：5 个板块 AI 全部接入 DeepSeek，本地跑通
- ✅ 类型检查（tsc）与 lint（eslint src）全绿
- ✅ DeepSeek Key 已更换并实测可用（HTTP 200，端到端 `8001 → 8787 → api.deepseek.com` 通）
- ✅ 01 市场调研已按《规范 v4.1》重写并实测生成一篇（12,835 字，规定章节全部命中）
- ⏳ 02–05 四个板块仍用旧提示词，等委托方提供规范
- 📌 已知边界与未验证项见 **`缺口记录.md`**（交付必读）
- 📌 数据在本地浏览器，不跨设备；多人协作（Git/账号）暂未启用，后续需要时再接入

## 八、给接手方的话

用户是工厂出海业务的负责人，工作台的价值在"真实、能用、不翻车"。改任何 AI 生成逻辑时，遵循项目背景里的原则：**对外的、影响品牌的内容（文案、翻译、脚本）要保真实感、避免 AI 味和翻译腔；内部流程尽量自动化**。翻译板块强调"重新创作非直译"。

## 九、2026-11-03 完善记录（本轮改动）

### 修掉的缺陷
1. **环节编号被写成字符串**：市场调研页保存环节时把 `currentStep` 存成了 `"3"`，刷新后步骤条高亮失效。已改为存数字，并在加载时对历史数据做一次 `Number()` 归一。
2. **状态徽标不刷新**：生成/保存后页面里的 `project` 是旧快照，「未开始/进行中/已完成」标签和项目卡数据不会变。现在每个板块保存后都会用 `getProjectById` 重新取一次。
3. **剪辑脚本的「引用拍摄脚本」形同虚设**：下拉框的取值逻辑是死的，选不动。改成「带入 / 重新带入」按钮，并处理「项目里还没拍摄脚本」的引导。
4. **生成过程不能中止**：`aiStream` 现在支持 `signal`，结果面板在生成中会显示「停止」，中断时保留已生成的部分并标记 `in_progress`。

### 新增能力
5. **表单草稿自动保存**（`src/hooks/useModuleAutosave.ts`，800ms 防抖）：选题、平台、目标市场、公司资料、原文、目标语种等输入切页/刷新不再丢。
6. **资产库真正接入生成**（`src/lib/assets.ts`）：品牌调性 / 产品卖点 / 客户画像 / 话术库会拼进 system 提示词，各页也会提示「已引用 N 条资产」。
7. **拍摄脚本多平台一次生成**：平台改为多选（TikTok / Reels / LinkedIn / Facebook / YouTube），一次调用按平台分章输出，并写回 `platforms[]`。
8. **视频封面可选方案数量**（2/3/4 组），并给出「选择建议」章节。
9. **翻译板块**：可引用项目内已有成果（调研报告/拍摄脚本/剪辑脚本/封面方案）作为原文；支持单语种导出 .txt/.md、**导出 SRT 字幕**（`exportAsSrt`）。
10. **整项目交付**（`src/lib/projectDocs.ts`）：项目详情页新增「复制全部 / 导出全部」，把 5 个板块合成一份带结构标题的 Markdown；板块卡显示「最近产出」摘要和「n/5 个板块已有产出」。
11. **数据备份**（`src/lib/backup.ts`）：首页「数据备份」支持导出/恢复 JSON（含项目与资产库），换机器或清缓存前先备份。

### 基础设施
12. `server/ai-proxy.mjs`：`.env` 支持运行期热读取（改完 Key 不用重启）、容忍 BOM、进程环境变量优先，并对 401/402/429 给出中文可读提示。
13. `src/lib/ai.ts`：统一导出 `isAbortError`，页面据此区分「用户主动停止」和「真的失败」。

### 验证方式
- `npm run typecheck`、`eslint src` 均通过
- vite dev（8001）能正常编译上述所有改动模块
- AI 链路实测：换 Key 后 200 通过，端到端可用

## 十、2026-11-03 第二轮：01 板块接入《海外市场调研报告 · 规范 v4.1》

### 落地位置
- 规范正文：`src/lib/specs/marketResearch.ts` 的 `MARKET_RESEARCH_SPEC`
- Brief 组装：同文件 `buildMarketResearchPrompt()`
- 调用方：`src/pages/MarketResearchPage/MarketResearchPage.tsx` 的 `generateReport()`

### 两处有意的偏离（改动方须知情）
1. **删除了规范的版本变更记录**（v1.0–v4.1 的修订台账）。它只描述"规范怎么改的"，对生成无约束力，保留会消耗上下文并可能被模型误当作正文。**从「## 0. 总则」往后的强制规则、判据表、阈值全部保留**。若要一字不改入库，整体替换该常量即可。
2. **新增了「5 本环境的硬限制」一节**。原因：工作台无联网检索，而规范要求每条事实带 [N] 出处。该节禁止编造来源/URL/文件名，要求未核实处标「待核实（需检索确认）」并归入第 10 章，标题强制带「（框架稿·事实待核实）」。删掉这一节会直接导致伪造引用。

### 表单新增字段（存于 `companyProfile` 的索引签名中）
`category`（品类，必填）、`customerType`（A/B/C/D/UNKNOWN）、`catalog`（目录册摘录）、`decisionQuestion`、`purposes`（以「、」连接的字符串，UI 侧转数组）。

### 实测
用「棘轮扳手套装 / 德国+波兰 / B2B 分销 / 找卖点」跑通一篇：12,835 字；委托方前提记录区、主分析单元声明、执行摘要五段、第 1–10 章、来源清单、定位四象限、弱点地图、卖点表、待验证项清单全部命中；"Knipex 代工 8 年"被正确判为「有利宣称，不作结论依据」。

### 未解决
见 `缺口记录.md`：A1 联网检索缺失（最关键）、A2 其余 4 个板块规范未提供、C 节未验证清单。

## 十一、2026-11-03 第三轮：02 板块接入《通用素材拍摄脚本规范 v3.2》

### 产出物性质变了（重要）
旧版生成的是**分镜脚本**（台词、字幕、剪辑顺序）；按新规范，02 现在生成的是**给摄影团队的镜头清单**——不写旁白、不写台词、不排剪辑顺序。这是规范明文要求，不是实现缩水。
后果：03 剪辑脚本若引用 02 的产出，只能拿到"拍了什么"，拿不到口播词。口播文案需要等"真人出镜"版规范，或单独补环节。

### 落地位置
- 规范正文：`src/lib/specs/shootingScript.ts`（`SHOOTING_SCRIPT_SPEC`）
- Brief 组装：同文件 `buildShootingScriptPrompt()`；缺刚性项判定 `getMissingRigidItems()`
- 调用方：`src/pages/ShootingScriptPage/ShootingScriptPage.tsx`
- 数据结构：`IShootingScriptModule` 扩展了 `brand / skus / compliance / sellingPoints / positioning / aspect / resources / scriptType`（可选字段），`topic` 语义由"选题"改为"品类"

### 做过的适配（不是照抄）
原规范是聊天型：4 步流程（判定→提问→生成→校验）+ 预填版/定稿版两轮交互。工作台没有第二轮对话，因此：
- "提问"改写为表单字段，只有**品类必填**（对应规范"最低启动门槛：一个类目即可"）
- 缺刚性 3 条时，页面直接黄色警告"将输出【预填版】"，并在 prompt 里强制标题标注
- 省略了 §START 启动卡、方法论论证、三品类案例对比、变更记录（皆不参与生成）
- K1–K6、V1–V9 的判据、阈值、标记含义全部保留

### 实测
1. 商用制冰机（刚性 3 条齐全）：8,542 字。ESMA 在办被正确标 ⚠ 而非入镜；阿联酋/沙特两版铭牌与插头分条分文件；涉密项标 🔒；横屏母版标 ◎；12 小时连续出冰标 🧪；自检给出三层数量
2. 劳保安全鞋（只给品类）：4,247 字。标题自动为「（预填版）」，未编造 EN ISO 20345 等认证名称，待确认表完整

### 真人出镜模式（同日追加，第二份规范 v3.9）
- 规范正文：`src/lib/specs/onCameraScript.ts`；Brief 与 A 档缺失判定在同文件
- 同一页面上以「脚本类型」切换：通用素材 / 真人出镜；两套表单字段不同（真人版多出公司主体、Slogan、品类池、出镜人、现状卡、语言、买家场景）
- 数据结构：`IShootingScriptModule` 再扩展 `companyName / slogan / productPool / host / currentState / language / buyerScene`
- **A 档缺失时的行为**：按规范"不许假设、不许部分开工"，此时只输出「启动信息缺口清单」，不出脚本表格；页面同时用黄色框列出缺哪几项
- 实测：A 档齐全 → 5,474 字，六列脚本表（含英文口播与拍摄状态）、头部信息块（词数按 `(时长−落版)×2.25` 算）、拍摄任务清单、待确认清单、四道自查齐全；未提供 Slogan 时落版留 `[SLOGAN — 待品牌方确认]` 占位并给候选；208mm 孔距被标为「欧洲通用（待核）」而非全球通用
- 实测：A 档全缺 → 1,911 字，只出缺口清单，无脚本表格

### 两版规范的关系（给接手方）
同一页面、同一存储字段，靠 `scriptType` 区分。**不要合并成一套 prompt**：通用版产出镜头清单（无口播、给摄影团队），真人版产出拍摄脚本（含英文口播全文、给摄制组开机）。合并会同时破坏两边的自检标准。

## 十二、2026-11-03 第四轮：03 剪辑脚本接入《FEVP 流水线规范 v2.4.7》（轻量版）

### 为什么是"轻量版"
FEVP 是整条流水线的总纲（选题 → 脚本 → 平台改编 → 发布 → 归因），它假设存在**素材台账、宣称台账、进度表、四道闸门、5 个签核点**。工作台没有这些界面，也没有"发布"环节。
经委托方确认，只取三样：**十条铁律 + 三模式判定 + 待确认清单**，且**只作用于 03 板块**。

### 落点
- `src/lib/specs/editingScript.ts`：`EDITING_BRIEF_RULES`（十条铁律 + 红线 + 剪辑专属要求 + 按模式改产出）、`detectEditingMode()`、`buildEditingPrompt()`
- `src/pages/EditingScriptPage/EditingScriptPage.tsx`：顶部模式徽标、投放平台多选、`audited` 复选框
- `IEditingScriptModule` 扩展：`platforms / extraRequirements / audited`

### 模式判定（本工具的实现）
| 条件 | 模式 | 产出 |
|---|---|---|
| 素材内容 < 30 字 | 建档 | **只出待拍清单 + 待确认清单，不出剪辑脚本** |
| 有素材内容，未勾选审计 | 快速初稿 | 出剪辑脚本，标题带【快速初稿 · 素材未审计 · 不得直接发布】 |
| 有素材内容 + 勾选「素材已文件级审计、宣称已审批」 | 正式生产 | 标题带【正式生产 · 仍需人工签核】 |

**为什么不自动判正式生产**：规范要求四件套齐全 + 台账级预筛，工作台无台账，无法自动验证，只能由用户显式声明。

### 十条铁律在 03 的落地差异（重要）
规范铁律 2「宣称看状态」要求查宣称台账。本工具无台账，因此实现为**更强的约束**：剪辑脚本里**一切具体数字、认证、性能、承诺一律不得写**，只能转中性表述。
实测验证：输入里给了"寿命测试台 20 万次（数据屏读数没拍清）"，产出正确拒绝写入该数字，改为"测到放心为止"，并把"数据屏不可读"列为该镜头的禁用理由。

### 实测
1. 快速初稿（30 秒 / TikTok+Reels / 快节奏）：2,765 字。时间轴七列表格（含「对应素材状态」逐行标注）、口播稿、待确认清单、风险提示清单齐全
2. 建档（只给"锁体"二字）：2,143 字。只出待拍清单与待确认清单，**无时间轴**

## 十三、2026-11-03 第五轮：02 支持一份/两份输出 + 可勾选待拍清单

### 做了什么
1. **产出份数可选**：`outputMode = universal | on_camera | both`。选 `both` 时依次调用两次（先通用、再真人），合并成一篇文档，中间用 `---` 分隔，标题各带一级标题
2. **自动抽待拍清单**：两个规范的 prompt 末尾都追加了 `SHOT_LIST_INSTRUCTION`，要求正文后输出一个 ```json 纯数组代码块；`parseShotList()` 把该块从正文中剥离，解析成 `IShotItem[]` 存入 `modules.shootingScript.shotList`
3. **可勾选清单界面** `src/components/ShotChecklist.tsx`：进度条、全部/未拍/待确认/已拍四种筛选、勾选即写回项目、一键导出 Markdown（带 `- [ ]` 复选框，可打印带去现场）
4. 两份合并时编号自动加前缀（`U·` / `R·`）避免撞号；`mergeShotItems()` 去重

### 关键文件
- `src/lib/shotList.ts`：指令文本、解析、前缀、合并、导出
- `src/components/ShotChecklist.tsx`
- `IShootingScriptModule` 新增 `outputMode` 与 `shotList`

### 实测
商用制冰机（通用版）：脚本 8,945 字，抽出 **32 条**镜头，JSON 全部可解析、无缺字段，优先级分布 P0 18 / P1 11 / P2 3；ESMA 在办被自动标成 `pending`（需确认）。

### 边界（写清楚，别误用）
- 这**不是素材台账**：勾选只代表"拍到了"，没有文件级审计、没有授权字段、没有替换/版本记录
- 要做 FEVP 意义上的台账（文件 ID、时长、画幅、授权、水印、音乐），仍需新建「素材与合规」板块（见 `缺口记录.md` A5）

## 十四、2026-11-03 第六轮：五个板块统一加「我的修改要求」

### 解决的问题
生成结果不一定合适，而原来只有"改结果、保存结果"这一条路，改完的要求无法带到下一次生成。

### 落地
- `src/lib/adjustment.ts`：`withAdjustment(prompt, text)` 统一把用户要求拼到提示词末尾，并声明优先级：**用户要求 > 规范默认值 > 模型偏好**，唯一底线是不许编造
- `src/components/ModuleAdjustBox.tsx`：可折叠的输入框，自动保存（600ms 防抖提示），带示例句快捷追加，已填字数可见
- `IProject.adjustments?: Partial<Record<ModuleKey, string>>`：**按项目 + 板块**分别存储，换项目互不影响
- `projects.ts` 新增 `getProjectAdjustment / saveProjectAdjustment`
- 五个板块（01 市场调研 / 02 拍摄脚本 / 03 剪辑脚本 / 04 视频封面 / 05 翻译）全部接入，位置统一在生成按钮正上方

### 优先级设计（重要，别改坏）
调整要求可以推翻规范的写法、结构、语气、长度，但**不能推翻"不得编造事实"**——否则用户写一句"把认证都补上"，模型就会编。这条底线写在 `ADJUSTMENT_HEADER` 里。

### 未验证
- 只做了类型与编译检查，**未在界面上实际点击验证**（本轮没有消耗生成额度做真实调用）
- 自动保存是逐键写 localStorage，输入很长时可能有轻微卡顿；若出现，可改成失焦保存

## 十五、2026-11-03 第七轮：04 扩为「封面与图文」，接入《通用多平台图片内容系统 1.0》

### 为什么改结构而不是替换
委托方给的规范是**图片轮播 / 图文帖**（TikTok Photo Mode + 挂载平台），与本模块原有的"视频封面文案"不是同一种产出物。
因此做成两种产出类型共存：`outputType = video_cover | photo_post`，互不覆盖。

### 落地
- `src/lib/specs/photoPost.ts`：`PHOTO_POST_SPEC`（八条固定层、三个硬上限、公共素材分析四类结论 + 角色标签、TK 交付清单、FB/Pin 模块、两种输出模式）+ `buildPhotoPostPrompt()`
- `src/pages/VideoCoverPage/VideoCoverPage.tsx` 重写：产出类型切换、图片描述、材质、产品状态、价格、购买入口、受众、素材类型、授权、挂载平台、决策稿开关
- `IVideoCoverModule` 扩展 9 个字段

### 两处关键适配
1. **看图 → 文字描述**：模型不支持图片输入，改为用户逐行描述每张图；prompt 明令禁止"从图中可以看到"这类话，拿不准的降级为 `[FIELD]`。
2. **拍板机制 → 开关**：规范是"先出决策稿→你拍板→再出成稿"，单页工具用一个复选框实现 `decisionFirst`；勾选时只出决策稿（素材结论 + 风险 + 推荐方向 + ≤3 个待决问题）。

### 委托方六条假设的处理
| 假设 | 处理 |
|---|---|
| TK 主平台，FB/Pin 按需挂载 | 采纳；挂载平台做成多选，未勾选不产出 |
| 品类限实体商品 | 采纳（与工作台业务一致） |
| 四类结论替代打分表 | 采纳，写进 spec |
| 英文正文 + 中文释义 | 采纳 |
| 三个硬上限（卖点 3 / TK 标签 4–6 / TK 图片 3–6） | 采纳，写死 |
| 数量类默认值非强制 | 采纳，prompt 里注明"素材撑不住就减" |

### 状态
- `tsc` / `eslint` 通过，页面可编译
- **未做真实生成验证**：DeepSeek 账户余额不足（402），需充值后补测








