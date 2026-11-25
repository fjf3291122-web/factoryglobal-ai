// EXPORTS: IShotItem, SHOT_LIST_INSTRUCTION, parseShotList, buildShotListMarkdown, mergeShotItems
import type { IShotItem } from './types';

export const SHOT_LIST_INSTRUCTION = (kind: 'universal' | 'on_camera') => `
# 附加产出：待拍清单（必须输出，供拍摄后勾选归档）
在正文最后追加一个 \`\`\`json 代码块，内容是**纯数组**，不要把数组包在对象里，不要在代码块外写任何解释。
每个元素字段：
{"id":"A1-1","title":"车间全景","priority":"P0","status":"todo","note":"需清场、避开其他品牌铭牌"}
字段规则：
- id：镜头编号${kind === 'on_camera' ? '（段位号，如 S1）' : '（意图字母 + 序号，如 D1-5）'}
- title：一句话画面内容，不超过 24 字
- priority：P0 / P1 / P2${kind === 'on_camera' ? '（真人版没有优先级时，按"是否卡住成片"判断：缺它拍不成=P0，可替代=P1，锦上添花=P2）' : ''}
- status：${kind === 'on_camera' ? 'todo（待拍）/ done（已用现有素材）/ pending（需授权或需确认）' : 'todo（待拍）/ pending（需授权或需确认）'}
- note：拍摄要点或前置条件，不超过 40 字，可为空字符串
`;

/** 从生成内容里抽出 json 清单，并把该代码块从正文中移除 */
export function parseShotList(raw: string): { content: string; items: IShotItem[] } {
  const items: IShotItem[] = [];
  let content = raw;

  const fenceRe = /```json\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  const blocks: string[] = [];

  while ((match = fenceRe.exec(raw)) !== null) {
    const body = match[1].trim();
    try {
      const parsed = JSON.parse(body);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (!entry || typeof entry !== 'object') continue;
          const id = String((entry as Record<string, unknown>).id ?? '').trim();
          const title = String((entry as Record<string, unknown>).title ?? '').trim();
          if (!id && !title) continue;
          const statusRaw = String((entry as Record<string, unknown>).status ?? 'todo').toLowerCase();
          const status: IShotItem['status'] =
            statusRaw === 'done' ? 'done' : statusRaw === 'pending' ? 'pending' : 'todo';
          items.push({
            id: id || `#${items.length + 1}`,
            title: title || '（未命名镜头）',
            priority: String((entry as Record<string, unknown>).priority ?? '').trim().toUpperCase(),
            status,
            note: String((entry as Record<string, unknown>).note ?? '').trim(),
            done: status === 'done',
          });
        }
        blocks.push(match[0]);
      }
    } catch {
      /* 不是合法 JSON 的代码块保持原样 */
    }
  }

  for (const block of blocks) {
    content = content.replace(block, '');
  }
  content = content.replace(/\n{3,}/g, '\n\n').trim();

  return { content, items };
}

/** 两份脚本合并时，给编号加前缀避免撞号 */
export function prefixShotIds(items: IShotItem[], prefix: string): IShotItem[] {
  return items.map((item) => ({ ...item, id: `${prefix}${item.id}` }));
}

export function mergeShotItems(a: IShotItem[], b: IShotItem[]): IShotItem[] {
  const seen = new Set<string>();
  const merged: IShotItem[] = [];
  for (const item of [...a, ...b]) {
    const key = `${item.id}|${item.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

/** 导出成可打印的 Markdown 清单（带去现场勾） */
export function buildShotListMarkdown(items: IShotItem[], projectName: string): string {
  const done = items.filter((i) => i.done).length;
  const lines: string[] = [
    `# 待拍清单 · ${projectName}`,
    '',
    `> 共 ${items.length} 条，已拍 ${done} 条，待拍 ${items.length - done} 条`,
    `> 导出时间：${new Date().toLocaleString('zh-CN')}`,
    '',
  ];

  const groups: { key: string; label: string }[] = [
    { key: 'P0', label: 'P0 必拍' },
    { key: 'P1', label: 'P1 增补' },
    { key: 'P2', label: 'P2 备选' },
    { key: '', label: '未标优先级' },
  ];

  for (const group of groups) {
    const list = items.filter((i) => (group.key === '' ? !['P0', 'P1', 'P2'].includes(i.priority) : i.priority === group.key));
    if (list.length === 0) continue;
    lines.push(`## ${group.label}（${list.length} 条）`, '');
    for (const item of list) {
      const box = item.done ? '[x]' : '[ ]';
      const pending = item.status === 'pending' ? ' ⚠需确认' : '';
      lines.push(`- ${box} **${item.id}** ${item.title}${pending}`);
      if (item.note) lines.push(`  - ${item.note}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
