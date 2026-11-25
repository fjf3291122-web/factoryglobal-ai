import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { ArrowLeft, Sparkles, Upload, FileText, X, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

import { aiStream, isAbortError } from '@/lib/ai';
import { buildAssetSystemSuffix, getAssetSummary } from '@/lib/assets';
import {
  buildMarketResearchPrompt,
  type MarketResearchBrief,
} from '@/lib/specs/marketResearch';
import { extractFileContent, mergeCatalogText, type ExtractedFile } from '@/lib/fileExtract';
import { getEffectiveSpec } from '@/lib/specStore';

import StepPipeline from '@/components/StepPipeline';
import EditableResultPanel from '@/components/EditableResultPanel';
import ModuleAdjustBox from '@/components/ModuleAdjustBox';
import SpecEntryButton from '@/components/SpecEntryButton';
import { withAdjustment } from '@/lib/adjustment';
import { useModuleAutosave } from '@/hooks/useModuleAutosave';
import { getProjectById, updateProject, updateProjectModule, saveProjectAdjustment } from '@/lib/projects';
import { buildMeetingsForPrompt, listResearchMeetings } from '@/lib/meetings';
import ResearchMeetingSection from './ResearchMeetingSection';
import FactCheckBoard from '@/components/FactCheckBoard';
import ModuleStamp from '@/components/ModuleStamp';
import { annotateFactsInReport } from '@/lib/projectDocs';
import type { IProject, ICompanyProfile, ICatalogFile } from '@/lib/types';

const STEPS = ['资料建档', '调研报告', '第一次见面', '调研沟通记录', '复盘修订'];

const STEP_LABELS: Record<number, string> = {
  1: '公司资料建档',
  2: '市场调研报告',
  3: '第一次见面',
  4: '调研沟通记录',
  5: '复盘修订',
};

const STEP_PLACEHOLDERS: Record<number, string> = {
  3: '记录第一次见面的目标、对方关键人、聊到的痛点、现场承诺...',
  5: '复盘这次推进：哪些判断对了、哪些被证伪、报告里需要修订的结论、下一步调整...',
};

const EMPTY_PROFILE: ICompanyProfile = {
  companyInfo: '',
  catalog: '',
  catalogFiles: [],
  companyName: '',
  category: '',
  customerType: 'A',
  products: '',
  capacity: '',
  certifications: '',
  cases: '',
  team: '',
  targetMarket: '',
  decisionQuestion: '',
  purposes: '',
};

export default function MarketResearchPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [currentStep, setCurrentStep] = useState(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedReport, setGeneratedReport] = useState('');
  const [adjustment, setAdjustment] = useState('');
  const ctrlRef = useRef<AbortController | null>(null);

  // Form state
  const [profile, setProfile] = useState<ICompanyProfile>(EMPTY_PROFILE);
  const [catalogFiles, setCatalogFiles] = useState<ICatalogFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 复盘修订生成的优化版市场调研报告
  const [optimizedReport, setOptimizedReport] = useState('');

  // Editable step content
  const [stepContent, setStepContent] = useState<Record<number, string>>({
    3: '',
    4: '',
    5: '',
    6: '',
  });

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
    const mod = p.modules.marketResearch;
    setProfile({ ...EMPTY_PROFILE, ...mod.companyProfile });
    setCatalogFiles(mod.companyProfile.catalogFiles || []);
    // 历史数据里 currentStep 可能被写成字符串，这里统一转成数字
    const step = Number(mod.currentStep);
    setCurrentStep(Number.isFinite(step) && step >= 1 && step <= STEPS.length ? step : 1);
    setGeneratedReport(mod.report);
    setOptimizedReport(mod.optimizedReport || '');
    setAdjustment(p.adjustments?.marketResearch || '');
    setStepContent({
      3: mod.firstMeeting,
      4: mod.meetingMinutes,
      5: mod.reviewRevision,
    });
  }, [id, navigate]);

  // 公司资料与环节正文自动保存（防抖），避免切页丢草稿；90 天计划已独立到「02 品牌定位与策略」，不再由本页管理
  useModuleAutosave(id, 'marketResearch', {
    companyProfile: { ...profile, catalogFiles },
    firstMeeting: stepContent[3],
    meetingMinutes: stepContent[4],
    reviewRevision: stepContent[5],
    optimizedReport,
  });

  const refreshProject = () => {
    if (!id) return;
    const latest = getProjectById(id);
    if (latest) setProject(latest);
  };

  /** 待核实项这类跟项目走的轻量清单，直接整项目写回（也算 01 板块动过） */
  const applyProject = (next: IProject) => {
    updateProject(next, 'marketResearch');
    setProject(next);
  };

  const saveModule = (updates: Partial<IProject['modules']['marketResearch']>) => {
    if (!id) return;
    updateProjectModule(id, 'marketResearch', updates);
    refreshProject();
  };

  const handleProfileChange = (field: keyof ICompanyProfile, value: string) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
  };

  const saveProfile = () => {
    saveModule({
      companyProfile: profile,
      status: 'in_progress',
      currentStep,
    });
    toast.success('资料已保存');
  };

  const stopGenerate = () => {
    ctrlRef.current?.abort();
  };

  /** 上传目录册文件并自动提取文本 */
  const handleFilesUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const extracted: ExtractedFile[] = [];
      for (const file of Array.from(files)) {
        const result = await extractFileContent(file);
        extracted.push(result);
      }
      const newMeta: ICatalogFile[] = extracted.map((e) => ({
        name: e.name,
        size: e.size,
        type: e.type,
        chars: e.text.length,
      }));
      const merged = mergeCatalogText(extracted);
      const nextCatalog = merged.trim()
        ? [profile.catalog.trim(), merged].filter(Boolean).join('\n\n')
        : profile.catalog;
      const nextFiles = [...catalogFiles, ...newMeta];

      setCatalogFiles(nextFiles);
      setProfile((prev) => ({ ...prev, catalog: nextCatalog, catalogFiles: nextFiles }));
      saveModule({ companyProfile: { ...profile, catalog: nextCatalog, catalogFiles: nextFiles } });

      const okCount = extracted.filter((e) => e.text.trim()).length;
      const imageCount = extracted.filter((e) => e.kind === 'image').length;
      const skipCount = extracted.length - okCount - imageCount;
      toast.success(
        `已上传 ${extracted.length} 个文件${okCount ? `，自动读取 ${okCount} 个` : ''}${imageCount ? `，${imageCount} 个图片需手动补充文字` : ''}${skipCount ? `，${skipCount} 个无法读取` : ''}`,
      );
    } catch (err) {
      console.error('Upload failed:', err);
      toast.error('文件处理失败，请重试');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  /** 删除某个目录册文件 */
  const handleRemoveFile = (name: string) => {
    const nextFiles = catalogFiles.filter((f) => f.name !== name);
    setCatalogFiles(nextFiles);
    setProfile((prev) => ({ ...prev, catalogFiles: nextFiles }));
    saveModule({ companyProfile: { ...profile, catalogFiles: nextFiles } });
    toast.success('已移除文件（提取文本需手动清理）');
  };

  const generateReport = async () => {
    if (!profile.companyInfo?.trim() && !profile.catalog?.trim()) {
      toast.error('请先填写公司信息，或上传目录册/产品清单');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;

    setIsGenerating(true);
    setGeneratedReport('');
    setCurrentStep(2);
    const brief: MarketResearchBrief = {
      companyInfo: profile.companyInfo || '',
      companyName: profile.companyName || '',
      category: profile.category || '',
      customerType: profile.customerType || 'A',
      products: profile.products || '',
      capacity: profile.capacity || '',
      certifications: profile.certifications || '',
      cases: profile.cases || '',
      team: profile.team || '',
      targetMarket: profile.targetMarket || '',
      catalog: profile.catalog || '',
      decisionQuestion: profile.decisionQuestion || '',
      purposes: [],
    };
    const briefProfile = { ...profile };
    updateProjectModule(id!, 'marketResearch', {
      status: 'in_progress',
      currentStep: 2,
      companyProfile: briefProfile,
    });

    let full = '';
    try {
      const stream = aiStream(withAdjustment(buildMarketResearchPrompt(brief), adjustment), {
        system: `你是一位资深的工厂出海市场调研分析师，严格按给定规范执行，不擅自增删章节。用简体中文输出，专业、务实、可执行。${buildAssetSystemSuffix()}\n\n${getEffectiveSpec('marketResearch')}`,
        temperature: 0.3,
        signal: controller.signal,
      });

      for await (const chunk of stream) {
        if (chunk.content) {
          full += chunk.content;
          setGeneratedReport(full);
        }
      }

      if (full.trim()) {
        saveModule({
          report: full,
          status: 'in_progress',
          currentStep: 2,
          companyProfile: briefProfile,
        });
        toast.success('调研报告生成完成');
      }
    } catch (err) {
      if (isAbortError(err)) {
        if (full.trim()) {
          saveModule({
            report: full,
            status: 'in_progress',
            currentStep: 2,
            companyProfile: briefProfile,
          });
        }
        toast.info('已停止生成，保留了已完成的部分');
      } else {
        console.error('Generate report failed:', err);
        toast.error(err instanceof Error ? err.message : '生成失败，请稍后重试');
      }
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  
const handleReportSave = (content: string) => {
    saveModule({ report: content, status: 'completed' });
    setGeneratedReport(content);
  };

  const handleStepContentSave = () => {
    const updates: Partial<IProject['modules']['marketResearch']> = {
      currentStep,
      status: 'in_progress',
    };
    if (currentStep === 3) updates.firstMeeting = stepContent[3];
    if (currentStep === 4) updates.meetingMinutes = stepContent[4];
    if (currentStep === 5) updates.reviewRevision = stepContent[5];
    saveModule(updates);
    toast.success('已保存');
  };

  /** 步骤 5 复盘修订：基于第一次见面记录 + 调研沟通记录，对调研报告做优化补充，生成优化版报告 */
  const generateOptimized = async () => {
    if (!generatedReport.trim()) {
      toast.error('请先在「调研报告」环节生成报告');
      return;
    }
    const meetingsText = buildMeetingsForPrompt(project ? listResearchMeetings(project) : []);
    if (!stepContent[3]?.trim() && !meetingsText) {
      toast.error('请先填写「第一次见面」记录或「调研沟通记录」');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);
    setCurrentStep(5);
    setOptimizedReport('');

    const input = `# 初版市场调研报告\n${generatedReport}\n\n# 第一次见面记录\n${stepContent[3]?.trim() || '（未填写）'}\n\n# 调研沟通记录（会议纪要 + 待改报告的修改点）\n${meetingsText || '（未填写）'}`;

    let full = '';
    try {
      const stream = aiStream(withAdjustment(input, adjustment), {
        system: `你是一位资深的工厂出海市场调研分析师，严格按给定规范执行，不擅自增删章节。用简体中文输出。${buildAssetSystemSuffix()}\n\n${getEffectiveSpec('marketResearch')}\n\n本次任务：复盘修订——基于「第一次见面记录」与「调研沟通记录」中出现的真实新信息（客户反馈、报价与交期讨论、资质要求、市场见闻等），对初版调研报告做优化补充，输出一份《优化版市场调研报告》。规则：沿用规范 §2 的 13 项结构（执行摘要 + 第 1–11 章 + 来源清单）与全部条款；只依据输入材料补充或修正，不得编造新事实；被新信息推翻的旧结论须标注"已修订（依据：会议纪要/见面记录）"；原报告待核实项保持待核实并同步更新第 10 章（待确认清单）与第 11 章（内部评估）；「本次要改报告的几处」中未完成的修改点必须逐条落地，并在报告末尾追加一节「## 修改点落实情况」，逐条标注「已落地」或「未落地（原因）」。`,
        temperature: 0.3,
        signal: controller.signal,
      });

      for await (const chunk of stream) {
        if (chunk.content) {
          full += chunk.content;
          setOptimizedReport(full);
        }
      }

      if (full.trim()) {
        saveModule({
          optimizedReport: full,
          reviewRevision: full,
          currentStep: 5,
          status: 'in_progress',
        });
        toast.success('优化版市场调研报告生成完成');
      }
    } catch (err) {
      if (isAbortError(err)) {
        if (full.trim()) {
          saveModule({
            optimizedReport: full,
            reviewRevision: full,
            currentStep: 5,
            status: 'in_progress',
          });
        }
        toast.info('已停止生成，保留了已完成的部分');
      } else {
        console.error('Generate optimized report failed:', err);
        toast.error(err instanceof Error ? err.message : '生成失败，请稍后重试');
      }
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  /** 步骤 6 90 天计划已独立到「02 品牌定位与策略」板块 */

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const assetStats = getAssetSummary();

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
          工作台概况
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <NavLink to={`/projects/${id}`} className="text-muted-foreground hover:text-foreground transition-colors">
          {project.name}
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <span className="text-foreground font-medium">市场调研报告</span>
      </div>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h1 className="text-2xl font-bold">01 市场调研报告</h1>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${id}`)}>
              <ArrowLeft className="size-4" />
              返回
            </Button>
            <SpecEntryButton title="市场调研报告" specs={[{ key: 'marketResearch', label: '调研报告规范' }]} />
          </div>
        </div>
        <ModuleStamp project={project} moduleKey="marketResearch" className="mt-1.5" />
        <p className="text-sm text-muted-foreground">
          5 环节流水线：资料建档 → 调研报告 → 第一次见面 → 调研沟通记录 → 复盘修订。
          报告按《海外市场调研报告·规范 v4.5》生成；当前无联网检索，产出为「框架稿 · 事实待核实」。
          「调研沟通记录」里的会与待改点会带进复盘修订；老板日常需求记在「需求与会议台账」。90 天计划已移至「02 品牌定位与策略」。
          报告里没底的数字与说法，记在下方「待核实项」——核完补来源再发客户。
        </p>
      </div>

      {/* Step Pipeline */}
      <div className="bg-card rounded-xl border p-6">
        <StepPipeline
          steps={STEPS}
          currentStep={currentStep}
          onStepClick={(step) => setCurrentStep(step)}
        />
      </div>

      {/* 待核实项：报告里没底的数字先挂着，核完补来源 */}
      <FactCheckBoard project={project} onApply={applyProject} />

      {/* Step Content */}
      {currentStep === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Input */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-card rounded-xl border p-6 space-y-5">
              <h2 className="text-lg font-semibold">公司资料建档</h2>
              <p className="text-sm text-muted-foreground">
                填写完整的公司资料，AI 将基于此生成更精准的调研报告。改动会自动保存。
              </p>

              {/* 公司信息：自由文本 */}
              <div className="space-y-2">
                <Label htmlFor="company-info">公司信息</Label>
                <Textarea
                  id="company-info"
                  value={profile.companyInfo}
                  onChange={(e) => handleProfileChange('companyInfo', e.target.value)}
                  placeholder={'想填多少填多少，例如：\n公司名称：××五金工具有限公司\n公司网址：www.example.com\n主营产品：扳手、螺丝刀、电动工具配件\n目标市场：北美、欧洲、东南亚\n产能：月产能 50 万件，3 条自动化生产线\n认证：ISO 9001、CE\n案例：为德国 Knipex OEM 代工 8 年\n团队：15 人，3 名外贸经理…'}
                  rows={10}
                />
                <p className="text-xs text-muted-foreground">
                  把知道的都写进来，AI 生成报告时会全部参考；没有的信息留空即可，AI 不会编造。
                </p>
              </div>

              {/* 目录册 / 产品清单：上传文件 */}
              <div className="space-y-3">
                <Label>目录册 / 产品清单</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.xlsx,.xls,.csv,.txt,.md,.json,image/*"
                  className="hidden"
                  onChange={(e) => void handleFilesUpload(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-full rounded-lg border-2 border-dashed border-border hover:border-primary/50 hover:bg-muted/40 transition-colors p-6 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="size-6 animate-spin" />
                      <span className="text-sm">正在读取文件内容...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="size-6" />
                      <span className="text-sm font-medium">点击上传目录册 / 产品清单</span>
                      <span className="text-xs">支持 PDF、Excel、CSV、文本，可多选；PDF / Excel / 文本会自动读取内容</span>
                    </>
                  )}
                </button>
                <p className="text-xs text-muted-foreground">
                  箭头口径：↑ 是把新文件传进来（就是这里）；↓ 是从已有资料往别处导（资产库「导入文件」、台账「从台账引入」）。两种别混用。
                </p>

                {catalogFiles.length > 0 && (
                  <div className="space-y-2">
                    {catalogFiles.map((f) => (
                      <div
                        key={f.name}
                        className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="size-4 shrink-0 text-muted-foreground" />
                          <span className="truncate">{f.name}</span>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {(f.size / 1024).toFixed(0)} KB
                            {f.chars > 0 ? ` · 已读取 ${f.chars} 字` : ' · 图片存档，需手动补充文字'}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          onClick={() => handleRemoveFile(f.name)}
                        >
                          <X className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="catalog">目录册提取文本（可手动修改）</Label>
                  <Textarea
                    id="catalog"
                    value={profile.catalog}
                    onChange={(e) => handleProfileChange('catalog', e.target.value)}
                    placeholder="上传文件后自动填充提取的内容，也可以直接手动粘贴产品清单文字…"
                    rows={6}
                  />
                  <p className="text-xs text-muted-foreground">
                    未提供目录册时，报告会把相关产品按 C 档「缺载」处理，并列出需要的材料。
                  </p>
                </div>
              </div>

              <ModuleAdjustBox
                value={adjustment}
                onChange={(v) => {
                  setAdjustment(v);
                  if (id) saveProjectAdjustment(id, 'marketResearch', v);
                }}
                placeholder={'对这份报告的具体要求，例如：\n· 第二、三章太笼统，要结合我们的认证和产能讲\n· 不要出现"建议优先进入"这类结论\n· 竞品部分写具体名字，别写"某头部品牌"\n\n写过的要求会一直生效，想撤销就清空。'}
              />

              <div className="flex items-center gap-3 pt-2">
                <Button variant="outline" onClick={saveProfile}>
                  保存草稿
                </Button>
                <Button onClick={generateReport} disabled={isGenerating} className="gap-2">
                  <Sparkles className="size-4" />
                  {isGenerating ? '生成中...' : '生成调研报告'}
                </Button>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                {assetStats.items > 0
                  ? `已引用资产库 ${assetStats.items} 条资料（品牌调性 / 卖点 / 客户画像），报告会与之一致。`
                  : '提示：在「资产库」录入品牌调性与产品卖点后，报告会更贴近你的真实业务。'}
              </p>
            </div>
          </div>

          {/* Right: Preview */}
          <div className="lg:col-span-1">
            <EditableResultPanel
              title="调研报告预览"
              content={generatedReport}
              isGenerating={isGenerating}
              status={project.modules.marketResearch.status}
              onSave={handleReportSave}
              onStop={stopGenerate}
              filename={`${project.name}-市场调研报告`}
              exportTransform={(md) => annotateFactsInReport(md, project)}
              className="h-[600px]"
            />
          </div>
        </div>
      )}

      {currentStep === 2 && (
        <EditableResultPanel
          title="市场调研报告"
          content={generatedReport}
          isGenerating={isGenerating}
          status={project.modules.marketResearch.status}
          onSave={handleReportSave}
          onStop={stopGenerate}
          filename={`${project.name}-市场调研报告`}
          exportTransform={(md) => annotateFactsInReport(md, project)}
          className="min-h-[600px]"
        />
      )}

      {currentStep === 3 && (
        <div className="bg-card rounded-xl border p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-lg font-semibold">{STEP_LABELS[currentStep]}</h2>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  const prev =
                    currentStep === 3 ? generatedReport : stepContent[currentStep - 1];
                  if (!prev || !prev.trim()) {
                    toast.info('上一步还没有内容');
                    return;
                  }
                  setStepContent((state) => ({
                    ...state,
                    [currentStep]: state[currentStep]?.trim()
                      ? `${state[currentStep]}\n\n${prev}`
                      : prev,
                  }));
                  toast.success('已带入上一步内容，可在此基础上修改');
                }}
              >
                带入上一步
              </Button>
              <Button size="sm" onClick={handleStepContentSave} className="gap-1.5">
                <Save className="size-3.5" />
                保存
              </Button>
            </div>
          </div>

          <Textarea
            value={stepContent[currentStep] ?? ''}
            onChange={(e) =>
              setStepContent((prev) => ({ ...prev, [currentStep]: e.target.value }))
            }
            placeholder={STEP_PLACEHOLDERS[currentStep]}
            className="min-h-[400px] font-mono text-sm leading-relaxed"
          />
          <p className="text-xs text-muted-foreground">
            支持 Markdown 格式，输入内容会自动保存到本地浏览器存储。
          </p>
        </div>
      )}

      {currentStep === 4 && project && (
        <ResearchMeetingSection
          project={project}
          onChange={(next) => {
            updateProject(next);
            setProject(next);
            updateProjectModule(next.id, 'marketResearch', { currentStep: 4, status: 'in_progress' });
          }}
        />
      )}

      {currentStep === 5 && (
        <div className="space-y-4">
          <div className="bg-card rounded-xl border p-6">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-lg font-semibold">复盘修订 · 优化版市场调研报告</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  基于「第一次见面」与「调研沟通记录」里的真实新信息，对初版报告逐章补充修正，输出优化版（沿用规范的 13 项结构：执行摘要 → 市场机会 → 产品趋势与价格格局 → 市场准入 → 目标用户 → 竞品对标 → 竞争格局 → SWOT 与待验证项 → 渠道与营销路径 → 90 天推进 → 需要确认的信息 → （内部）客户与项目评估 → 来源清单）。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={generateOptimized} disabled={isGenerating} className="gap-1.5">
                  <Sparkles className="size-3.5" />
                  {isGenerating ? '生成中...' : '生成优化版报告'}
                </Button>
              </div>
            </div>
          </div>
          <EditableResultPanel
            title="优化版市场调研报告"
            content={optimizedReport}
            isGenerating={isGenerating}
            status="in_progress"
            onSave={(content) => {
              setOptimizedReport(content);
              saveModule({ optimizedReport: content, reviewRevision: content, currentStep: 5, status: 'completed' });
              toast.success('优化版报告已保存');
            }}
            onStop={stopGenerate}
            filename={`${project.name}-市场调研报告-优化版`}
            className="min-h-[600px]"
          />
        </div>
      )}

      {/* 步骤 5 复盘修订结束；90 天计划已独立到「02 品牌定位与策略」 */}
    </div>
  );
}
