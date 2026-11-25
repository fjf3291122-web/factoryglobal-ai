import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Calendar, Clock, Copy, ArrowUpFromLine, ClipboardList, BookOpen, LayoutGrid, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import ModuleCard from '@/components/ModuleCard';
import AuxModuleCard from '@/components/AuxModuleCard';
import { getProjectById, setProjectCategory } from '@/lib/projects';
import { projectTaskStats } from '@/lib/team';
import { categoryLabelOf, childrenOf, listAllCategories } from '@/lib/categories';
import { leadCounts, listLeads } from '@/lib/leads';
import {
  buildProjectMarkdown,
  exportProjectAsMarkdown,
  getModuleSummary,
} from '@/lib/projectDocs';
import { copyToClipboard } from '@/lib/export';
import type { IProject, ModuleStatus } from '@/lib/types';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { toast } from 'sonner';

const BRAND_KEYS = ['brandPositioning'] as const;
const CONTENT_KEYS = ['shootingScript', 'editingScript', 'videoCover', 'translation'] as const;

const MODULES_CONFIG = [
  {
    key: 'marketResearch' as const,
    label: '01 市场调研报告',
    description: '5 环节流水线：资料建档 → 调研报告 → 第一次见面 → 调研沟通记录 → 复盘修订',
    icon: 'marketResearch' as const,
  },
  {
    key: 'brandStrategy' as const,
    label: '02 品牌定位与策略',
    description: '90 天行动计划 + 品牌定位，明确目标客户、品牌价值与差异化方向',
    icon: 'brandStrategy' as const,
  },
  {
    key: 'accountSetup' as const,
    label: '03 账号搭建与维护',
    description: '海外社媒账号资料卡、主页搭建、日常维护与登录凭据',
    icon: 'accountSetup' as const,
  },
  {
    key: 'contentProduction' as const,
    label: '04 内容生产及发布',
    description: '拍摄脚本 → 剪辑脚本 → 封面图文 → 多语言翻译，一条龙产出发布内容',
    icon: 'contentProduction' as const,
  },
  {
    key: 'reviewFeedback' as const,
    label: '05 复盘与反馈',
    description: '按天按平台记 5 个指标，周五汇总成周复盘，结论一键转待办',
    icon: 'reviewFeedback' as const,
  },
];

const STATUS_RANK: Record<ModuleStatus, number> = { completed: 2, in_progress: 1, not_started: 0 };
function combinedStatus(ranks: number[]): ModuleStatus {
  if (ranks.every((rank) => rank === 2)) return 'completed';
  return ranks.some((rank) => rank > 0) ? 'in_progress' : 'not_started';
}

/** 90 天计划是否有产出（数据存于 marketResearch.plan90days） */
function hasPlan90Output(project: IProject): boolean {
  return (project.modules.marketResearch.plan90days || '').trim().length > 0;
}

function getCardStatus(project: IProject, key: (typeof MODULES_CONFIG)[number]['key']): ModuleStatus {
  if (key === 'brandStrategy') {
    const plan90Rank = hasPlan90Output(project) ? 2 : 0;
    return combinedStatus([plan90Rank, ...BRAND_KEYS.map((k) => STATUS_RANK[project.modules[k].status])]);
  }
  if (key === 'contentProduction') {
    return combinedStatus(CONTENT_KEYS.map((k) => STATUS_RANK[project.modules[k].status]));
  }
  return project.modules[key].status;
}

function hasCardOutput(project: IProject, key: (typeof MODULES_CONFIG)[number]['key']): boolean {
  if (key === 'brandStrategy') {
    return hasPlan90Output(project) || BRAND_KEYS.some((k) => getModuleSummary(project, k, 1).length > 0);
  }
  if (key === 'contentProduction') {
    return CONTENT_KEYS.some((k) => getModuleSummary(project, k, 1).length > 0);
  }
  return getModuleSummary(project, key, 1).length > 0;
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [catTop, setCatTop] = useState('');
  const [catSub, setCatSub] = useState('');
  const [cats, setCats] = useState(() => listAllCategories());

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
  }, [id, navigate]);

  const categoryLabel = categoryLabelOf(project?.categoryId);

  /** 打开品类弹层：先把当前品类反查成大行业 / 子类目两格 */
  const openCategoryDialog = () => {
    const list = listAllCategories();
    setCats(list);
    const cur = list.find((c) => c.id === project?.categoryId);
    const parent = cur?.parentId ? list.find((c) => c.id === cur.parentId) : undefined;
    setCatTop(parent ? parent.name : cur?.name || '');
    setCatSub(parent ? cur?.name || '' : '');
    setCatOpen(true);
  };

  const saveCategory = () => {
    if (!project) return;
    const list = listAllCategories();
    const topItem = list.find((c) => !c.parentId && c.name === catTop);
    const subItem = topItem ? list.find((c) => c.parentId === topItem.id && c.name === catSub) : undefined;
    const nextId = subItem?.id || topItem?.id || '';
    setProjectCategory(project.id, nextId);
    setProject(getProjectById(project.id) || null);
    setCatOpen(false);
    toast.success(nextId ? '品类已更新' : '已设为未归类');
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const taskStats = projectTaskStats(project.id);
  const leadStats = leadCounts(listLeads(project));
  const leadTotal = leadStats.total;
  const leadOverdue = leadStats.overdue;

  return (
    <div className="space-y-8">
      {/* Breadcrumb & Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-4"
      >
        <div className="flex items-center gap-2 text-sm">
          <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
            工作台概况
          </NavLink>
          <span className="text-muted-foreground">/</span>
          <span className="text-foreground font-medium">{project.name}</span>
        </div>

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{project.name}</h1>
            <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Calendar className="size-3.5" />
                创建于 {formatDistanceToNow(project.createdAt, { addSuffix: true, locale: zhCN })}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="size-3.5" />
                更新于 {formatDistanceToNow(project.updatedAt, { addSuffix: true, locale: zhCN })}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-2.5">
              <span className="text-xs text-muted-foreground">所属品类</span>
              <Badge
                variant={categoryLabel ? 'secondary' : 'outline'}
                className={categoryLabel ? 'font-normal' : 'font-normal text-muted-foreground'}
              >
                {categoryLabel || '未归类'}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={openCategoryDialog}
              >
                修改
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => navigate(`/projects/${project.id}/board`)}
            >
              <LayoutGrid className="size-4" />
              任务看板
              {taskStats.total > 0 && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {taskStats.done}/{taskStats.total}
                </span>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={async () => {
                const ok = await copyToClipboard(buildProjectMarkdown(project));
                if (ok) toast.success('已复制全部文档（Markdown）');
                else toast.error('复制失败，请改用导出');
              }}
            >
              <Copy className="size-4" />
              复制全部
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                exportProjectAsMarkdown(project);
                toast.success('已导出全部文档');
              }}
            >
              <ArrowUpFromLine className="size-4" />
              导出全部
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/')} className="gap-1.5">
              <ArrowLeft className="size-4" />
              返回
            </Button>
          </div>
        </div>
      </motion.div>

      {/* Module Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h2 className="text-lg font-semibold">工作台板块</h2>
          <span className="text-sm text-muted-foreground">
            {MODULES_CONFIG.filter((mod) => hasCardOutput(project, mod.key)).length}/
            {MODULES_CONFIG.length} 个板块已有产出
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULES_CONFIG.map((mod, idx) => (
            <ModuleCard
              key={mod.key}
              projectId={project.id}
              moduleKey={mod.key}
              label={mod.label}
              description={mod.description}
              status={getCardStatus(project, mod.key)}
              index={idx}
              icon={mod.icon}
              summary={
                mod.key === 'brandStrategy'
                  ? [
                      hasPlan90Output(project) ? '90 天计划' : '',
                      ...BRAND_KEYS.map((k) => getModuleSummary(project, k)),
                    ]
                      .filter(Boolean)
                      .join('；') || undefined
                  : mod.key === 'contentProduction'
                    ? CONTENT_KEYS.map((k) => getModuleSummary(project, k)).filter(Boolean).join('；') || undefined
                    : getModuleSummary(project, mod.key)
              }
            />
          ))}
          {/* Extension placeholder */}
          <ModuleCard
            projectId={project.id}
            moduleKey="marketResearch"
            label="＋ 扩展位"
            description="还剩互动承接、数据复盘两个位；线索管理已在下方「辅助板块」开好"
            status="not_started"
            index={MODULES_CONFIG.length}
            icon="extension"
            isExtension
            extensionHint="功能规划中，敬请期待"
          />
        </div>
      </div>

      {/* 辅助板块（不计入主流程编号） */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">辅助板块</h2>
            <span className="text-xs text-muted-foreground">不计入 01–05 编号</span>
          </div>
          <span className="text-sm text-muted-foreground">本项目单独存放，不占主流程进度</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AuxModuleCard
            projectId={project.id}
            path="meeting-log"
            label="需求与会议台账"
            description="老板随时提的需求、大会小会记录，以及待办 / 待验收 / 已办；与 01 调研沟通记录可互相关联"
            icon={ClipboardList}
            badge="开发中"
            index={0}
          />
          <AuxModuleCard
            projectId={project.id}
            path="product-manual"
            label="产品资料手册"
            description="产品目录、参数表、认证证书与报价单；上传后自动抽正文，可按关键词搜到原文"
            icon={BookOpen}
            countText="0 项"
            index={2}
          />
          <AuxModuleCard
            projectId={project.id}
            path="leads"
            label="客户线索管理"
            description="询盘进来先记一条，走新询盘 → 已报价 → 打样 / 谈判 → 成单；谁跟、下一步、哪天跟，一眼看到"
            icon={UserRound}
            countText={`${leadTotal} 条${leadOverdue > 0 ? ` · 逾期 ${leadOverdue}` : ''}`}
            index={1}
          />
        </div>
      </div>

      {/* 设置所属品类 */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>设置所属品类</DialogTitle>
            <DialogDescription>
              品类字典全站共用，这里只决定这个项目归到哪条线；01–05 板块与生成提示词都会带上它。
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-3">
            <div className="space-y-2">
              <Label htmlFor="detail-cat-top">大行业</Label>
              <select
                id="detail-cat-top"
                value={catTop}
                onChange={(e) => {
                  setCatTop(e.target.value);
                  setCatSub('');
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">未归类</option>
                {cats
                  .filter((c) => !c.parentId)
                  .map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="detail-cat-sub">子类目（可留空）</Label>
              <select
                id="detail-cat-sub"
                value={catSub}
                onChange={(e) => setCatSub(e.target.value)}
                disabled={!catTop}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <option value="">不细分</option>
                {(catTop ? childrenOf(cats.find((c) => !c.parentId && c.name === catTop)?.id || '') : []).map(
                  (c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCatOpen(false)}>
              取消
            </Button>
            <Button onClick={saveCategory}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
