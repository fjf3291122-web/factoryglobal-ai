import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import {
  RefreshCw,
  ArrowLeft,
  Info,
  Check,
  Plus,
  Pencil,
  Trash2,
  ListPlus,
  TrendingUp,
  CalendarDays,
  ClipboardList,
  CalendarRange,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getProjectById, updateProject } from '@/lib/projects';
import ModuleStamp from '@/components/ModuleStamp';
import { transferReviewActions } from '@/lib/reviewTodos';
import { buildWeeklyReviewContext } from '@/lib/weeklyReviewAi';
import WeeklyJudgment from './WeeklyJudgment';
import {
  METRIC_KEYS,
  addDay,
  addWeek,
  channelBreakdown,
  dateOfTs,
  dayLabel,
  daysAgo,
  daysOfWeek,
  deleteDay,
  deleteWeek,
  freshnessOf,
  latestWeekDelta,
  listDays,
  listWeeks,
  mondayOf,
  parseMetric,
  sumMetrics,
  updateDay,
  updateWeek,
  weekLabel,
  type DayInput,
  type Metrics,
  type WeekInput,
} from '@/lib/reviews';
import type { IProject, IReviewDay, IReviewWeek } from '@/lib/types';

function metricLine(m: Metrics): string {
  return `播放 ${m.views} · 点赞 ${m.likes} · 评论 ${m.comments} · 私信 ${m.dms} · 询盘 ${m.leads}`;
}

/** 5 个数字输入 */
type MetricDraft = Record<keyof Metrics, string>;

function MetricsInputs({ value, onChange }: { value: MetricDraft; onChange: (next: MetricDraft) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
      {METRIC_KEYS.map((m) => (
        <div key={m.key} className="space-y-1">
          <Label className="text-[11px] text-muted-foreground" title={m.hint}>
            {m.label}
          </Label>
          <Input
            type="text"
            inputMode="numeric"
            aria-label={m.label}
            aria-invalid={parseMetric(value[m.key]) === null}
            value={value[m.key]}
            className="h-8 text-xs tabular-nums"
            onChange={(e) => onChange({ ...value, [m.key]: e.target.value })}
          />
        </div>
      ))}
    </div>
  );
}

function MetricChips({ m }: { m: Metrics }) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {METRIC_KEYS.map((k) => (
        <span
          key={k.key}
          className={`inline-flex items-baseline gap-1 rounded-md border px-1.5 py-0.5 text-[11px] ${
            k.key === 'leads'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-border/60 bg-muted/30 text-foreground/80'
          }`}
          title={k.hint}
        >
          <span className="text-muted-foreground">{k.label}</span>
          <span className="font-semibold tabular-nums">{m[k.key]}</span>
        </span>
      ))}
    </div>
  );
}

const TEXTAREA =
  'w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring';

function todayStr(): string {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

function emptyDay(): DayInput {
  return { date: todayStr(), channel: '', content: '', views: 0, likes: 0, comments: 0, dms: 0, leads: 0, note: '' };
}

/** 每日记录表单（页内，不用弹层） */
function DayForm({
  originalUpdatedAt,
  initial,
  submitLabel,
  onCancel,
  onSubmit,
  onDelete,
}: {
  originalUpdatedAt?: number;
  initial: DayInput;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (input: DayInput, version?: number) => void;
  onDelete?: () => void;
}) {
  const [version] = useState(originalUpdatedAt);
  const [d, setD] = useState<DayInput>({ ...initial });
  const [counts, setCounts] = useState<MetricDraft>(() => ({
    views: String(initial.views), likes: String(initial.likes), comments: String(initial.comments),
    dms: String(initial.dms), leads: String(initial.leads),
  }));
  const invalid = METRIC_KEYS.filter(m => parseMetric(counts[m.key]) === null);
  const set = <K extends keyof DayInput>(k: K, v: DayInput[K]) => setD((p) => ({ ...p, [k]: v }));

  const submit = () => {
    if (!d.date) {
      toast.error('先选日期');
      return;
    }
    const metrics: Metrics = { views: 0, likes: 0, comments: 0, dms: 0, leads: 0 };
    for (const { key } of METRIC_KEYS) {
      const value = parseMetric(counts[key]);
      if (value === null) return;
      metrics[key] = value;
    }
    onSubmit({ ...d, ...metrics, channel: d.channel.trim(), content: d.content.trim(), note: d.note.trim() }, version);
  };

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
      <div className="grid sm:grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">日期 *</Label>
          <Input type="date" value={d.date} className="h-8 text-xs" onChange={(e) => set('date', e.target.value)} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px] text-muted-foreground">平台 / 账号（同一天几个平台就记几条）</Label>
          <Input
            value={d.channel}
            placeholder="例：TikTok 主号 / FB 主页 / 视频号"
            className="h-8 text-xs"
            onChange={(e) => set('channel', e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">这天发了什么</Label>
        <Input
          value={d.content}
          placeholder="例：S6A 顶喷细节实拍（15s）"
          className="h-8 text-xs"
          onChange={(e) => set('content', e.target.value)}
        />
      </div>

      <MetricsInputs value={counts} onChange={setCounts} />
      {!!invalid.length && <p role="alert" className="text-xs text-destructive">
        {invalid.map(m => m.label).join('、')}请填写非负整数。确认没有发生时填 0。
      </p>}

      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">备注（投放、置顶、异常都写这）</Label>
        <Input
          value={d.note}
          placeholder="例：投了 20 美金加热；评论区有人问价格"
          className="h-8 text-xs"
          onChange={(e) => set('note', e.target.value)}
        />
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" className="h-7 px-2.5 text-xs" disabled={invalid.length > 0} onClick={submit}>
          {submitLabel}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onCancel}>
          取消
        </Button>
        {onDelete && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive gap-1 ml-auto"
            onClick={onDelete}
          >
            <Trash2 className="size-3" />
            删除这条
          </Button>
        )}
      </div>
    </div>
  );
}

function emptyWeek(): WeekInput {
  return { weekStart: mondayOf(), highlight: '', feedback: '', didWell: '', improve: '', nextAction: '' };
}

/** 周复盘表单：只写文字，指标自动汇总 */
function WeekForm({
  project,
  originalUpdatedAt,
  initial,
  submitLabel,
  onCancel,
  onSubmit,
  onDelete,
  otherWeekStarts,
}: {
  project: IProject;
  originalUpdatedAt?: number;
  initial: WeekInput;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (input: WeekInput, version?: number) => void;
  onDelete?: () => void;
  /** 已经存在的其它周复盘（用来挡住「同一周写两条」） */
  otherWeekStarts: string[];
}) {
  const [d, setD] = useState<WeekInput>({ ...initial });
  const [version] = useState(originalUpdatedAt);
  const [adoptedSource, setAdoptedSource] = useState('');
  const set = <K extends keyof WeekInput>(k: K, v: WeekInput[K]) => setD((p) => ({ ...p, [k]: v }));
  const dup = !!d.weekStart && otherWeekStarts.includes(d.weekStart);

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
      <div className="space-y-1 sm:max-w-xs">
        <Label className="text-[11px] text-muted-foreground">复盘哪一周（选那一周的任一天，自动归到周一）*</Label>
        <Input
          type="date"
          value={d.weekStart}
          className="h-8 text-xs"
          onChange={(e) => {
            const start = e.target.value ? mondayOf(e.target.value) : '';
            if (start !== d.weekStart) {
              setD(prev => ({ ...prev, weekStart: start, ...(adoptedSource ? { judgment: '', nextWeekActions: [] } : {}) }));
              setAdoptedSource('');
            }
          }}
        />
        {d.weekStart && (
          <p className={`text-[11px] leading-relaxed ${dup ? 'text-rose-600' : 'text-muted-foreground'}`}>
            {dup
              ? `这一周（${weekLabel(d.weekStart)}）已经有一条复盘了，再存会变成两条同周记录——直接在列表里编辑那条。`
              : `将归入 ${weekLabel(d.weekStart)}，指标按这 7 天的日记录自动汇总`}
          </p>
        )}
      </div>

      {d.weekStart && !dup && <WeeklyJudgment key={d.weekStart} project={project} weekStart={d.weekStart}
        onAdopt={(draft, source) => {
          setD(prev => ({ ...prev, judgment: draft.judgment, nextWeekActions: draft.actions }));
          setAdoptedSource(source);
        }}
      />}
      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">本周判断</Label>
        <textarea aria-label="本周判断" rows={3} className={TEXTAREA} value={d.judgment ?? ''}
          placeholder="可手写，也可审核 AI 草稿后修改" onChange={e => set('judgment', e.target.value)} />
      </div>
      {!!d.nextWeekActions?.length && <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">下周三条动作</Label>
        {d.nextWeekActions.map((action, index) => <textarea key={index} aria-label={`下周动作 ${index + 1}`}
          rows={2} className={TEXTAREA} value={action}
          onChange={e => set('nextWeekActions', d.nextWeekActions?.map((a, i) => i === index ? e.target.value : a))} />)}
      </div>}
      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">这一周整体做了什么</Label>
        <textarea
          value={d.highlight}
          rows={2}
          placeholder="例：5 个平台共发 8 条，主打车间实拍 + S6A 细节；TikTok 加热 20 美金"
          className={TEXTAREA}
          onChange={(e) => set('highlight', e.target.value)}
        />
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">客户反馈原话（私信 / 评论 / 当面说的，照抄）</Label>
        <textarea
          value={d.feedback}
          rows={2}
          placeholder="例：「300mm 顶喷能不能便宜 5 个点」——迪拜客户 11-11 私信"
          className={TEXTAREA}
          onChange={(e) => set('feedback', e.target.value)}
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">做对了什么</Label>
          <textarea
            value={d.didWell}
            rows={2}
            placeholder="例：车间实拍完播率更高，私信量跟着上来"
            className={TEXTAREA}
            onChange={(e) => set('didWell', e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">下次改什么</Label>
          <textarea
            value={d.improve}
            rows={2}
            placeholder="例：开头 3 秒直接上产品，别先放厂门口"
            className={TEXTAREA}
            onChange={(e) => set('improve', e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">下一步动作（写完可一键转成会议待办）</Label>
        <Input
          value={d.nextAction}
          placeholder="例：下周补拍 2 条 300mm 顶喷细节，发给迪拜客户"
          className="h-8 text-xs"
          onChange={(e) => set('nextAction', e.target.value)}
        />
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          className="h-7 px-2.5 text-xs"
          disabled={!d.weekStart || dup}
          onClick={() => {
            if (!d.weekStart) {
              toast.error('先选这一周的日期');
              return;
            }
            const fresh = getProjectById(project.id);
            if (adoptedSource && (!fresh || adoptedSource !== JSON.stringify(buildWeeklyReviewContext(fresh, d.weekStart)))) {
              toast.error('采用草稿后日记录发生变动，请重新生成、核对后再保存。');
              return;
            }
            if (adoptedSource && !d.judgment?.trim()) {
              toast.error('请保留或补写审核后的本周判断。');
              return;
            }
            const actions = d.nextWeekActions?.map(a => a.trim());
            if (actions?.length && (actions.some(a => !a) || new Set(actions).size !== actions.length)) {
              toast.error('请把下周动作写完整，重复的动作请合并或改写。');
              return;
            }
            onSubmit({
              ...d,
              reviewedAt: adoptedSource ? Date.now() : d.reviewedAt,
              judgment: d.judgment?.trim(),
              nextWeekActions: actions,
              highlight: d.highlight.trim(),
              feedback: d.feedback.trim(),
              didWell: d.didWell.trim(),
              improve: d.improve.trim(),
              nextAction: d.nextAction.trim(),
            }, version);
          }}
        >
          {adoptedSource ? '审核并保存' : submitLabel}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onCancel}>
          取消
        </Button>
        {onDelete && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive gap-1 ml-auto"
            onClick={onDelete}
          >
            <Trash2 className="size-3" />
            删除这周
          </Button>
        )}
      </div>
    </div>
  );
}

/** 05 复盘与反馈：按天、按平台记数；周五汇总成一周结论 */
export default function ReviewFeedbackPage() {
  const { id } = useParams<{ id: string }>();
  return id ? <ReviewWorkspace key={id} id={id} /> : null;
}

function ReviewWorkspace({ id }: { id: string }) {
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [creatingDay, setCreatingDay] = useState(false);
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [creatingWeek, setCreatingWeek] = useState(false);
  const [editingWeekId, setEditingWeekId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
    const refresh = () => {
      const latest = getProjectById(id);
      if (latest) setProject(latest);
    };
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [id, navigate]);

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const days = listDays(project);
  const weeks = listWeeks(project);
  const totals = sumMetrics(days);
  const curWeek = mondayOf();
  const curWeekDays = daysOfWeek(days, curWeek);
  const curWeekChannels = channelBreakdown(curWeekDays).length;
  const curWeekTotals = sumMetrics(curWeekDays);
  const delta = latestWeekDelta(days, 'leads');
  const latestDay = days[0];
  const latestGap = latestDay ? daysAgo(latestDay.date) : NaN;
  // 有日记录、但还没写复盘的那些周
  const pendingWeeks = [...new Set(days.map((d) => mondayOf(d.date)))]
    .filter((s) => !weeks.some((w) => w.weekStart === s))
    .sort((a, b) => (a < b ? 1 : -1));

  const apply = (change: (latest: IProject) => IProject | null) => {
    const latest = getProjectById(id);
    if (!latest) { toast.error('找不到这个项目'); return false; }
    const next = change(latest);
    if (next && next !== latest) updateProject(next, 'reviewFeedback');
    setProject(next ?? latest);
    return !!next;
  };

  const saveWeek = (input: WeekInput, weekId?: string, originalUpdatedAt?: number) => apply(latest => {
    const existing = latest.reviewWeeks ?? [];
    if (existing.some(w => w.weekStart === input.weekStart && w.id !== weekId)) {
      toast.error('这一周已有复盘，请打开那条记录编辑。');
      return null;
    }
    if (weekId && existing.find(w => w.id === weekId)?.updatedAt !== originalUpdatedAt) {
      toast.error('这条复盘已在其他页面变动，请取消编辑并重新打开。');
      return null;
    }
    return weekId ? updateWeek(latest, weekId, input) : addWeek(latest, input);
  });

  // 按日期分组（倒序、同一天多条并列）
  const groups: { date: string; items: IReviewDay[] }[] = [];
  for (const d of days) {
    const last = groups[groups.length - 1];
    if (last && last.date === d.date) last.items.push(d);
    else groups.push({ date: d.date, items: [d] });
  }

  const toTodo = (w: IReviewWeek) => {
    apply(latest => {
      const saved = latest.reviewWeeks?.find(item => item.id === w.id);
      if (!saved) { toast.error('这条复盘已删除'); return null; }
      const transfer = transferReviewActions(latest, saved);
      if (transfer.added) toast.success(`已转入会议待办 ${transfer.added} 条`);
      else toast.info('这些动作已在会议待办中');
      return transfer.project;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm flex-wrap">
        <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
          工作台概况
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <NavLink to={`/projects/${id}`} className="text-muted-foreground hover:text-foreground transition-colors">
          {project.name}
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <span className="text-foreground font-medium">复盘与反馈</span>
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-4">
          <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <RefreshCw className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">05 复盘与反馈</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              按日期和平台手填播放、点赞、评论、私信、询盘。同一平台一天发布多条内容时，可分别记录。每周汇总数据、整理客户反馈并写下判断。
            </p>
            {project && <ModuleStamp project={project} moduleKey="reviewFeedback" className="mt-1.5" />}
            <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
              本周 {weekLabel(curWeek)}：{curWeekDays.length} 条 · {curWeekChannels} 个平台 · 询盘{' '}
              {curWeekTotals.leads}
              {curWeekDays.length === 0 ? (
                <Badge
                  variant="outline"
                  className="ml-2 text-[10px] font-normal border-amber-300 bg-amber-50 text-amber-700"
                >
                  本周还没记
                </Badge>
              ) : (
                latestGap >= 2 && (
                  <Badge
                    variant="outline"
                    className="ml-2 text-[10px] font-normal border-amber-300 bg-amber-50 text-amber-700"
                  >
                    最近一次是 {freshnessOf(latestDay!.date)}，该补了
                  </Badge>
                )
              )}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              累计（全部周）{days.length} 条日记录 · 询盘 {totals.leads} · 播放 {totals.views}
              {latestDay && (
                <span className="text-muted-foreground">
                  {' '}
                  · 最近记录 {dayLabel(latestDay.date)}（{freshnessOf(latestDay.date)}）
                </span>
              )}
              {delta && (
                <span className={delta.value >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                  {' '}
                  · 最近一周询盘环比 {delta.value >= 0 ? '+' : ''}
                  {delta.value}
                </span>
              )}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={() => navigate(`/projects/${id}`)}>
          <ArrowLeft className="size-4" />
          返回
        </Button>
      </div>

      {/* ---------- 每日记录 ---------- */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarDays className="size-4 text-primary" />
            <CardTitle className="text-base">每日记录</CardTitle>
            <span className="text-xs text-muted-foreground">按平台和发布内容分开记</span>
            <Button size="sm" className="h-7 px-2 text-xs gap-1 ml-auto" onClick={() => setCreatingDay(true)}>
              <Plus className="size-3" />
              记一条
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          {creatingDay && (
            <DayForm
              initial={emptyDay()}
              submitLabel="存这条"
              onCancel={() => setCreatingDay(false)}
              onSubmit={(input) => {
                if (!apply(latest => addDay(latest, input))) return;
                setCreatingDay(false);
                toast.success('这条记录已存下');
              }}
            />
          )}

          {days.length === 0 && !creatingDay ? (
            <div className="rounded-md border border-dashed border-border/60 py-8 text-center space-y-2">
              <TrendingUp className="size-7 text-muted-foreground/40 mx-auto" />
              <p className="text-sm font-medium">还没有日记录</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                发完内容顺手记一条：选日期、标平台、填 5 个数。同一平台一天发两条也各记一条，周汇总会自动加总。
              </p>
              <Button size="sm" className="h-7 px-2 text-xs gap-1 mt-1" onClick={() => setCreatingDay(true)}>
                <Plus className="size-3" />
                记第一条
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {groups.map((g) => {
                const gm = sumMetrics(g.items);
                return (
                  <div key={g.date} className="rounded-lg border border-border/60 overflow-hidden">
                    <div className="flex items-center gap-2 flex-wrap bg-muted/30 px-2.5 py-1.5">
                      <span className="text-xs font-semibold tabular-nums">{dayLabel(g.date)}</span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {g.items.length} 条 · 播放 {gm.views} · 询盘 {gm.leads}
                      </span>
                    </div>
                    <div className="divide-y divide-border/50">
                      {g.items.map((d) => {
                        if (editingDayId === d.id) {
                          return (
                            <div key={d.id} className="p-2.5">
                              <DayForm
                                originalUpdatedAt={d.updatedAt}
                                initial={{
                                  date: d.date,
                                  channel: d.channel,
                                  content: d.content,
                                  views: d.views,
                                  likes: d.likes,
                                  comments: d.comments,
                                  dms: d.dms,
                                  leads: d.leads,
                                  note: d.note,
                                }}
                                submitLabel="保存"
                                onCancel={() => setEditingDayId(null)}
                                onSubmit={(input, version) => {
                                  if (!apply(latest => {
                                    if (latest.reviewDays?.find(day => day.id === d.id)?.updatedAt !== version) {
                                      toast.error('这条日记录已变动，请核对后再保存。');
                                      return null;
                                    }
                                    return updateDay(latest, d.id, input);
                                  })) return;
                                  setEditingDayId(null);
                                  toast.success('已保存');
                                }}
                                onDelete={() => {
                                  if (!window.confirm(`删掉 ${dayLabel(d.date)} 这条记录？`)) return;
                                  if (!apply(latest => deleteDay(latest, d.id))) return;
                                  setEditingDayId(null);
                                  toast.success('已删除');
                                }}
                              />
                            </div>
                          );
                        }
                        return (
                          <div key={d.id} className="px-2.5 py-2 space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-normal ${
                                  d.channel ? '' : 'text-muted-foreground'
                                }`}
                              >
                                {d.channel || '未标平台'}
                              </Badge>
                              {d.content && <span className="text-xs text-foreground/85">{d.content}</span>}
                              <div className="ml-auto flex items-center gap-1">
                                <button
                                  type="button"
                                  title="编辑"
                                  className="text-muted-foreground hover:text-foreground transition-colors px-1"
                                  onClick={() => setEditingDayId(d.id)}
                                >
                                  <Pencil className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  title="删除"
                                  className="text-muted-foreground hover:text-destructive transition-colors px-1"
                                  onClick={() => {
                                    if (!window.confirm(`删掉 ${dayLabel(d.date)} 这条记录？`)) return;
                                    if (!apply(latest => deleteDay(latest, d.id))) return;
                                    toast.success('已删除');
                                  }}
                                >
                                  <Trash2 className="size-3" />
                                </button>
                              </div>
                            </div>
                            <MetricChips m={d} />
                            {d.note && <p className="text-[11px] text-muted-foreground break-words">备注：{d.note}</p>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ---------- 周复盘 ---------- */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarRange className="size-4 text-primary" />
            <CardTitle className="text-base">周复盘</CardTitle>
            <span className="text-xs text-muted-foreground">指标自动从日记录汇总，你只写结论</span>
            <Button size="sm" className="h-7 px-2 text-xs gap-1 ml-auto" onClick={() => setCreatingWeek(true)}>
              <Plus className="size-3" />
              写这周
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          {pendingWeeks.length > 0 && (
            <div className="text-[11px] leading-relaxed text-amber-700 bg-amber-50 border border-amber-200/60 rounded px-2.5 py-1.5">
              有日记录但还没写复盘：{pendingWeeks.map((s) => weekLabel(s)).join('、')}——点「写这周」把结论补上。
            </div>
          )}
          {creatingWeek && (
            <WeekForm
              project={project}
              initial={emptyWeek()}
              submitLabel="存这周"
              otherWeekStarts={weeks.map((w) => w.weekStart)}
              onCancel={() => setCreatingWeek(false)}
              onSubmit={(input) => {
                if (!saveWeek(input)) return;
                setCreatingWeek(false);
                toast.success('这周复盘已存下');
              }}
            />
          )}

          {weeks.length === 0 && !creatingWeek ? (
            <div className="rounded-md border border-dashed border-border/60 py-8 text-center space-y-2">
              <ClipboardList className="size-7 text-muted-foreground/40 mx-auto" />
              <p className="text-sm font-medium">还没有周复盘</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                周五点「写这周」：指标不用填，按日记录自动加起来；只写这周整体做了什么、客户原话、改什么、下一步。
              </p>
              <Button size="sm" className="h-7 px-2 text-xs gap-1 mt-1" onClick={() => setCreatingWeek(true)}>
                <Plus className="size-3" />
                写第一周
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {weeks.map((w) => {
                if (editingWeekId === w.id) {
                  return (
                    <WeekForm
                      key={w.id}
                      project={project}
                      originalUpdatedAt={w.updatedAt}
                      initial={{
                        weekStart: w.weekStart,
                        highlight: w.highlight,
                        feedback: w.feedback,
                        didWell: w.didWell,
                        improve: w.improve,
                        nextAction: w.nextAction,
                        reviewedAt: w.reviewedAt,
                        judgment: w.judgment,
                        nextWeekActions: w.nextWeekActions,
                      }}
                      submitLabel="保存"
                      otherWeekStarts={weeks.filter((x) => x.id !== w.id).map((x) => x.weekStart)}
                      onCancel={() => setEditingWeekId(null)}
                      onSubmit={(input, version) => {
                        if (!saveWeek(input, w.id, version)) return;
                        setEditingWeekId(null);
                        toast.success('已保存');
                      }}
                      onDelete={() => {
                        if (!window.confirm(`删掉 ${weekLabel(w.weekStart)} 这周复盘？`)) return;
                        if (!apply(latest => deleteWeek(latest, w.id))) return;
                        setEditingWeekId(null);
                        toast.success('已删除');
                      }}
                    />
                  );
                }
                const wDays = daysOfWeek(days, w.weekStart);
                const wm = sumMetrics(wDays);
                const byChannel = channelBreakdown(wDays);
                return (
                  <Card key={w.id} className="border-border/60">
                    <CardHeader className="pb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-sm font-semibold tabular-nums">{weekLabel(w.weekStart)}</CardTitle>
                        <Badge variant="outline" className="text-[10px] font-normal tabular-nums">
                          区间内 {wDays.length} 条日记录
                        </Badge>
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          {w.reviewedAt ? '已审核 · ' : ''}结论写于 {dateOfTs(w.updatedAt)}（{freshnessOf(dateOfTs(w.updatedAt))}）
                        </span>
                        <div className="ml-auto flex items-center gap-1">
                          {(w.nextAction.trim() || !!w.nextWeekActions?.length) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[11px] gap-1"
                              onClick={() => toTodo(w)}
                            >
                              <ListPlus className="size-3" />
                              转成待办
                            </Button>
                          )}
                          <button
                            type="button"
                            title="编辑"
                            className="text-muted-foreground hover:text-foreground transition-colors px-1"
                            onClick={() => setEditingWeekId(w.id)}
                          >
                            <Pencil className="size-3" />
                          </button>
                          <button
                            type="button"
                            title="删除"
                            className="text-muted-foreground hover:text-destructive transition-colors px-1"
                            onClick={() => {
                              if (!window.confirm(`删掉 ${weekLabel(w.weekStart)} 这周复盘？`)) return;
                              if (!apply(latest => deleteWeek(latest, w.id))) return;
                              toast.success('已删除');
                            }}
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0 space-y-2.5">
                      {wDays.length === 0 ? (
                        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/60 rounded px-2 py-1">
                          这一周还没有日记录，汇总为 0——想看出趋势，先在上面补几条。
                        </p>
                      ) : (
                        <>
                          <MetricChips m={wm} />
                          <div className="space-y-1">
                            {byChannel.map((c) => (
                              <p key={c.channel} className="text-[11px] text-muted-foreground tabular-nums">
                                <span className="text-foreground/80">{c.channel}</span>（{c.count} 条）:
                                {metricLine(c.metrics)}
                              </p>
                            ))}
                          </div>
                        </>
                      )}

                      {w.judgment && <p className="text-sm whitespace-pre-wrap"><strong className="mr-2">本周判断</strong>{w.judgment}</p>}
                      {!!w.nextWeekActions?.length && <div className="rounded-md bg-primary/5 px-3 py-2 text-sm">
                        <p className="font-medium">下周动作</p>
                        <ol className="list-decimal pl-5">{w.nextWeekActions.map((a, i) => <li key={i}>{a}</li>)}</ol>
                      </div>}
                      {w.highlight && (
                        <p className="text-xs text-foreground/85 leading-relaxed">
                          <span className="text-muted-foreground">这周做了什么：</span>
                          {w.highlight}
                        </p>
                      )}
                      {w.feedback && (
                        <p className="text-xs text-foreground/85 leading-relaxed">
                          <span className="text-muted-foreground">客户反馈原话：</span>
                          {w.feedback}
                        </p>
                      )}
                      {w.didWell && (
                        <p className="text-xs text-foreground/85 leading-relaxed">
                          <span className="text-muted-foreground">做对了什么：</span>
                          {w.didWell}
                        </p>
                      )}
                      {w.improve && (
                        <p className="text-xs text-foreground/85 leading-relaxed">
                          <span className="text-muted-foreground">下次改什么：</span>
                          {w.improve}
                        </p>
                      )}
                      {w.nextAction && (
                        <div className="rounded-md border border-primary/25 bg-primary/5 px-2.5 py-1.5">
                          <p className="text-xs text-foreground/90 leading-relaxed">
                            <span className="text-primary font-medium">下一步：</span>
                            {w.nextAction}
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="rounded-lg bg-muted/40 border border-border/40 px-4 py-3 flex items-start gap-2.5">
        <Info className="size-4 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground/80 mb-1">为什么按天记、按周看</p>
          一天发好几个平台，混在一起记就看不出「哪个平台在起量、哪条内容带的询盘」。所以数按天、按平台记，周复盘只负责汇总和写结论。
          指标是手抄的，不接平台后台：口径不一致、接口要审核，抓来的数常对不上，宁可少而准。数据跟着项目、存在当前浏览器。
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">这个板块要做什么</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <ul className="space-y-2">
            {[
              '每日记录：日期 + 平台 + 这天的内容 + 5 个指标（播放 / 点赞 / 评论 / 私信 / 询盘）+ 备注',
              '一天几个平台就记几条，页面按日期分组，同一天各平台并列，并给当日合计',
              '周复盘只写文字：这周做了什么、客户原话、做对了什么、下次改什么、下一步动作',
              '周卡的指标自动从当周日记录汇总，并给各平台小计，能看出哪个平台在起量',
              '每张周卡只算自己那 7 天：记新一周不会动旧一周的数字；同一周重复写会被挡住，要改就编辑那条',
              '动作转入待办时保留来源周、截止日期、本周判断和改进项。客户原话只保留在周复盘',
              '页头给本周条数 / 平台数、累计询盘、最近一周询盘环比',
              '时效提示：本周还没记 / 「最近一次是 N 天前，该补了」/ 周卡标「结论写于哪天」/ 列出有日记录但没写复盘的周',
              '各平台统计口径不同，请核对后台后手工录入五项指标。此处不接平台接口或导入 CSV',
            ].map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
                <Check className="size-3.5 text-primary shrink-0 mt-1" />
                <span className="text-foreground/90">{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
