import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export interface SamplePeekItem {
  title: string;
  meta?: string;
  body?: string;
}

/** 全局板块（素材库 / 资产库）的示例折叠区：只读展示，不混进列表、不参与筛选与导出 */
export default function SamplePeek({ title, items }: { title: string; items: SamplePeekItem[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;

  return (
    <div className="rounded-xl border border-dashed border-amber-300/70 bg-amber-50/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left"
      >
        <span className="rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">示例</span>
        <span className="text-xs font-medium text-foreground">{title}</span>
        <span className="text-[11px] text-muted-foreground">站点自带 · 只读 · 不进你的数据</span>
        <span className="flex-1" />
        {open ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />}
      </button>
      {open && (
        <div className="space-y-2 px-4 pb-3">
          {items.map((it) => (
            <div key={it.title} className="rounded-lg border border-border/60 bg-background p-2.5">
              <p className="text-xs font-medium text-foreground">{it.title}</p>
              {it.meta && <p className="mt-0.5 text-[11px] text-muted-foreground">{it.meta}</p>}
              {it.body && (
                <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-muted-foreground">{it.body}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
