import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { aiStream } from '@/lib/ai';
import { approveProductCard, extractProductCards, productEvidence, productPrompt } from '@/lib/productCards';
import type { IProject, IProductCard } from '@/lib/types';

export default function ProductCardsPanel({ project, apply }: { project: IProject; apply: (p: IProject) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<IProductCard[]>([]);
  const [busy, setBusy] = useState(false);
  const docs = (project.manualDocs ?? []).filter(d => d.text.trim());
  const lines = productEvidence(docs.filter(d => selected.includes(d.id)));
  async function generate() {
    setBusy(true);
    setDrafts([]);
    try {
      let raw = '';
      for await (const chunk of aiStream(productPrompt(lines))) raw += chunk.content ?? '';
      const cards = extractProductCards(raw, lines);
      setDrafts(cards);
      if (!cards.length) toast.info('未找到有原文依据的完整型号，请核对资料。');
    } catch (e) { toast.error(e instanceof Error ? e.message : '拆卡失败'); }
    finally { setBusy(false); }
  }
  if (!docs.length) return null;
  return <section className="rounded-lg border p-4 space-y-3 text-sm">
    <h2 className="font-medium">选择拆卡依据</h2>
    {docs.map(d => <label key={d.id} className="flex gap-2 items-center">
      <input type="checkbox" checked={selected.includes(d.id)} disabled={busy}
        onChange={e => { setSelected(e.target.checked ? [...selected,d.id] : selected.filter(id => id !== d.id)); setDrafts([]); }}/>
      {d.name} · {d.text.length} 字 · {d.fileId ? '原件已存档' : '原件未存档'}
    </label>)}
    <Button size="sm" disabled={busy || !lines.length} onClick={generate}>{busy ? '正在拆卡…' : '生成产品卡草稿'}</Button>
    {drafts.map(card => <div key={card.sourceModel} className="space-y-1 rounded border p-3">
      <strong>{card.model}</strong>
      <p>依据 · {card.modelSource.filename} · {card.modelSource.text}</p>
      {card.fields.map((f,i) => <p key={i}>{f.label} · {f.value}（{f.original}）</p>)}
      <Button size="sm" onClick={() => {
        try {
          apply(approveProductCard(project, card));
          setDrafts(drafts.filter(c => c !== card));
          toast.success('产品卡已保存');
        } catch (e) { toast.error(e instanceof Error ? e.message : '保存失败'); }
      }}>核对并保存新型号</Button>
    </div>)}
    {project.productCards?.map(card => <details key={card.sourceModel}><summary>已审核 · {card.model}</summary>
      {card.fields.map((f,i) => <p key={i}>{f.label} · {f.value}</p>)}
    </details>)}
  </section>;
}
