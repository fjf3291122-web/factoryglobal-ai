import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, FileDown, Save, Trash2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { exportAsMarkdown } from '@/lib/export';
import { exportAsDocx } from '@/lib/docx';
import {
  buildWeeklySnapshot,
  deleteWeeklyReport,
  getWeeklyReport,
  listWeeklyReports,
  shiftWeek,
  upsertWeeklyReport,
  weekLabel,
  weekRangeOf,
  weeklyReportFilename,
  weeklyReportMarkdown,
  weeklyReportPlainText,
} from '@/lib/weeklyReports';
import { getProjectById } from '@/lib/projects';
import type { IWeeklyReport } from '@/lib/types';

interface Props {
  projectId: string;
  projectName: string;
  onChanged?: () => void;
}

function dayOf(weekStart: string, i: number): string {
  const d = new Date(`${weekStart}T00:00:00`);
  d.setDate(d.getDate() + i);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 对外项目周报：给工厂老板看，字段里天生没有内部人名与卡点 */
export default function WeeklyReportPanel({ projectId, projectName, onChanged }: Props) {
  const [range, setRange] = useState(() => weekRangeOf());
  const [greeting, setGreeting] = useState('');
  const [delivered, setDelivered] = useState('');
  const [nextUp, setNextUp] = useState('');
  const [asks, setAsks] = useState('');
  const [saved, setSaved] = useState<IWeeklyReport | undefined>(undefined);
  const [history, setHistory] = useState<IWeeklyReport[]>([]);

  const load = (weekStart: string) => {
    const existing = getWeeklyReport(projectId, weekStart);
    const all = listWeeklyReports(projectId);
    setSaved(existing);
    // 新的一周没写过时，称呼沿用上一次写过的，省得每周重填
    setGreeting(existing?.greeting || all[0]?.greeting || '');
    setDelivered(existing?.delivered || '');
    setNextUp(existing?.nextUp || '');
    setAsks(existing?.asks || '');
    setHistory(all);
  };

  useEffect(() => {
    load(range.weekStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  /** 有没保存的改动时，切周 / 切历史前先确认，别把写了一半的正文弄丢 */
  const hasDraft =
    !saved ||
    greeting !== (saved.greeting || '') ||
    delivered !== saved.delivered ||
    nextUp !== saved.nextUp ||
    asks !== saved.asks;

  const guard = (fn: () => void) => {
    if (hasDraft && !window.confirm('这一周的改动还没保存，切过去就丢了。继续？')) return;
    fn();
  };

  const go = (delta: number) => {
    guard(() => {
      const next = shiftWeek(range.weekStart, delta);
      setRange(next);
      load(next.weekStart);
    });
  };

  const goToday = () => {
    guard(() => {
      const cur = weekRangeOf();
      setRange(cur);
      load(cur.weekStart);
    });
  };

  const current: IWeeklyReport = {
    id: saved?.id || 'preview',
    weekStart: range.weekStart,
    weekEnd: range.weekEnd,
    greeting,
    delivered,
    nextUp,
    asks,
    // 已保存的这一周用当时快照；还没保存就实时算，方便看到本周实际发生了什么
    snapshot:
      saved && saved.weekStart === range.weekStart
        ? saved.snapshot
        : (() => {
            const p = getProjectById(projectId);
            return p
              ? buildWeeklySnapshot(p, range.weekStart, range.weekEnd)
              : {
                  modulesTouched: [],
                  tasksDone: 0,
                  tasksDoing: 0,
                  tasksOverdue: 0,
                  leadsNew: 0,
                  leadsTotal: 0,
                  leadsWon: 0,
                };
          })(),
    createdAt: saved?.createdAt || 0,
    updatedAt: saved?.updatedAt || 0,
  };

  const preview = weeklyReportMarkdown(current, { name: projectName });
  const plain = weeklyReportPlainText(current, { name: projectName });

  const save = () => {
    const rec = upsertWeeklyReport(projectId, {
      weekStart: range.weekStart,
      greeting,
      delivered,
      nextUp,
      asks,
    });
    if (!rec) {
      toast.error('保存失败，项目可能已被删除');
      return;
    }
    setSaved(rec);
    setHistory(listWeeklyReports(projectId));
    onChanged?.();
    toast.success('周报已保存');
  };

  const copy = async () => {
    if (!saved) {
      toast.error('先保存，再复制');
      return;
    }
    // 复制给纯文本：贴到微信 / 邮件里不会出现 # 和 **
    try {
      await navigator.clipboard.writeText(plain);
      toast.success('已复制，可直接贴到微信或邮件');
      return;
    } catch {
      /* 浏览器不给写剪贴板时走下面的老办法 */
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = plain;
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) toast.success('已复制，可直接贴到微信或邮件');
      else toast.error('浏览器不让写剪贴板，请手动选中右侧预览复制');
    } catch {
      toast.error('浏览器不让写剪贴板，请手动选中右侧预览复制');
    }
  };

  const exportMd = () => {
    if (!saved) {
      toast.error('先保存，再导出');
      return;
    }
    exportAsMarkdown(preview, weeklyReportFilename(saved, { name: projectName }));
  };

  const exportWord = () => {
    if (!saved) {
      toast.error('先保存，再导出');
      return;
    }
    exportAsDocx(preview, weeklyReportFilename(saved, { name: projectName }));
  };

  const remove = () => {
    if (!saved) return;
    if (!window.confirm(`删除 ${saved.weekStart} 这一周的周报？`)) return;
    deleteWeeklyReport(projectId, saved.id);
    load(range.weekStart);
    onChanged?.();
    toast.success('已删除');
  };

  return (
    <div className="space-y-4">
      {/* 周切换 */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button variant="outline" size="sm" className="gap-1" onClick={() => go(-1)}>
          <ChevronLeft className="size-3.5" />
          上一周
        </Button>
        <div className="rounded-md border border-border px-3 py-1.5 text-xs">
          <span className="font-medium tabular-nums">{weekLabel(range.weekStart, range.weekEnd)}</span>
          <span className="text-muted-foreground ml-2">
            周一 {dayOf(range.weekStart, 0)} · 周日 {dayOf(range.weekStart, 6)}
          </span>
        </div>
        <Button variant="outline" size="sm" className="gap-1" onClick={() => go(1)}>
          下一周
          <ChevronRight className="size-3.5" />
        </Button>
        <Button variant="ghost" size="sm" onClick={goToday}>
          回到本周
        </Button>
        {hasDraft && saved ? (
          <span className="text-[11px] text-amber-600">有未保存的改动</span>
        ) : saved ? (
          <span className="text-[11px] text-emerald-600">
            这一周已写（{new Date(saved.updatedAt).toLocaleDateString()} 更新）
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">这一周还没写</span>
        )}
      </div>

      {/* 编辑 + 预览 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-3">
          <div className="rounded-lg border border-border/70 bg-card p-3.5 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="wr-greeting" className="text-xs">
                开头称呼
              </Label>
              <Input
                id="wr-greeting"
                placeholder="例：王总（留空就写「您好」）"
                value={greeting}
                onChange={(e) => setGreeting(e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wr-delivered" className="text-xs">
                本周交付了什么
              </Label>
              <Textarea
                id="wr-delivered"
                rows={5}
                placeholder={
                  '例：\n1. 咖啡机主图与详情页文案已定稿，中英阿三版同步交付\n2. 首批 3 条短视频剪辑完成，已按平台尺寸出片\n3. 送样 2 台，样品单号已同步'
                }
                value={delivered}
                onChange={(e) => setDelivered(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wr-next" className="text-xs">
                下周给什么
              </Label>
              <Textarea
                id="wr-next"
                rows={4}
                placeholder={'例：\n1. 补拍 3 条车间实拍，周三前出成片\n2. 报价单按 500 台 / 1000 台两档出'}
                value={nextUp}
                onChange={(e) => setNextUp(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wr-asks" className="text-xs">
                需要客户配合（可留空）
              </Label>
              <Textarea
                id="wr-asks"
                rows={3}
                placeholder={'例：\n1. 请确认包装箱上的 logo 位置\n2. 样品参数表如需修改，请周五前给到'}
                value={asks}
                onChange={(e) => setAsks(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" className="gap-1.5" onClick={save}>
              <Save className="size-3.5" />
              保存这一周
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={copy}>
              <Copy className="size-3.5" />
              复制全文
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={exportMd}>
              <FileDown className="size-3.5" />
              Markdown
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={exportWord}>
              <FileText className="size-3.5" />
              Word
            </Button>
            {saved && (
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={remove}>
                <Trash2 className="size-3.5" />
                删除
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            复制 / 导出都是当前编辑中的内容；数据是保存那一刻的快照，之后任务和线索再变，这一周的周报不会跟着变。
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-muted/30 p-3.5">
          <p className="text-[11px] text-muted-foreground mb-2">发给工厂老板的样子（预览）</p>
          <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed font-sans">{preview}</pre>
        </div>
      </div>

      {/* 历史周报 */}
      {history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium">写过的周报（{history.length} 周）</p>
          <div className="space-y-1">
            {history.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() =>
                  guard(() => {
                    const cur = { weekStart: r.weekStart, weekEnd: r.weekEnd };
                    setRange(cur);
                    load(r.weekStart);
                  })
                }
                className={`w-full text-left rounded-md border px-2.5 py-2 text-xs transition-colors ${
                  r.weekStart === range.weekStart ? 'border-primary/40 bg-primary/5' : 'border-border/70 hover:bg-muted/40'
                }`}
              >
                <span className="font-medium tabular-nums">{r.weekStart} ~ {r.weekEnd}</span>
                <span className="text-muted-foreground ml-2">
                  {r.delivered.trim() ? r.delivered.trim().slice(0, 36) : '（本周交付还没写）'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
