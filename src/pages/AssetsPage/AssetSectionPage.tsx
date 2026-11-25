import { Fragment, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useParams, useNavigate, NavLink, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Plus,
  ArrowUpFromLine,
  Search,
  Check,
  Info,
  ArrowLeft,
  Database,
  Pencil,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  ArrowDownToLine,
  Compass,
} from 'lucide-react';
import { toast } from 'sonner';
import SamplePeek from '@/components/SamplePeek';
import { SAMPLE_ASSET_ITEMS } from '@/lib/sample';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty';
import SpecEntryButton from '@/components/SpecEntryButton';
import { SPEC_LABELS } from '@/lib/specStore';
import {
  ASSET_SECTION_MAP,
  assetItemTitle,
  SCRIPT_LANGS,
  SCRIPT_TONES,
  SCRIPT_VARIANTS,
  type IAssetField,
  type IAssetSection,
} from './sections';
import { categoryOptions, categoryPathOptions, subcategoryOptions } from '@/lib/categories';
import { categoryFilterPatch, parseCatParam } from '@/lib/categoryFilter';
import ScoreRadar from './ScoreRadar';
import { GRADE_META, INDUSTRY_DIMENSIONS, industryScore, type IndustryGrade } from '@/lib/assetScore';
import {
  deleteAssetItem,
  exportSectionMarkdown,
  listAssetItems,
  upsertAssetItem,
  type IAssetItem,
} from '@/lib/assetItems';
import { ATTACH_ACCEPT, fileToAuxFile } from '@/lib/attachFiles';
import { resolveFileUrl } from '@/lib/fileStorage';

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false });
}

/** 本机今天（yyyy-mm-dd），复核留痕用，不用 toISOString 免得被 UTC 拉到前一天 */
function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 展示用：把正文里的 base64 图片折成一句「［图片：xxx］」，避免卡片被长串撑爆（导出仍保留原图） */
function humanizeBody(text: string): string {
  return text.replace(/!\[([^\]]*)\]\(data:[^)]*\)/g, '［图片：$1］');
}

/** 时效提醒：按板块配置算出这条记录距上次核实的天数、更新周期与是否过期 */
function freshnessOf(
  meta: IAssetSection,
  fields: Record<string, string>,
): { days: number | null; cycle: number; stale: boolean; missing: boolean } | null {
  const conf = meta.freshness;
  if (!conf) return null;
  const cycle = Number.parseInt((conf.daysKey ? fields[conf.daysKey] : '') || '', 10) || conf.defaultDays;
  const raw = (fields[conf.dateKey] || '').trim();
  const t = raw ? new Date(`${raw}T00:00:00`).getTime() : Number.NaN;
  if (Number.isNaN(t)) return { days: null, cycle, stale: false, missing: true };
  const days = Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
  return { days, cycle, stale: days > cycle, missing: false };
}

/** 术语库的四语对照字段 */
const GLOSSARY_LANGS: { key: string; label: string }[] = [
  { key: 'en', label: '英' },
  { key: 'es', label: '西' },
  { key: 'ar', label: '阿' },
  { key: 'ru', label: '俄' },
];

/** 术语库导出成 Markdown 表格，比一条一段更像术语表，可直接交译员 */
function glossaryTable(items: IAssetItem[], label: string): string {
  const cols = ['品类', '中文', 'English', 'Español', 'العربية', 'Русский', '禁用译法', '用法说明'];
  const keys = ['category', 'zh', 'en', 'es', 'ar', 'ru', 'banned', 'note'];
  const cell = (v: string) => (v || '').replace(/\r?\n/g, ' / ').replace(/\|/g, '\\|').trim();
  const rows = items.map((it) => keys.map((k) => cell(it.fields[k] || '')));
  return [
    `# 资产库 · ${label}`,
    '',
    `共 ${items.length} 条 · 导出时间 ${new Date().toLocaleString('zh-CN', { hour12: false })}`,
    '',
    `| ${cols.join(' | ')} |`,
    `| ${cols.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    '',
  ].join('\n');
}

/** 竞品对比表的维度：左边一行一个维度，右边每个竞品一列 */
const COMPARE_ROWS: { key: string; label: string }[] = [
  { key: 'priceTier', label: '价位段' },
  { key: 'threat', label: '对我们的威胁' },
  { key: 'market', label: '主战场' },
  { key: 'channels', label: '铺货渠道' },
  { key: 'playbook', label: '打法' },
  { key: 'verifiedAt', label: '最近核实' },
  { key: 'site', label: '独立站' },
];

/** 资产库单个板块页：基础录入 / 编辑 / 删除 / 搜索 / 导出 */
export default function AssetSectionPage() {
  const { section } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const meta = section ? ASSET_SECTION_MAP[section] : undefined;

  const [items, setItems] = useState<IAssetItem[]>([]);
  const [keyword, setKeyword] = useState('');
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [gradeFilter, setGradeFilter] = useState<'' | IndustryGrade>('');
  const [tagFilters, setTagFilters] = useState<Record<string, string>>({});
  const [freshFilter, setFreshFilter] = useState<'' | 'stale' | 'none'>('');
  const [coverFilter, setCoverFilter] = useState<'' | 'full' | 'gap'>('');
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);

  const sectionKey = meta?.key;
  const catParam = searchParams.get('cat') || '';

  useEffect(() => {
    if (!sectionKey) return;
    setItems(listAssetItems(sectionKey));
    setKeyword('');
    setGradeFilter('');
    setFreshFilter('');
    setCoverFilter('');
    setOpenIds([]);
    setCompareOpen(false);
    setCompareIds([]);
    // 从品类中心点进来会带 ?cat=，进来就按这个品类筛好
    if (catParam) {
      const { top, sub } = parseCatParam(catParam);
      setTagFilters(categoryFilterPatch(sectionKey, top, sub || undefined));
    } else {
      setTagFilters({});
    }
  }, [sectionKey, catParam]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    let list = items;
    if (meta?.key === 'industry' && gradeFilter) {
      list = list.filter((item) => industryScore(item.fields).grade === gradeFilter);
    }
    for (const [key, value] of Object.entries(tagFilters)) {
      if (!value) continue;
      list = list.filter((item) => {
        let raw = (item.fields[key] || '').trim();
        // 方法论的老条目没填验证状态，按「待验证」算，否则筛不出来
        if (key === 'verifyStatus' && !raw) raw = '待验证';
        if (!raw) return false;
        // 值里带「 · 」= 要整串比（竞品库存的就是「大行业 · 子类目」全路径）；
        // 否则按分段包含比较（行业库一格一个值、案例库多选拼接）
        return value.includes('·')
          ? raw === value
          : raw.split('·').map((s) => s.trim()).includes(value);
      });
    }
    if (meta?.freshness && freshFilter) {
      list = list.filter((item) => {
        const fh = freshnessOf(meta, item.fields);
        if (!fh) return true;
        return freshFilter === 'stale' ? !fh.missing && fh.stale : fh.missing;
      });
    }
    if (meta?.key === 'glossary' && coverFilter) {
      list = list.filter((item) => {
        const missing = GLOSSARY_LANGS.filter((l) => !(item.fields[l.key] || '').trim()).length;
        return coverFilter === 'full' ? missing === 0 : missing > 0;
      });
    }
    if (!kw) return list;
    return list.filter((item) => {
      const haystack = Object.values(item.fields).join(' ').toLowerCase();
      return haystack.includes(kw);
    });
  }, [items, keyword, gradeFilter, tagFilters, freshFilter, coverFilter, meta?.key, meta?.freshness, meta]);

  if (!meta) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-muted-foreground">这个板块不存在</p>
        <Button variant="outline" onClick={() => navigate('/assets')}>
          <ArrowLeft className="size-4" />
          返回资产库
        </Button>
      </div>
    );
  }

  const Icon = meta.icon;

  /** 导出时给行业条目补一行总分与评级 */
  const compareSelected = useMemo(
    () => items.filter((it) => compareIds.includes(it.id)),
    [items, compareIds],
  );

  const scoreExtra = (item: IAssetItem): string[] => {
    if (meta.key !== 'industry') return [];
    const s = industryScore(item.fields);
    if (!s.grade) return [];
    return [`**六维总分：${s.total} 分 · 评级 ${s.grade}（${GRADE_META[s.grade].meaning}）**`];
  };

  const reload = () => setItems(listAssetItems(meta.key));

  /** 导出/复制用的字段表：话术库把 12 格变体展开成独立字段，读起来才完整 */
  const exportFields = useMemo(
    () =>
      meta.key === 'scripts'
        ? [
            ...meta.formFields.filter((f) => f.type !== 'variants'),
            ...SCRIPT_VARIANTS.map((v) => ({ key: v.key, label: v.label })),
          ]
        : meta.formFields,
    [meta.key, meta.formFields],
  );

  /** 长文本字段导入：Markdown / 文本 / Word 取正文，图片压成 base64 以 ![]() 形式并入 */
  const handleImport = async (key: string, e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !key) return;
    setImporting(true);
    const chunks: string[] = [];
    const errors: string[] = [];
    try {
      for (const f of files) {
        const res = await fileToAuxFile(f, { projectId: 'assets' });
        if (res.error) errors.push(res.error);
        const aux = res.file;
        if (!aux) continue;
        const imageUrl = resolveFileUrl(aux.fileUrl) || aux.dataUrl;
        if (aux.kind === 'image' && imageUrl) {
          chunks.push(`![${aux.name}](${imageUrl})`);
        } else if (aux.text && aux.text.trim()) {
          chunks.push(aux.text.trim());
        }
      }
      if (chunks.length) {
        setDraft((d) => {
          const prev = (d[key] || '').trimEnd();
          return {
            ...d,
            [key]: prev ? `${prev}\n\n${chunks.join('\n\n')}` : chunks.join('\n\n'),
          };
        });
        toast.success(`已导入 ${chunks.length} 个文件`);
      }
      if (errors.length) toast.error(errors.join('；'));
      if (!chunks.length && !errors.length) toast.error('没有可导入的内容');
    } catch (err) {
      console.error('import failed:', err);
      toast.error('导入失败，换个文件再试');
    } finally {
      setImporting(false);
    }
  };

  const openCreate = () => {
    const init: Record<string, string> = {};
    meta.formFields.forEach((f) => {
      init[f.key] = '';
    });
    if (meta.key === 'scripts') SCRIPT_VARIANTS.forEach((v) => { init[v.key] = ''; });
    setDraft(init);
    setEditingId(null);
    setFormOpen(true);
  };

  const openEdit = (item: IAssetItem) => {
    const init: Record<string, string> = {};
    meta.formFields.forEach((f) => {
      init[f.key] = item.fields[f.key] || '';
    });
    if (meta.key === 'scripts') SCRIPT_VARIANTS.forEach((v) => { init[v.key] = item.fields[v.key] || ''; });
    // 旧版本留下的其它字段原样带上，别在保存时丢掉
    Object.entries(item.fields).forEach(([k, v]) => {
      if (!(k in init)) init[k] = v;
    });
    setDraft(init);
    setEditingId(item.id);
    setFormOpen(true);
  };

  const save = () => {
    const missing = meta.formFields.filter((f) => f.required && !(draft[f.key] || '').trim());
    if (missing.length > 0) {
      toast.error(`请先填写：${missing.map((f) => f.label).join('、')}`);
      return;
    }
    if (meta.key === 'scripts') {
      const hasAny = !!(draft.zh || '').trim() || SCRIPT_VARIANTS.some((sv) => (draft[sv.key] || '').trim());
      if (!hasAny) {
        toast.error('中文原意和 12 格变体至少填一格，否则这条话术是空的');
        return;
      }
    }
    if (meta.key === 'glossary') {
      const zhKey = (draft.zh || '').trim().toLowerCase();
      const sameCategory = (draft.category || '').trim();
      const dup = items.find(
        (it) =>
          it.id !== editingId &&
          (it.fields.zh || '').trim().toLowerCase() === zhKey &&
          (it.fields.category || '').trim() === sameCategory,
      );
      if (dup) {
        toast.error('这个品类下已经有同名中文术语，去编辑那条，别开第二条');
        return;
      }
    }
    // 六维有分必须有依据：空着不许保存，改分也要把依据一起改
    if (meta.key === 'industry') {
      const missingEvidence = INDUSTRY_DIMENSIONS.filter(
        (d) => (draft[d.key] || '').trim() !== '' && !(draft[`ev_${d.key}`] || '').trim(),
      );
      if (missingEvidence.length > 0) {
        toast.error(
          `这 ${missingEvidence.length} 维打了分却没写依据：${missingEvidence.map((d) => d.label).join('、')}`,
        );
        return;
      }
    }
    // 方法论：标「已验证」就要有验证记录
    if (
      meta.key === 'playbook' &&
      (draft.verifyStatus || '').trim() === '已验证' &&
      !(draft.verifyRecord || '').trim()
    ) {
      toast.error('标「已验证」要写验证记录：项目名 / 内容编号 · 启用日期 · 一句结果');
      return;
    }

    // 复核留痕：核实日期改了就必选结论，并把这次复核追加进留痕（一行一次，不覆盖历史）
    const saving: Record<string, string> = { ...draft };
    if (meta.freshness) {
      const prev = editingId ? items.find((it) => it.id === editingId) : undefined;
      const prevDate = (prev?.fields[meta.freshness.dateKey] || '').trim();
      const nextDate = (saving[meta.freshness.dateKey] || '').trim();
      if (nextDate && nextDate !== prevDate) {
        const verdict = (saving.reviewVerdict || '').trim();
        if (!verdict) {
          toast.error('核实日期变了，先选复核结论：数据仍适用 / 已变，见新记录');
          return;
        }
        const src = (saving.reviewSource || '').trim();
        const line = `${nextDate} · ${verdict}${src ? ` · ${src}` : ''}`;
        saving.reviewLog = [(saving.reviewLog || '').trim(), line].filter(Boolean).join('\n');
      }
    }

    const bytes = JSON.stringify(saving).length;
    if (bytes > 3_000_000) {
      toast.error(`这条内容约 ${(bytes / 1024 / 1024).toFixed(1)}MB，图片太多存不下，删掉几张再保存`);
      return;
    }
    const clean: Record<string, string> = {};
    Object.entries(saving).forEach(([k, v]) => {
      const t = (v || '').trim();
      if (t) clean[k] = t;
    });
    upsertAssetItem({ id: editingId ?? undefined, section: meta.key, fields: clean });
    toast.success(editingId ? '已保存修改' : `已新增一条${meta.unit.replace(/个|篇|条/, '')}`);
    setFormOpen(false);
    setEditingId(null);
    reload();
  };

  const remove = (item: IAssetItem) => {
    const title = assetItemTitle(meta, item.fields);
    if (!window.confirm(`删除「${title}」后不可恢复，确定删除？`)) return;
    deleteAssetItem(item.id);
    toast.success('已删除');
    reload();
  };

  /** 待更新的条目一键复核：核实日期改到今天，留痕记一行「数据仍适用」 */
  const quickReview = (item: IAssetItem) => {
    const dateKey = meta.freshness?.dateKey;
    if (!dateKey) return;
    const today = todayStr();
    const line = `${today} · 数据仍适用`;
    upsertAssetItem({
      id: item.id,
      section: meta.key,
      fields: {
        ...item.fields,
        [dateKey]: today,
        reviewVerdict: '数据仍适用',
        reviewLog: [(item.fields.reviewLog || '').trim(), line].filter(Boolean).join('\n'),
      },
    });
    toast.success(`已记为「数据仍适用」，核实日期更新到 ${today}`);
    reload();
  };

  const buildExport = (list: IAssetItem[]) =>
    meta.key === 'glossary'
      ? glossaryTable(list, meta.label)
      : exportSectionMarkdown(meta.label, list, exportFields, (v) => assetItemTitle(meta, v), scoreExtra);

  const copyOne = async (item: IAssetItem) => {
    const text = buildExport([item]);
    try {
      await navigator.clipboard.writeText(text);
      toast.success('已复制到剪贴板');
    } catch {
      toast.error('复制失败，请手动选择文本');
    }
  };

  const exportAll = () => {
    if (items.length === 0) {
      toast.info('还没有可导出的内容，先新建一条');
      return;
    }
    downloadText(
      `${meta.label}-${new Date().toISOString().slice(0, 10)}.md`,
      buildExport(items),
    );
    toast.success(`已导出 ${items.length} 条`);
  };

  const toggleOpen = (id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const previewFields = meta.formFields.filter((f) => f.preview);
  const draftScore = meta.key === 'industry' ? industryScore(draft) : null;

  /** 字段可选值：品类相关走字典，其余走写死数组；当前值不在列表里也补进去，老数据显示成空就麻烦 */
  const fieldOptions = (f: IAssetField | undefined, values: Record<string, string>): string[] => {
    if (!f) return [];
    let base: string[] = [];
    if (f.optionSource === 'category') base = categoryOptions();
    else if (f.optionSource === 'categoryPath') base = categoryPathOptions();
    else if (f.optionSource === 'subcategory') base = subcategoryOptions(values[f.dependsOn || ''] || '');
    else base = f.options || [];
    const current = (values[f.key] || '').trim();
    if (current && !base.includes(current)) return [...base, current];
    return base;
  };

  /** 筛选下拉：字典值 ∪ 条目里实际出现过的值（多选按 · 拆开），保证改名前后老数据都筛得出来 */
  const filterOptionsOf = (key: string, base: string[]): string[] => {
    const fld = meta.formFields.find((f) => f.key === key);
    // 竞品库存的是「大行业 · 子类目」整串，拆开会出现零散片段，所以整串保留
    const keepWhole = fld?.optionSource === 'categoryPath';
    const used = new Set<string>();
    items.forEach((it) => {
      const raw = (it.fields[key] || '').trim();
      if (!raw) return;
      if (keepWhole) {
        used.add(raw);
        return;
      }
      raw
        .split('·')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((s) => used.add(s));
    });
    return Array.from(new Set([...base, ...used]));
  };
  const hasFilter =
    keyword.trim() !== '' ||
    freshFilter !== '' ||
    coverFilter !== '' ||
    (meta.key === 'industry' && gradeFilter !== '') ||
    Object.values(tagFilters).some((v) => v !== '');

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-4"
      >
        <div className="flex items-center gap-2 text-sm">
          <NavLink to="/assets" className="text-muted-foreground hover:text-foreground transition-colors">
            资产库
          </NavLink>
          <span className="text-muted-foreground">/</span>
          <span className="text-foreground font-medium">{meta.label}</span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Icon className="size-5" />
              </div>
              <h1 className="text-2xl font-bold">{meta.label}</h1>
              <Badge variant="outline" className="text-[11px] font-normal">
                {meta.key === 'industry'
                  ? '六维评分与雷达图已可用'
                  : meta.key === 'glossary'
                    ? '四语对照与覆盖筛选已可用'
                    : meta.filters?.length
                      ? `按「${meta.filters.map((f) => f.label).join(' / ')}」筛选已可用`
                      : '基础录入已开放'}
              </Badge>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <SpecEntryButton
                title={meta.label}
                specs={[{ key: meta.specKey, label: SPEC_LABELS[meta.specKey] }]}
                description="这份规范说明这个板块收什么、字段按什么口径填、质量怎么判、谁来维护。修改会立即保存到本机，可导出 Markdown 备份或发给同事。"
              />
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate('/assets')}>
                <ArrowLeft className="size-4" />
                返回
              </Button>
            </div>
          </div>
          <p className="text-sm text-muted-foreground max-w-2xl">{meta.purpose}</p>
        </div>

        {catParam && (
          <div className="flex items-center gap-2 flex-wrap rounded-lg border border-primary/25 bg-primary/5 px-3 py-2">
            <Compass className="size-3.5 text-primary shrink-0" />
            <span className="text-xs text-foreground">
              来自品类中心：<span className="font-medium">{catParam}</span>
            </span>
            <span className="text-[11px] text-muted-foreground">已按这个品类筛好，随时可改</span>
            <div className="flex items-center gap-1 ml-auto">
              <Button size="sm" variant="ghost" className="h-6 px-1.5 text-xs" asChild>
                <NavLink to="/assets/category">回到品类中心</NavLink>
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-xs"
                onClick={() => {
                  setTagFilters({});
                  setSearchParams({});
                }}
              >
                清除品类筛选
              </Button>
            </div>
          </div>
        )}
      </motion.div>

      {/* 操作条 */}
      <Card>
        <CardContent className="p-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[150px]">
              <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索标题与正文"
                className="pl-8 h-9"
              />
            </div>
            {meta.key === 'industry' && (
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value as '' | IndustryGrade)}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="按评级筛选"
              >
                <option value="">全部评级</option>
                {(['S', 'A', 'B', 'C', 'D'] as IndustryGrade[]).map((g) => (
                  <option key={g} value={g}>
                    {g}（{GRADE_META[g].range}）
                  </option>
                ))}
              </select>
            )}
            {(meta.filters || []).map((flt) => {
              const fld = meta.formFields.find((f) => f.key === flt.key);
              // 子类目下拉要跟着「已选的大行业」走，所以把当前筛选也当值传进去
              const opts = filterOptionsOf(flt.key, fieldOptions(fld, { ...draft, ...tagFilters }));
              return (
                <select
                  key={flt.key}
                  value={tagFilters[flt.key] || ''}
                  onChange={(e) =>
                    setTagFilters((prev) => ({ ...prev, [flt.key]: e.target.value }))
                  }
                  className="h-9 rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  title={`按${flt.label}筛选`}
                >
                  <option value="">全部{flt.label}</option>
                  {opts.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              );
            })}
            {meta.key === 'glossary' && (
              <select
                value={coverFilter}
                onChange={(e) => setCoverFilter(e.target.value as '' | 'full' | 'gap')}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="按四语覆盖筛选"
              >
                <option value="">全部覆盖</option>
                <option value="full">四语齐全</option>
                <option value="gap">有缺项</option>
              </select>
            )}
            {meta.freshness && (
              <select
                value={freshFilter}
                onChange={(e) => setFreshFilter(e.target.value as '' | 'stale' | 'none')}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="按时效筛选"
              >
                <option value="">全部时效</option>
                <option value="stale">只看待更新</option>
                <option value="none">未标核实日期</option>
              </select>
            )}
            <div className="flex items-center gap-2 shrink-0">
              <Button size="sm" className="gap-1.5" onClick={openCreate}>
                <Plus className="size-4" />
                新建
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={exportAll}>
                <ArrowUpFromLine className="size-4" />
                导出
              </Button>
              {meta.key === 'competitors' && (
                <Button
                  size="sm"
                  variant={compareOpen ? 'default' : 'outline'}
                  onClick={() => setCompareOpen((v) => !v)}
                >
                  对比{compareIds.length ? `（${compareIds.length}）` : ''}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 新建 / 编辑表单（内嵌面板，不用弹窗） */}
      {formOpen && (
        <Card className="border-primary/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {editingId ? '编辑' : '新建'}「{meta.label}」记录
            </CardTitle>
            <CardDescription>带 * 的为必填，其余可留空后补；改完点右下「保存」</CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {meta.formFields.map((f, i) => (
                <Fragment key={f.key}>
                  {f.type === 'score' && meta.formFields[i - 1]?.type !== 'score' && (
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/30 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium">六维评分（每维 0–100）</span>
                        <span className="text-[11px] text-muted-foreground">
                          按已填维度平均，自动折算评级
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">实时总分</span>
                        <span className="text-sm font-semibold tabular-nums">
                          {draftScore?.total ?? '—'}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          （{draftScore?.filled ?? 0}/6 维）
                        </span>
                        {draftScore?.grade && (
                          <Badge
                            variant="outline"
                            className={`text-[11px] ${GRADE_META[draftScore.grade].className}`}
                          >
                            {draftScore.grade} · {GRADE_META[draftScore.grade].meaning}
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}
                  <div
                    className={`space-y-1.5 ${f.type === 'textarea' || f.full ? 'sm:col-span-2' : ''}`}
                  >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`field-${f.key}`} className="text-xs">
                      {f.label}
                      {f.required && <span className="text-destructive ml-0.5">*</span>}
                    </Label>
                    {f.type === 'textarea' && (
                      <>
                        <input
                          id={`import-${f.key}`}
                          type="file"
                          multiple
                          accept={ATTACH_ACCEPT}
                          className="hidden"
                          onChange={(e) => handleImport(f.key, e)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 gap-1 px-1.5 text-[11px] font-normal text-muted-foreground hover:text-foreground"
                          disabled={importing}
                          onClick={() => {
                            const el = document.getElementById(`import-${f.key}`) as HTMLInputElement | null;
                            el?.click();
                          }}
                        >
                          <ArrowDownToLine className="size-3.5" />
                          {importing ? '解析中…' : '导入文件'}
                        </Button>
                      </>
                    )}
                  </div>
                  {f.type === 'variants' ? (
                    <div className="space-y-3">
                      {SCRIPT_LANGS.map((l) => (
                        <div key={l.code} className="space-y-1.5">
                          <p className="text-[11px] font-medium text-foreground/70">{l.label}</p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {SCRIPT_TONES.map((t) => {
                              const vk = `v_${l.code}_${t.code}`;
                              return (
                                <div key={vk} className="space-y-1">
                                  <Label htmlFor={`field-${vk}`} className="text-[11px] text-muted-foreground">
                                    {t.label}
                                  </Label>
                                  <Textarea
                                    id={`field-${vk}`}
                                    rows={3}
                                    className="text-xs"
                                    value={draft[vk] || ''}
                                    placeholder={`${l.label} · ${t.label}`}
                                    onChange={(e) => setDraft((d) => ({ ...d, [vk]: e.target.value }))}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                      <p className="text-[11px] text-muted-foreground">
                        只填常用的那几格也行，留空的格子保存和导出时都不会出现；改了中文原意记得同步对应变体。
                      </p>
                    </div>
                  ) : f.type === 'textarea' ? (
                    <div className="space-y-1">
                      <Textarea
                        id={`field-${f.key}`}
                        rows={5}
                        value={draft[f.key] || ''}
                        placeholder={f.placeholder}
                        onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        支持 .md / .docx / .txt / 图片，解析后并入正文末尾；图片以 base64 存本地，1–2 张为宜
                      </p>
                    </div>
                  ) : f.type === 'multiselect' ? (
                    <div className="flex flex-wrap gap-1.5" id={`field-${f.key}`}>
                      {fieldOptions(f, draft).map((opt) => {
                        const picked = (draft[f.key] || '')
                          .split('·')
                          .map((s) => s.trim())
                          .includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setDraft((d) => {
                                const cur = (d[f.key] || '')
                                  .split('·')
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                const next = picked
                                  ? cur.filter((x) => x !== opt)
                                  : [...cur, opt];
                                return { ...d, [f.key]: next.join(' · ') };
                              })
                            }
                            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                              picked
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border text-muted-foreground hover:border-foreground/40'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  ) : f.type === 'select' ? (
                    <select
                      id={`field-${f.key}`}
                      value={draft[f.key] || ''}
                      onChange={(e) =>
                        setDraft((d) => {
                          const next = { ...d, [f.key]: e.target.value };
                          // 大行业一换，挂在它下面的子类目就失效了，顺手清掉
                          if (f.optionSource === 'category') {
                            meta.formFields
                              .filter((x) => x.optionSource === 'subcategory' && x.dependsOn === f.key)
                              .forEach((x) => {
                                const allowed = subcategoryOptions(e.target.value);
                                if (next[x.key] && !allowed.includes(next[x.key])) next[x.key] = '';
                              });
                          }
                          return next;
                        })
                      }
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">未选</option>
                      {fieldOptions(f, draft).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'score' ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Input
                          id={`field-${f.key}`}
                          type="number"
                          min={0}
                          max={100}
                          value={draft[f.key] || ''}
                          placeholder="0–100"
                          className="h-9 w-24"
                          onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                        />
                        <span className="text-xs text-muted-foreground">/ 100</span>
                      </div>
                      {f.hint && (
                        <p className="text-[11px] text-muted-foreground leading-relaxed">{f.hint}</p>
                      )}
                    </div>
                  ) : f.type === 'date' ? (
                    <Input
                      id={`field-${f.key}`}
                      type="date"
                      value={draft[f.key] || ''}
                      onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <Input
                      id={`field-${f.key}`}
                      value={draft[f.key] || ''}
                      placeholder={f.placeholder}
                      onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                    />
                  )}
                  </div>
                </Fragment>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                取消
              </Button>
              <Button onClick={save}>{editingId ? '保存修改' : '保存'}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 示例：站点自带、只读 */}
      <SamplePeek
        title={`${meta.label}该长什么样：示例`}
        items={SAMPLE_ASSET_ITEMS.filter((s) => s.section === meta.key).map((s) => {
          const title =
            meta.titleKeys
              .map((k) => s.fields[k] || '')
              .filter(Boolean)
              .join(' · ') || s.fields.title || '示例';
          const body = (() => {
            const previews = meta.formFields
              .filter((f) => f.preview)
              .map((f) => s.fields[f.key] || '')
              .filter(Boolean);
            // 预览字段通常只是「人群 / 评级」这类短值，再把最长的一段正文补上
            const longest =
              meta.formFields
                .map((f) => s.fields[f.key] || '')
                .sort((a, b) => b.length - a.length)[0] || '';
            const parts = [...previews];
            if (longest && !parts.includes(longest)) parts.push(longest);
            return parts.join('\n');
          })();
          return { title, meta: meta.label, body };
        })}
      />

      {/* 列表区 */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4">
            <CardTitle className="text-base">内容列表</CardTitle>
            <span className="text-xs text-muted-foreground tabular-nums">
              {hasFilter ? `筛选 ${filtered.length} / ${items.length}` : `共 ${items.length} ${meta.unit.replace(/^个|^篇|^条/, '')}`}
            </span>
          </div>
          <CardDescription>
            {meta.key === 'industry'
              ? '六维打分、自动评级与雷达图已可用，可按评级筛选；每条可设更新周期，到期标「待更新」并单独筛出来。'
              : meta.key === 'playbook'
                ? '一篇方法可挂多个平台，并按「起号 / 放量 / 维护」标适用阶段，操作条上两级筛选可直接收窄；正文与避坑点各写一块。'
                : meta.key === 'scripts'
                  ? '一条话术同时装英 / 西 / 阿 / 俄 × 正式 / 轻松 / 催办共 12 格变体，场景与中文原意只写一次；可按「人群」筛选。'
                  : meta.key === 'cases'
                    ? '每条案例记清客户类型、国家、成交阶段与可公开范围，结果尽量写数字；客户类型与公开范围两个筛选可直接收窄。'
                    : meta.key === 'competitors'
                      ? '价位段与渠道两个筛选能直接圈出该研究的对手；勾 2–4 个用「对比」并排看，情报超 90 天自动提示待更新。'
                      : meta.key === 'glossary'
                        ? '一条术语一次填齐英 / 西 / 阿 / 俄，缺哪语会标出来；「禁用译法」单独记。导出是表格形态，可直接交译员。'
                        : `${meta.unit.replace(/^个|^篇|^条/, '')}的记录都存本机，支持导出 Markdown 交接；各板块专业功能会在这个基础上继续加。`}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {filtered.length === 0 ? (
            <Empty className="border border-dashed border-border/60 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Database />
                </EmptyMedia>
                <EmptyTitle>{hasFilter ? '没有匹配的内容' : '还没有任何内容'}</EmptyTitle>
                <EmptyDescription>
                  {hasFilter ? '换个关键词或清空筛选试试。' : '点上方「新建」录入第一条，字段见下方「录入字段」。'}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => {
                const title = assetItemTitle(meta, item.fields);
                const opened = openIds.includes(item.id);
                const score = meta.key === 'industry' ? industryScore(item.fields) : null;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-border/60 bg-card px-3 py-2.5 transition-colors hover:border-border"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium truncate">{title}</p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {score && score.grade && (
                            <Badge
                              variant="outline"
                              className={`text-[11px] font-medium ${GRADE_META[score.grade].className}`}
                            >
                              {score.grade} · {score.total} 分
                              {score.complete ? '' : `（${score.filled}/6 维）`}
                            </Badge>
                          )}
                          {previewFields.map((f) => {
                            let v = item.fields[f.key];
                            // 方法论老条目没填验证状态，显示成「待验证」而不是空着
                            if (f.key === 'verifyStatus' && !v) v = '待验证';
                            if (!v) return null;
                            if (f.type === 'multiselect') {
                              return v
                                .split('·')
                                .map((s) => s.trim())
                                .filter(Boolean)
                                .map((part) => (
                                  <Badge
                                    key={`${f.key}-${part}`}
                                    variant="secondary"
                                    className="text-[11px] font-normal"
                                  >
                                    {part}
                                  </Badge>
                                ));
                            }
                            return (
                              <Badge
                                key={f.key}
                                variant={f.key === 'stage' ? 'outline' : 'secondary'}
                                className={`text-[11px] font-normal max-w-[220px] truncate ${
                                  f.key === 'stage' ? 'border-primary/40 text-primary' : ''
                                } ${
                                  f.key === 'verifyStatus'
                                    ? v === '已验证'
                                      ? 'border-emerald-500/50 text-emerald-600'
                                      : 'border-amber-500/60 text-amber-600'
                                    : ''
                                }`}
                              >
                                {f.label === '评级（可手动覆盖）' ? `评级 ${v}` : v}
                              </Badge>
                            );
                          })}
                          {(() => {
                            const filled = SCRIPT_VARIANTS.filter((sv) => (item.fields[sv.key] || '').trim()).length;
                            if (!filled) return null;
                            return (
                              <Badge variant="outline" className="text-[11px] font-normal">
                                变体 {filled}/12 格
                              </Badge>
                            );
                          })()}
                          {(() => {
                            if (meta.key !== 'glossary') return null;
                            const missing = GLOSSARY_LANGS.filter((l) => !(item.fields[l.key] || '').trim());
                            if (missing.length === 0) {
                              return (
                                <Badge
                                  variant="outline"
                                  className="text-[11px] font-normal border-emerald-500/50 text-emerald-600"
                                  title="英 / 西 / 阿 / 俄 四语都填了"
                                >
                                  四语齐
                                </Badge>
                              );
                            }
                            return (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-normal border-amber-500/60 text-amber-600"
                                title={`还缺 ${missing.map((m) => m.label).join('、')}：点编辑补齐`}
                              >
                                缺 {missing.map((m) => m.label).join(' · ')}
                              </Badge>
                            );
                          })()}
                          {(() => {
                            const fh = freshnessOf(meta, item.fields);
                            if (!fh) return null;
                            if (fh.missing) {
                              return (
                                <Badge
                                  variant="outline"
                                  className="text-[11px] font-normal text-muted-foreground"
                                  title={`没填最近核实日期，无法判断时效（这个板块按 ${fh.cycle} 天周期提醒）`}
                                >
                                  未核实时效
                                </Badge>
                              );
                            }
                            return (
                              <Badge
                                variant="outline"
                                className={`text-[11px] font-normal ${
                                  fh.stale ? 'border-amber-500/60 text-amber-600' : ''
                                }`}
                                title={
                                  fh.stale
                                    ? `更新周期 ${fh.cycle} 天，已超期 ${(fh.days ?? 0) - fh.cycle} 天，建议重新核一遍`
                                    : `更新周期 ${fh.cycle} 天，还没到期`
                                }
                              >
                                {fh.stale ? `已 ${fh.days} 天未更新` : `${fh.days} 天前核实`}
                              </Badge>
                            );
                          })()}
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {formatTime(item.updatedAt)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {freshnessOf(meta, item.fields)?.stale && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] border-amber-500/60 text-amber-700"
                            title="复核后数据仍适用：核实日期改到今天，并留一行痕"
                            onClick={() => quickReview(item)}
                          >
                            仍适用
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" className="size-7" title="复制这条" onClick={() => copyOne(item)}>
                          <Copy className="size-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7" title="编辑" onClick={() => openEdit(item)}>
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7" title="删除" onClick={() => remove(item)}>
                          <Trash2 className="size-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7" title={opened ? '收起' : '展开全文'} onClick={() => toggleOpen(item.id)}>
                          {opened ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                        </Button>
                      </div>
                    </div>

                    {opened && (
                      <div className="mt-2 space-y-2 border-t border-border/50 pt-2">
                        {meta.formFields.map((f) => {
                          const v = (item.fields[f.key] || '').trim();
                          if (!v) return null;
                          return (
                            <div key={f.key}>
                              <p className="text-[11px] text-muted-foreground">{f.label}</p>
                              <p className="text-sm whitespace-pre-wrap leading-relaxed mt-0.5">{humanizeBody(v)}</p>
                            </div>
                          );
                        })}
                        {meta.key === 'scripts' &&
                          (() => {
                            const filled = SCRIPT_VARIANTS.filter((sv) => (item.fields[sv.key] || '').trim());
                            if (!filled.length) return null;
                            return (
                              <div className="rounded-md border border-border/50 bg-muted/20 p-2 space-y-1.5">
                                <p className="text-[11px] text-muted-foreground">
                                  多语言 · 多语气变体（{filled.length}/12 格）
                                </p>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                  {filled.map((sv) => (
                                    <div key={sv.key} className="space-y-0.5">
                                      <p className="text-[11px] text-primary/80">{sv.label}</p>
                                      <p className="text-sm whitespace-pre-wrap leading-relaxed">
                                        {humanizeBody((item.fields[sv.key] || '').trim())}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                        {score && score.grade && (
                          <div className="rounded-md border border-border/50 bg-muted/20 p-2">
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] text-muted-foreground">六维雷达图（按当前分数生成）</p>
                              <p className="text-[11px] text-muted-foreground tabular-nums">
                                总分 {score.total} · 评级 {score.grade}（{GRADE_META[score.grade].meaning}）
                              </p>
                            </div>
                            <ScoreRadar values={score.values} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 竞品对比（仅竞品库） */}
      {meta.key === 'competitors' && compareOpen && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">竞品对比</CardTitle>
            <CardDescription>勾 2–4 个竞品并排看，最多 4 列；同一维度一行，没填的格子显示「—」。</CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">还没有竞品，先录入两条才能对比。</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((it) => {
                    const picked = compareIds.includes(it.id);
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() =>
                          setCompareIds((prev) =>
                            prev.includes(it.id)
                              ? prev.filter((x) => x !== it.id)
                              : prev.length >= 4
                                ? prev
                                : [...prev, it.id],
                          )
                        }
                        className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                          picked
                            ? 'bg-primary/10 border-primary/40 text-primary'
                            : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground'
                        }`}
                      >
                        {assetItemTitle(meta, it.fields)}
                      </button>
                    );
                  })}
                </div>
                {compareSelected.length >= 2 ? (
                  <div className="overflow-x-auto">
                    <div
                      className="grid gap-x-3 gap-y-2 text-xs min-w-[520px]"
                      style={{ gridTemplateColumns: `96px repeat(${compareSelected.length}, minmax(0, 1fr))` }}
                    >
                      <div />
                      {compareSelected.map((it) => (
                        <div key={it.id} className="text-sm font-medium truncate">
                          {assetItemTitle(meta, it.fields)}
                        </div>
                      ))}
                      {COMPARE_ROWS.map((row) => (
                        <Fragment key={row.key}>
                          <div className="text-muted-foreground">{row.label}</div>
                          {compareSelected.map((it) => {
                            const v = (it.fields[row.key] || '').trim();
                            if (!v) {
                              return (
                                <div key={it.id} className="text-muted-foreground">
                                  —
                                </div>
                              );
                            }
                            if (row.key === 'verifiedAt') {
                              const fh = freshnessOf(meta, it.fields);
                              const days = fh && !fh.missing ? fh.days : null;
                              return (
                                <div key={it.id} className={fh?.stale ? 'text-amber-600' : ''}>
                                  {v}
                                  {days !== null ? `（${days} 天前，周期 ${fh?.cycle} 天）` : ''}
                                </div>
                              );
                            }
                            return (
                              <div key={it.id} className="whitespace-pre-wrap leading-relaxed">
                                {humanizeBody(v)}
                              </div>
                            );
                          })}
                        </Fragment>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">至少勾选 2 个竞品才会出现对比表。</p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* 录入字段说明 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            录入字段
          </CardTitle>
          <CardDescription>
            {meta.key === 'industry'
              ? '六维评分、自动评级、雷达图与正文导入已上线；这几项标的是每个条目里会填到的内容'
              : meta.key === 'playbook'
                ? '平台可多选、适用阶段分三档，筛选已上线；这几项标的是每个条目里会填到的内容'
                : meta.key === 'scripts'
                  ? '一条话术装下「给谁说 + 场景 + 中文原意 + 12 格变体」，按「人群」筛选已上线'
                  : meta.key === 'cases'
                    ? '客户类型、成交阶段、公开范围都是固定档位，筛选用它们就够；关联项目只存项目名'
                    : meta.key === 'competitors'
                      ? '价位段 / 威胁 / 渠道都是固定档位，能直接当筛选和对比维度；核实日期超周期会标「待更新」'
                      : meta.key === 'glossary'
                        ? '一条术语装下「中文 + 四语对照 + 禁用译法 + 用法说明」，缺哪一语会在列表里标出来'
                        : '当前基础录入只覆盖这些字段；各板块的专业功能会在这个基础上单独设计'}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {meta.fields.map((f, i) => (
              <div key={i} className="rounded-md border border-border/60 bg-muted/30 px-3 py-2">
                <p className="text-xs text-foreground/85 leading-relaxed">{f}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 能力清单 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">这个板块要做什么</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          <ul className="space-y-2">
            {meta.capabilities.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
                <Check className="size-3.5 text-primary shrink-0 mt-1" />
                <span className="text-foreground/90">{item}</span>
              </li>
            ))}
          </ul>
          {meta.note && (
            <div className="rounded-lg bg-muted/40 border border-border/40 px-3 py-2 flex items-start gap-2">
              <Info className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground leading-relaxed">{meta.note}</p>
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
