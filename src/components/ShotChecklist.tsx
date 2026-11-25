import { useMemo, useState } from 'react';
import { CheckCircle2, ArrowUpFromLine, RotateCcw, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { IShotItem } from '@/lib/types';

interface ShotChecklistProps {
  items: IShotItem[];
  onChange: (items: IShotItem[]) => void;
  onExport: () => void;
  onReset?: () => void;
}

type Filter = 'all' | 'todo' | 'done' | 'pending';

const PRIORITY_STYLE: Record<string, string> = {
  P0: 'border-destructive/40 text-destructive',
  P1: 'border-warning/50 text-warning',
  P2: 'border-border text-muted-foreground',
};

export default function ShotChecklist({ items, onChange, onExport, onReset }: ShotChecklistProps) {
  const [filter, setFilter] = useState<Filter>('all');

  const stats = useMemo(() => {
    const done = items.filter((i) => i.done).length;
    const pending = items.filter((i) => i.status === 'pending' && !i.done).length;
    return { total: items.length, done, left: items.length - done, pending };
  }, [items]);

  const visible = useMemo(() => {
    if (filter === 'todo') return items.filter((i) => !i.done);
    if (filter === 'done') return items.filter((i) => i.done);
    if (filter === 'pending') return items.filter((i) => i.status === 'pending');
    return items;
  }, [items, filter]);

  const toggle = (id: string, title: string) => {
    onChange(
      items.map((item) =>
        item.id === id && item.title === title
          ? { ...item, done: !item.done, checkedAt: Date.now() }
          : item,
      ),
    );
  };

  const percent = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100);
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: stats.total },
    { key: 'todo', label: '未拍', count: stats.left },
    { key: 'pending', label: '待确认', count: stats.pending },
    { key: 'done', label: '已拍', count: stats.done },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">待拍清单</CardTitle>
            <Badge variant="outline" className="text-xs font-normal">
              {stats.done}/{stats.total} 已拍
            </Badge>
            {stats.left > 0 && (
              <Badge variant="secondary" className="text-xs font-normal">
                还差 {stats.left} 条
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {onReset && stats.done > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => {
                  onChange(items.map((i) => ({ ...i, done: false, checkedAt: undefined })));
                  onReset();
                }}
              >
                <RotateCcw className="size-3.5" />
                清空勾选
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={onExport}>
              <ArrowUpFromLine className="size-3.5" />
              导出清单
            </Button>
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`px-2.5 py-1 rounded-md border text-xs transition-all ${
                filter === f.key
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:border-input hover:text-foreground'
              }`}
            >
              {f.label}
              <span className="ml-1 opacity-70">{f.count}</span>
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            {filter === 'todo' ? '全部拍完了，可以建档归档' : '这个分组里没有内容'}
          </div>
        ) : (
          <div className="divide-y divide-border/60 max-h-[420px] overflow-y-auto rounded-lg border border-border/60">
            {visible.map((item) => (
              <label
                key={`${item.id}-${item.title}`}
                className={`flex items-start gap-3 p-3 cursor-pointer transition-colors hover:bg-muted/30 ${
                  item.done ? 'bg-muted/20' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => toggle(item.id, item.title)}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] text-muted-foreground">{item.id}</span>
                    <span
                      className={`text-sm ${item.done ? 'line-through text-muted-foreground' : 'text-foreground'}`}
                    >
                      {item.title}
                    </span>
                    {item.priority && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] h-4 px-1 ${
                          PRIORITY_STYLE[item.priority] ?? PRIORITY_STYLE.P2
                        }`}
                      >
                        {item.priority}
                      </Badge>
                    )}
                    {item.status === 'pending' && (
                      <Badge variant="outline" className="text-[10px] h-4 px-1 border-warning/50 text-warning gap-0.5">
                        <Clock className="size-2.5" />
                        需确认
                      </Badge>
                    )}
                    {item.done && (
                      <CheckCircle2 className="size-3.5 text-success" />
                    )}
                  </div>
                  {item.note && (
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{item.note}</p>
                  )}
                </div>
              </label>
            ))}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          勾选代表「已拍到，待归档」。勾完的条目可以导出成清单带到现场，没勾的就是这次还欠的镜头。
        </p>
      </CardContent>
    </Card>
  );
}
