import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FilePenLine, Save, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import EditableResultPanel from '@/components/EditableResultPanel';
import ModuleAdjustBox from '@/components/ModuleAdjustBox';
import SpecEntryButton from '@/components/SpecEntryButton';
import { withAdjustment } from '@/lib/adjustment';
import { aiStream, isAbortError } from '@/lib/ai';
import { buildAssetSystemSuffix } from '@/lib/assets';
import { getProjectById, saveProjectAdjustment, updateProjectModule } from '@/lib/projects';
import { isSampleProjectId } from '@/lib/sample';
import { getEffectiveSpec } from '@/lib/specStore';
import { buildBrandPositioningDraft, buildBrandPositioningPrompt } from '@/lib/specs/brandPositioning';
import type { IBrandPositioningBrief, IProject, ModuleStatus } from '@/lib/types';

const EMPTY_BRIEF: IBrandPositioningBrief = {
  brandName: '', targetMarket: '', targetAudience: '', coreProducts: '',
  painPoints: '', differentiation: '', evidence: '', tone: '',
};

const FIELDS: { key: keyof IBrandPositioningBrief; label: string; placeholder: string }[] = [
  { key: 'brandName', label: '品牌名称', placeholder: '已有品牌名；尚未确定可留空' },
  { key: 'targetMarket', label: '目标市场', placeholder: '例如：越南、泰国；不确定时写待确认' },
  { key: 'targetAudience', label: '目标客户', placeholder: '卖给谁？例如：咖啡设备经销商、精品咖啡馆' },
  { key: 'coreProducts', label: '核心产品', placeholder: '主推产品、用途、价格区间和已确认的能力' },
  { key: 'painPoints', label: '客户痛点', placeholder: '客户遇到什么问题？最在意价格、交期、售后还是使用体验？' },
  { key: 'differentiation', label: '差异化优势', placeholder: '客户为什么选你？写与同行不同、且能兑现的优势' },
  { key: 'evidence', label: '支撑证据', placeholder: '认证、测试数据、客户案例、产能记录；没有依据的优势写待验证' },
  { key: 'tone', label: '品牌表达偏好', placeholder: '希望给客户什么印象？例如：专业、可靠、易用；也可写应避免的表达' },
];

export default function PositioningTab() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<IProject | null>(null);
  const [brief, setBrief] = useState<IBrandPositioningBrief>(EMPTY_BRIEF);
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<ModuleStatus>('not_started');
  const [adjustment, setAdjustment] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const ctrlRef = useRef<AbortController | null>(null);
  const isSample = isSampleProjectId(id);

  useEffect(() => {
    const p = id ? getProjectById(id) : undefined;
    if (!p) return;
    setProject(p);
    setBrief({ ...EMPTY_BRIEF, ...p.modules.brandPositioning.brief });
    setContent(p.modules.brandPositioning.content);
    setStatus(p.modules.brandPositioning.status);
    setAdjustment(p.adjustments?.brandPositioning || '');
    return () => ctrlRef.current?.abort();
  }, [id]);

  // 切换标签会卸载本页，逐字段保存，避免末次输入被防抖计时器取消。
  const changeBrief = (key: keyof IBrandPositioningBrief, value: string) => {
    const next = { ...brief, [key]: value };
    setBrief(next);
    if (!id || isSample) return;
    const nextStatus = status === 'not_started' && Object.values(next).some((v) => v.trim()) ? 'in_progress' : status;
    updateProjectModule(id, 'brandPositioning', { brief: next, status: nextStatus });
    setStatus(nextStatus);
  };

  const persist = (nextContent: string, nextStatus: ModuleStatus) => {
    if (!id || isSample) return;
    updateProjectModule(id, 'brandPositioning', { brief, content: nextContent, status: nextStatus });
    setContent(nextContent);
    setStatus(nextStatus);
  };

  const generate = async () => {
    if (!id || isSample) return;
    const latest = getProjectById(id);
    if (!latest) return;
    const { companyProfile, optimizedReport, report } = latest.modules.marketResearch;
    const research = optimizedReport?.trim() || report?.trim() || '';
    if (!Object.values(brief).some((v) => v.trim()) && !companyProfile.companyInfo?.trim() && !companyProfile.catalog?.trim() && !companyProfile.products?.trim() && !companyProfile.companyName?.trim() && !research) {
      toast.error('请先填写品牌资料，或在「01 市场调研报告」补充公司资料');
      return;
    }
    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);
    updateProjectModule(id, 'brandPositioning', { brief });
    let full = '';
    try {
      const stream = aiStream(withAdjustment(buildBrandPositioningPrompt(brief, companyProfile, research), adjustment), {
        system: `你是一位工厂出海品牌策略顾问，用简体中文输出可执行的品牌定位草案。${buildAssetSystemSuffix()}\n\n${getEffectiveSpec('brand-positioning')}`,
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
        persist(full, 'in_progress');
        toast.success('品牌定位草案已生成，请核对后编辑保存');
      } else {
        toast.error('未收到定位内容，请稍后重试');
      }
    } catch (err) {
      if (full.trim()) persist(full, 'in_progress');
      if (isAbortError(err)) toast.info('已停止生成，已保留收到的内容');
      else toast.error(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  if (!project) return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  const hasResearch = Boolean(project.modules.marketResearch.optimizedReport?.trim() || project.modules.marketResearch.report?.trim());

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-semibold">品牌定位</h2>
          <p className="text-sm text-muted-foreground mt-1">
            说清楚卖给谁、解决什么问题、为什么选你，并形成一致的品牌表达。
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {hasResearch ? '生成时自动参考 01 的公司资料和调研报告，优先使用优化版。' : '可以先填写已知信息；尚无调研报告时，未确认的判断会列为待验证。'}
          </p>
        </div>
        <SpecEntryButton title="品牌定位" specs={[{ key: 'brand-positioning', label: '品牌定位规范' }]} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-card rounded-xl border p-5 space-y-4">
          <div>
            <h3 className="font-semibold">定位资料</h3>
            <p className="text-xs text-muted-foreground mt-1">填写已知信息，不确定的可留空。输入会自动保存。</p>
          </div>
          {FIELDS.map(({ key, label, placeholder }) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`positioning-${key}`}>{label}</Label>
              {key === 'brandName' || key === 'targetMarket' ? (
                <Input id={`positioning-${key}`} value={brief[key]} placeholder={placeholder} disabled={isSample || isGenerating}
                  onChange={(e) => changeBrief(key, e.target.value)} />
              ) : (
                <Textarea id={`positioning-${key}`} value={brief[key]} placeholder={placeholder} rows={3} disabled={isSample || isGenerating}
                  onChange={(e) => changeBrief(key, e.target.value)} />
              )}
            </div>
          ))}
          <ModuleAdjustBox value={adjustment} onChange={(v) => {
            setAdjustment(v);
            if (id && !isSample) saveProjectAdjustment(id, 'brandPositioning', v);
          }} placeholder="例如：优先面向经销商，强调售后配件支持；避免没有依据的领先、第一等表述。" />
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" disabled={isSample || isGenerating} onClick={() => {
              persist(content, 'in_progress');
              toast.success('定位资料已保存');
            }} className="gap-1.5"><Save className="size-4" />保存草稿</Button>
            <Button disabled={isSample || isGenerating} onClick={generate} className="gap-1.5">
              <Sparkles className="size-4" />{isGenerating ? '生成中...' : '生成品牌定位'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">也可以在右侧手动起草定位方案，核对后编辑、保存和导出。</p>
        </div>
        <div className="lg:col-span-2 space-y-3">
          {!content && !isGenerating && (
            <Button variant="outline" disabled={isSample} className="gap-1.5" onClick={() => persist(buildBrandPositioningDraft(brief), 'in_progress')}>
              <FilePenLine className="size-4" />手动起草定位方案
            </Button>
          )}
          <EditableResultPanel title="品牌定位方案" content={content} status={status} isGenerating={isGenerating}
            onSave={(value) => persist(value, value.trim() ? 'completed' : 'not_started')}
            onStop={() => ctrlRef.current?.abort()} filename={`${project.name}-品牌定位方案`} className="min-h-[600px]" />
        </div>
      </div>
    </div>
  );
}
