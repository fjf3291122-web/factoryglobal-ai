import type { IManualDoc, ManualPdfLayout } from './types';

export function manualBodyText(text: string) {
  return text.replace(/^--- 第 \d+ 页 ---[ \t]*\r?$/gm, '').trim();
}

export function manualPages(text: string) {
  const marks = [...text.matchAll(/^--- 第 (\d+) 页 ---[ \t]*\r?$/gm)];
  if (!marks.length) return [{ number: 1, text }];
  return marks.map((m, i) => ({ number: Number(m[1]), text: text.slice(m.index! + m[0].length, marks[i + 1]?.index).trim() }));
}

export function replaceScanPage(doc: IManualDoc, expected: IManualDoc, page: number, text: string,
  status: 'reviewed' | 'recognized', source?: { text: string; issues: ManualPdfLayout['reviewRows'] }): IManualDoc {
  const pages = manualPages(doc.text);
  const entry = pages.find(p => p.number === page);
  const old = manualPages(expected.text).find(p => p.number === page);
  const meta = (d: IManualDoc) => [d.pdfLayout?.ocrPages?.find(p => p.page === page), d.pdfLayout?.reviewRows.filter(r => r.page === page)];
  if (!entry || !old || old.text !== entry.text || JSON.stringify(meta(doc)) !== JSON.stringify(meta(expected))) {
    throw new Error('此页已在其他窗口更新，请重新打开并核对。');
  }
  if (!text.trim() || /^--- 第 \d+ 页 ---\s*$/m.test(text)) throw new Error('请输入本页可核对的正文，页码由系统保留。');
  if (doc.text.includes('…（内容过长，已截断') && entry.text.includes('…（内容过长，已截断')) throw new Error('这一页的原文已截断，请按页拆分原件后再校对。');
  const before = (source?.text ?? entry.text).split(/\r?\n/);
  const after = text.trim().split(/\r?\n/);
  const issues = (source?.issues ?? doc.pdfLayout?.reviewRows ?? []).flatMap(issue => {
    if (issue.page !== page || (status === 'reviewed' && issue.lowConfidence)) return [];
    const raw = before[issue.row - 1]?.trim();
    if (!raw) return [];
    const matches = after.flatMap((line, i) => line.trim() === raw ? [{ ...issue, row: i + 1 }] : []);
    if (matches.length) return matches;
    // A corrected ambiguous row needs explicit columns to be usable as structured evidence.
    const line = after[issue.row - 1];
    if (line && !line.includes('|')) return [issue];
    return [];
  });
  entry.text = text.trim();
  const updatedText = pages.map(p => '--- 第 ' + p.number + ' 页 ---\n' + p.text).join('\n\n');
  if (updatedText.length > Math.max(20000, doc.text.length)) throw new Error('正文超过 2 万字，请缩短本页或按页拆分原件。');
  return { ...doc, text: updatedText, pdfLayout: {
    reviewRows: [...(doc.pdfLayout?.reviewRows ?? []).filter(r => r.page !== page), ...issues.filter(r => r.page === page)],
    ocrPages: [...(doc.pdfLayout?.ocrPages ?? []).filter(p => p.page !== page), { page, status }].sort((a,b) => a.page-b.page),
  } };
}
