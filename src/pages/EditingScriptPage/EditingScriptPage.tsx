import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { ArrowLeft, Sparkles, Link2, Pencil, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

import { aiStream, isAbortError } from '@/lib/ai';
import { buildAssetSystemSuffix, getAssetSummary } from '@/lib/assets';
import { getEffectiveSpec } from '@/lib/specStore';
import {
  EDITING_MODE_LABEL,
  buildEditingPrompt,
  detectEditingMode,
  type EditingBrief,
} from '@/lib/specs/editingScript';

import EditableResultPanel from '@/components/EditableResultPanel';
import SpecEntryButton from '@/components/SpecEntryButton';
import ModuleAdjustBox from '@/components/ModuleAdjustBox';
import { withAdjustment } from '@/lib/adjustment';
import { useModuleAutosave } from '@/hooks/useModuleAutosave';
import { getProjectById, updateProjectModule, saveProjectAdjustment } from '@/lib/projects';
import type { IProject } from '@/lib/types';

const DURATION_OPTIONS = ['15秒', '30秒', '60秒', '2分钟', '3分钟', '5分钟', '10分钟'];
const STYLE_OPTIONS = ['短视频', '宣传片', 'vlog', '纪录片', '教程', '产品介绍', '工厂探厂'];
const PLATFORMS = ['TikTok', 'Instagram Reels', 'YouTube Shorts', 'LinkedIn', 'Facebook', '官网/展会'];

export default function EditingScriptPage({ embedded = false }: { embedded?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const [sourceType, setSourceType] = useState<'shooting_script' | 'manual'>('manual');
  const [sourceDesc, setSourceDesc] = useState('');
  const [duration, setDuration] = useState('60秒');
  const [style, setStyle] = useState('短视频');
  const [platforms, setPlatforms] = useState<string[]>(['TikTok']);
  const [requirements, setRequirements] = useState('');
  const [audited, setAudited] = useState(false);
  const [content, setContent] = useState('');
  const [adjustment, setAdjustment] = useState('');
  const ctrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
    const mod = p.modules.editingScript;
    if (mod.sourceType) setSourceType(mod.sourceType);
    if (mod.sourceDescription) setSourceDesc(mod.sourceDescription);
    if (mod.videoDuration) setDuration(mod.videoDuration);
    if (mod.videoStyle) setStyle(mod.videoStyle);
    if (mod.content) setContent(mod.content);
    if (mod.platforms && mod.platforms.length > 0) setPlatforms(mod.platforms);
    if (mod.extraRequirements) setRequirements(mod.extraRequirements);
    if (mod.audited) setAudited(mod.audited);
    setAdjustment(p.adjustments?.editingScript || '');
  }, [id, navigate]);

  useModuleAutosave(id, 'editingScript', {
    sourceType,
    sourceDescription: sourceDesc,
    videoDuration: duration,
    videoStyle: style,
    platforms,
    extraRequirements: requirements,
    audited,
  });

  const refreshProject = () => {
    if (!id) return;
    const latest = getProjectById(id);
    if (latest) setProject(latest);
  };

  const shootingScript = project?.modules.shootingScript;
  const hasShootingScript = Boolean(shootingScript?.content?.trim());

  const applyShootingScript = () => {
    if (!hasShootingScript) {
      toast.error('还没有可引用的拍摄脚本，请先在「04 内容生产及发布」的「拍摄脚本」中生成');
      return;
    }
    setSourceType('shooting_script');
    setSourceDesc(shootingScript!.content);
    toast.success('已带入拍摄脚本，可继续编辑');
  };

  const togglePlatform = (value: string) => {
    setPlatforms((prev) =>
      prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value],
    );
  };

  const brief: EditingBrief = {
    sourceType,
    sourceContent: sourceDesc,
    duration,
    style,
    platforms,
    requirements,
    audited,
  };
  const mode = detectEditingMode(brief);
  const modeInfo = EDITING_MODE_LABEL[mode];

  const stopGenerate = () => ctrlRef.current?.abort();

  const generateScript = async () => {
    if (!sourceDesc.trim()) {
      toast.error('至少写一句素材描述，或先引用拍摄脚本，否则连待拍清单都无从写起');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);
    setContent('');

    let full = '';
    try {
      const stream = aiStream(withAdjustment(buildEditingPrompt(brief, mode), adjustment), {
        system: `你是一位专业的短视频剪辑师，同时严格执行工厂出海流水线规范。用简体中文输出。${buildAssetSystemSuffix()}\n\n${getEffectiveSpec('editing')}`,
        temperature: 0.4,
        signal: controller.signal,
      });

      for await (const chunk of stream) {
        if (chunk.content) {
          full += chunk.content;
          setContent(full);
        }
      }

      if (full.trim()) {
        updateProjectModule(id!, 'editingScript', {
          sourceType,
          sourceDescription: sourceDesc.trim(),
          videoDuration: duration,
          videoStyle: style,
          platforms,
          extraRequirements: requirements,
          audited,
          content: full,
          status: mode === 'production' ? 'completed' : 'in_progress',
        });
        refreshProject();
        toast.success(
          mode === 'archive'
            ? '已生成待拍清单与待确认清单（建档模式不出剪辑脚本）'
            : mode === 'production'
              ? '剪辑脚本生成完成（仍需人工签核）'
              : '已生成快速初稿，请不要直接发布',
        );
      }
    } catch (err) {
      if (isAbortError(err)) {
        if (full.trim()) {
          updateProjectModule(id!, 'editingScript', {
            sourceType,
            sourceDescription: sourceDesc.trim(),
            videoDuration: duration,
            videoStyle: style,
            platforms,
            extraRequirements: requirements,
            audited,
            content: full,
            status: 'in_progress',
          });
          refreshProject();
        }
        toast.info('已停止生成，保留了已完成的部分');
      } else {
        console.error('Generate editing script failed:', err);
        toast.error(err instanceof Error ? err.message : '生成失败，请稍后重试');
      }
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  const handleSave = (newContent: string) => {
    setContent(newContent);
    updateProjectModule(id!, 'editingScript', {
      sourceType,
      sourceDescription: sourceDesc,
      videoDuration: duration,
      videoStyle: style,
      platforms,
      extraRequirements: requirements,
      audited,
      content: newContent,
    });
    refreshProject();
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const assetStats = getAssetSummary();

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex items-center gap-2 text-sm">
          <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
            工作台概况
          </NavLink>
          <span className="text-muted-foreground">/</span>
          <NavLink to={`/projects/${id}`} className="text-muted-foreground hover:text-foreground transition-colors">
            {project.name}
          </NavLink>
          <span className="text-muted-foreground">/</span>
          <span className="text-foreground font-medium">剪辑脚本</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3">
            {!embedded && (
              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => navigate(`/projects/${id}`)}>
                <ArrowLeft className="size-4" />
              </Button>
            )}
            <h1 className="text-2xl font-bold">剪辑脚本</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-2 ml-12">
            按《FEVP 流水线规范 v2.4.7》出稿：哪段用什么素材、怎么剪、字幕落在哪一秒，并附待确认清单。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SpecEntryButton title="剪辑脚本" specs={[{ key: 'editing', label: '剪辑脚本规范' }]} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card rounded-xl border p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">剪辑配置</h2>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  mode === 'production'
                    ? 'text-success border-success/40'
                    : mode === 'archive'
                      ? 'text-muted-foreground'
                      : 'text-warning border-warning/40'
                }`}
              >
                {modeInfo.badge}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground -mt-2">{modeInfo.hint}</p>

            <div className="space-y-2">
              <Label>素材来源</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSourceType('shooting_script')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                    sourceType === 'shooting_script'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Link2 className="size-3.5" />
                  引用拍摄脚本
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType('manual')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                    sourceType === 'manual'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Pencil className="size-3.5" />
                  手动输入
                </button>
              </div>
            </div>

            {sourceType === 'shooting_script' && (
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
                {hasShootingScript ? (
                  <>
                    <p className="text-xs text-muted-foreground">
                      项目中已有拍摄脚本
                      {shootingScript?.topic ? `：${shootingScript.topic}` : ''}
                      {shootingScript?.scriptType === 'on_camera' ? '（真人出镜版，含口播）' : '（通用素材版，无口播）'}
                    </p>
                    <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={applyShootingScript}>
                      <RefreshCw className="size-3.5" />
                      重新带入脚本内容
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-muted-foreground">
                      项目中还没有拍摄脚本，先在本板块的「拍摄脚本」中生成后再引用。
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full gap-1.5"
                      onClick={() => navigate(`/projects/${id}/content-production?tab=shooting`)}
                    >
                      去生成拍摄脚本
                    </Button>
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="source">
                {sourceType === 'shooting_script' ? '脚本内容（可编辑）' : '素材描述'} <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="source"
                value={sourceDesc}
                onChange={(e) => setSourceDesc(e.target.value)}
                placeholder={
                  sourceType === 'shooting_script'
                    ? '引用的拍摄脚本内容，可继续编辑...'
                    : '描述素材内容：拍了什么、有哪些关键动作、数据屏/证书/装柜画面有没有...'
                }
                rows={sourceType === 'shooting_script' ? 8 : 6}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="duration">目标时长</Label>
                <Select value={duration} onValueChange={setDuration}>
                  <SelectTrigger id="duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DURATION_OPTIONS.map((d) => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="style">视频风格</Label>
                <Select value={style} onValueChange={setStyle}>
                  <SelectTrigger id="style">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STYLE_OPTIONS.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>投放平台</Label>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS.map((p) => {
                  const active = platforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlatform(p)}
                      className={`px-2.5 py-1 rounded-md border text-xs transition-all ${
                        active
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="requirements">额外要求（可选）</Label>
              <Input
                id="requirements"
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="如：快节奏、卡点、带字幕动画等"
              />
            </div>

            <label className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/20 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={audited}
                onChange={(e) => setAudited(e.target.checked)}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              <span className="text-xs leading-relaxed">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <ShieldCheck className="size-3.5" />
                  素材已按文件级审计、宣称已审批
                </span>
                <span className="text-muted-foreground">
                  勾选后才按「正式生产」出稿。没勾选时一律按「快速初稿」处理，成稿不得直接发布。
                </span>
              </span>
            </label>

            <ModuleAdjustBox
              value={adjustment}
              onChange={(v) => {
                setAdjustment(v);
                if (id) saveProjectAdjustment(id, 'editingScript', v);
              }}
              placeholder={'对这份剪辑脚本的具体要求，例如：\n· 前 3 秒必须有画面动作，不要空镜\n· 字幕点不用精确到 0.1 秒，到秒就行\n· 不要用"高级感"这种词\n\n写过的要求会一直生效，想撤销就清空。'}
            />

            <Button onClick={generateScript} disabled={isGenerating} className="w-full gap-2">
              <Sparkles className="size-4" />
              {isGenerating ? '生成中...' : mode === 'archive' ? '生成待拍清单' : '生成剪辑脚本'}
            </Button>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {assetStats.items > 0
                ? `已引用资产库 ${assetStats.items} 条资料（品牌调性 / 话术）。`
                : '提示：在「资产库」录入品牌调性与话术库，字幕文案会更像你本人说话。'}
            </p>
          </div>
        </div>

        <div className="lg:col-span-2">
          <EditableResultPanel
            title={mode === 'archive' ? '待拍清单 / 待确认清单' : '剪辑脚本'}
            content={content}
            isGenerating={isGenerating}
            status={project.modules.editingScript.status}
            onSave={handleSave}
            onStop={stopGenerate}
            filename={`${project.name}-剪辑脚本`}
            className="min-h-[600px]"
          />
        </div>
      </div>
    </div>
  );
}
