import { useState } from 'react';
import { Copy, Image as ImageIcon, Layout, ShieldCheck, Square, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { resolveFileUrl, uploadLocalFile } from '@/lib/fileStorage';

/**
 * 封面排版标注板（D13 标注部分）
 * 只做标注、不做合成：底图保存到本机文件库，页面只保留文件引用。
 * 所有数值是经验值，平台 UI 会随版本变化，界面上明确提示「以实机预览为准」。
 */

type RatioKey = '9:16' | '1:1' | '16:9';
type LayoutKey = 'top' | 'middle' | 'bottom';

const RATIOS: {
  key: RatioKey;
  label: string;
  canvasW: number;
  canvasH: number;
  use: string;
  safe: { left: number; right: number; top: number; bottom: number };
}[] = [
  {
    key: '9:16',
    label: '竖版 9:16',
    canvasW: 1080,
    canvasH: 1920,
    use: 'TikTok / Reels / 短视频封面',
    safe: { left: 0.07, right: 0.15, top: 0.09, bottom: 0.19 },
  },
  {
    key: '1:1',
    label: '方版 1:1',
    canvasW: 1080,
    canvasH: 1080,
    use: '信息流 / 商品卡 / 图文首图',
    safe: { left: 0.08, right: 0.08, top: 0.08, bottom: 0.1 },
  },
  {
    key: '16:9',
    label: '横版 16:9',
    canvasW: 1920,
    canvasH: 1080,
    use: 'YouTube 封面 / 网站头图',
    safe: { left: 0.06, right: 0.06, top: 0.1, bottom: 0.1 },
  },
];

const LAYOUTS: { key: LayoutKey; label: string; titleTop: number; subTop: number }[] = [
  { key: 'top', label: '标题在上', titleTop: 0.14, subTop: 0.27 },
  { key: 'middle', label: '标题居中', titleTop: 0.44, subTop: 0.56 },
  { key: 'bottom', label: '标题在下', titleTop: 0.68, subTop: 0.79 },
];

interface CoverLayoutBoardProps {
  projectId?: string;
  backgroundUrl?: string;
  onBackgroundChange?: (url: string) => void;
}

export default function CoverLayoutBoard({
  projectId,
  backgroundUrl,
  onBackgroundChange,
}: CoverLayoutBoardProps) {
  const [ratioKey, setRatioKey] = useState<RatioKey>('9:16');
  const [layoutKey, setLayoutKey] = useState<LayoutKey>('middle');
  const [title, setTitle] = useState('S6A 电动扫地车｜6 小时扫完 5000㎡');
  const [subtitle, setSubtitle] = useState('现货 · 48 小时出柜');
  const [showSafe, setShowSafe] = useState(true);
  const [showBlocked, setShowBlocked] = useState(true);
  const [uploading, setUploading] = useState(false);

  const uploadBackground = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const stored = await uploadLocalFile(file, { projectId, kind: 'cover-background' });
      onBackgroundChange?.(stored.url);
      toast.success('封面底图已保存到本机文件库');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '底图上传失败');
    } finally {
      setUploading(false);
    }
  };

  const ratio = RATIOS.find((r) => r.key === ratioKey) ?? RATIOS[0];
  const layout = LAYOUTS.find((l) => l.key === layoutKey) ?? LAYOUTS[1];
  const canvasH = Math.round((280 * ratio.canvasH) / ratio.canvasW);
  const isVertical = ratioKey === '9:16';

  const px = {
    safeLeft: Math.round(ratio.canvasW * ratio.safe.left),
    safeRight: Math.round(ratio.canvasW * ratio.safe.right),
    safeTop: Math.round(ratio.canvasH * ratio.safe.top),
    safeBottom: Math.round(ratio.canvasH * ratio.safe.bottom),
    titleFont: Math.round(ratio.canvasH * 0.055),
    subFont: Math.round(ratio.canvasH * 0.028),
  };

  const annotation = [
    `画布：${ratio.canvasW} × ${ratio.canvasH}（${ratio.label}，${ratio.use}）`,
    `安全区：左留 ${px.safeLeft}px、右留 ${px.safeRight}px、上 ${px.safeTop}px、下 ${px.safeBottom}px，重要内容别越线`,
    `标题：字号约 ${px.titleFont}px，最多两行；中文每行 ≤ 14 字、英文每行 ≤ 8 个词`,
    `副标题：字号约 ${px.subFont}px，一行说完，补价格 / 现货 / 认证这类决策信息`,
    `位置：${layout.label}——标题在画面高度 ${Math.round(layout.titleTop * 100)}% 处，副标题紧随下方`,
    isVertical
      ? '遮挡区：右侧按钮列（宽约 15%）与底部文案条（高约 18%）不要放字，放上去会被平台 UI 盖住'
      : '遮挡区：四角别放关键信息，平台会在角上加角标 / 时长',
    '以上为经验值，各平台 UI 随版本变化，发布前务必用实机预览确认一次',
  ].join('\n');

  const copyAnnotation = async () => {
    try {
      await navigator.clipboard.writeText(annotation);
      toast.success('标注说明已复制');
      return;
    } catch {
      // 浏览器拒绝剪贴板权限时退回老办法
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = annotation;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        toast.success('标注说明已复制');
        return;
      }
    } catch {
      // 两种都不行就让人手动选
    }
    toast.error('复制没成功：下面那段文字可以手动选中复制');
  };

  return (
    <div className="rounded-xl border bg-card p-4 mb-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Layout className="size-4 text-primary" />
            排版标注
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-md leading-relaxed">
            方案出来后在这里对位置：标题压多大、放哪、哪里会被平台按钮盖住。底图会保存到本机文件库。
          </p>
        </div>
        <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs gap-1" onClick={() => void copyAnnotation()}>
          <Copy className="size-3" />
          复制标注说明
        </Button>
      </div>

      <div className="mt-3 grid md:grid-cols-[1fr_300px] gap-4 items-start">
        {/* 画布 */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {RATIOS.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRatioKey(r.key)}
                className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                  ratioKey === r.key
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:border-input'
                }`}
              >
                {r.label}
              </button>
            ))}
            {LAYOUTS.map((l) => (
              <button
                key={l.key}
                type="button"
                onClick={() => setLayoutKey(l.key)}
                className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                  layoutKey === l.key
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:border-input'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div
            className="relative mx-auto rounded-lg overflow-hidden border border-border bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900"
            style={{ width: 280, height: canvasH }}
          >
            {resolveFileUrl(backgroundUrl) && (
              <img
                src={resolveFileUrl(backgroundUrl)}
                alt="封面底图"
                className="absolute inset-0 size-full object-cover"
              />
            )}
            {/* 示意底图纹理 */}
            {!backgroundUrl && (
              <div className="absolute inset-0 opacity-[0.12] bg-[repeating-linear-gradient(45deg,#fff_0_10px,transparent_10px_22px)]" />
            )}

            {/* 安全区 */}
            {showSafe && (
              <div
                className="absolute border border-dashed border-emerald-400/70 pointer-events-none"
                style={{
                  left: `${ratio.safe.left * 100}%`,
                  right: `${ratio.safe.right * 100}%`,
                  top: `${ratio.safe.top * 100}%`,
                  bottom: `${ratio.safe.bottom * 100}%`,
                }}
              >
                <span className="absolute -top-4 left-0 text-[9px] text-emerald-300/90">安全区</span>
              </div>
            )}

            {/* 平台遮挡区（竖版） */}
            {showBlocked && isVertical && (
              <>
                <div
                  className="absolute right-0 bg-rose-500/15 border-l border-rose-400/40"
                  style={{ width: '14%', bottom: '22%', height: '36%' }}
                >
                  <span className="text-[8px] text-rose-200/80 rotate-90 absolute inset-0 flex items-center justify-center">
                    按钮列
                  </span>
                </div>
                <div
                  className="absolute left-0 right-0 bottom-0 bg-rose-500/15 border-t border-rose-400/40 flex items-center justify-center"
                  style={{ height: '18%' }}
                >
                  <span className="text-[9px] text-rose-200/80">底部文案 / 进度条（别放字）</span>
                </div>
              </>
            )}

            {/* 标题与副标题 */}
            <div
              className="absolute"
              style={{
                left: `${ratio.safe.left * 100}%`,
                right: `${ratio.safe.right * 100}%`,
                top: `${layout.titleTop * 100}%`,
              }}
            >
              <p
                className="font-bold leading-tight text-white drop-shadow"
                style={{ fontSize: ratioKey === '16:9' ? 14 : 22 }}
              >
                {title || '主标题'}
              </p>
              {subtitle && (
                <p
                  className="mt-1 font-medium leading-tight text-amber-200 drop-shadow"
                  style={{ fontSize: ratioKey === '16:9' ? 9 : 13 }}
                >
                  {subtitle}
                </p>
              )}
            </div>

            {/* 右上角标示意 */}
            <div className="absolute right-[8%] top-[3%] rounded border border-white/25 bg-black/20 px-1.5 py-0.5 text-[8px] text-white/70">
              角标 / 品牌
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
              <input type="checkbox" checked={showSafe} className="size-3.5 accent-[var(--primary)]" onChange={(e) => setShowSafe(e.target.checked)} />
              <ShieldCheck className="size-3" />
              显示安全区
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
              <input type="checkbox" checked={showBlocked} className="size-3.5 accent-[var(--primary)]" onChange={(e) => setShowBlocked(e.target.checked)} />
              <Square className="size-3" />
              显示遮挡区
            </label>
          </div>
        </div>

        {/* 参数与标注 */}
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">主标题（试排版用，不影响生成）</Label>
            <Input value={title} className="h-8 text-xs" onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">副标题</Label>
            <Input value={subtitle} className="h-8 text-xs" onChange={(e) => setSubtitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">封面底图（可选）</Label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs hover:bg-muted/50">
              {backgroundUrl ? <ImageIcon className="size-3.5" /> : <Upload className="size-3.5" />}
              {uploading ? '保存中…' : backgroundUrl ? '更换底图' : '选择底图'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void uploadBackground(file);
                }}
              />
            </label>
            <p className="text-[10px] text-muted-foreground">原图保存到本机文件库，项目只记录文件引用。</p>
          </div>

          <div className="rounded-lg border border-border/60 bg-muted/25 p-2.5 text-[11px] leading-relaxed text-muted-foreground space-y-1">
            <p className="text-foreground/80 font-medium">
              画布 {ratio.canvasW} × {ratio.canvasH}
            </p>
            <p>
              安全区：左 {px.safeLeft}px · 右 {px.safeRight}px · 上 {px.safeTop}px · 下 {px.safeBottom}px
            </p>
            <p>标题约 {px.titleFont}px（最多两行）· 副标题约 {px.subFont}px（一行）</p>
            <p>
              {isVertical
                ? '右侧按钮列 + 底部文案条不放字'
                : '四角留空，平台会加角标 / 时长'}
            </p>
          </div>

          <p className="text-[10px] text-amber-700 leading-relaxed">
            以上是经验值，各平台 UI 随版本变化——发之前用实机预览确认一次，别只看这张示意图。
          </p>
        </div>
      </div>
    </div>
  );
}
