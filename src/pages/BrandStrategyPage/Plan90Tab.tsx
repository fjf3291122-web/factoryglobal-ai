import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Sparkles, FileClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { aiStream, isAbortError } from '@/lib/ai';
import { buildAssetSystemSuffix } from '@/lib/assets';
import { getEffectiveSpec } from '@/lib/specStore';
import { withAdjustment } from '@/lib/adjustment';
import { getProjectById, updateProjectModule } from '@/lib/projects';
import EditableResultPanel from '@/components/EditableResultPanel';
import SpecEntryButton from '@/components/SpecEntryButton';
import type { IProject } from '@/lib/types';

/**
 * 90 天计划（独立于 01 调研，位于「02 品牌定位与策略」）：
 * 基于优化版市场调研报告（无则回退初版）+ 90 天计划规范生成。
 * 数据仍存于 marketResearch.plan90days，与历史数据兼容。
 */
export default function Plan90Tab() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<IProject | null>(null);
  const [content, setContent] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [adjustment, setAdjustment] = useState('');
  const ctrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      return;
    }
    setProject(p);
    setContent(p.modules.marketResearch.plan90days || '');
    setAdjustment(p.adjustments?.marketResearch || '');
  }, [id]);

  const stopGenerate = () => ctrlRef.current?.abort();

  const runGenerate = async () => {
    if (!project) return;
    const mod = project.modules.marketResearch;
    const base = (mod.optimizedReport || '').trim() || (mod.report || '').trim();
    if (!base) {
      toast.error('请先在「01 市场调研报告」完成调研报告或复盘修订');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);
    setContent('');

    const positioning = getProjectById(id!)?.modules.brandPositioning.content?.trim();
    const input = `# 输入报告（优先为优化版市场调研报告，未生成时为初版）\n${base}${positioning ? `\n\n# 品牌定位参考（保留其中的待验证标记）\n${positioning}` : ''}`;

    let full = '';
    try {
      const stream = aiStream(withAdjustment(input, adjustment), {
        system: `你是一位工厂出海落地执行顾问，按给定规范编写 90 天行动路线图。用简体中文输出，专业、务实、可执行。${buildAssetSystemSuffix()}\n\n${getEffectiveSpec('plan90days')}`,
        temperature: 0.3,
        signal: controller.signal,
      });

      for await (const chunk of stream) {
        if (chunk.content) {
          full += chunk.content;
          setContent(full);
        }
      }

      if (full.trim()) {
        updateProjectModule(id!, 'marketResearch', { plan90days: full, status: 'in_progress' });
        toast.success('90 天行动计划生成完成');
      }
    } catch (err) {
      if (isAbortError(err)) {
        if (full.trim()) {
          updateProjectModule(id!, 'marketResearch', { plan90days: full, status: 'in_progress' });
        }
        toast.info('已停止生成，保留了已完成的部分');
      } else {
        console.error('Generate plan90 failed:', err);
        toast.error(err instanceof Error ? err.message : '生成失败，请稍后重试');
      }
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const hasBase =
    (project.modules.marketResearch.optimizedReport || '').trim().length > 0 ||
    (project.modules.marketResearch.report || '').trim().length > 0;

  return (
    <div className="space-y-4">
      <div className="bg-card rounded-xl border p-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <FileClock className="size-4 text-muted-foreground" />
              <h2 className="text-lg font-semibold">90 天行动计划</h2>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              基于市场调研报告与已保存的品牌定位，整合生成可执行的 90 天路线图，可按需输出 Markdown / Word / 飞书在线文档。
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {hasBase
                ? `输入来源：${project.modules.marketResearch.optimizedReport?.trim() ? '优化版报告' : '初版报告'}（01 调研板块产出）`
                : '输入来源：尚未生成调研报告，请先到「01 市场调研报告」完成调研或复盘修订'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SpecEntryButton title="90 天计划" specs={[{ key: 'plan90days', label: '90 天计划规范' }]} />
            <Button size="sm" onClick={runGenerate} disabled={isGenerating} className="gap-1.5">
              <Sparkles className="size-3.5" />
              {isGenerating ? '生成中...' : '生成 90 天计划'}
            </Button>
          </div>
        </div>
      </div>
      <EditableResultPanel
        title="90 天行动计划"
        content={content}
        isGenerating={isGenerating}
        status="in_progress"
        onSave={(newContent) => {
          setContent(newContent);
          updateProjectModule(id!, 'marketResearch', { plan90days: newContent, status: 'completed' });
          toast.success('90 天计划已保存');
        }}
        onStop={stopGenerate}
        filename={`${project.name}-90天行动计划`}
        className="min-h-[600px]"
      />
    </div>
  );
}
