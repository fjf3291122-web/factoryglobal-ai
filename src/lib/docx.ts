// Word(.docx) 导出：把 Markdown 文本转换为格式化的 .docx 文件下载
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
} from 'docx';

/** 把行内 **加粗** / `代码` 解析为 TextRun 数组（支持常见场景） */
function parseInline(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      runs.push(new TextRun({ text: text.slice(last, match.index) }));
    }
    const token = match[0];
    if (token.startsWith('**')) {
      runs.push(new TextRun({ text: token.slice(2, -2), bold: true }));
    } else if (token.startsWith('`')) {
      runs.push(new TextRun({ text: token.slice(1, -1), font: 'Consolas' }));
    }
    last = match.index + token.length;
  }
  if (last < text.length) {
    runs.push(new TextRun({ text: text.slice(last) }));
  }
  if (runs.length === 0) runs.push(new TextRun({ text }));
  return runs;
}

/** 解析 markdown 表格：输入以 | 开头的连续行，返回 Table 或 null */
function parseTable(rows: string[]): Table | null {
  const parsed = rows
    .map((row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
    .filter((cells) => cells.some(Boolean));
  if (parsed.length < 2) return null;
  // 第二行是分隔线（---）时去掉
  const header = parsed[0];
  let body = parsed.slice(1);
  if (body[0] && body[0].every((c) => /^:?-{2,}:?$/.test(c))) {
    body = body.slice(1);
  }
  const makeRow = (cells: string[], isHeader: boolean) =>
    new TableRow({
      tableHeader: isHeader,
      children: cells.map(
        (c) =>
          new TableCell({
            children: [
              new Paragraph({
                children: isHeader ? [new TextRun({ text: c, bold: true })] : parseInline(c),
              }),
            ],
          }),
      ),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [makeRow(header, true), ...body.map((r) => makeRow(r, false))],
  });
}

/** 把 Markdown 文本转成 docx 文档结构 */
function markdownToDocxChildren(content: string): (Paragraph | Table)[] {
  const children: (Paragraph | Table)[] = [];
  const lines = content.split(/\r?\n/);
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i++;
      continue;
    }

    // 表格
    if (line.startsWith('|')) {
      const tableRows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableRows.push(lines[i]);
        i++;
      }
      const table = parseTable(tableRows);
      if (table) children.push(table);
      continue;
    }

    // 标题
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const headingMap = {
        1: HeadingLevel.HEADING_1,
        2: HeadingLevel.HEADING_2,
        3: HeadingLevel.HEADING_3,
        4: HeadingLevel.HEADING_4,
      } as const;
      children.push(
        new Paragraph({
          heading: headingMap[level as 1 | 2 | 3 | 4],
          spacing: { before: 200, after: 100 },
          children: parseInline(text),
        }),
      );
      i++;
      continue;
    }

    // 无序列表
    const bullet = line.match(/^[-*+]\s+(.*)$/);
    if (bullet) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          children: parseInline(bullet[1]),
        }),
      );
      i++;
      continue;
    }

    // 有序列表
    const numbered = line.match(/^\d+[.、)]\s+(.*)$/);
    if (numbered) {
      children.push(
        new Paragraph({
          numbering: { reference: 'numbered-list', level: 0 },
          children: parseInline(numbered[1]),
        }),
      );
      i++;
      continue;
    }

    // 引用
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      children.push(
        new Paragraph({
          indent: { left: 400 },
          border: {
            left: { style: BorderStyle.SINGLE, size: 6, color: '999999' },
          },
          children: parseInline(quote[1]),
          spacing: { after: 100 },
        }),
      );
      i++;
      continue;
    }

    // 分隔线
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      children.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC' } },
          spacing: { after: 100 },
        }),
      );
      i++;
      continue;
    }

    // 普通段落
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: parseInline(line),
      }),
    );
    i++;
  }

  return children;
}

/** 导出 .docx 文件下载 */
export function exportAsDocx(content: string, filename: string): void {
  const doc = new Document({
    numbering: {
      config: [
        {
          reference: 'numbered-list',
          levels: [
            { level: 0, format: 'decimal', text: '%1.', alignment: 'left' },
          ],
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: { size: 21, font: 'Microsoft YaHei' }, // 10.5pt 中文字体
        },
      },
    },
    sections: [
      {
        properties: {},
        children: markdownToDocxChildren(content),
      },
    ],
  });

  Packer.toBlob(doc).then((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}
