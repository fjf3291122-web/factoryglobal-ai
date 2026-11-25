import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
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
import { toast } from 'sonner';

import { aiStream, isAbortError } from '@/lib/ai';
import { buildAssetSystemSuffix, getAssetSummary } from '@/lib/assets';
import { withAdjustment } from '@/lib/adjustment';
import { getEffectiveSpec } from '@/lib/specStore';
import {
  PHOTO_PRODUCT_STATES,
  MOCK_PLATFORM_OPTIONS,
  buildPhotoPostPrompt,
  type PhotoPostBrief,
} from '@/lib/specs/photoPost';

import EditableResultPanel from '@/components/EditableResultPanel';
import CoverLayoutBoard from '@/components/CoverLayoutBoard';
import ModuleAdjustBox from '@/components/ModuleAdjustBox';
import SpecEntryButton from '@/components/SpecEntryButton';
import { useModuleAutosave } from '@/hooks/useModuleAutosave';
import { getProjectById, updateProjectModule, saveProjectAdjustment } from '@/lib/projects';
import type { IProject } from '@/lib/types';

const PLATFORMS = [
  { value: 'TikTok', label: 'TikTok' },
  { value: 'Instagram', label: 'Instagram' },
  { value: 'YouTube', label: 'YouTube' },
  { value: 'LinkedIn', label: 'LinkedIn' },
  { value: 'Facebook', label: 'Facebook' },
];

const COVER_COUNTS = ['2', '3', '4'];

const MATERIAL_TYPES = [
  { value: '实拍', label: '实拍' },
  { value: 'AI 生成', label: 'AI 生成' },
  { value: '实拍 + AI 合成', label: '实拍 + AI 合成' },
  { value: '第三方素材', label: '第三方素材（已授权）' },
];

type OutputType = 'video_cover' | 'photo_post';

export default function VideoCoverPage({ embedded = false }: { embedded?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const [outputType, setOutputType] = useState<OutputType>('video_cover');

  // 视频封面
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState('TikTok');
  const [coverCount, setCoverCount] = useState('3');
  const [backgroundUrl, setBackgroundUrl] = useState('');

  // 图片轮播
  const [images, setImages] = useState('');
  const [material, setMaterial] = useState('');
  const [productState, setProductState] = useState('现货');
  const [priceInfo, setPriceInfo] = useState('');
  const [purchasePath, setPurchasePath] = useState('主页 bio');
  const [audience, setAudience] = useState('');
  const [materialType, setMaterialType] = useState('实拍');
  const [rights, setRights] = useState('');
  const [extraPlatforms, setExtraPlatforms] = useState<string[]>([]);
  const [decisionFirst, setDecisionFirst] = useState(true);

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
    const mod = p.modules.videoCover;
    if (mod.outputType) setOutputType(mod.outputType);
    if (mod.topic) setTopic(mod.topic);
    if (mod.platform) setPlatform(mod.platform);
    if (mod.backgroundUrl) setBackgroundUrl(mod.backgroundUrl);
    if (mod.content) setContent(mod.content);
    if (mod.images) setImages(mod.images);
    if (mod.material) setMaterial(mod.material);
    if (mod.productState) setProductState(mod.productState);
    if (mod.priceInfo) setPriceInfo(mod.priceInfo);
    if (mod.purchasePath) setPurchasePath(mod.purchasePath);
    if (mod.audience) setAudience(mod.audience);
    if (mod.materialType) setMaterialType(mod.materialType);
    if (mod.rights) setRights(mod.rights);
    if (mod.extraPlatforms) setExtraPlatforms(mod.extraPlatforms);
    if (typeof mod.decisionFirst === 'boolean') setDecisionFirst(mod.decisionFirst);
    setAdjustment(p.adjustments?.videoCover || '');
  }, [id, navigate]);

  useModuleAutosave(id, 'videoCover', {
    outputType,
    backgroundUrl,
    topic,
    platform,
    images,
    material,
    productState,
    priceInfo,
    purchasePath,
    audience,
    materialType,
    rights,
    extraPlatforms,
    decisionFirst,
  });

  const refreshProject = () => {
    if (!id) return;
    const latest = getProjectById(id);
    if (latest) setProject(latest);
  };

  const toggleExtra = (value: string) => {
    setExtraPlatforms((prev) =>
      prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value],
    );
  };

  const isPhoto = outputType === 'photo_post';

  const photoBrief: PhotoPostBrief = {
    product: topic,
    images,
    material,
    state: productState,
    priceInfo,
    purchasePath,
    audience,
    materialType,
    rights,
    extraPlatforms,
    sellingPoints: '',
    decisionFirst,
  };

  const stopGenerate = () => ctrlRef.current?.abort();

  const runGenerate = async () => {
    if (isPhoto) {
      if (!topic.trim() || !images.trim()) {
        toast.error('图片轮播至少要填产品名和图片素材描述');
        return;
      }
    } else if (!topic.trim()) {
      toast.error('请输入视频选题/内容描述');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);
    setContent('');

    const prompt = isPhoto
      ? withAdjustment(buildPhotoPostPrompt(photoBrief), adjustment)
      : withAdjustment(
          `请为以下视频内容设计 ${platform} 平台的视频封面方案，给出 ${coverCount} 组可对比的备选。

视频选题/内容：${topic.trim()}

输出要求（严格遵循）：
1. 每组方案用二级标题「## 方案 N：一句话概括」开头
2. 每组包含：主标题（${platform === 'TikTok' || platform === 'Instagram' ? '不超过 15 个字符' : '不超过 40 个字符'}）、副标题、封面上的辅助信息（如价格/规格/认证）
3. 每组说明「为什么这组能点开」——一句话讲清钩子逻辑
4. 每组给出视觉建议：画面风格、主色与配色、构图（主体位置/留白）、必备元素、文字排版位置
5. 最后一节「## 选择建议」，说明哪组适合什么人群或投放场景
6. 文案要抓眼球但不失真，避免标题党翻车和空泛口号`,
          adjustment,
        );

    const system = isPhoto
      ? `你是一位负责多平台图片内容的社媒运营，懂 TikTok 的图文轮播与各平台原生差异。用简体中文输出（英文文案保留原文）。${buildAssetSystemSuffix()}\n\n${getEffectiveSpec('cover')}`
      : `你是一位擅长海外社媒的封面设计师，精通各平台封面文案与视觉设计，能把点击率做上去又不失真。用简体中文输出。${buildAssetSystemSuffix()}`;

    let full = '';
    try {
      const stream = aiStream(prompt, { system, temperature: 0.4, signal: controller.signal });
      for await (const chunk of stream) {
        if (chunk.content) {
          full += chunk.content;
          setContent(full);
        }
      }

      if (full.trim()) {
        updateProjectModule(id!, 'videoCover', {
          outputType,
          topic: topic.trim(),
          platform,
          images,
          material,
          productState,
          priceInfo,
          purchasePath,
          audience,
          materialType,
          rights,
          extraPlatforms,
          decisionFirst,
          content: full,
          status: isPhoto && decisionFirst ? 'in_progress' : 'completed',
        });
        refreshProject();
        toast.success(
          isPhoto
            ? decisionFirst
              ? '决策稿已生成，拍板后再出成稿'
              : '图片轮播成稿已生成'
            : '封面方案生成完成',
        );
      }
    } catch (err) {
      if (isAbortError(err)) {
        if (full.trim()) {
          updateProjectModule(id!, 'videoCover', { content: full, status: 'in_progress' });
          refreshProject();
        }
        toast.info('已停止生成，保留了已完成的部分');
      } else {
        console.error('Generate cover failed:', err);
        toast.error(err instanceof Error ? err.message : '生成失败，请稍后重试');
      }
    } finally {
      setIsGenerating(false);
      ctrlRef.current = null;
    }
  };

  const handleSave = (newContent: string) => {
    setContent(newContent);
    updateProjectModule(id!, 'videoCover', {
      topic,
      platform,
      images,
      material,
      productState,
      priceInfo,
      purchasePath,
      audience,
      materialType,
      rights,
      extraPlatforms,
      decisionFirst,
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
          <span className="text-foreground font-medium">封面与图文</span>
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
            <h1 className="text-2xl font-bold">封面与图文</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-2 ml-12">
            {isPhoto
              ? '按《通用多平台图片内容系统 1.0》出 TikTok 图文轮播，其余平台按需挂载。'
              : 'AI 生成视频封面文案 + 视觉建议（风格 / 配色 / 构图 / 元素）。'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SpecEntryButton title="封面与图文" specs={[{ key: 'cover', label: '封面 / 图文规范' }]} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card rounded-xl border p-6 space-y-5">
            <div className="space-y-2">
              <Label>产出类型</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOutputType('video_cover')}
                  className={`px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                    !isPhoto
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                  }`}
                >
                  视频封面
                  <span className="block text-[10px] font-normal opacity-70 mt-0.5">封面文案 + 视觉建议</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOutputType('photo_post')}
                  className={`px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                    isPhoto
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                  }`}
                >
                  图片轮播
                  <span className="block text-[10px] font-normal opacity-70 mt-0.5">TK 图文 + 挂载平台</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="topic">{isPhoto ? '产品名 / 型号' : '视频选题 / 内容描述'} <span className="text-destructive">*</span></Label>
              {isPhoto ? (
                <Input
                  id="topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="如：不锈钢折叠露营桌 CT-200"
                />
              ) : (
                <Textarea
                  id="topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="描述视频主题和核心内容，越具体封面越准..."
                  rows={4}
                />
              )}
            </div>

            {!isPhoto ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="platform">目标平台</Label>
                    <Select value={platform} onValueChange={setPlatform}>
                      <SelectTrigger id="platform">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PLATFORMS.map((p) => (
                          <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cover-count">方案数量</Label>
                    <Select value={coverCount} onValueChange={setCoverCount}>
                      <SelectTrigger id="cover-count">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COVER_COUNTS.map((c) => (
                          <SelectItem key={c} value={c}>{c} 组</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="images">图片素材描述 <span className="text-destructive">*</span></Label>
                  <Textarea
                    id="images"
                    value={images}
                    onChange={(e) => setImages(e.target.value)}
                    placeholder={'一行一张，按你打算发的顺序写，例如：\n1. 帐篷在雪地里的全景，实拍\n2. 拉链和缝线特写，实拍\n3. 两个人搭帐篷的场景，有人物\n4. 收纳袋和配件平铺\n\n有多少写多少，写清哪张适合当首图'}
                    rows={6}
                  />
                  <p className="text-xs text-muted-foreground">
                    模型看不到图片，只能按你的描述判断，所以描述越具体越准。
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="material">材质 / 尺寸 / 工艺 / 配件</Label>
                  <Textarea
                    id="material"
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="如：210D 牛津布、展开 120×60cm、YKK 拉链、含地钉 8 根"
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="product-state">产品状态</Label>
                    <Select value={productState} onValueChange={setProductState}>
                      <SelectTrigger id="product-state">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PHOTO_PRODUCT_STATES.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="material-type">素材类型</Label>
                    <Select value={materialType} onValueChange={setMaterialType}>
                      <SelectTrigger id="material-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MATERIAL_TYPES.map((m) => (
                          <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="price-info">价格 / 库存 / 交期 / 配送</Label>
                  <Input
                    id="price-info"
                    value={priceInfo}
                    onChange={(e) => setPriceInfo(e.target.value)}
                    placeholder="不知道就留空，会用 [PRICE] 占位"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="purchase-path">购买入口</Label>
                  <Input
                    id="purchase-path"
                    value={purchasePath}
                    onChange={(e) => setPurchasePath(e.target.value)}
                    placeholder="如：主页 bio / 商品卡 / 私信"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="audience">目标国家 / 语言 / 客群 / 语气</Label>
                  <Input
                    id="audience"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    placeholder="如：美国、英文、露营新手、口语化"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="rights">授权情况</Label>
                  <Textarea
                    id="rights"
                    value={rights}
                    onChange={(e) => setRights(e.target.value)}
                    placeholder="人物肖像 / 顾客评价 / 第三方素材是否有授权；没授权就写「没有」"
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label>挂载平台（TikTok 必出）</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {MOCK_PLATFORM_OPTIONS.map((p) => {
                      const active = extraPlatforms.includes(p.value);
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => toggleExtra(p.value)}
                          title={p.label}
                          className={`px-2.5 py-1 rounded-md border text-xs transition-all ${
                            active
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border hover:border-input text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {p.value}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/20 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={decisionFirst}
                    onChange={(e) => setDecisionFirst(e.target.checked)}
                    className="mt-0.5 size-4 accent-[var(--primary)]"
                  />
                  <span className="text-xs leading-relaxed">
                    <span className="font-medium text-foreground">先给决策稿</span>
                    <span className="block text-muted-foreground">
                      勾选先出「素材结论 + 风险 + 推荐方向 + 待决问题」，你拍板后再出成稿；不勾直接出成稿。
                    </span>
                  </span>
                </label>
              </>
            )}

            <ModuleAdjustBox
              value={adjustment}
              onChange={(v) => {
                setAdjustment(v);
                if (id) saveProjectAdjustment(id, 'videoCover', v);
              }}
              placeholder={
                isPhoto
                  ? '对这套图文的要求，例如：\n· 标签再多两个，想覆盖"露营新手"\n· caption 别用感叹号，太像广告\n· 不要给小红书版本\n\n写过的要求会一直生效，想撤销就清空。'
                  : '对这套封面方案的要求，例如：\n· 标题再短一点，手机上一行能读完\n· 配色避开红色，中东市场忌讳\n· 不要给"选择建议"那一节\n\n写过的要求会一直生效，想撤销就清空。'
              }
            />

            <Button onClick={runGenerate} disabled={isGenerating} className="w-full gap-2">
              <Sparkles className="size-4" />
              {isGenerating
                ? '生成中...'
                : isPhoto
                  ? decisionFirst
                    ? '生成决策稿'
                    : '生成成稿'
                  : '生成封面方案'}
            </Button>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {assetStats.items > 0
                ? `已引用资产库 ${assetStats.items} 条资料，文案会贴合你的品牌调性。`
                : '提示：在「资产库」录入品牌调性与产品卖点后，文案会更有辨识度。'}
            </p>
          </div>
        </div>

        <div className="lg:col-span-2">
          <CoverLayoutBoard
            projectId={id}
            backgroundUrl={backgroundUrl}
            onBackgroundChange={setBackgroundUrl}
          />
          <EditableResultPanel
            title={isPhoto ? (decisionFirst ? '决策稿' : '图片轮播成稿') : '封面方案'}
            content={content}
            isGenerating={isGenerating}
            status={project.modules.videoCover.status}
            onSave={handleSave}
            onStop={stopGenerate}
            filename={`${project.name}-${isPhoto ? '图文' : '视频封面方案'}`}
            className="min-h-[600px]"
          />
        </div>
      </div>
    </div>
  );
}
