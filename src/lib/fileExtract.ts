// 目录册 / 会议记录等文件解析：PDF / Excel / Word / 文本自动提取文字，图片与其他格式仅存档
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** 单个文件提取结果 */
export interface ExtractedFile {
  name: string;
  size: number;
  type: string;
  /** 提取出的文本（图片等无法提取时为 ''） */
  text: string;
  /** 类型分类：pdf / excel / word / text / image / unsupported */
  kind: 'pdf' | 'excel' | 'word' | 'text' | 'image' | 'unsupported';
}

/** 提取文本的最大字符数（防止 localStorage 撑爆） */
const MAX_TEXT_CHARS = 20000;

function extOf(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

/** 截断文本并保留提示 */
function clamp(text: string): string {
  if (text.length <= MAX_TEXT_CHARS) return text;
  return `${text.slice(0, MAX_TEXT_CHARS)}\n\n…（内容过长，已截断前 ${MAX_TEXT_CHARS} 字）`;
}

/** PDF 文本提取 */
async function extractPdf(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let lastY: number | null = null;
    let line = '';
    for (const item of content.items) {
      if ('str' in item) {
        const y = (item as { transform: number[] }).transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 2) {
          lines.push(line);
          line = '';
        }
        line += item.str;
        lastY = y;
      }
    }
    if (line) lines.push(line);
    out += `--- 第 ${i} 页 ---\n${lines.join('\n')}\n\n`;
  }
  return out.trim();
}

/** Excel / CSV 文本提取：每个 sheet 转成行文本 */
function extractExcel(buf: ArrayBuffer): string {
  const wb = XLSX.read(buf, { type: 'array' });
  const parts: string[] = [];
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
      header: 1,
      defval: '',
      raw: false,
    });
    const lines = rows
      .filter((row) => row.some((c) => String(c).trim() !== ''))
      .map((row) => row.map((c) => String(c).trim()).join(' | '));
    if (lines.length > 0) {
      parts.push(`【Sheet: ${sheetName}】\n${lines.join('\n')}`);
    }
  }
  return parts.join('\n\n');
}

/** Word (.docx) 文本提取：解压 document.xml，按段落提取 w:t 文本 */
async function extractDocx(buf: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const xmlFile = zip.file('word/document.xml');
  if (!xmlFile) throw new Error('not a docx');
  const xml = await xmlFile.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'));
  const out: string[] = [];
  for (const p of paragraphs) {
    const runs = Array.from(p.getElementsByTagName('w:t'));
    const line = runs.map((t) => t.textContent ?? '').join('');
    if (line.trim()) out.push(line);
  }
  return out.join('\n');
}

/** 统一入口：按文件类型分派解析 */
export async function extractFileContent(file: File): Promise<ExtractedFile> {
  const ext = extOf(file.name);
  const base = { name: file.name, size: file.size, type: file.type };

  // PDF
  if (ext === 'pdf' || file.type === 'application/pdf') {
    try {
      const text = clamp(await extractPdf(file));
      return { ...base, text, kind: 'pdf' };
    } catch (err) {
      console.error('PDF extract failed:', err);
      return { ...base, text: '', kind: 'unsupported' };
    }
  }

  // Excel / CSV
  if (['xlsx', 'xls', 'csv'].includes(ext)) {
    try {
      const text = clamp(extractExcel(await file.arrayBuffer()));
      return { ...base, text, kind: 'excel' };
    } catch (err) {
      console.error('Excel extract failed:', err);
      return { ...base, text: '', kind: 'unsupported' };
    }
  }

  // Word 文档
  if (['docx'].includes(ext) || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    try {
      const text = clamp(await extractDocx(await file.arrayBuffer()));
      return { ...base, text, kind: 'word' };
    } catch (err) {
      console.error('Docx extract failed:', err);
      return { ...base, text: '', kind: 'unsupported' };
    }
  }

  // 纯文本
  if (['txt', 'md', 'markdown', 'json'].includes(ext) || file.type.startsWith('text/')) {
    try {
      const text = clamp(await file.text());
      return { ...base, text, kind: 'text' };
    } catch {
      return { ...base, text: '', kind: 'unsupported' };
    }
  }

  // 图片：仅存档，无法自动读取
  if (file.type.startsWith('image/')) {
    return { ...base, text: '', kind: 'image' };
  }

  return { ...base, text: '', kind: 'unsupported' };
}

/** 把多个文件的提取文本汇总为目录册文本 */
export function mergeCatalogText(files: { name: string; text: string }[]): string {
  return files
    .filter((f) => f.text.trim())
    .map((f) => `===== ${f.name} =====\n${f.text}`)
    .join('\n\n');
}
