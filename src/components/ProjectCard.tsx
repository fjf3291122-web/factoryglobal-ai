import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { MoreVertical, Trash2, FolderOpen, CheckCircle2, Clock } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { categoryLabelOf } from '@/lib/categories';
import type { IProject } from '@/lib/types';

interface ProjectCardProps {
  project: IProject;
  onDelete: (id: string) => void;
  index: number;
}

const STATUS_MAP: Record<string, { label: string; variant: 'outline' | 'default' | 'secondary' }> = {
  not_started: { label: '未开始', variant: 'outline' },
  in_progress: { label: '进行中', variant: 'secondary' },
  completed: { label: '已完成', variant: 'default' },
};

const MODULE_LABELS: Record<string, string> = {
  marketResearch: '市场调研报告',
  brandPositioning: '品牌定位',
  shootingScript: '拍摄脚本',
  editingScript: '剪辑脚本',
  videoCover: '视频封面',
  translation: '多语言翻译',
};

export default function ProjectCard({ project, onDelete, index }: ProjectCardProps) {
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const mods = project.modules;
    const rank = (s: IProject['modules'][keyof IProject['modules']]['status']) =>
      s === 'completed' ? 2 : s === 'in_progress' ? 1 : 0;
    const combinedRank = (...ranks: number[]) =>
      ranks.every((value) => value === 2) ? 2 : ranks.some((value) => value > 0) ? 1 : 0;
    const contentRank = combinedRank(
      rank(mods.shootingScript.status),
      rank(mods.editingScript.status),
      rank(mods.videoCover.status),
      rank(mods.translation.status),
    );
    const brandRank = combinedRank(
      (mods.marketResearch.plan90days || '').trim() ? 2 : 0,
      rank(mods.brandPositioning.status),
    );
    const boardStatuses = [
      mods.marketResearch.status,
      brandRank === 2 ? 'completed' : brandRank === 1 ? 'in_progress' : 'not_started',
      contentRank === 2 ? 'completed' : contentRank === 1 ? 'in_progress' : 'not_started',
      mods.accountSetup.status,
      mods.reviewFeedback.status,
    ];
    const completed = boardStatuses.filter((s) => s === 'completed').length;
    const inProgress = boardStatuses.filter((s) => s === 'in_progress').length;
    const total = boardStatuses.length;
    const progress = Math.round((completed / total) * 100);
    return { completed, inProgress, total, progress };
  }, [project.modules]);

  const lastActiveModule = useMemo(() => {
    const mods = project.modules;
    if (mods.marketResearch.status !== 'not_started') return 'marketResearch';
    return null;
  }, [project.modules]);

  const categoryLabel = categoryLabelOf(project.categoryId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
    >
      <Card
        className="h-full transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
        onClick={() => navigate(`/projects/${project.id}`)}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="size-10 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <FolderOpen className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground truncate">{project.name}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  更新于 {formatDistanceToNow(project.updatedAt, { addSuffix: true, locale: zhCN })}
                </p>
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-destructive cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(project.id);
                  }}
                >
                  <Trash2 className="size-4 mr-2" />
                  删除项目
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent className="pb-3">
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <CheckCircle2 className="size-3.5 text-primary" />
              <span>
                {stats.completed}/{stats.total} 已完成
              </span>
            </div>
            {stats.inProgress > 0 && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="size-3.5 text-warning" />
                <span>{stats.inProgress} 进行中</span>
              </div>
            )}
          </div>
          <div className="mt-3 h-1.5 w-full bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${stats.progress}%` }}
            />
          </div>
        </CardContent>
        <CardFooter className="pt-0 flex-wrap gap-1.5">
          {categoryLabel ? (
            <Badge variant="secondary" className="text-xs font-normal">
              {categoryLabel}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
              未归类
            </Badge>
          )}
          {lastActiveModule && (
            <Badge variant="outline" className="text-xs font-normal">
              最近：{MODULE_LABELS[lastActiveModule]}
            </Badge>
          )}
          {!lastActiveModule && (
            <Badge variant="outline" className="text-xs font-normal">
              {STATUS_MAP.not_started.label}
            </Badge>
          )}
        </CardFooter>
      </Card>
    </motion.div>
  );
}
