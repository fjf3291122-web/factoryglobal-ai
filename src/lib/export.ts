// EXPORTS: copyToClipboard, exportAsMarkdown, exportAsText, exportAsSrt, downloadTextFile
import { logger } from '@lark-apaas/client-toolkit-lite';

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    // Fallback
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      document.body.removeChild(textarea);
      return true;
    } catch (e) {
      document.body.removeChild(textarea);
      logger.error('Copy failed:', String(e));
      return false;
    }
  }
}

export function exportAsMarkdown(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAsText(content: string, filename: string): void {
  downloadTextFile(content, `${filename}.txt`);
}

function formatSrtTime(totalSeconds: number): string {
  const ms = Math.round((totalSeconds % 1) * 1000);
  const total = Math.floor(totalSeconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

/**
 * 把整段译文切成字幕条导出为 .srt。
 * 切分规则：按换行 + 中英文句末标点断句；每条默认 3 秒，可按语速调整。
 */
export function exportAsSrt(text: string, filename: string, cueSeconds = 3): void {
  const segments = text
    .split(/\r?\n/)
    .flatMap((line) => line.split(/(?<=[。！？!?；;])\s*/))
    .map((s) => s.trim())
    .filter(Boolean);

  let cursor = 0;
  const cues = segments.map((segment, idx) => {
    const start = cursor;
    cursor += cueSeconds;
    return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(cursor)}\n${segment}\n`;
  });

  downloadTextFile(cues.join('\n'), `${filename}.srt`, 'application/x-subrip;charset=utf-8');
}
