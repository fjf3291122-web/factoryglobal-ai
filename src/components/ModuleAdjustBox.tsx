import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, PenLine, Check } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface ModuleAdjustBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const EXAMPLES = [
  '少用行业黑话，像跟客户当面讲话',
  '每段别超过 3 行，我要打印出来看',
  '结构保留，但把"建议"改成陈述句',
];

/**
 * 每个板块都带一个「我的修改要求」入口：
 * 输入自动保存，下次生成时注入提示词，优先级高于规范默认值。
 */
export default function ModuleAdjustBox({ value, onChange, placeholder }: ModuleAdjustBoxProps) {
  const [open, setOpen] = useState(Boolean(value));
  const [saved, setSaved] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!value && !open) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1500);
    }, 600);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [value, open]);

  return (
    <div className="rounded-lg border border-border/60 bg-muted/20">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <PenLine className="size-3.5" />
          我的修改要求
          {value.trim() && (
            <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-normal text-primary">
              已填 {value.trim().length} 字
            </span>
          )}
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {saved && (
            <span className="flex items-center gap-0.5 text-success">
              <Check className="size-3" />
              已保存
            </span>
          )}
          {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </span>
      </button>

      {open && (
        <div className="space-y-2 px-3 pb-3">
          <Label htmlFor="module-adjust" className="sr-only">
            我的修改要求
          </Label>
          <Textarea
            id="module-adjust"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              placeholder ||
              '哪里不合适就写在这里，例如：\n· 语气太官方了，改成跟客户聊天的口气\n· 第 3 章太啰嗦，压到一半\n· 不要在开头就说"作为一家工厂"\n\n写过的要求会一直生效，想撤销就清空。'
            }
            rows={4}
            className="text-xs leading-relaxed resize-y"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">参考：</span>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => onChange(value.trim() ? `${value.trim()}\n· ${example}` : `· ${example}`)}
                className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-input hover:text-foreground"
              >
                {example}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            这里的要求会覆盖规范里的默认写法，但改不掉“不许编造”这条底线。生成不满意的稿子，改完要求点生成，重新来一版。
          </p>
        </div>
      )}
    </div>
  );
}
