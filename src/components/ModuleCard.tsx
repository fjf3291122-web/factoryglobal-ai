import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FileText,
  Video,
  Scissors,
  Image,
  Languages,
  Plus,
  ArrowRight,
  CheckCircle2,
  Clock,
  Circle,
  Clapperboard,
  Target,
  AtSign,
  RefreshCw,
} from 'lucide-react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { ModuleStatus, IProjectModules } from '@/lib/types';

type ModuleKey = keyof IProjectModules | 'brandStrategy' | 'contentProduction';

interface ModuleCardProps {
  projectId: string;
  moduleKey: ModuleKey;
  label: string;
  description: string;
  status: ModuleStatus;
  index: number;
  icon: 'marketResearch' | 'shootingScript' | 'editingScript' | 'videoCover' | 'translation' | 'contentProduction' | 'brandStrategy' | 'accountSetup' | 'reviewFeedback' | 'extension';
  summary?: string;
  isExtension?: boolean;
  extensionHint?: string;
}

const ICON_MAP = {
  marketResearch: FileText,
  shootingScript: Video,
  editingScript: Scissors,
  videoCover: Image,
  translation: Languages,
  contentProduction: Clapperboard,
  brandStrategy: Target,
  accountSetup: AtSign,
  reviewFeedback: RefreshCw,
  extension: Plus,
};

const STATUS_CONFIG: Record<ModuleStatus, { label: string; icon: typeof CheckCircle2; color: string }> = {
  not_started: { label: '未开始', icon: Circle, color: 'text-muted-foreground' },
  in_progress: { label: '进行中', icon: Clock, color: 'text-warning' },
  completed: { label: '已完成', icon: CheckCircle2, color: 'text-success' },
};

const PATH_MAP: Record<string, string> = {
  marketResearch: 'market-research',
  shootingScript: 'shooting-script',
  editingScript: 'editing-script',
  videoCover: 'video-cover',
  translation: 'translation',
  contentProduction: 'content-production',
  brandStrategy: 'brand-strategy',
  accountSetup: 'account-setup',
  reviewFeedback: 'review-feedback',
};

export default function ModuleCard({
  projectId,
  moduleKey,
  label,
  description,
  status,
  index,
  icon,
  summary,
  isExtension = false,
  extensionHint,
}: ModuleCardProps) {
  const navigate = useNavigate();
  const Icon = ICON_MAP[icon];
  const StatusIcon = STATUS_CONFIG[status].icon;

  const handleClick = () => {
    if (isExtension) return;
    navigate(`/projects/${projectId}/${PATH_MAP[moduleKey as string]}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
    >
      <Card
        className={`h-full transition-all duration-200 ${
          isExtension
            ? 'border-dashed cursor-default'
            : 'cursor-pointer hover:shadow-md hover:-translate-y-0.5 group'
        }`}
        onClick={handleClick}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div
              className={`size-11 shrink-0 rounded-lg flex items-center justify-center ${
                isExtension
                  ? 'bg-muted text-muted-foreground'
                  : 'bg-primary/10 text-primary'
              }`}
            >
              <Icon className="size-5" />
            </div>
            {!isExtension && (
              <Badge
                variant="outline"
                className={`text-xs font-normal flex items-center gap-1 ${STATUS_CONFIG[status].color}`}
              >
                <StatusIcon className="size-3" />
                {STATUS_CONFIG[status].label}
              </Badge>
            )}
          </div>
          <CardTitle className="text-base mt-3">{label}</CardTitle>
        </CardHeader>
        <CardContent className="pb-3">
          <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
          {summary && (
            <div className="mt-3 rounded-md border border-border/60 bg-muted/40 px-3 py-2">
              <p className="text-[10px] font-medium text-muted-foreground mb-1">最近产出</p>
              <p className="text-xs text-foreground/80 leading-relaxed line-clamp-2">{summary}</p>
            </div>
          )}
        </CardContent>
        <CardFooter className="pt-0">
          {!isExtension ? (
            <div className="flex items-center text-sm text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity">
              进入工作台
              <ArrowRight className="size-4 ml-1" />
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">{extensionHint}</div>
          )}
        </CardFooter>
      </Card>
    </motion.div>
  );
}
