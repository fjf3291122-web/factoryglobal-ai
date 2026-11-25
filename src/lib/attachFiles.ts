// 会议纪要 / 需求变更记录的附件处理：Markdown / 文本直接提取正文，Word 解出段落，图片压缩后存档
import { extractFileContent } from './fileExtract';
import { uploadLocalFile } from './fileStorage';
import type { AuxFileKind, IAuxFile } from './types';

/** 允许的选择类型（Markdown / Word / 图片，另兼容纯文本） */
export const ATTACH_ACCEPT = '.md,.markdown,.txt,.doc,.docx,image/png,image/jpeg,image/webp,image/gif';

/** 单个附件大小上限 */
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;

/** 压缩后图片最大边长 */
const MAX_IMAGE_SIDE = 1400;
const JPEG_QUALITY = 0.72;

/** 扩展名 */
function extOf(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

/** 图片压缩成 dataURL：长边超过上限时等比缩小，统一转 JPEG */
async function compressImage(file: File): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image load failed'));
      el.src = bitmapUrl;
    });
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

function mapKind(name: string, extracted: { kind: string; text: string }): AuxFileKind {
  const ext = extOf(name);
  if (['md', 'markdown'].includes(ext)) return 'markdown';
  if (extracted.kind === 'word' || ['doc', 'docx'].includes(ext)) return 'word';
  if (extracted.kind === 'image') return 'image';
  if (extracted.kind === 'text') return 'text';
  return 'other';
}

export interface IAuxFileResult {
  file?: IAuxFile;
  error?: string;
}

/** 把用户选择的文件转成可入库的附件（图文都落成一条记录） */
export async function fileToAuxFile(
  file: File,
  options: { projectId?: string } = {},
): Promise<IAuxFileResult> {
  if (file.size > MAX_SOURCE_BYTES) {
    return { error: `${file.name} 超过 12MB，换个小一点的文件` };
  }
  try {
    const extracted = await extractFileContent(file);
    const kind = mapKind(file.name, extracted);
    let stored: Awaited<ReturnType<typeof uploadLocalFile>> | undefined;
    let storageError = '';
    if (kind !== 'other') {
      try {
        stored = await uploadLocalFile(file, {
          projectId: options.projectId,
          kind,
        });
      } catch (err) {
        storageError = `本机文件服务暂不可用，${file.name} 只保留本次页面内容，原文件未存档`;
        console.error('local file upload failed:', err);
      }
    }

    const storedFields = stored
      ? {
          fileId: stored.id,
          fileUrl: stored.url,
          mimeType: stored.mimeType,
        }
      : {};

    if (kind === 'image') {
      if (stored) return { file: { name: file.name, size: file.size, kind, ...storedFields } };
      const dataUrl = await compressImage(file);
      return { file: { name: file.name, size: file.size, kind, dataUrl }, error: storageError };
    }

    if (!extracted.text.trim()) {
      return {
        file: { name: file.name, size: file.size, kind, ...storedFields },
        error: [
          storageError,
          kind === 'word'
            ? 'Word 文件没提取到文字，可能是扫描件或 .doc 旧格式，先存名字占位'
            : '这个文件没提取到文字，已先存文件名占位',
        ]
          .filter(Boolean)
          .join('；'),
      };
    }

    return { file: { name: file.name, size: file.size, kind, text: extracted.text, ...storedFields }, error: storageError };
  } catch (err) {
    console.error('attach file failed:', err);
    return { error: `${file.name} 解析失败，换个格式再试` };
  }
}

/** 附件类型的中文标签 */
export const AUX_FILE_LABEL: Record<AuxFileKind, string> = {
  markdown: 'Markdown',
  word: 'Word',
  image: '图片',
  text: '文本',
  other: '其他',
};
