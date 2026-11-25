import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Search, ArrowRight, Lightbulb } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  HELP_GROUPS,
  HELP_STATUS_META,
  helpTopicsOf,
  hasHelpDetail,
} from '@/lib/help';
import type { HelpStatus } from '@/lib/help';

const STATUS_CLASS: Record<HelpStatus, string> = {
  ready: 'border-success/40 text-success bg-success/10',
  building: 'border-warning/40 text-warning bg-warning/10',
  notes: 'border-primary/40 text-primary bg-primary/10',
  soon: 'border-border text-muted-foreground bg-muted',
};

export default function HelpPage() {
  const [keyword, setKeyword] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const kw = keyword.trim().toLowerCase();

  // 从板块详情页点面包屑里的组名回来时，定位到对应分区
  useEffect(() => {
    const key = location.hash.replace('#', '');
    if (!key) return;
    const el = document.getElementById(key);
    if (!el) return;
    // 等分组动画落位再滚，避免动画中途计算位置
    const t = setTimeout(() => el.scrollIntoView({ block: 'start' }), 260);
    return () => clearTimeout(t);
  }, [location.hash]);

  const all = HELP_GROUPS.flatMap((g) => helpTopicsOf(g.key));
  const counts = {
    total: all.length,
    ready: all.filter((t) => t.status === 'ready').length,
    building: all.filter((t) => t.status === 'building').length,
    notes: all.filter((t) => t.status === 'notes').length,
    soon: all.filter((t) => t.status === 'soon').length,
  };

  return (
    <div className="space-y-6 max-w-6xl">
      {/* 页头 */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-start justify-between gap-4 flex-wrap"
      >
        <div>
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <BookOpen className="size-5" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">帮助中心</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
            给刚接手的人一张「哪块干什么、从哪下手」的地图；也给对接开发的同事看每个板块为什么长成这样、哪里还没做。
          </p>
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-3 shrink-0">
          <span>
            共 <span className="font-semibold text-foreground tabular-nums">{counts.total}</span> 个板块
          </span>
          <span className="text-success">可用 {counts.ready}</span>
          <span className="text-warning">开发中 {counts.building}</span>
          <span className="text-primary">需配置 {counts.notes}</span>
          {counts.soon > 0 && <span>待开放 {counts.soon}</span>}
        </div>
      </motion.div>

      {/* 搜索 */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜板块名或关键词，比如「话术」「竞争」「品类」"
          className="pl-9"
        />
      </div>

      {/* 四组 */}
      {HELP_GROUPS.map((group, gi) => {
        const topics = helpTopicsOf(group.key).filter((t) =>
          !kw ? true : (t.title + t.oneLine).toLowerCase().includes(kw),
        );
        if (topics.length === 0) return null;
        return (
          <motion.section
            key={group.key}
            id={group.key}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06 * gi, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3 scroll-mt-6"
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">{group.label}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">{group.hint}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {topics.map((topic) => {
                const meta = HELP_STATUS_META[topic.status];
                const detailed = hasHelpDetail(topic);
                return (
                  <Card
                    key={topic.key}
                    className="h-full transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
                    onClick={() => navigate(`/help/${topic.key}`)}
                  >
                    <CardContent className="p-4 flex flex-col h-full">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-sm text-foreground leading-snug">
                          {topic.title}
                        </h3>
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-normal shrink-0 ${STATUS_CLASS[topic.status]}`}
                          title={meta.hint}
                        >
                          {meta.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2 leading-relaxed flex-1">
                        {topic.oneLine}
                      </p>
                      <div className="mt-3 flex items-center gap-1 text-xs text-primary">
                        {detailed ? (
                          <>
                            看说明
                            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                          </>
                        ) : (
                          <span className="text-muted-foreground">说明补写中</span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </motion.section>
        );
      })}

      {/* 底部提示 */}
      <div className="flex items-start gap-3 rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
        <Lightbulb className="size-4 text-warning shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          状态徽标按真实成熟度标：<span className="text-success">可用</span> 是现在就能跑、
          <span className="text-primary">需配置</span> 是功能做完了但要技术同事先接上 AI 服务（没配之前点生成会报错）、
          <span className="text-warning">开发中</span> 是有壳但功能没齐、
          <span className="text-foreground">待开放</span> 是还没做——看到「需配置」「开发中」别急着当成坏了，
          以清单里那一行的状态为准。
        </p>
      </div>
    </div>
  );
}
