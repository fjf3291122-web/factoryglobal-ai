import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { ArrowLeft, Sparkles, AlertTriangle } from 'lucide-react';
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
import { downloadTextFile } from '@/lib/export';
import { getEffectiveSpec } from '@/lib/specStore';
import {
  ASPECT_OPTIONS,
  buildShootingScriptPrompt,
  getMissingRigidItems,
  type ShootingScriptBrief,
} from '@/lib/specs/shootingScript';
import {
  ON_CAMERA_LANGUAGES,
  buildOnCameraPrompt,
  getMissingAItems,
  type OnCameraBrief,
} from '@/lib/specs/onCameraScript';
import {
  SHOT_LIST_INSTRUCTION,
  parseShotList,
  prefixShotIds,
  mergeShotItems,
  buildShotListMarkdown,
} from '@/lib/shotList';

import EditableResultPanel from '@/components/EditableResultPanel';
import ModuleAdjustBox from '@/components/ModuleAdjustBox';
import SpecEntryButton from '@/components/SpecEntryButton';
import { withAdjustment } from '@/lib/adjustment';
import ShotChecklist from '@/components/ShotChecklist';
import { useModuleAutosave } from '@/hooks/useModuleAutosave';
import { getProjectById, updateProjectModule, saveProjectAdjustment } from '@/lib/projects';
import type { IProject, IShotItem } from '@/lib/types';

const PLATFORMS = [
  { value: 'TikTok', label: 'TikTok' },
  { value: 'Instagram Reels', label: 'Reels' },
  { value: 'YouTube Shorts', label: 'Shorts' },
  { value: 'LinkedIn', label: 'LinkedIn' },
  { value: 'Facebook', label: 'Facebook' },
  { value: '官网/展会', label: '官网/展会' },
];

type OutputMode = 'universal' | 'on_camera' | 'both';

const OUTPUT_MODES: { value: OutputMode; label: string; hint: string }[] = [
  { value: 'universal', label: '只出通用', hint: '给摄影团队的镜头清单，无口播' },
  { value: 'on_camera', label: '只出真人', hint: '六列脚本，含英文口播' },
  { value: 'both', label: '两份都要', hint: '先出镜头清单，再出真人脚本' },
];

export default function ShootingScriptPage({ embedded = false }: { embedded?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressNote, setProgressNote] = useState('');
  const [adjustment, setAdjustment] = useState('');

  const [outputMode, setOutputMode] = useState<OutputMode>('universal');

  // 通用素材专用
  const [topic, setTopic] = useState('');
  const [brand, setBrand] = useState('');
  const [platforms, setPlatforms] = useState<string[]>(['TikTok']);
  const [targetMarket, setTargetMarket] = useState('');
  const [skus, setSkus] = useState('');
  const [compliance, setCompliance] = useState('');
  const [sellingPoints, setSellingPoints] = useState('');
  const [positioning, setPositioning] = useState('');
  const [aspect, setAspect] = useState('vertical');
  const [resources, setResources] = useState('');

  // 真人出镜专用
  const [companyName, setCompanyName] = useState('');
  const [slogan, setSlogan] = useState('');
  const [productPool, setProductPool] = useState('');
  const [host, setHost] = useState('');
  const [currentState, setCurrentState] = useState('');
  const [language, setLanguage] = useState('en');
  const [buyerScene, setBuyerScene] = useState('');

  const [content, setContent] = useState('');
  const [shotItems, setShotItems] = useState<IShotItem[]>([]);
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
    const mod = p.modules.shootingScript;
    if (mod.outputMode) setOutputMode(mod.outputMode);
    else if (mod.scriptType === 'on_camera') setOutputMode('on_camera');
    if (mod.topic) setTopic(mod.topic);
    setBrand(mod.brand || p.modules.brandPositioning.brief.brandName || '');
    if (mod.platforms.length > 0) setPlatforms(mod.platforms);
    setTargetMarket(mod.targetMarket || p.modules.brandPositioning.brief.targetMarket || '');
    if (mod.skus) setSkus(mod.skus);
    if (mod.compliance) setCompliance(mod.compliance);
    if (mod.sellingPoints) setSellingPoints(mod.sellingPoints);
    setPositioning(mod.positioning || p.modules.brandPositioning.content || '');
    if (mod.aspect) setAspect(mod.aspect);
    if (mod.resources) setResources(mod.resources);
    if (mod.companyName) setCompanyName(mod.companyName);
    if (mod.slogan) setSlogan(mod.slogan);
    if (mod.productPool) setProductPool(mod.productPool);
    if (mod.host) setHost(mod.host);
    if (mod.currentState) setCurrentState(mod.currentState);
    if (mod.language) setLanguage(mod.language);
    if (mod.buyerScene) setBuyerScene(mod.buyerScene);
    if (mod.content) setContent(mod.content);
    if (mod.shotList && mod.shotList.length > 0) setShotItems(mod.shotList);
    setAdjustment(p.adjustments?.shootingScript || '');
  }, [id, navigate]);

  useModuleAutosave(id, 'shootingScript', {
    outputMode,
    topic,
    brand,
    platforms,
    targetMarket,
    skus,
    compliance,
    sellingPoints,
    positioning,
    aspect,
    resources,
    companyName,
    slogan,
    productPool,
    host,
    currentState,
    language,
    buyerScene,
  });

  const refreshProject = () => {
    if (!id) return;
    const latest = getProjectById(id);
    if (latest) setProject(latest);
  };

  const togglePlatform = (value: string) => {
    setPlatforms((prev) =>
      prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value],
    );
  };

  const universalBrief: ShootingScriptBrief = {
    brand,
    category: topic,
    targetMarket,
    skus,
    compliance,
    sellingPoints,
    positioning,
    aspect,
    platforms,
    resources,
  };
  const missingRigid = getMissingRigidItems(universalBrief);

  const cameraBrief: OnCameraBrief = {
    company: companyName,
    brand,
    slogan,
    topic,
    productPool,
    targetMarket,
    host,
    currentState,
    language,
    sellingPoints,
    compliance,
    buyerScene,
    resources,
  };
  const missingA = getMissingAItems(cameraBrief);

  const showsUniversal = outputMode !== 'on_camera';
  const showsCamera = outputMode !== 'universal';

  const persist = (nextContent: string, items: IShotItem[], status: 'in_progress' | 'completed') => {
    updateProjectModule(id!, 'shootingScript', {
      outputMode,
      scriptType: outputMode === 'both' ? 'universal' : outputMode,
      topic,
      brand,
      platforms,
      targetMarket,
      skus,
      compliance,
      sellingPoints,
      positioning,
      aspect,
      resources,
      companyName,
      slogan,
      productPool,
      host,
      currentState,
      language,
      buyerScene,
      content: nextContent,
      shotList: items,
      status,
    });
    refreshProject();
  };

  const stopGenerate = () => ctrlRef.current?.abort();

  const runOne = async (kind: 'universal' | 'on_camera', controller: AbortController) => {
    const isCamera = kind === 'on_camera';
    const prompt = withAdjustment(
      (isCamera ? buildOnCameraPrompt(cameraBrief) : buildShootingScriptPrompt(universalBrief)) +
        '\n' +
        SHOT_LIST_INSTRUCTION(kind),
      adjustment,
    );
    const spec = isCamera ? getEffectiveSpec('shooting-on-camera') : getEffectiveSpec('shooting-universal');
    const role = isCamera
      ? '你是工厂出海短视频的真人出镜拍摄脚本生成器，写的脚本要能让摄制组拿到就开机，并且绝不编造厂里不存在的东西。'
      : '你是一位为制造型企业服务的资深商业摄影导演，编写的镜头清单要让摄影团队拿着就能拍，并且清楚哪些不能拍。';

    const stream = aiStream(prompt, {
      system: `${role}用简体中文输出。${buildAssetSystemSuffix()}\n\n${spec}`,
      temperature: 0.3,
      signal: controller.signal,
    });

    let acc = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        acc += chunk.content;
        setContent((prev) => prev + chunk.content);
      }
    }
    return acc;
  };

  const generateScript = async () => {
    if (showsUniversal && !topic.trim()) {
      toast.error('通用素材脚本至少要填一个品类');
      return;
    }
    if (showsCamera && !topic.trim() && !companyName.trim() && !productPool.trim()) {
      toast.error('真人出镜脚本至少要填主题、公司名或品类池之一');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);
    setContent('');
    setShotItems([]);

    const kinds: ('universal' | 'on_camera')[] =
      outputMode === 'both' ? ['universal', 'on_camera'] : [outputMode];

    const results: { kind: 'universal' | 'on_camera'; body: string; items: IShotItem[] }[] = [];
    let failed: unknown = null;

    for (let i = 0; i < kinds.length; i += 1) {
      const kind = kinds[i];
      if (kinds.length > 1) {
        setProgressNote(`正在生成 ${i + 1}/${kinds.length}：${kind === 'universal' ? '通用素材' : '真人出镜'}`);
      }
      try {
        const raw = await runOne(kind, controller);
        const { content: body, items } = parseShotList(raw);
        const tagged = kinds.length > 1 ? prefixShotIds(items, kind === 'universal' ? 'U·' : 'R·') : items;
        results.push({ kind, body, items: tagged });
      } catch (err) {
        if (isAbortError(err)) {
          failed = err;
          break;
        }
        failed = err;
        break;
      }
    }

    setProgressNote('');

    try {
      const merged = results
        .map((r) =>
          kinds.length > 1
            ? `# ${r.kind === 'universal' ? '通用素材拍摄脚本' : '真人出镜拍摄脚本'}\n\n${r.body.trim()}`
            : r.body.trim(),
        )
        .filter(Boolean)
        .join('\n\n---\n\n');

      const items = mergeShotItems([], results.flatMap((r) => r.items));

      if (failed && isAbortError(failed)) {
        if (merged.trim()) persist(merged, items, 'in_progress');
        toast.info('已停止生成，保留了已完成的部分');
      } else if (failed) {
        console.error('Generate shooting script failed:', failed);
        toast.error(failed instanceof Error ? failed.message : '生成失败，请稍后重试');
      } else if (merged.trim()) {
        const status =
          (showsUniversal && missingRigid.length > 0) || (showsCamera && missingA.length > 0)
            ? 'in_progress'
            : 'completed';
        persist(merged, items, status);
        setContent(merged);
        setShotItems(items);
        toast.success(
          items.length > 0
            ? `已生成脚本，并抽出 ${items.length} 条待拍镜头`
            : '生成完成',
        );
      }
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  const handleSave = (newContent: string) => {
    setContent(newContent);
    persist(newContent, shotItems, 'completed');
  };

  const updateShotItems = (next: IShotItem[]) => {
    setShotItems(next);
    if (!id) return;
    updateProjectModule(id, 'shootingScript', { shotList: next });
    refreshProject();
  };

  const exportShotList = () => {
    downloadTextFile(
      buildShotListMarkdown(shotItems, project?.name || '项目'),
      `${project?.name || '项目'}-待拍清单.md`,
      'text/markdown;charset=utf-8',
    );
    toast.success('已导出待拍清单，可打印带去现场');
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const assetStats = getAssetSummary();
  const panelTitle = outputMode === 'both' ? '两份脚本' : outputMode === 'on_camera' ? '真人出镜拍摄脚本' : '镜头清单';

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
          <span className="text-foreground font-medium">拍摄脚本</span>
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
            <h1 className="text-2xl font-bold">拍摄脚本</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-2 ml-12">
            按项目需要出一份或两份脚本；生成后自动抽出可勾选的待拍清单，拍完勾掉即可。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SpecEntryButton
            title="拍摄脚本"
            specs={[
              { key: 'shooting-universal', label: '通用素材规范' },
              { key: 'shooting-on-camera', label: '真人出镜规范' },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Input */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card rounded-xl border p-6 space-y-5">
            <div className="space-y-2">
              <Label>这次的产出</Label>
              <div className="grid grid-cols-3 gap-1.5">
                {OUTPUT_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setOutputMode(m.value)}
                    title={m.hint}
                    className={`px-2 py-2 rounded-lg border text-xs font-medium transition-all ${
                      outputMode === m.value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {OUTPUT_MODES.find((m) => m.value === outputMode)?.hint}
              </p>
            </div>

            {/* 通用素材字段 */}
            {showsUniversal && (
              <div className="space-y-5 rounded-lg border border-border/60 bg-muted/20 p-4">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px] h-4 px-1">通用素材</Badge>
                  <span className="text-[11px] text-muted-foreground">镜头清单 · 无口播</span>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="topic">品类 <span className="text-destructive">*</span></Label>
                  <Input
                    id="topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="如：商用制冰机、劳保安全鞋"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="brand">品牌名（可选）</Label>
                  <Input
                    id="brand"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="如：LYBETY"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="target-market">目标市场与首发顺序</Label>
                    <Badge variant="outline" className="text-[10px] h-4 px-1">刚性</Badge>
                  </div>
                  <Input
                    id="target-market"
                    value={targetMarket}
                    onChange={(e) => setTargetMarket(e.target.value)}
                    placeholder="如：德国首发，其次波兰、捷克"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="skus">拍摄哪些 SKU</Label>
                    <Badge variant="outline" className="text-[10px] h-4 px-1">刚性</Badge>
                  </div>
                  <Textarea
                    id="skus"
                    value={skus}
                    onChange={(e) => setSkus(e.target.value)}
                    placeholder="型号清单、各市场版本差异；超过 5 个请给抽样规则"
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="compliance">已取得的合规证明</Label>
                    <Badge variant="outline" className="text-[10px] h-4 px-1">刚性</Badge>
                  </div>
                  <Textarea
                    id="compliance"
                    value={compliance}
                    onChange={(e) => setCompliance(e.target.value)}
                    placeholder="名称 + 有效期 + 可否公开。只写已取得且有效的"
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="selling-points">核心卖点</Label>
                  <Textarea
                    id="selling-points"
                    value={sellingPoints}
                    onChange={(e) => setSellingPoints(e.target.value)}
                    placeholder="3–5 条，用你实际销售话术说"
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="positioning">内容定位</Label>
                  <Textarea
                    id="positioning"
                    value={positioning}
                    onChange={(e) => setPositioning(e.target.value)}
                    placeholder="客户看完要记住什么？明确不说什么？"
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label>渠道</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {PLATFORMS.map((p) => {
                      const active = platforms.includes(p.value);
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => togglePlatform(p.value)}
                          className={`px-2.5 py-1 rounded-md border text-xs transition-all ${
                            active
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="aspect">画幅</Label>
                    <Select value={aspect} onValueChange={setAspect}>
                      <SelectTrigger id="aspect">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ASPECT_OPTIONS.map((a) => (
                          <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="resources">拍摄资源</Label>
                    <Input
                      id="resources"
                      value={resources}
                      onChange={(e) => setResources(e.target.value)}
                      placeholder="如：2 天、2 机位、3 人"
                    />
                  </div>
                </div>

                {missingRigid.length > 0 && (
                  <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-warning" />
                      <div>
                        <p className="font-medium text-foreground">通用版将输出【预填版】</p>
                        <p className="mt-1 text-muted-foreground">缺：{missingRigid.join('、')}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 真人出镜字段 */}
            {showsCamera && (
              <div className="space-y-5 rounded-lg border border-border/60 bg-muted/20 p-4">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px] h-4 px-1">真人出镜</Badge>
                  <span className="text-[11px] text-muted-foreground">六列脚本 · 含英文口播</span>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="company">公司主体</Label>
                  <Input
                    id="company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="如：金华恒昌锁业"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="slogan">英文 Slogan</Label>
                  <Input
                    id="slogan"
                    value={slogan}
                    onChange={(e) => setSlogan(e.target.value)}
                    placeholder="没有就留空，AI 只给候选不代填"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="product-pool">卖什么（品类池）</Label>
                  <Textarea
                    id="product-pool"
                    value={productPool}
                    onChange={(e) => setProductPool(e.target.value)}
                    placeholder="如：静音锁体、防火锁、酒店门锁"
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="host">谁出镜</Label>
                  <Input
                    id="host"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder="创始人 / 厂长 / 品控 / 业务"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="language">语言</Label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger id="language">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ON_CAMERA_LANGUAGES.map((l) => (
                        <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="current-state">厂里实际有什么（现状卡）</Label>
                  <Textarea
                    id="current-state"
                    value={currentState}
                    onChange={(e) => setCurrentState(e.target.value)}
                    placeholder={'场地：车间/仓库/展厅/成品区/装卸区\n工序：\n设备：\n人员：\n产品：\n文件：\n物流：\n已拍素材：'}
                    rows={5}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="buyer-scene">买家与使用场景</Label>
                  <Textarea
                    id="buyer-scene"
                    value={buyerScene}
                    onChange={(e) => setBuyerScene(e.target.value)}
                    placeholder="买家是谁、在什么现场用、最怕出什么故障"
                    rows={2}
                  />
                </div>

                {missingA.length > 0 && (
                  <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-warning" />
                      <div>
                        <p className="font-medium text-foreground">A 档缺 {missingA.length} 项，只会输出缺口清单</p>
                        <p className="mt-1 text-muted-foreground">
                          {missingA.map((m) => m.label).join('、')}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <ModuleAdjustBox
              value={adjustment}
              onChange={(v) => {
                setAdjustment(v);
                if (id) saveProjectAdjustment(id, 'shootingScript', v);
              }}
              placeholder={'对这份脚本的具体要求，例如：\n· 镜头再少一点，控制在 20 条以内\n· 不要拍产线全景，客户来了会看现场\n· 口播句子短一点，老板英文一般\n\n写过的要求会一直生效，想撤销就清空。'}
            />

            <Button onClick={generateScript} disabled={isGenerating} className="w-full gap-2">
              <Sparkles className="size-4" />
              {isGenerating ? progressNote || '生成中...' : outputMode === 'both' ? '生成两份脚本' : '生成脚本'}
            </Button>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {assetStats.items > 0
                ? `已引用资产库 ${assetStats.items} 条资料。`
                : '提示：在「资产库」录入品牌调性与产品卖点，生成的内容会更贴合你的真实业务。'}
            </p>
          </div>
        </div>

        {/* Right: Result */}
        <div className="lg:col-span-2">
          <EditableResultPanel
            title={panelTitle}
            content={content}
            isGenerating={isGenerating}
            status={project.modules.shootingScript.status}
            onSave={handleSave}
            onStop={stopGenerate}
            filename={`${project.name}-拍摄脚本-${topic || '未填'}`}
            className="min-h-[600px]"
          />
        </div>
      </div>

      {/* 待拍清单 */}
      {shotItems.length > 0 && (
        <ShotChecklist
          items={shotItems}
          onChange={updateShotItems}
          onExport={exportShotList}
          onReset={() => toast.success('已清空勾选')}
        />
      )}
    </div>
  );
}
