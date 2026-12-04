import { useState } from 'react';
import { aiStream } from '@/lib/ai';
import { inquiryDraft, inquiryPrompt } from '@/lib/inquiryDraft';
import type { LeadInput } from '@/lib/leads';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function InquiryPanel({ today, apply }: { today: string; apply: (draft: Partial<LeadInput>) => void }) {
  const [source, setSource] = useState('');
  const [draft, setDraft] = useState<Partial<LeadInput>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function extract() {
    setBusy(true);
    setDraft(undefined);
    setError('');
    try {
      let raw = '';
      for await (const chunk of aiStream(inquiryPrompt(source, today), { temperature: 0 })) raw += chunk.content ?? '';
      setDraft(inquiryDraft(raw, source, today));
    } catch (e) {
      setError('AI 提取未完成，原文已保留，可继续手填。' + (e instanceof Error ? e.message : '请检查本机 AI 服务。'));
    } finally { setBusy(false); }
  }
  return <section className="rounded-lg border p-3 space-y-2 text-sm">
    <label>询盘原文
      <Textarea placeholder="粘贴客户询盘，可先隐去敏感信息" readOnly={busy} value={source}
        onChange={e => { setSource(e.target.value); setDraft(undefined); setError(''); }} />
    </label>
    <Button size="sm" variant="outline" disabled={busy || !source.trim()} onClick={extract}>
      {busy ? '正在提取…' : 'AI 提取信息并生成跟进建议'}
    </Button>
    {error && <p role="alert">{error}</p>}
    {draft && <div className="space-y-1 break-words">
      <p>公司 {draft.company || '待确认'} · 国家 {draft.country || '待确认'}</p>
      <p>联系人 {[draft.contact, draft.email, draft.phone].filter(Boolean).join(' · ') || '待确认'}</p>
      <p>产品 {draft.product || '待确认'} · 需求 {draft.demand || '待确认'} · 金额 {draft.amount == null ? '待确认' : draft.currency + ' ' + draft.amount}</p>
      <p>建议 {draft.nextFollowUp} 跟进</p><p>{draft.nextAction}</p>
      <Button size="sm" onClick={() => apply(draft)}>填入空白字段，核对后手动保存</Button>
    </div>}
  </section>;
}
