// EXPORTS: getModuleSummary, buildModuleMarkdown, buildProjectMarkdown, exportProjectAsMarkdown, MODULE_ORDER, MODULE_TITLES, annotateFactsInReport, factChecksMarkdown
import { exportAsMarkdown } from './export';
import { listResearchMeetings } from './meetings';
import { categoryLabelOf } from './categories';
import type { FactStatus, IProject, IProjectModules, ModuleKey } from './types';

export const MODULE_ORDER: ModuleKey[] = [
  'marketResearch',
  'brandPositioning',
  'accountSetup',
  'shootingScript',
  'editingScript',
  'videoCover',
  'translation',
  'reviewFeedback',
];

export const MODULE_TITLES: Record<ModuleKey, string> = {
  marketResearch: '01 市场调研报告',
  brandPositioning: '02 品牌定位与策略 · 品牌定位',
  shootingScript: '04 内容生产及发布 · 拍摄脚本',
  accountSetup: '03 账号搭建与维护',
  editingScript: '04 内容生产及发布 · 剪辑脚本',
  videoCover: '04 内容生产及发布 · 封面与图文',
  translation: '04 内容生产及发布 · 多语言翻译',
  reviewFeedback: '05 复盘与反馈',
};

/** 把 Markdown 压成一行纯文本，用于卡片摘要 */
export function stripMarkdown(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`>~]/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 板块最近产出的纯文本摘要，没有内容时返回空串 */
export function getModuleSummary(project: IProject, key: ModuleKey, maxLen = 90): string {
  let raw = '';
  if (key === 'marketResearch') {
    const m = project.modules.marketResearch;
    raw =
      m.report ||
      m.firstMeeting ||
      listResearchMeetings(project)[0]?.values.minutes ||
      m.reviewRevision ||
      m.plan90days;
  } else if (key === 'translation') {
    raw = project.modules.translation.translations.map((t) => t.content).join(' ');
  } else {
    raw = project.modules[key].content;
  }
  const text = stripMarkdown(raw || '');
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
}

function section(title: string, body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  return `## ${title}\n\n${trimmed}\n`;
}

/** 01「调研沟通记录」导出：只导关联到本次调研的会，含待改点勾选状态 */
function meetingsMarkdown(project: IProject): string {
  const records = listResearchMeetings(project);
  if (records.length === 0) return '';
  return records
    .map((r) => {
      const lines = [
        `### ${r.values.title?.trim() || '未命名会议'}${r.values.date ? `（${r.values.date}）` : ''}`,
      ];
      if (r.values.attendees?.trim()) lines.push(`- 参会人：${r.values.attendees.trim()}`);
      if (r.values.ownerVoice?.trim()) lines.push(`- 老板原话与关键诉求：${r.values.ownerVoice.trim()}`);
      if (r.values.minutes?.trim()) lines.push('', r.values.minutes.trim());
      const actions = r.actions ?? [];
      if (actions.length > 0) {
        const done = actions.filter((a) => a.done).length;
        lines.push('', `**要改报告的几处（已完成 ${done}/${actions.length}）**`, '');
        actions.forEach((a) => lines.push(`- [${a.done ? 'x' : ' '}] ${a.text}`));
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

function metaLine(label: string, value: string | undefined): string {
  return value && value.trim() ? `- ${label}：${value.trim()}` : '';
}

const FACT_LABEL: Record<FactStatus, string> = {
  pending: '待核实',
  verified: '已核实',
  false: '判定不实',
};

/** 归一化：去掉空白与常见标点，用于「这句话是否就是那条待核实说法」的粗匹配 */
function normalizeForFactMatch(input: string): string {
  return input
    .replace(/[\s\u3000，,。.、；;：:！!？?（）()【】\[\]“”"'‘’`*_~]/g, '')
    .toLowerCase();
}

/**
 * 在报告正文里就地标出「待核实 / 判定不实」的句子：行尾追加〔待核实〕。
 * 标题、表格行、代码块、引用行不动（表格加了会串列，标题加了难看），它们靠下面的清单段兜住。
 */
export function annotateFactsInReport(text: string, project: IProject): string {
  const list = (project.factChecks ?? []).filter((f) => f.status !== 'verified');
  if (!list.length || !text.trim()) return text;
  const claims = list
    .map((f) => ({ fact: f, norm: normalizeForFactMatch(f.claim) }))
    .filter((c) => c.norm.length >= 4);
  if (!claims.length) return text;

  let inCode = false;
  return text
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (t.startsWith('```')) {
        inCode = !inCode;
        return line;
      }
      if (inCode || !t) return line;
      if (t.startsWith('|') || t.startsWith('#') || t.startsWith('>') || /^(-{3,}|\*{3,})$/.test(t)) return line;
      if (t.includes('〔待核实〕') || t.includes('〔判定不实〕')) return line;
      const norm = normalizeForFactMatch(line);
      const hit = claims.find((c) => norm.includes(c.norm));
      if (!hit) return line;
      return `${line} **〔${FACT_LABEL[hit.fact.status]}〕**`;
    })
    .join('\n');
}

/** 待核实项清单段：导出时放在报告前面，先讲风险再讲结论 */
export function factChecksMarkdown(project: IProject): string {
  const all = project.factChecks ?? [];
  if (!all.length) return '';
  const rank: Record<FactStatus, number> = { pending: 0, false: 1, verified: 2 };
  const rows = [...all].sort((a, b) => rank[a.status] - rank[b.status] || b.updatedAt - a.updatedAt);
  const pending = all.filter((f) => f.status === 'pending').length;
  const wrong = all.filter((f) => f.status === 'false').length;
  const verified = all.filter((f) => f.status === 'verified').length;
  const cell = (s?: string) => (s ?? '').replace(/\|/g, '/').replace(/\r?\n/g, ' ').trim() || '—';

  const head = `> 共 ${all.length} 条：待核实 ${pending} · 判定不实 ${wrong} · 已核实 ${verified}。正文里带〔待核实〕的句子，出口前先核掉；带〔判定不实〕的不要再引用。`;

  const table = [
    '| 状态 | 说法 | 来源 | 备注 |',
    '| --- | --- | --- | --- |',
    ...rows.map((f) => `| ${FACT_LABEL[f.status]} | ${cell(f.claim)} | ${cell(f.source)} | ${cell(f.note)} |`),
  ].join('\n');

  return `${head}\n\n${table}`;
}

/** 单个板块导出成 Markdown 片段（无内容时返回空串） */
export function buildModuleMarkdown(project: IProject, key: ModuleKey): string {
  const mod: IProjectModules[ModuleKey] = project.modules[key];

  if (key === 'marketResearch') {
    const m = mod as IProjectModules['marketResearch'];
    const profile = m.companyProfile;
    const profileTable = [
      '| 项目 | 内容 |',
      '| --- | --- |',
      ...([
        ['公司名称', profile.companyName],
        ['主营产品', profile.products],
        ['产能规模', profile.capacity],
        ['资质认证', profile.certifications],
        ['成功案例', profile.cases],
        ['团队介绍', profile.team],
        ['目标市场', profile.targetMarket],
      ]
        .filter(([, v]) => (v || '').trim())
        .map(([k, v]) => `| ${k} | ${String(v).replace(/\n/g, ' ')} |`) as string[]),
    ].join('\n');

    const parts = [
      section('公司资料建档', profileTable.split('\n').length > 2 ? profileTable : ''),
      section('待核实项（出口前先核这几条）', factChecksMarkdown(project)),
      section('调研报告', annotateFactsInReport(m.report, project)),
      section('第一次见面', m.firstMeeting),
      section('调研沟通记录', meetingsMarkdown(project)),
      section('复盘修订', m.reviewRevision),
      section('90 天行动计划', m.plan90days),
    ].filter(Boolean);
    return parts.join('\n');
  }

  if (key === 'brandPositioning') {
    const m = mod as IProjectModules['brandPositioning'];
    return section('品牌定位', m.content);
  }

  if (key === 'shootingScript') {
    const m = mod as IProjectModules['shootingScript'];
    const meta = [
      metaLine('选题', m.topic),
      metaLine('平台', m.platforms.join(' / ')),
      metaLine('目标市场', m.targetMarket),
    ]
      .filter(Boolean)
      .join('\n');
    return [meta ? `### 脚本配置\n\n${meta}\n` : '', section('拍摄脚本', m.content)].filter(Boolean).join('\n');
  }

  if (key === 'editingScript') {
    const m = mod as IProjectModules['editingScript'];
    const meta = [
      metaLine('素材来源', m.sourceType === 'shooting_script' ? '引用拍摄脚本' : '手动输入'),
      metaLine('目标时长', m.videoDuration),
      metaLine('视频风格', m.videoStyle),
    ]
      .filter(Boolean)
      .join('\n');
    return [meta ? `### 剪辑配置\n\n${meta}\n` : '', section('剪辑脚本', m.content)].filter(Boolean).join('\n');
  }

  if (key === 'videoCover') {
    const m = mod as IProjectModules['videoCover'];
    const meta = [metaLine('选题', m.topic), metaLine('平台', m.platform)].filter(Boolean).join('\n');
    return [meta ? `### 封面配置\n\n${meta}\n` : '', section('封面方案', m.content)].filter(Boolean).join('\n');
  }

  if (key === 'translation') {
    const m = mod as IProjectModules['translation'];
    if (!m.sourceContent.trim() && m.translations.length === 0) return '';
    const blocks = m.translations
      .filter((t) => t.content.trim())
      .map((t) => `### ${t.targetLanguage}\n\n${t.content.trim()}\n`);
    return [
      section('原文', m.sourceContent),
      blocks.length ? `## 多语言版本\n\n${blocks.join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  // 03 账号搭建与维护 / 05 复盘与反馈（骨架板块，暂无结构化内容）
  const m = mod as IProjectModules['accountSetup' | 'reviewFeedback'];
  return section(MODULE_TITLES[key], m.content);
}

/** 整个项目导出成一份 Markdown 文档 */
export function buildProjectMarkdown(project: IProject): string {
  const category = categoryLabelOf(project.categoryId);
  const header = [
    `# ${project.name}`,
    '',
    ...(category ? [`> 所属品类：${category}`] : []),
    `> 导出时间：${new Date().toLocaleString('zh-CN')}`,
    `> 创建时间：${new Date(project.createdAt).toLocaleString('zh-CN')}`,
    '',
  ].join('\n');

  const body = MODULE_ORDER.map((key) => {
    const content = buildModuleMarkdown(project, key);
    if (!content.trim()) return '';
    return `# ${MODULE_TITLES[key]}\n\n${content.trim()}\n`;
  })
    .filter(Boolean)
    .join('\n---\n\n');

  if (!body) {
    return `${header}（该项目暂时没有已保存的内容）\n`;
  }
  return `${header}\n${body}`;
}

export function exportProjectAsMarkdown(project: IProject): void {
  exportAsMarkdown(buildProjectMarkdown(project), `${project.name}-全部文档`);
}
