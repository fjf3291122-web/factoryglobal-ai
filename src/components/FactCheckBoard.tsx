import { useState } from 'react';
import { AlertTriangle, BadgeCheck, Check, CircleHelp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  FACT_STATUS_META,
  addFactCheck,
  deleteFactCheck,
  factCounts,
  listFactChecks,
  updateFactCheck,
  type FactInput,
} from '@/lib/factChecks';
import { dateOfTs, daysAgo, freshnessOf } from '@/lib/reviews';
import type { FactStatus, IProject } from '@/lib/types';

const STATUS_STYLE: Record<FactStatus, { badge: string; ring: string }> = {
  pending: { badge: 'border-amber-300 bg-amber-50 text-amber-700', ring: 'bg-amber-500' },
  verified: { badge: 'border-emerald-300 bg-emerald-50 text-emerald-700', ring: 'bg-emerald-500' },
  false: { badge: 'border-rose-300 bg-rose-50 text-rose-700', ring: 'bg-rose-400' },
};

const STATUS_ICON: Record<FactStatus, typeof CircleHelp> = {
  pending: CircleHelp,
  verified: BadgeCheck,
  false: AlertTriangle,
};

const EMPTY: FactInput = { claim: '', source: '', note: '', status: 'pending' };

/** 页内表单：新建与编辑共用（不用弹层，避开 T36 关闭残留） */
function FactForm({
  initial,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  initial: FactInput;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (input: FactInput) => void;
}) {
  const [d, setD] = useState<FactInput>({ ...EMPTY, ...initial });

  const save = () => {
    if (!d.claim.trim()) {
      toast.error('先把要核的那句话写进来');
      return;
    }
    onSubmit({
      ...d,
      claim: d.claim.trim(),
      source: (d.source ?? '').trim(),
      note: (d.note ?? '').trim(),
    });
  };

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">要核实的那句话 / 那个数 *</Label>
        <Textarea
          value={d.claim}
          rows={2}
          placeholder="照抄报告里的原句，例：越南 2024 年电动工具进口额约 12 亿美元"
          className="text-sm resize-none"
          onChange={(e) => setD({ ...d, claim: e.target.value })}
        />
      </div>
      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">来源（核实时必填）</Label>
          <Input
            value={d.source ?? ''}
            placeholder="链接 / 报告名 / 人名 / 后台截图"
            className="h-8 text-xs"
            onChange={(e) => setD({ ...d, source: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">备注（怎么核的 / 差多少）</Label>
          <Input
            value={d.note ?? ''}
            placeholder="例：原报告是 2022 年数据，差了两年"
            className="h-8 text-xs"
            onChange={(e) => setD({ ...d, note: e.target.value })}
          />
        </div>
      </div>
      <div className="flex items-center gap-2 pt-0.5">
        <Button size="sm" className="h-7 px-2.5 text-xs gap-1" onClick={save}>
          <Check className="size-3" />
          {submitLabel}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs gap-1" onClick={onCancel}>
          <X className="size-3" />
          取消
        </Button>
      </div>
    </div>
  );
}

/** 01 页面的待核实项轻量表：一条说法一行，三态切换 + 来源 */
export default function FactCheckBoard({
  project,
  onApply,
}: {
  project: IProject;
  onApply: (next: IProject) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const list = listFactChecks(project);
  const counts = factCounts(project);

  const switchStatus = (id: string, status: FactStatus, source: string) => {
    if (status === 'verified' && !source.trim()) {
      toast.error('标「已核实」得先写来源，不然过两周没人知道是谁核的');
      setEditingId(id);
      return;
    }
    onApply(updateFactCheck(project, id, { status }));
    toast.success(`已标为「${FACT_STATUS_META.find((s) => s.key === status)?.label}」`);
  };

  return (
    <div className="bg-card rounded-xl border p-6 space-y-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <CircleHelp className="size-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">待核实项</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            报告里没底的数字、客户说的、网上看到的，先记一条；核完补来源。不核就写「判定不实」，别让它留在正文里。
          </p>
        </div>
        <Button
          size="sm"
          className="h-7 px-2.5 text-xs gap-1 ml-auto"
          onClick={() => {
            setCreating(true);
            setEditingId(null);
          }}
        >
          <Plus className="size-3" />
          记一条
        </Button>
      </div>

      <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground tabular-nums">
        <span>
          {counts.total} 条 · 待核实{' '}
          <span className={counts.pending > 0 ? 'text-amber-700 font-medium' : ''}>{counts.pending}</span> · 已核实{' '}
          <span className="text-emerald-700">{counts.verified}</span> · 判定不实{' '}
          <span className="text-rose-600">{counts.false}</span>
        </span>
        {counts.pending > 0 && (
          <span className="text-[11px] text-amber-700">报告导出时这些会带「待核实」标记</span>
        )}
      </div>

      {creating && (
        <FactForm
          initial={EMPTY}
          submitLabel="存这条"
          onCancel={() => setCreating(false)}
          onSubmit={(input) => {
            onApply(addFactCheck(project, input));
            setCreating(false);
            toast.success('记下了，核完回来改状态');
          }}
        />
      )}

      {list.length === 0 && !creating ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-muted/20 py-9 text-center space-y-1">
          <CircleHelp className="size-5 text-muted-foreground mx-auto" />
          <p className="text-sm font-medium">还没有待核实项</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
            报告里每个「大概」「约」「据说」都可以记一条：先挂着，核完补来源，核不了就判不实。
          </p>
          <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs gap-1 mt-1" onClick={() => setCreating(true)}>
            <Plus className="size-3" />
            记第一条
          </Button>
        </div>
      ) : (
        <div className="rounded-lg border border-border/60 divide-y divide-border/40">
          {list.map((f) => {
            if (editingId === f.id) {
              return (
                <div key={f.id} className="p-2.5">
                  <FactForm
                    initial={{ claim: f.claim, source: f.source, note: f.note, status: f.status }}
                    submitLabel="保存"
                    onCancel={() => setEditingId(null)}
                    onSubmit={(input) => {
                      onApply(updateFactCheck(project, f.id, input));
                      setEditingId(null);
                      toast.success('已保存');
                    }}
                  />
                </div>
              );
            }
            const Icon = STATUS_ICON[f.status];
            const style = STATUS_STYLE[f.status];
            const gap = daysAgo(dateOfTs(f.updatedAt));
            return (
              <div key={f.id} className="px-3 py-2.5 space-y-1.5">
                <div className="flex items-start gap-2">
                  <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] shrink-0 ${style.badge}`}>
                    <Icon className="size-3" />
                    {FACT_STATUS_META.find((s) => s.key === f.status)?.label}
                  </span>
                  <p className="text-sm text-foreground/90 leading-relaxed break-words min-w-0">{f.claim}</p>
                  <div className="ml-auto flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="编辑"
                      className="text-muted-foreground hover:text-foreground transition-colors px-1"
                      onClick={() => setEditingId(f.id)}
                    >
                      <Pencil className="size-3" />
                    </button>
                    <button
                      type="button"
                      title="删除"
                      className="text-muted-foreground hover:text-destructive transition-colors px-1"
                      onClick={() => {
                        if (!window.confirm('删掉这条待核实项？')) return;
                        onApply(deleteFactCheck(project, f.id));
                        toast.success('已删除');
                      }}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>

                {(f.source || f.note) && (
                  <div className="text-[11px] text-muted-foreground leading-relaxed break-words space-y-0.5">
                    {f.source && (
                      <p>
                        <span className="text-foreground/70">来源：</span>
                        {f.source}
                      </p>
                    )}
                    {f.note && (
                      <p>
                        <span className="text-foreground/70">备注：</span>
                        {f.note}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    {dateOfTs(f.updatedAt)}（{freshnessOf(dateOfTs(f.updatedAt))}）
                  </span>
                  {f.status === 'pending' && gap >= 7 && (
                    <span className="text-[10px] text-amber-700">· 挂了 {gap} 天了</span>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    {FACT_STATUS_META.filter((s) => s.key !== f.status).map((s) => (
                      <Button
                        key={s.key}
                        size="sm"
                        variant="outline"
                        className="h-6 px-1.5 text-[10px] font-normal"
                        onClick={() => switchStatus(f.id, s.key, f.source)}
                      >
                        {s.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
