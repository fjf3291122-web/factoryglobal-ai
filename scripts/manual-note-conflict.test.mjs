import assert from 'node:assert/strict';
import test from 'node:test';
import { ManualNoteConflict, setManualNote } from '../src/lib/manualDocs.ts';

const project = { updatedAt: 10, manualDocs: [{ id:'one', note:'原文' }, { id:'two', note:'' }] };
for (const [first, stale] of [['A','B'], ['B','A']]) {
  test(first + ' 先保存后，旧草稿必须核对，核对后仍需防止第三次变更', () => {
    const saved = setManualNote(project, 'one', '原文', first);
    assert.throws(() => setManualNote(saved, 'one', '原文', stale),
      e => e instanceof ManualNoteConflict && e.current === first);
    assert.equal(saved.manualDocs[0].note, first);
    const next = setManualNote(saved, 'one', first, '第三次');
    assert.throws(() => setManualNote(next, 'one', first, stale), ManualNoteConflict);
    assert.equal(setManualNote(saved, 'one', first, stale).manualDocs[0].note, stale);
  });
}
test('不同资料可独立保存，空备注也受保护，缺失资料不得假报成功', () => {
  const saved = setManualNote(project, 'one', '原文', ' ');
  assert.throws(() => setManualNote(saved, 'one', '原文', '旧稿'), ManualNoteConflict);
  const next = setManualNote(saved, 'two', '', '  第二份 ');
  assert.deepEqual(next.manualDocs.map(d => d.note), ['', '第二份']);
  assert.equal(next.updatedAt, 10);
  assert.equal(project.manualDocs[0].note, '原文');
  assert.throws(() => setManualNote(next, 'missing', '', '旧稿'), /移除/);
});
