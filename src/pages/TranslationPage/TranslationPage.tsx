import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { ArrowLeft, Sparkles, Languages, Copy, ArrowUpFromLine, Edit3, Save, X, FileText, FileType2, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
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
import { getEffectiveSpec } from '@/lib/specStore';

import { getProjectById, updateProjectModule, saveProjectAdjustment } from '@/lib/projects';
import type { IProject, ITranslationItem } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { copyToClipboard, exportAsSrt, exportAsText, exportAsMarkdown } from '@/lib/export';
import { exportAsDocx } from '@/lib/docx';
import { createFeishuDoc, getFeishuStatus } from '@/lib/feishu';
import ModuleAdjustBox from '@/components/ModuleAdjustBox';
import SpecEntryButton from '@/components/SpecEntryButton';
import { withAdjustment } from '@/lib/adjustment';
import { useModuleAutosave } from '@/hooks/useModuleAutosave';

const LANGUAGES = [
  { code: 'en', name: '英语', label: 'English' },
  { code: 'es', name: '西班牙语', label: 'Español' },
  { code: 'pt', name: '葡萄牙语', label: 'Português' },
  { code: 'ar', name: '阿拉伯语', label: 'العربية' },
  { code: 'ru', name: '俄语', label: 'Русский' },
  { code: 'de', name: '德语', label: 'Deutsch' },
  { code: 'ja', name: '日语', label: '日本語' },
  { code: 'ko', name: '韩语', label: '한국어' },
];

export default function TranslationPage({ embedded }: { embedded?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingLang, setGeneratingLang] = useState<string | null>(null);

  const [sourceContent, setSourceContent] = useState('');
  const [selectedLangs, setSelectedLangs] = useState<string[]>(['en', 'es']);
  const [translations, setTranslations] = useState<ITranslationItem[]>([]);
  const [activeTab, setActiveTab] = useState('en');
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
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
    const mod = p.modules.translation;
    if (mod.sourceContent) setSourceContent(mod.sourceContent);
    if (mod.targetLanguages.length > 0) {
      setSelectedLangs(mod.targetLanguages);
      setActiveTab(mod.targetLanguages[0]);
    }
    if (mod.translations.length > 0) {
      setTranslations(mod.translations);
    }
    setAdjustment(p.adjustments?.translation || '');
  }, [id, navigate]);

  useModuleAutosave(id, 'translation', { sourceContent, targetLanguages: selectedLangs });

  const refreshProject = () => {
    if (!id) return;
    const latest = getProjectById(id);
    if (latest) setProject(latest);
  };

  const toggleLang = (code: string) => {
    setSelectedLangs((prev) =>
      prev.includes(code) ? prev.filter((l) => l !== code) : [...prev, code],
    );
  };

  const stopGenerate = () => {
    ctrlRef.current?.abort();
  };

  const getTranslation = (langCode: string) =>
    translations.find((t) => t.targetLanguage === langCode)?.content || '';

  /** 可引用的项目内已有成果 */
  const sourceOptions = project
    ? [
        { key: 'marketResearch', label: '市场调研报告', content: project.modules.marketResearch.report },
        { key: 'shootingScript', label: '拍摄脚本', content: project.modules.shootingScript.content },
        { key: 'editingScript', label: '剪辑脚本', content: project.modules.editingScript.content },
        { key: 'videoCover', label: '封面方案', content: project.modules.videoCover.content },
      ].filter((opt) => opt.content.trim())
    : [];

  const generateTranslations = async () => {
    if (!sourceContent.trim()) {
      toast.error('请输入原文内容');
      return;
    }
    if (selectedLangs.length === 0) {
      toast.error('请至少选择一个目标语种');
      return;
    }

    const controller = new AbortController();
    ctrlRef.current = controller;
    setIsGenerating(true);

    const orderedLangs = LANGUAGES.filter((l) => selectedLangs.includes(l.code)).map((l) => l.code);
    const acc: ITranslationItem[] = [...translations];
    let aborted = false;
    let failed = false;

    try {
      for (const langCode of orderedLangs) {
        if (controller.signal.aborted) {
          aborted = true;
          break;
        }
        setGeneratingLang(langCode);
        const langInfo = LANGUAGES.find((l) => l.code === langCode);
        const stream = aiStream(withAdjustment(
          `请将以下内容重新创作（不是直译）成${langInfo?.name || langCode}（${langInfo?.label || langCode}），贴合该语言目标受众的表达习惯与社媒平台内容风格，语法断句自然，避免翻译腔。

原文：
${sourceContent.trim()}

要求：
- 只输出目标语言内容，不要任何解释、标题或前后缀
- 保留原文的段落结构与信息量，不增不减
- 行业术语用目标市场客户常用的说法，不硬译
- 如果是口播文案，朗读时长要接近原文`,
          adjustment),
          {
            system: `你是母语级的营销内容本地化专家，擅长把任意语言（中文、英文、阿拉伯语、西班牙语、法语等）的社媒内容本地化为地道、有网感的目标语言，源语言以原文实际使用的语言为准，不预设为中文。只输出目标语言内容。${buildAssetSystemSuffix()}${getEffectiveSpec('translation') ? `\n\n${getEffectiveSpec('translation')}` : ''}`,
            temperature: 0.4,
            signal: controller.signal,
          },
        );

        let full = '';
        for await (const chunk of stream) {
          if (chunk.content) {
            full += chunk.content;
            const existingIdx = acc.findIndex((t) => t.targetLanguage === langCode);
            const next = { targetLanguage: langCode, content: full, editedAt: Date.now() };
            if (existingIdx >= 0) acc[existingIdx] = next;
            else acc.push(next);
            setTranslations([...acc]);
          }
        }
        if (!full.trim()) {
          throw new Error(`未收到${langInfo?.name || langCode}的翻译内容，请重试`);
        }
      }
    } catch (err) {
      if (isAbortError(err)) {
        aborted = true;
      } else {
        failed = true;
        console.error('Translation failed:', err);
        toast.error(err instanceof Error ? err.message : '翻译失败，请稍后重试');
      }
    } finally {
      const cleaned = acc.filter(
        (t) => selectedLangs.includes(t.targetLanguage) && t.content.trim(),
      );
      if (cleaned.length > 0) {
        updateProjectModule(id!, 'translation', {
          sourceContent: sourceContent.trim(),
          sourceLanguage: 'auto',
          targetLanguages: selectedLangs,
          translations: cleaned,
          status: aborted || failed ? 'in_progress' : 'completed',
        });
        refreshProject();
      }
      if (aborted) {
        toast.info('已停止翻译，保留了已完成的部分');
      } else if (!failed && cleaned.length > 0) {
        toast.success(`已完成 ${cleaned.length} 个语种的本地化`);
        setActiveTab(orderedLangs[0] ?? selectedLangs[0]);
      }
      setIsGenerating(false);
      setGeneratingLang(null);
      ctrlRef.current = null;
    }
  };

  const handleCopy = async (langCode: string) => {
    const text = getTranslation(langCode);
    if (!text) return;
    const success = await copyToClipboard(text);
    if (success) toast.success('已复制');
    else toast.error('复制失败');
  };

  const langName = (code: string) => {
    const info = LANGUAGES.find((l) => l.code === code);
    return info ? `${info.name}（${info.label}）` : code;
  };

  const handleExportOne = async (format: 'txt' | 'md' | 'srt' | 'docx' | 'feishu') => {
    const text = getTranslation(activeTab);
    if (!text.trim()) {
      toast.error('当前语种还没有内容');
      return;
    }
    const base = `${project?.name || 'translation'}-${activeTab}`;
    const full = `# ${langName(activeTab)}\n\n${text}`;
    if (format === 'srt') {
      exportAsSrt(text, base);
      toast.success('已导出 SRT 字幕');
    } else if (format === 'md') {
      exportAsMarkdown(full, base);
      toast.success('已导出 Markdown');
    } else if (format === 'docx') {
      exportAsDocx(full, base);
      toast.success('已导出 Word 文档');
    } else if (format === 'feishu') {
      try {
        const status = await getFeishuStatus();
        if (!status.configured || !status.folderConfigured) {
          toast.error('飞书文档未配置：请在 .env 中填写 FEISHU_APP_ID / FEISHU_APP_SECRET / FEISHU_FOLDER_TOKEN（见 .env.example 注释）');
          return;
        }
        toast.info('正在生成飞书在线文档...');
        const result = await createFeishuDoc(base, full);
        await copyToClipboard(result.url);
        toast.success('飞书文档已生成，链接已复制');
        window.open(result.url, '_blank');
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '生成飞书文档失败');
      }
    } else {
      exportAsText(text, base);
      toast.success('已导出文本');
    }
  };

  const handleExportAll = () => {
    if (translations.length === 0) return;
    const lines: string[] = [];
    lines.push(`===== ${project?.name || '项目'} - 多语言翻译结果 =====`);
    lines.push(`生成时间：${new Date().toLocaleString('zh-CN')}`);
    lines.push(`原文：`);
    lines.push(sourceContent);
    lines.push('');
    for (const t of translations) {
      lines.push('========================================');
      lines.push(`【${langName(t.targetLanguage)}】`);
      lines.push('========================================');
      lines.push(t.content);
      lines.push('');
    }
    exportAsText(lines.join('\n'), `${project?.name || 'translation'}-多语言翻译-全部语种`);
    toast.success(`已导出 ${translations.length} 个语种`);
  };

  const startEdit = () => {
    setEditValue(getTranslation(activeTab));
    setEditing(true);
  };

  const saveEdit = () => {
    const updated = translations.map((t) =>
      t.targetLanguage === activeTab ? { ...t, content: editValue, editedAt: Date.now() } : t,
    );
    setTranslations(updated);
    updateProjectModule(id!, 'translation', { translations: updated });
    refreshProject();
    setEditing(false);
    toast.success('已保存');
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
          <span className="text-foreground font-medium">多语言翻译</span>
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
            <h1 className="text-2xl font-bold">{embedded ? '多语言翻译' : '04 内容生产及发布 · 多语言翻译'}</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-2 ml-12">
            本地化重新创作式翻译，贴合目标受众语言习惯与文化背景
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SpecEntryButton title="多语言翻译" specs={[{ key: 'translation', label: '翻译规范' }]} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Input */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card rounded-xl border p-6 space-y-5">
            <h2 className="text-lg font-semibold">翻译配置</h2>

            {sourceOptions.length > 0 && (
              <div className="space-y-2">
                <Label>引用项目内已有成果</Label>
                <Select
                  value=""
                  onValueChange={(val) => {
                    const opt = sourceOptions.find((o) => o.key === val);
                    if (!opt) return;
                    setSourceContent(opt.content);
                    toast.success(`已带入「${opt.label}」`);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择要翻译的已有内容" />
                  </SelectTrigger>
                  <SelectContent>
                    {sourceOptions.map((opt) => (
                      <SelectItem key={opt.key} value={opt.key}>
                        {opt.label}
                        <span className="text-muted-foreground ml-2 text-xs">
                          ({opt.content.length} 字)
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="source">原文内容 <span className="text-destructive">*</span></Label>
              <Textarea
                id="source"
                value={sourceContent}
                onChange={(e) => setSourceContent(e.target.value)}
                placeholder="输入原文内容（支持中文、英文、阿拉伯语等任意语言，可粘贴其他板块的成品）..."
                rows={8}
              />
            </div>

            <div className="space-y-3">
              <Label>目标语种 <span className="text-destructive">*</span></Label>
              <div className="grid grid-cols-2 gap-2">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => toggleLang(lang.code)}
                    className={`text-left px-3 py-2 rounded-lg border text-sm transition-all ${
                      selectedLangs.includes(lang.code)
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border hover:border-input'
                    }`}
                  >
                    <div className="font-medium">{lang.name}</div>
                    <div className="text-xs opacity-70">{lang.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <ModuleAdjustBox
              value={adjustment}
              onChange={(v) => {
                setAdjustment(v);
                if (id) saveProjectAdjustment(id, 'translation', v);
              }}
              placeholder={'对译文的具体要求，例如：\n· 阿拉伯语别用太正式的书面语，要像本地销售说话\n· 西语保留"工厂直供"这个卖点，别译成"制造商"\n· 每条控制在 60 个词以内\n\n写过的要求会一直生效，想撤销就清空。'}
            />

            <Button onClick={generateTranslations} disabled={isGenerating} className="w-full gap-2">
              <Sparkles className="size-4" />
              {isGenerating ? '翻译中...' : '生成本地化版本'}
            </Button>

            {isGenerating && (
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {generatingLang
                    ? `正在生成 ${langName(generatingLang)} 版本...`
                    : '正在准备...'}
                </span>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={stopGenerate}>
                  停止
                </Button>
              </div>
            )}

            <p className="text-xs text-muted-foreground leading-relaxed">
              {assetStats.items > 0
                ? `已引用资产库 ${assetStats.items} 条资料，译文用词会贴合你的品牌调性。`
                : '提示：在「资产库」录入品牌调性与话术库后，译文会更像母语内容而非机器翻译。'}
            </p>
          </div>
        </div>

        {/* Right: Results with tabs */}
        <div className="lg:col-span-2">
          <Card className="h-full flex flex-col">
            <CardHeader className="pb-3 flex-shrink-0">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <CardTitle className="text-base flex items-center gap-2">
                  <Languages className="size-4" />
                  翻译结果
                </CardTitle>
                <div className="flex items-center gap-1.5">
                  {translations.length > 0 && !editing && !isGenerating && (
                    <>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={startEdit}>
                        <Edit3 className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleCopy(activeTab)}>
                        <Copy className="size-4" />
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1" onClick={() => handleExportOne('md')}>
                        <FileText className="size-3.5" />
                        Markdown
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1" onClick={() => handleExportOne('docx')}>
                        <FileType2 className="size-3.5" />
                        Word
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1" onClick={() => handleExportOne('feishu')}>
                        <Link2 className="size-3.5" />
                        飞书文档
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1"
                        onClick={() => handleExportOne('srt')}
                        title="导出当前语种的 SRT 字幕"
                      >
                        <FileText className="size-3.5" />
                        SRT
                      </Button>
                      <Button variant="ghost" size="sm" className="h-8 gap-1" onClick={handleExportAll}>
                        <ArrowUpFromLine className="size-3.5" />
                        导出全部
                      </Button>
                    </>
                  )}
                  {editing && (
                    <>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(false)}>
                        <X className="size-4" />
                      </Button>
                      <Button size="sm" onClick={saveEdit} className="gap-1.5">
                        <Save className="size-3.5" />
                        保存
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 min-h-0">
              {translations.length === 0 && !isGenerating && (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                  <div className="size-16 rounded-full bg-muted flex items-center justify-center mb-4">
                    <Languages className="size-7 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground max-w-xs">
                    选择目标语种后，AI 将生成各语种的本地化翻译结果（非直译，重新创作式）
                  </p>
                </div>
              )}

              {translations.length > 0 && (
                <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setEditing(false); }} className="h-full flex flex-col">
                  <TabsList className="mb-4 flex-wrap h-auto">
                    {selectedLangs.map((langCode) => {
                      const langInfo = LANGUAGES.find((l) => l.code === langCode);
                      const hasContent = getTranslation(langCode).length > 0;
                      const isGeneratingThis = isGenerating && generatingLang === langCode;
                      return (
                        <TabsTrigger key={langCode} value={langCode} className="gap-1.5">
                          {langInfo?.name}
                          {isGeneratingThis && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 animate-pulse">
                              生成中
                            </Badge>
                          )}
                          {hasContent && !isGeneratingThis && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 text-success border-success/30">
                              ✓
                            </Badge>
                          )}
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>

                  {selectedLangs.map((langCode) => (
                    <TabsContent key={langCode} value={langCode} className="flex-1 mt-0 h-[calc(100%-2.5rem)]">
                      {editing && activeTab === langCode ? (
                        <textarea
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-full h-full min-h-[400px] resize-none rounded-lg border border-input bg-card p-4 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          placeholder="在此编辑翻译内容..."
                        />
                      ) : (
                        <div className="prose prose-sm max-w-none dark:prose-invert whitespace-pre-wrap leading-relaxed text-foreground">
                          {getTranslation(langCode) || <span className="text-muted-foreground">等待生成...</span>}
                        </div>
                      )}
                    </TabsContent>
                  ))}
                </Tabs>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
