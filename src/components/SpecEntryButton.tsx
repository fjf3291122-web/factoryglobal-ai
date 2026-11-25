// 「执行规范」入口：查看/修改板块规范，支持复制、导出 Markdown、导入文件、恢复默认
import { useRef, useState } from 'react';
import { FileText, Copy, ArrowUpFromLine, ArrowDownToLine, RotateCcw, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  DEFAULT_SPECS,
  SPEC_LABELS,
  getSpecOverride,
  setSpecOverride,
  clearSpecOverride,
  isSpecOverridden,
  type SpecKey,
} from '@/lib/specStore';

export interface SpecEntry {
  key: SpecKey;
  label: string;
}

interface SpecEntryButtonProps {
  /** 板块标题（用于导出文件名） */
  title: string;
  /** 该板块管理的规范列表（多份时用页签切换） */
  specs: SpecEntry[];
  /** 弹窗顶部说明，默认讲 AI 生成口径；资产库这类「录入规范」可覆盖 */
  description?: string;
}

export default function SpecEntryButton({
  title,
  specs,
  description = '修改会立即保存到本机并作用于该板块的 AI 生成；导出 Markdown 可备份或分享，导入可更新。',
}: SpecEntryButtonProps) {
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<SpecKey>(specs[0]?.key ?? 'marketResearch');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeLabel = SPEC_LABELS[activeKey] ?? specs.find((s) => s.key === activeKey)?.label ?? '';

  const openPanel = () => {
    const key = specs[0]?.key ?? 'marketResearch';
    setActiveKey(key);
    setText(getSpecOverride(key) ?? DEFAULT_SPECS[key]);
    setCopied(false);
    setOpen(true);
  };

  const switchTab = (key: string) => {
    const k = key as SpecKey;
    setActiveKey(k);
    setText(getSpecOverride(k) ?? DEFAULT_SPECS[k]);
    setCopied(false);
  };

  const handleChange = (value: string) => {
    setText(value);
    setSpecOverride(activeKey, value);
  };

  const handleCopy = async () => {
    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    };
    try {
      if (!navigator.clipboard?.writeText) {
        if (!fallbackCopy()) throw new Error('execCommand failed');
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast.success('规范已复制到剪贴板');
    } catch {
      toast.error('复制失败，请手动选择复制');
    }
  };

  const handleExport = () => {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}-${activeLabel}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('已导出 Markdown 文件');
  };

  const handleImport = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setText(content);
      setSpecOverride(activeKey, content);
      toast.success(`已导入 ${file.name}，规范已更新`);
    } catch {
      toast.error('文件读取失败');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReset = () => {
    clearSpecOverride(activeKey);
    setText(DEFAULT_SPECS[activeKey]);
    toast.success(DEFAULT_SPECS[activeKey] ? '已恢复默认规范' : '已清空自定义规范');
  };

  return (
    <>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={openPanel}>
        <FileText className="size-4" />
        执行规范
      </Button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt"
        className="hidden"
        onChange={(e) => void handleImport(e.target.files)}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="size-4" />
              {title} · 执行规范
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {specs.length > 1 ? (
            <Tabs value={activeKey} onValueChange={switchTab} className="flex-1 min-h-0 flex flex-col">
              <TabsList className="w-fit">
                {specs.map((s) => (
                  <TabsTrigger key={s.key} value={s.key}>
                    {s.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {specs.map((s) => (
                <TabsContent key={s.key} value={s.key} className="flex-1 min-h-0 mt-3 flex flex-col">
                  {s.key === activeKey && (
                    <SpecEditorBody
                      text={text}
                      hasDefault={Boolean(DEFAULT_SPECS[s.key])}
                      overridden={isSpecOverridden(s.key)}
                      copied={copied}
                      onTextChange={handleChange}
                      onCopy={handleCopy}
                      onExport={handleExport}
                      onImport={() => fileInputRef.current?.click()}
                      onReset={handleReset}
                    />
                  )}
                </TabsContent>
              ))}
            </Tabs>
          ) : (
            <SpecEditorBody
              text={text}
              hasDefault={Boolean(DEFAULT_SPECS[activeKey])}
              overridden={isSpecOverridden(activeKey)}
              copied={copied}
              onTextChange={handleChange}
              onCopy={handleCopy}
              onExport={handleExport}
              onImport={() => fileInputRef.current?.click()}
              onReset={handleReset}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

interface SpecEditorBodyProps {
  text: string;
  hasDefault: boolean;
  overridden: boolean;
  copied: boolean;
  onTextChange: (v: string) => void;
  onCopy: () => void;
  onExport: () => void;
  onImport: () => void;
  onReset: () => void;
}

function SpecEditorBody({
  text,
  hasDefault,
  overridden,
  copied,
  onTextChange,
  onCopy,
  onExport,
  onImport,
  onReset,
}: SpecEditorBodyProps) {
  return (
    <div className="space-y-3 flex-1 min-h-0 flex flex-col">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">
          {overridden ? '当前为界面修改版（作用于本机生成）' : hasDefault ? '当前为默认规范' : '当前无默认规范'}
        </span>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onCopy}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? '已复制' : '复制'}
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onExport}>
            <ArrowUpFromLine className="size-3.5" />
            导出 Markdown
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onImport}>
            <ArrowDownToLine className="size-3.5" />
            导入文件
          </Button>
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={onReset}>
            <RotateCcw className="size-3.5" />
            恢复默认
          </Button>
        </div>
      </div>
      <Textarea
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        className="flex-1 min-h-[40vh] font-mono text-sm leading-relaxed resize-none"
        placeholder={
          hasDefault
            ? '规范内容…'
            : '该板块暂无默认规范。可直接编写，或导入 .md 文件作为规范。'
        }
      />
      <p className="text-xs text-muted-foreground">编辑即自动保存到本机浏览器；AI 生成时优先使用这份规范。</p>
    </div>
  );
}
