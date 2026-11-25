import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Target,
  Compass,
  ListOrdered,
  AlertTriangle,
  PencilLine,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  HELP_GROUPS,
  HELP_STATUS_META,
  helpTopicByKey,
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

function SectionTitle({
  icon: Icon,
  title,
  hint,
}: {
  icon: typeof Target;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="size-4 text-primary shrink-0 mt-0.5" />
      <div>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
    </div>
  );
}

export default function HelpTopicPage() {
  const { topic } = useParams<{ topic: string }>();
  const navigate = useNavigate();
  const item = topic ? helpTopicByKey(topic) : undefined;

  if (!item) {
    return (
      <div className="space-y-4 max-w-2xl">
        <h1 className="text-xl font-semibold">找不到这篇说明</h1>
        <p className="text-sm text-muted-foreground">链接可能过期了，回帮助中心重新选一个板块。</p>
        <Button variant="outline" onClick={() => navigate('/help')} className="gap-1.5">
          <ArrowLeft className="size-4" />
          返回帮助中心
        </Button>
      </div>
    );
  }

  const group = HELP_GROUPS.find((g) => g.key === item.group);
  const meta = HELP_STATUS_META[item.status];
  const essay = item.essay ?? [];
  const detailed = hasHelpDetail(item);
  const siblings = helpTopicsOf(item.group).filter((t) => t.key !== item.key);

  return (
    <div className="space-y-6 max-w-3xl">
      {/* 面包屑（每一级都可点：帮助中心 = 返回板块地图，组名 = 回到该分区） */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
        <NavLink
          to="/help"
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
          title="返回板块地图"
        >
          <ArrowLeft className="size-3.5" />
          帮助中心
        </NavLink>
        <span>/</span>
        <NavLink
          to={`/help#${item.group}`}
          className="hover:text-foreground transition-colors"
          title="回到这个分区"
        >
          {group?.label}
        </NavLink>
        <span>/</span>
        <span className="text-foreground font-medium">{item.title}</span>
      </div>

      {/* 标题 */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-3"
      >
        <div className="flex items-baseline gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-foreground">{item.title}</h1>
          {item.motto && (
            <>
              <span className="hidden sm:inline-block w-px h-3.5 bg-border" aria-hidden />
              <span className="text-xs text-muted-foreground tracking-wide">{item.motto}</span>
            </>
          )}
          <Badge variant="outline" className={`text-xs font-normal ${STATUS_CLASS[item.status]}`}>
            {essay.length ? meta.label : `${meta.label} · ${meta.hint}`}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">{item.oneLine}</p>
        {item.link && (
          <Button size="sm" className="gap-1.5" onClick={() => navigate(item.link!.to)}>
            {item.link.label}
            <ArrowRight className="size-4" />
          </Button>
        )}
      </motion.div>

      {essay.length ? (
        <Card>
          <CardContent className="p-5 sm:p-6 space-y-4">
            {essay.map((para, i) => {
              const m = para.match(/^(.+?)——(.+)$/);
              if (i === 0 && m && para.startsWith('「')) {
                return (
                  <div key={i} className="border-l-2 border-primary pl-4 py-0.5 space-y-1.5">
                    <p className="text-base font-medium text-foreground leading-relaxed">{m[1]}</p>
                    <p className="text-xs text-muted-foreground">{m[2]}</p>
                  </div>
                );
              }
              return (
                <p key={i} className="text-sm text-foreground/90 leading-7">
                  {para}
                </p>
              );
            })}
          </CardContent>
        </Card>
      ) : detailed ? (
        <>
          {/* 解决什么问题 */}
          <Card>
            <CardContent className="p-4 space-y-2">
              <SectionTitle icon={Target} title="解决什么问题" />
              <p className="text-sm text-foreground/90 leading-relaxed">{item.problem}</p>
            </CardContent>
          </Card>

          {/* 什么时候用 */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <SectionTitle icon={Compass} title="什么时候该用它" hint="对上了就说明你该开这个板块了" />
              <ul className="space-y-2">
                {item.whenToUse?.map((line, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/90 leading-relaxed">
                    <span className="mt-1 size-1.5 rounded-full bg-primary shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* 三步上手 */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <SectionTitle icon={ListOrdered} title="怎么上手" hint="照着做一遍就熟了" />
              <ol className="space-y-3">
                {item.steps?.map((step, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="size-6 shrink-0 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center mt-0.5">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-foreground">{step.title}</p>
                      <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {/* 边界与坑 */}
          <Card className="border-warning/30 bg-warning/[0.04]">
            <CardContent className="p-4 space-y-3">
              <SectionTitle
                icon={AlertTriangle}
                title="边界与坑"
                hint="这些是「看着像 bug、其实是设计」的地方，也是还没做的部分"
              />
              <ul className="space-y-2">
                {item.edges?.map((line, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/90 leading-relaxed">
                    <span className="mt-1 size-1.5 rounded-full bg-warning shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="border-dashed">
          <CardContent className="p-6 text-center space-y-2">
            <PencilLine className="size-6 text-muted-foreground mx-auto" />
            <p className="text-sm font-medium text-foreground">这篇说明还在补写</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
              这个板块的定位和状态已经定了，但「什么时候用、怎么点、哪里还没做」还没写。
              先按上面那句话理解它，具体细节等补完再看。
            </p>
          </CardContent>
        </Card>
      )}

      {/* 同组其他板块 */}
      {siblings.length > 0 && (
        <div className="space-y-2 pt-2">
          <p className="text-xs text-muted-foreground">同一组的其他板块</p>
          <div className="flex flex-wrap gap-2">
            {siblings.map((s) => (
              <Button
                key={s.key}
                variant="outline"
                size="sm"
                className="h-7 text-xs font-normal"
                onClick={() => navigate(`/help/${s.key}`)}
              >
                {s.title}
              </Button>
            ))}
          </div>
        </div>
      )}

      <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => navigate('/help')}>
        <ArrowLeft className="size-4" />
        返回板块地图
      </Button>
    </div>
  );
}
