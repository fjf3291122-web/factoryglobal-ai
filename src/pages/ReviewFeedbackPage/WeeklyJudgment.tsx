import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { aiStream, isAbortError } from '@/lib/ai';
import { getProjectById } from '@/lib/projects';
import { METRIC_KEYS } from '@/lib/reviews';
import type { IProject } from '@/lib/types';
import { buildWeeklyReviewContext, buildWeeklyReviewPrompt, parseWeeklyReviewDraft, type WeeklyReviewDraft } from '@/lib/weeklyReviewAi';

interface Props {
  project: IProject;
  weekStart: string;
  onAdopt: (draft: WeeklyReviewDraft, source: string) => void;
}

export default function WeeklyJudgment({ project, weekStart, onAdopt }: Props) {
  const context = buildWeeklyReviewContext(project, weekStart);
  const [draft, setDraft] = useState<{ value: WeeklyReviewDraft; source: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  const currentContext = () => {
    const latest = getProjectById(project.id);
    if (!latest) throw new Error('找不到这个项目，请重新打开复盘页。');
    return buildWeeklyReviewContext(latest, weekStart);
  };

  const generate = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      const input = currentContext();
      const source = JSON.stringify(input);
      let raw = '';
      for await (const chunk of aiStream(buildWeeklyReviewPrompt(input), {
        system: '你为项目负责人起草有数据依据的中文周复盘。按指定的中文标题和序号给出判断与行动建议。',
        temperature: 0.2,
        signal: controller.signal,
      })) {
        raw += chunk.content || '';
      }
      if (request.current !== controller) return;
      if (source !== JSON.stringify(currentContext())) throw new Error('生成期间日记录已变动，请用最新数据重新生成。');
      setDraft({ value: parseWeeklyReviewDraft(raw), source });
    } catch (e) {
      if (request.current === controller && !isAbortError(e)) setError(e instanceof Error ? e.message : '生成失败，请重试。');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };

  const adopt = () => {
    if (!draft) return;
    try {
      if (draft.source !== JSON.stringify(currentContext())) throw new Error('日记录已更新，请重新生成后采用。');
      onAdopt(draft.value, draft.source);
      setDraft(null);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '请重新生成后采用。');
    }
  };

  return (
    <section aria-label="AI 周判断" className="rounded-md border bg-card p-3 space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-sm font-semibold">AI 周判断</h3>
        <Button type="button" variant="outline" size="sm" disabled={busy || !context.current.recordCount} onClick={generate}>
          {busy ? '正在生成周判断…' : '生成周判断'}
        </Button>
      </div>
      {context.current.recordCount > 0 ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">核对依据 · 本周记录 {context.current.coveredDays} 天，上周记录 {context.previous.coveredDays} 天</summary>
          <table className="my-2 text-left tabular-nums">
            <thead><tr>{['指标', '本周', '上周'].map(h => <th key={h} className="pr-5">{h}</th>)}</tr></thead>
            <tbody>{METRIC_KEYS.map(({ key, label }) => <tr key={key}>
              <td>{label}</td><td>{context.current.totals?.[key]}</td><td>{context.previous.totals?.[key] ?? '未记录'}</td>
            </tr>)}</tbody>
          </table>
          {context.publishedContent.length ? <ul className="list-disc pl-4">{context.publishedContent.map((c, i) =>
            <li key={i}>{c.date} · {c.channel} · {c.content}</li>)}</ul> : <p>本周日记录尚未填写发布内容。</p>}
        </details>
      ) : <p className="text-xs text-muted-foreground">这周还没有日记录，可先手写复盘，或补录后再生成。</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {draft && <div className="space-y-2 text-sm">
        <h4 className="font-medium">待审核草稿</h4>
        <p className="whitespace-pre-wrap">{draft.value.judgment}</p>
        <ol className="list-decimal pl-5">{draft.value.actions.map(action => <li key={action}>{action}</li>)}</ol>
        <div className="flex gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={adopt}>采用草稿并编辑</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>丢弃草稿</Button>
        </div>
      </div>}
    </section>
  );
}
