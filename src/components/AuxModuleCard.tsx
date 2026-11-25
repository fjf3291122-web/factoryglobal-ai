import type { ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface AuxModuleCardProps {
  projectId: string;
  path: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
  countText?: string;
  index?: number;
}

/** 辅助板块卡片：不计入 01–05 主流程编号，视觉上比主板块更轻 */
export default function AuxModuleCard({
  projectId,
  path,
  label,
  description,
  icon: Icon,
  badge,
  countText,
  index = 0,
}: AuxModuleCardProps) {
  const navigate = useNavigate();

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
    >
      <Card
        className="h-full cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group border-border/60"
        onClick={() => navigate(`/projects/${projectId}/${path}`)}
      >
        <CardHeader className="pb-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="size-9 shrink-0 rounded-lg bg-muted/70 text-foreground/70 flex items-center justify-center">
              <Icon className="size-4" />
            </div>
            {badge ? (
              <Badge variant="secondary" className="text-[11px] font-normal">
                {badge}
              </Badge>
            ) : countText ? (
              <span className="text-xs text-muted-foreground tabular-nums">{countText}</span>
            ) : null}
          </div>
          <CardTitle className="text-sm font-semibold mt-2.5">{label}</CardTitle>
        </CardHeader>
        <CardContent className="pb-3">
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        </CardContent>
        <CardFooter className="pt-0">
          <div className="flex items-center text-xs text-primary/90 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
            打开
            <ArrowRight className="size-3.5 ml-1" />
          </div>
        </CardFooter>
      </Card>
    </motion.div>
  );
}
