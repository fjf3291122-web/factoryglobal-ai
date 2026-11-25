import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Edit3, FileText, FileType2, Link2, Save, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { copyToClipboard, exportAsMarkdown } from '@/lib/export';
import { exportAsDocx } from '@/lib/docx';
import { createFeishuDoc, getFeishuStatus } from '@/lib/feishu';
import { cn } from '@/lib/utils';

interface EditableResultPanelProps {
  title: string;
  content: string;
  isGenerating: boolean;
  status?: 'not_started' | 'in_progress' | 'completed';
  onSave?: (content: string) => void;
  onStop?: () => void;
  filename?: string;
  className?: string;
  /** 只在导出 / 复制时套用的改写（预览与编辑保持原文），比如给待核实句加标记 */
  exportTransform?: (markdown: string) => string;
}

const STATUS_LABEL: Record<string, string> = {
  not_started: '未开始',
  in_progress: '进行中',
  completed: '已完成',
};

export default function EditableResultPanel({
  title,
  content,
  isGenerating,
  status = 'not_started',
  onSave,
  onStop,
  filename = 'document',
  className,
  exportTransform,
}: EditableResultPanelProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(content);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setEditValue(content);
  }, [content]);

  const exportContent = () => (exportTransform ? exportTransform(content) : content);

  const handleCopy = async () => {
    const success = await copyToClipboard(exportContent());
    if (success) {
      toast.success('已复制到剪贴板');
    } else {
      toast.error('复制失败，请手动复制');
    }
  };

  const handleExport = () => {
    exportAsMarkdown(exportContent(), filename);
    toast.success('已导出 Markdown 文件');
  };

  const handleExportWord = () => {
    exportAsDocx(exportContent(), filename);
    toast.success('已导出 Word 文档');
  };

  const handleExportFeishu = async () => {
    try {
      const status = await getFeishuStatus();
      if (!status.configured || !status.folderConfigured) {
        toast.error('飞书文档未配置：请在 .env 中填写 FEISHU_APP_ID / FEISHU_APP_SECRET / FEISHU_FOLDER_TOKEN（见 .env.example 注释）');
        return;
      }
      toast.info('正在生成飞书在线文档...');
      const result = await createFeishuDoc(filename, exportContent());
      await copyToClipboard(result.url);
      toast.success('飞书文档已生成，链接已复制');
      window.open(result.url, '_blank');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成飞书文档失败');
    }
  };

  const handleEdit = () => {
    setEditValue(content);
    setIsEditing(true);
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const handleSave = () => {
    onSave?.(editValue);
    setIsEditing(false);
    toast.success('已保存');
  };

  const handleCancel = () => {
    setEditValue(content);
    setIsEditing(false);
  };

  const hasContent = content.length > 0;

  return (
    <Card className={cn('flex flex-col h-full', className)}>
      <CardHeader className="pb-3 flex-shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <CardTitle className="text-base">{title}</CardTitle>
            {hasContent && !isGenerating && (
              <Badge variant="outline" className="text-xs font-normal">
                {STATUS_LABEL[status]}
              </Badge>
            )}
            {isGenerating && (
              <Badge variant="secondary" className="text-xs font-normal animate-pulse">
                AI 生成中...
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isGenerating && onStop && (
              <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={onStop}>
                <Square className="size-3.5" />
                停止
              </Button>
            )}
            {hasContent && !isEditing && !isGenerating && (
              <>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleEdit} title="编辑">
                  <Edit3 className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleCopy} title="复制">
                  <Copy className="size-4" />
                </Button>
                <Button variant="outline" size="sm" className="h-8 gap-1" onClick={handleExport} title="下载 Markdown 文件">
                  <FileText className="size-3.5" />
                  Markdown
                </Button>
                <Button variant="outline" size="sm" className="h-8 gap-1" onClick={handleExportWord} title="下载 Word 文档">
                  <FileType2 className="size-3.5" />
                  Word
                </Button>
                <Button variant="outline" size="sm" className="h-8 gap-1" onClick={handleExportFeishu} title="生成飞书在线文档">
                  <Link2 className="size-3.5" />
                  飞书文档
                </Button>
              </>
            )}
            {isEditing && (
              <>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleCancel}>
                  <X className="size-4" />
                </Button>
                <Button size="sm" onClick={handleSave} className="gap-1.5">
                  <Save className="size-3.5" />
                  保存
                </Button>
              </>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 pb-4">
        {!hasContent && !isGenerating && (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <div className="size-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <Edit3 className="size-7 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground max-w-xs">
              在左侧填写信息后，AI 将在此生成结果。生成后可编辑、复制和导出。
            </p>
          </div>
        )}

        {isGenerating && !hasContent && (
          <div className="space-y-3 py-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-4 bg-muted rounded animate-pulse w-3/4" style={{ animationDelay: `${i * 0.1}s` }} />
                <div className="h-3 bg-muted/60 rounded animate-pulse w-full" style={{ animationDelay: `${i * 0.1 + 0.05}s` }} />
                <div className="h-3 bg-muted/60 rounded animate-pulse w-5/6" style={{ animationDelay: `${i * 0.1 + 0.1}s` }} />
              </div>
            ))}
          </div>
        )}

        {isEditing ? (
          <textarea
            ref={textareaRef}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full h-[calc(100%+8px)] min-h-[400px] resize-none rounded-lg border border-input bg-card p-4 text-sm leading-relaxed font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="在此编辑内容..."
          />
        ) : hasContent ? (
          <div className="h-full overflow-y-auto">
            <article className="prose prose-sm max-w-none dark:prose-invert">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </article>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
