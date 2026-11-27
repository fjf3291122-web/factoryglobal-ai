import { useState } from 'react';
import { NavLink, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  CircleHelp,
  File,
  FileText,
  Images,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import SamplePeek from '@/components/SamplePeek';
import { SAMPLE_MATERIALS } from '@/lib/sample';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import OssMaterials from './OssMaterials';
import {
  MATERIAL_KINDS,
  MATERIAL_LICENSES,
  addMaterial,
  deleteMaterial,
  expiryDays,
  expiryState,
  filterMaterials,
  listMaterials,
  materialCounts,
  tagCounts,
  updateMaterial,
  type MaterialInput,
} from '@/lib/materials';
import { dateOfTs } from '@/lib/reviews';
import { resolveFileUrl, uploadLocalFile } from '@/lib/fileStorage';
import type { IMaterial, MaterialKind, MaterialLicense } from '@/lib/types';

const KIND_ICON: Record<MaterialKind, typeof Images> = {
  image: Images,
  video: Video,
  file: File,
  text: FileText,
};

const LICENSE_STYLE: Record<MaterialLicense, string> = {
  commercial: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  internal: 'border-amber-300 bg-amber-50 text-amber-700',
  unknown: 'border-border bg-muted/60 text-muted-foreground',
};

const EMPTY: MaterialInput = {
  title: '',
  kind: 'image',
  url: '',
  text: '',
  tags: [],
  license: 'unknown',
  licenseScope: '',
  expiresAt: '',
  source: '',
  note: '',
};

function splitTags(raw: string): string[] {
  return raw
    .split(/[,，、]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** 页内表单：新建与编辑共用（不用弹层，避开 T36 关闭残留） */
function MaterialForm({
  initial,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  initial: MaterialInput;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (input: MaterialInput) => void;
}) {
  const [d, setD] = useState<MaterialInput>({ ...EMPTY, ...initial });
  const [tagText, setTagText] = useState((initial.tags ?? []).join('、'));
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file || d.kind === 'text') return;
    setUploading(true);
    try {
      const stored = await uploadLocalFile(file, { projectId: 'materials', kind: d.kind });
      setD((prev) => ({
        ...prev,
        url: stored.url,
        source: prev.source.trim() || '本机文件',
        title: prev.title.trim() || file.name.replace(/\.[^.]+$/, ''),
      }));
      toast.success('原文件已保存到本机文件库');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '原文件上传失败');
    } finally {
      setUploading(false);
    }
  };

  const save = () => {
    if (!d.title.trim()) {
      toast.error('先给素材起个名，不然列表里认不出');
      return;
    }
    if (d.kind !== 'text' && !d.url.trim()) {
      toast.error('图片、视频或文件请先上传原文件或登记外部链接');
      return;
    }
    if (d.kind === 'text' && !d.text.trim()) {
      toast.error('文本素材把正文写进来');
      return;
    }
    onSubmit({
      ...d,
      title: d.title.trim(),
      url: d.url.trim(),
      text: d.text.trim(),
      tags: splitTags(tagText),
      licenseScope: d.licenseScope.trim(),
      source: d.source.trim(),
      note: d.note.trim(),
    });
  };

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px] text-muted-foreground">素材名 *</Label>
          <Input
            value={d.title}
            placeholder="例：S6A 车间实拍 15s"
            className="h-8 text-sm"
            onChange={(e) => setD({ ...d, title: e.target.value })}
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px] text-muted-foreground">类型 *</Label>
          <div className="flex items-center gap-1.5 flex-wrap">
            {MATERIAL_KINDS.map((k) => (
              <Button
                key={k.key}
                size="sm"
                variant={d.kind === k.key ? 'default' : 'outline'}
                className="h-7 px-2 text-xs"
                onClick={() => setD({ ...d, kind: k.key })}
              >
                {k.label}
              </Button>
            ))}
            <span className="text-[11px] text-muted-foreground">
              {MATERIAL_KINDS.find((k) => k.key === d.kind)?.hint}
            </span>
          </div>
        </div>

        {d.kind === 'text' ? (
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-[11px] text-muted-foreground">正文 *</Label>
            <Textarea
              value={d.text}
              rows={3}
              placeholder="文案 / 标题 / 口播稿，直接存正文；换行会保留"
              className="text-sm resize-y"
              onChange={(e) => setD({ ...d, text: e.target.value })}
            />
          </div>
        ) : (
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-[11px] text-muted-foreground">本机上传或外部链接 *</Label>
            <Input
              value={d.url}
              placeholder="上传后自动填入，也可以粘贴 https://..."
              className="h-8 text-xs"
              onChange={(e) => setD({ ...d, url: e.target.value })}
            />
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs hover:bg-muted/50">
                <Upload className="size-3.5" />
                {uploading
                  ? '保存中…'
                  : `选择${d.kind === 'image' ? '图片' : d.kind === 'video' ? '视频' : '文件'}`}
                <input
                  type="file"
                  accept={d.kind === 'image' ? 'image/*' : d.kind === 'video' ? 'video/*' : '*/*'}
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void upload(file);
                  }}
                />
              </label>
              <span className="text-[11px] text-muted-foreground">原文件保存到本机文件库</span>
            </div>
          </div>
        )}

        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px] text-muted-foreground">标签（用逗号或顿号分隔）</Label>
          <Input
            value={tagText}
            placeholder="S6A、车间实拍、TikTok 封面"
            className="h-8 text-xs"
            onChange={(e) => setTagText(e.target.value)}
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px] text-muted-foreground">授权状态 *</Label>
          <div className="flex items-center gap-1.5 flex-wrap">
            {MATERIAL_LICENSES.map((l) => (
              <Button
                key={l.key}
                size="sm"
                variant={d.license === l.key ? 'default' : 'outline'}
                className="h-7 px-2 text-xs"
                onClick={() => setD({ ...d, license: l.key })}
              >
                {l.label}
              </Button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">{MATERIAL_LICENSES.find((l) => l.key === d.license)?.hint}</p>
        </div>

        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">授权范围</Label>
          <Input
            value={d.licenseScope}
            placeholder="例：全球·永久 / 仅站内使用 / 客户授权至 2026-12"
            className="h-8 text-xs"
            onChange={(e) => setD({ ...d, licenseScope: e.target.value })}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">授权到期日（空 = 长期）</Label>
          <Input
            type="date"
            value={d.expiresAt}
            className="h-8 text-xs"
            onChange={(e) => setD({ ...d, expiresAt: e.target.value })}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">来源</Label>
          <Input
            value={d.source}
            placeholder="自拍 / 图库名 / 客户提供 / 平台下载"
            className="h-8 text-xs"
            onChange={(e) => setD({ ...d, source: e.target.value })}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">备注</Label>
          <Input
            value={d.note}
            placeholder="适合哪条内容、哪个平台、注意什么"
            className="h-8 text-xs"
            onChange={(e) => setD({ ...d, note: e.target.value })}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" className="h-7 px-2.5 text-xs gap-1" onClick={save} disabled={uploading}>
          <Check className="size-3" />
          {submitLabel}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs gap-1" onClick={onCancel}>
          <X className="size-3" />
          取消
        </Button>
      </div>
    </div>
  );
}

export default function MaterialsPage() {
  const [params, setParams] = useSearchParams();
  const source = params.get('source') === 'oss' ? 'oss' : 'local';
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm">
        <NavLink to="/" className="text-muted-foreground hover:text-foreground">工作台概况</NavLink>
        <span className="text-muted-foreground">/</span>
        <span>素材库</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
          <Images className="size-5" />
        </div>
        <h1 className="text-2xl font-bold">素材库</h1>
      </div>
      <Tabs value={source} onValueChange={value => setParams(current => {
        const next = new URLSearchParams(current);
        if (value === 'oss') next.set('source', value);
        else next.delete('source');
        return next;
      })} className="gap-4">
        <TabsList aria-label="素材来源">
          <TabsTrigger value="local">本机素材</TabsTrigger>
          <TabsTrigger value="oss">OSS 文件</TabsTrigger>
        </TabsList>
        <TabsContent value="local" forceMount hidden={source !== 'local'}><LocalMaterials /></TabsContent>
        <TabsContent value="oss"><OssMaterials /></TabsContent>
      </Tabs>
    </div>
  );
}

function LocalMaterials() {
  const [materials, setMaterials] = useState<IMaterial[]>(() => listMaterials());
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<MaterialKind | 'all'>('all');
  const [license, setLicense] = useState<MaterialLicense | 'all'>('all');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [tagFilter, setTagFilter] = useState('');

  const total = materialCounts(materials);
  const visible = filterMaterials(materials, { q, kind, license, expiringOnly }).filter(
    (m) => !tagFilter || m.tags.includes(tagFilter),
  );
  const tags = tagCounts(materials);
  const hasFilter = !!(q || kind !== 'all' || license !== 'all' || expiringOnly || tagFilter);

  const clearFilter = () => {
    setQ('');
    setKind('all');
    setLicense('all');
    setExpiringOnly(false);
    setTagFilter('');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-lg font-semibold">已登记素材</h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-2xl leading-relaxed">
              图片、视频、文案都登记在这：打了什么标签、能不能商用、授权到哪天、从哪来的。对外发之前先在这查一眼。
            </p>
            <p className="text-xs text-muted-foreground mt-1 tabular-nums">
              {total.total} 条 · 可商用 <span className="text-emerald-700">{total.commercial}</span> · 仅内部{' '}
              <span className="text-amber-700">{total.internal}</span> · 未确认{' '}
              <span className="text-muted-foreground">{total.unknown}</span>
              {total.expiring > 0 && <span className="text-amber-700"> · 30 天内到期 {total.expiring}</span>}
              {total.expired > 0 && <span className="text-rose-600"> · 已过期 {total.expired}</span>}
            </p>
          </div>
        <Button
          size="sm"
          className="gap-1.5 shrink-0"
          onClick={() => {
            setCreating(true);
            setEditingId(null);
          }}
        >
          <Plus className="size-4" />
          记一条素材
        </Button>
      </div>

      <div className="rounded-lg border border-amber-200/60 bg-amber-50/60 px-4 py-3 flex items-start gap-2.5">
        <Upload className="size-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-800 leading-relaxed">
          <p className="font-medium mb-0.5">图片、视频和文件原件保存位置</p>
          原文件会保存到 D:\工厂出海储存，项目数据只保存文件引用。外部链接仍然可以直接登记，文本类素材正文直接存在这里。
        </div>
      </div>

      {creating && (
        <MaterialForm
          initial={EMPTY}
          submitLabel="存这条"
          onCancel={() => setCreating(false)}
          onSubmit={(input) => {
            setMaterials(addMaterial(input));
            setCreating(false);
            toast.success('素材已登记');
          }}
        />
      )}

      {/* 示例：站点自带、只读 */}
      <SamplePeek
        title="素材库该长什么样：3 条示例"
        items={SAMPLE_MATERIALS.map((m) => ({
          title: m.title,
          meta: [
            MATERIAL_KINDS.find((k) => k.key === m.kind)?.label ?? m.kind,
            MATERIAL_LICENSES.find((l) => l.key === m.license)?.label ?? m.license,
            m.source,
            m.expiresAt ? `到期 ${m.expiresAt}` : '长期有效',
          ].join(' · '),
          body: m.text || m.note,
        }))}
      />

      {/* 筛选 */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={q}
              placeholder="搜标题、标签、正文、来源、备注"
              className="h-8 w-64 pl-8 text-xs"
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select
            value={kind}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            onChange={(e) => setKind(e.target.value as MaterialKind | 'all')}
          >
            <option value="all">全部类型</option>
            {MATERIAL_KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
          <select
            value={license}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            onChange={(e) => setLicense(e.target.value as MaterialLicense | 'all')}
          >
            <option value="all">全部授权</option>
            {MATERIAL_LICENSES.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={expiringOnly}
              className="size-3.5 accent-primary"
              onChange={(e) => setExpiringOnly(e.target.checked)}
            />
            只看到期 / 快到期
          </label>
          {hasFilter && (
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={clearFilter}>
              清除
            </Button>
          )}
          <span className="text-xs text-muted-foreground tabular-nums ml-auto">
            命中 {visible.length} / {materials.length} 条
          </span>
        </div>

        {tags.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-muted-foreground">标签：</span>
            {tags.slice(0, 14).map((t) => (
              <button
                key={t.tag}
                type="button"
                className={`rounded-full border px-2 py-0.5 text-[10px] transition-colors ${
                  tagFilter === t.tag
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/60 text-muted-foreground hover:border-border'
                }`}
                onClick={() => setTagFilter(tagFilter === t.tag ? '' : t.tag)}
              >
                {t.tag} {t.count}
              </button>
            ))}
          </div>
        )}
      </div>

      {materials.length === 0 && !creating ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-muted/20 py-14 text-center space-y-2">
          <Images className="size-6 text-muted-foreground mx-auto" />
          <p className="text-sm font-medium">素材库还是空的</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
            先把正在用的素材登记进来：拍摄的图片视频、客户给的资料、能商用的图库素材。登记一条，标签和授权就跟着走，
            不会出现「这条能不能发」的争论。
          </p>
          <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs gap-1 mt-1" onClick={() => setCreating(true)}>
            <Plus className="size-3" />
            记第一条素材
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-muted/20 py-10 text-center space-y-1">
          <Search className="size-5 text-muted-foreground mx-auto" />
          <p className="text-sm font-medium">没有匹配的素材</p>
          <p className="text-xs text-muted-foreground">换个关键词，或者把筛选清掉。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {visible.map((m) => {
            if (editingId === m.id) {
              return (
                <div key={m.id} className="md:col-span-2 xl:col-span-3">
                  <MaterialForm
                    initial={{
                      title: m.title,
                      kind: m.kind,
                      url: m.url,
                      text: m.text,
                      tags: m.tags,
                      license: m.license,
                      licenseScope: m.licenseScope,
                      expiresAt: m.expiresAt,
                      source: m.source,
                      note: m.note,
                    }}
                    submitLabel="保存"
                    onCancel={() => setEditingId(null)}
                    onSubmit={(input) => {
                      setMaterials(updateMaterial(m.id, input));
                      setEditingId(null);
                      toast.success('已保存');
                    }}
                  />
                </div>
              );
            }
            const Icon = KIND_ICON[m.kind];
            const ex = expiryState(m.expiresAt);
            return (
              <div key={m.id} className="rounded-lg border border-border/60 bg-card overflow-hidden flex flex-col">
                <div className="h-28 bg-muted/50 relative overflow-hidden">
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-muted-foreground">
                    <Icon className="size-5" />
                    <span className="text-[10px]">
                      {m.kind === 'image'
                        ? '图片 · 本机或外链'
                        : m.kind === 'video'
                          ? '视频 · 本机或外链'
                          : m.kind === 'file'
                            ? '文件 · 本机存档'
                            : '文本素材'}
                    </span>
                  </div>
                  {m.kind === 'image' && m.url ? (
                    <img
                      src={resolveFileUrl(m.url)}
                      alt={m.title}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : null}
                  {m.kind === 'video' && m.url && (
                    <a
                      href={resolveFileUrl(m.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-background/90 border px-1.5 py-0.5 text-[10px] hover:text-primary"
                    >
                      <Link2 className="size-3" />
                      打开
                    </a>
                  )}
                  {m.kind === 'file' && m.url && (
                    <a
                      href={resolveFileUrl(m.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-background/90 border px-1.5 py-0.5 text-[10px] hover:text-primary"
                    >
                      <Link2 className="size-3" />
                      打开文件
                    </a>
                  )}
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                    <Badge variant="outline" className="text-[10px] font-normal bg-background/90">
                      {MATERIAL_KINDS.find((k) => k.key === m.kind)?.label}
                    </Badge>
                    <Badge variant="outline" className={`text-[10px] font-normal bg-background/90 ${LICENSE_STYLE[m.license]}`}>
                      {MATERIAL_LICENSES.find((l) => l.key === m.license)?.label}
                    </Badge>
                  </div>
                </div>

                <div className="p-2.5 space-y-1.5 flex-1 flex flex-col">
                  <div className="flex items-start gap-1.5">
                    <p className="text-sm font-medium leading-snug break-words min-w-0">{m.title}</p>
                    <div className="ml-auto flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        title="编辑"
                        className="text-muted-foreground hover:text-foreground transition-colors px-1"
                        onClick={() => {
                          setEditingId(m.id);
                          setCreating(false);
                        }}
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        title="删除"
                        className="text-muted-foreground hover:text-destructive transition-colors px-1"
                        onClick={() => {
                          if (!window.confirm(`删掉素材「${m.title}」？`)) return;
                          setMaterials(deleteMaterial(m.id));
                          toast.success('已删除');
                        }}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>

                  {m.kind === 'text' && m.text && (
                    <p className="text-[11px] text-muted-foreground leading-relaxed whitespace-pre-wrap break-words line-clamp-3">
                      {m.text}
                    </p>
                  )}

                  {m.tags.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {m.tags.map((t) => (
                        <span key={t} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="text-[10px] text-muted-foreground space-y-0.5 mt-auto pt-1">
                    {m.licenseScope && <p>授权范围：{m.licenseScope}</p>}
                    {ex === 'expired' && (
                      <p className="text-rose-600 inline-flex items-center gap-1">
                        <AlertTriangle className="size-3" />
                        授权已过期 {m.expiresAt}（{Math.abs(expiryDays(m.expiresAt))} 天前）
                      </p>
                    )}
                    {ex === 'soon' && (
                      <p className="text-amber-700 inline-flex items-center gap-1">
                        <AlertTriangle className="size-3" />
                        授权 {expiryDays(m.expiresAt)} 天后到期（{m.expiresAt}）
                      </p>
                    )}
                    {ex === 'ok' && (
                      <p className="inline-flex items-center gap-1">
                        <BadgeCheck className="size-3" />
                        授权到 {m.expiresAt}
                      </p>
                    )}
                    <p className="tabular-nums">
                      {m.source ? `来源：${m.source} · ` : ''}
                      {dateOfTs(m.updatedAt)} 更新
                    </p>
                    {m.note && <p className="break-words">备注：{m.note}</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-lg bg-muted/40 border border-border/40 px-4 py-3 flex items-start gap-2.5">
        <CircleHelp className="size-4 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground/80 mb-1">素材和原文件的关系</p>
          素材库同时保存图片、视频、普通文件的文件引用，以及标签、授权、到期和来源。原文件放在本机文件库，素材记录只保存文件地址和业务信息。
          文件引用和业务信息分开保存，原文件由本机文件库负责管理。
          另外：素材是跨项目公用的，不跟某个项目绑，删除不可恢复。
        </div>
      </div>

      <div className="bg-card rounded-xl border p-6">
        <h2 className="text-base font-semibold mb-3">这个板块要做什么</h2>
        <ul className="space-y-2">
          {[
            '素材登记：图片、视频和普通文件可以直接上传到本机文件库，也可以登记外部链接；文本类直接存正文',
            '标签：产品、场景、用途，点标签可当筛选条件；标签按出现次数聚合在筛选行',
            '授权三态：可商用 / 仅内部参考 / 未确认——对外发之前先看这里',
            '授权范围 + 到期日：30 天内到期标黄、已过期标红，名字里不会出现「这条到底还能不能用」',
            '检索：关键词同时搜标题、标签、正文、来源、备注、链接，可叠加类型 / 授权 / 到期筛选',
            '还没做：去水印 / 裁剪、素材引用到各板块',
          ].map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
              <Check className="size-3.5 text-primary shrink-0 mt-1" />
              <span className="text-foreground/90">{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
