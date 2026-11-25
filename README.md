# 项目技术规范

## 本地运行（脱离平台独立使用）

本工程已改造为独立可运行的网页应用。现有 AI 生成功能通过官方 Codex App Server 复用本机 ChatGPT 登录，无需另填 AI API Key。

```bash
# 1. 安装依赖（首次）
npm install

# 2. 检查本机 Codex 登录
codex login status
# 未登录时，在 Codex 桌面应用或 codex login 中完成 ChatGPT 登录

# 3. 启动（自动同时启动 AI 代理 + 前端）
npm run dev
# 打开启动输出中的网址；当前本机预览为 http://127.0.0.1:30126
```

说明：

- 项目和文字数据存浏览器本地（localStorage），图片、视频、Word、PDF 原件由本机 Node 服务流式保存到 `D:\工厂出海储存`，项目里只保留文件引用
- 原件存储目录可通过 `.env` 中的 `XUANJI_FILE_STORAGE_DIR` 修改。删除素材记录不会自动删除原件，避免误删文件
- 服务端口通过本机端口中心分配，记录在 `.codex-ports.json`。启动脚本复用已有服务，不终止或重启进程，前端使用严格端口模式。
- 页面顶部显示「Codex · 已登录」。点击状态可重新检查连接。AI 调用使用当前账号的 Codex 额度；登录过期或额度不足时会返回错误。
- 登录凭据由本机 Codex 管理；网页与本项目不读取、复制或存储登录令牌。`AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL` 不再用于生成。
- 调研、品牌定位、90 天计划、拍摄脚本、剪辑脚本、封面/图文文案、多语言翻译统一接入。一次生成一份内容，避免同时占用大量本机资源。
- 当前生成模式只处理已提供的文本，不自动联网检索。原有「事实待核实」要求继续保留。尚未实现的 AI 功能不会因切换登录方式自动开放。
- 飞书在线文档继续使用独立的飞书授权。仅需飞书导出时，再将 `.env.example` 复制为 `.env` 并填写飞书字段。
- 使用现有 Vite 进程时，前端从登记文件直接读取本机后端地址；无需重启前端。部署到其他电脑需安装 Codex、登录并重新登记本机端口。

接入依据：[官方 Codex App Server 文档](https://learn.chatgpt.com/docs/app-server)。协议测试使用 `node --test server/codex-client.test.mjs`，不会启动真实进程或使用账号额度。

## 输出形式（每个板块通用）

每个板块生成结果后，结果面板提供三种输出形式（外加复制/编辑）：

- **Markdown**：下载 .md 文件
- **Word**：下载 .docx 文档（标题/列表/表格自动排版）
- **飞书在线文档**：一键生成飞书在线文档并打开（需先配置飞书应用凭证，见 .env.example 注释：FEISHU_APP_ID / FEISHU_APP_SECRET / FEISHU_FOLDER_TOKEN）

## 执行规范（每个板块通用）

每个板块页面右上角有「执行规范」入口，可查看/修改该板块 AI 生成时遵循的规范：

- **编辑即保存**：修改存浏览器本地（localStorage），立即作用于该板块的 AI 生成
- **复制**：一键复制规范全文
- **导出 Markdown**：下载 .md 文件（备份 / 迁移 / 交给 AI 优化）
- **导入文件**：导入 .md / .txt 更新规范
- **恢复默认**：还原源码内置的默认规范

规范默认值在 `src/lib/specs/*.ts`（权威版）；界面修改只覆盖本机，不写入源码。要发布新版规范：在界面导出 .md → 更新 `src/lib/specs/` 对应文件 → 重新分发。04 拍摄脚本含两套规范（通用素材 / 真人出镜），02 另有品牌定位规范。

---

## 技术栈

- 前端: React 19 + TypeScript
- 样式: Tailwind CSS v4
- UI 组件: shadcn/ui `import { Button } from "@/components/ui/button";`
- 图标: lucide-react `import { SearchIcon } from "lucide-react";`
- 图表: echarts-for-react `import ReactECharts from "echarts-for-react";`
- 动画: framer-motion `import { motion } from "framer-motion";`
- 路由: react-router-dom `import { Link, useNavigate } from "react-router-dom";`

---

## 目录结构

```
src/
├── index.tsx            # 入口（勿修改）
├── app.tsx              # 路由配置（仅在 <Routes> 内增删 <Route>）
├── index.css            # 全局样式 + 主题变量
├── components/          # 基础 UI 组件（禁止存放业务组件）
│   ├── layout.tsx       # 全局布局容器（含 <Outlet />）
│   └── ui/              # shadcn/ui 内置组件（勿修改）
├── pages/               # 页面模块（每个页面一个目录）
│   ├── <PageName>/      # 页面目录示例
│   │   ├── PageName.tsx        # 页面入口文件与目录同名
│   │   └── components/         # 页面专属组件
│   └── NotFoundPage/
│       └── NotFoundPage.tsx
├── hooks/               # 自定义 Hooks
└── lib/                 # 工具函数（cn() 等）

shared/
└── static/              # 静态资源
    ├── data/            # 数据文件（JSON）
    └── images/          # 图片资源
```

---

## 模板初始状态

- `app.tsx` 首页路由指向平台内置的 `<Welcome />` 组件
- 开发时需将 `index` 路由替换为业务首页，并在 `pages/` 下创建对应页面目录
- `layout.tsx` 为空壳容器（仅 `<Outlet />`），需根据需求实现导航和布局

---

## 禁止修改的文件

| 文件 | 原因 |
|------|------|
| `src/index.tsx` | Provider 层级 + 样式引入，由模板管理 |
| `src/components/ui/*` | shadcn/ui 内置组件，版本锁定 |

---

## 文件放置规则

| 内容类型 | 放置位置 |
|---------|---------|
| 新页面 | `src/pages/<PageName>/PageName.tsx` |
| 页面专属组件 | `src/pages/<PageName>/components/` |
| 自定义 Hooks | `src/hooks/` |
| 工具函数 | `src/lib/` |
| 静态数据文件 | `shared/static/data/` |
| 静态图片 | `shared/static/images/` |

---

## 导入路径

```typescript
// @/ 别名 → src/
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";

// @shared/ 别名 → shared/
import heroImage from "@shared/static/images/hero.png";
import configData from "@shared/static/config.json";
```

---

## 路由配置

- 新增页面需在 `src/app.tsx` 的 `<Routes>` 内注册 `<Route>`
- `BrowserRouter` 已在 `index.tsx` 中配置，`app.tsx` 中**禁止**再包裹 Router

---

## 主题变量

主题色定义在 `src/index.css`，通过 `:root` CSS 变量 + `@theme inline` 注册到 Tailwind。

| 用途 | Tailwind 类 | CSS 变量 |
|------|------------|----------|
| 页面背景 | `bg-background` | `--background` |
| 主文本 | `text-foreground` | `--foreground` |
| 卡片背景 | `bg-card` | `--card` |
| 次要文本 | `text-muted-foreground` | `--muted-foreground` |
| 主色 | `bg-primary` / `text-primary` | `--primary` |
| 强调色 | `bg-accent` | `--accent` |
| 边框 | `border-border` | `--border` |
| 危险色 | `text-destructive` | `--destructive` |
| 图表色 | `bg-chart-1` ~ `bg-chart-5` | `--chart-1` ~ `--chart-5` |

HSL 格式使用**空格分隔**：`--primary: hsl(150 60% 40%);`
