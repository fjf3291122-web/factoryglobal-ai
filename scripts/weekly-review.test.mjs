import assert from 'node:assert/strict';
import test from 'node:test';
import { addDay, channelBreakdown, daysOfWeek, sumMetrics, parseMetric, reviewStatus, reviewSummary, addWeek, latestWeekDelta, updateWeek } from '../src/lib/reviews.ts';
import { transferReviewActions } from '../src/lib/reviewTodos.ts';
import { buildWeeklyReviewContext, buildWeeklyReviewPrompt, parseWeeklyReviewDraft } from '../src/lib/weeklyReviewAi.ts';

function day(date, channel, content, views, leads = 0) {
  return Object.freeze({
    id: 'private-record-id', date, channel, content, note: 'private note',
    views, likes: 2, comments: 1, dms: 0, leads, createdAt: 0, updatedAt: 0,
  });
}

test('a Sunday stays with the preceding Monday and a new week preserves the prior review', () => {
  const prior = addWeek({}, { weekStart: '2026-11-22', judgment: '已审核' });
  const oldWeek = prior.reviewWeeks[0];
  assert.equal(oldWeek.weekStart, '2026-11-16');
  assert.equal(addWeek(prior, { weekStart: '2026-11-17' }), prior);
  const next = addWeek(prior, { weekStart: '2026-11-23' });
  assert.equal(next.reviewWeeks[1], oldWeek);
  assert.equal(updateWeek(next, next.reviewWeeks[0].id, { weekStart: '2026-11-22' }), next);
});

test('uses the selected calendar week and the adjacent week, across a calendar year', () => {
  const days = Object.freeze([
    day('2027-01-04', 'future-platform', 'future post', 999, 999),
    day('2027-01-03', 'LinkedIn', 'Sunday demo', 20, 2),
    day('2026-12-28', 'LinkedIn', 'Monday close-up', 40, 1),
    day('2026-12-28', 'TikTok', 'Monday overview', 10),
    day('2026-12-27', 'LinkedIn', 'previous-week private content', 20, 0),
    day('2026-12-21', 'YouTube', '', 10, 1),
    day('2026-12-20', 'out-of-scope', 'older post', 999, 999),
  ]);
  const context = buildWeeklyReviewContext({ reviewDays: days, credentials: 'secret!' }, '2027-01-03');
  assert.deepEqual(context.current, { from: '2026-12-28', to: '2027-01-03', recordCount: 3, coveredDays: 2,
    totals: { views: 70, likes: 6, comments: 3, dms: 0, leads: 3 } });
  assert.equal(context.previous.from, '2026-12-21');
  assert.equal(context.previous.to, '2026-12-27');
  assert.deepEqual(context.weekChange.map(x => [x.change, x.percentChange]), [
    [40, 133.3], [2, 50], [1, 50], [0, null], [2, 200],
  ]);
  const [linkedIn, tiktok, youtube] = context.platforms;
  assert.equal(linkedIn.channel, 'LinkedIn');
  assert.deepEqual(linkedIn.change.at(-1), { metric: '询盘', change: 3, percentChange: null });
  assert.equal(tiktok.previous, null);
  assert.equal(tiktok.change, null);
  assert.equal(youtube.current, null);
  assert.equal(youtube.change, null);
  assert.deepEqual(context.publishedContent.map(item => item.content), ['Monday close-up', 'Monday overview', 'Sunday demo']);
  const prompt = buildWeeklyReviewPrompt(context);
  assert.doesNotMatch(prompt, /previous-week private content|out-of-scope|older post|future-platform|private note|private-record-id|secret!/);
  assert.match(prompt, /Sunday demo/);
  assert.deepEqual(latestWeekDelta(days.slice(1), 'leads'), { value: 2, weekStart: '2026-12-28', prevWeekStart: '2026-12-21' });
});

test('no data, recorded zero, and older nonadjacent data stay distinct', () => {
  const days = [day('2026-11-29', 'A', '   ', 0), day('2026-11-15', 'B', 'old', 80)];
  const context = buildWeeklyReviewContext({ reviewDays: days }, '2026-11-29');
  assert.equal(context.previous.recordCount, 0);
  assert.equal(context.previous.totals, null);
  assert.equal(context.current.totals.views, 0);
  assert.deepEqual(context.publishedContent, []);
  assert.equal(context.weekChange, null);
  assert.equal(latestWeekDelta(days, 'views'), null);
  const empty = buildWeeklyReviewContext({ reviewDays: days }, '2026-11-16');
  assert.equal(empty.current.totals, null);
  assert.throws(() => buildWeeklyReviewPrompt(empty), /还没有日记录/);
  assert.throws(() => buildWeeklyReviewPrompt(buildWeeklyReviewContext({}, '')), /还没有日记录/);
});

test('only a judgment with three distinct nonblank strings can become a draft', () => {
  const normal = '本周判断\n已记录样本有变化\n下周动作\n1. 核对来源\n2. 复查登记\n3. 记录反馈';
  const expected = { judgment: '已记录样本有变化', actions: ['核对来源', '复查登记', '记录反馈'] };
  assert.deepEqual(parseWeeklyReviewDraft(normal), expected);
  assert.deepEqual(parseWeeklyReviewDraft(normal.replace('本周判断\n', '**本周判断**：').replace('下周动作', '## 下周三条动作').replaceAll('.', '、')), expected);
  for (const invalid of [
    normal.replace('已记录样本有变化', ''), normal.replace('3. 记录反馈', ''), normal.replace('2. 复查登记', '2.'),
    normal.replace('记录反馈', '核对来源'), normal.replace('2. 复查登记', '1. 复查登记'),
    normal + '\n4. 增加指标', '{"actions":',
  ]) assert.throws(() => parseWeeklyReviewDraft(invalid), /格式不完整/);
});

test('the three saved actions transfer separately with a next-Sunday deadline and keep their source on retry', () => {
  const reviewDays = Object.freeze([day('2026-12-24', 'A', '当周记录', 50)]);
  const week = { id: 'weekly-qa', weekStart: '2026-12-21', nextAction: '', nextWeekActions: ['先复核', '再补录', '查效果'] };
  const original = { reviewDays, reviewWeeks: [week], auxiliary: { meetings: [], changes: [] } };
  const { project, added } = transferReviewActions(original, week);
  assert.equal(added, 3);
  assert.equal(project.reviewDays, reviewDays);
  assert.equal(project.reviewWeeks, original.reviewWeeks);
  assert.equal(original.auxiliary.todos, undefined);
  const todos = project.auxiliary.todos;
  assert.deepEqual(todos.map(t => t.title), week.nextWeekActions);
  assert.ok(todos.every(t => t.dueAt === '2027-01-03' && t.source === '05 复盘 · 2026-12-21 ~ 2026-12-27'));
  assert.equal(new Set(todos.map(t => t.reviewActionKey)).size, 3);
  const edited = { ...project, auxiliary: { ...project.auxiliary, todos: todos.map(t =>
    ({ ...t, title: '负责人已修改标题', status: 'done', source: '负责人已编辑来源' })) } };
  const retry = transferReviewActions(edited, { ...week, nextWeekActions: [...week.nextWeekActions].reverse() });
  assert.equal(retry.added, 0);
  assert.equal(retry.project, edited);
});

test('legacy actions keep the original deadline and already-transferred legacy rows are recognized', () => {
  const week = { id: 'old', weekStart: '2026-12-21', nextAction: '原手写待办', improve: '调整记录节奏' };
  const first = transferReviewActions({}, week);
  const old = first.project.auxiliary.todos[0];
  assert.equal(first.added, 1);
  assert.equal(old.dueAt, '2026-12-27');
  assert.equal(old.note, '复盘结论：调整记录节奏');
  const existing = { ...old, reviewActionKey: undefined, dueAt: '2026-12-30' };
  const orig = { auxiliary: { meetings: [], changes: [], todos: [existing] } };
  const mixed = transferReviewActions(orig, { ...week, nextWeekActions: ['新的动作'] });
  assert.equal(mixed.added, 1);
  assert.equal(mixed.project.auxiliary.todos[0].dueAt, '2027-01-03');
  assert.equal(mixed.project.auxiliary.todos[1], existing);
  const empty = transferReviewActions(orig, { ...week, nextAction: ' ', nextWeekActions: [] });
  assert.equal(empty.added, 0);
  assert.equal(empty.project, orig);
});

test('五项计数允许明确的零，空值、负数、小数、指数和不精确大数不当作计数', () => {
  for (const v of ['', ' ', '-1', '1.5', '1e4', '1,123', 'abc', '9007199254740992']) assert.equal(parseMetric(v), null, v);
  assert.equal(parseMetric('0'), 0);
  assert.equal(parseMetric(' 0032 '), 32);
});

test('同日同平台多条内容分别保留，按周汇总五项，周一不计入上周', () => {
  let p = {};
  for (const [date, channel, views, leads] of [['2026-11-29','A',30,1],['2026-11-29','A',40,2],['2026-11-29','B',20,3],['2026-11-30','A',100,7]]) {
    p = addDay(p, day(date, channel, date + views, views, leads));
  }
  const rows = daysOfWeek(p.reviewDays, '2026-11-23');
  assert.equal(rows.length, 3);
  assert.deepEqual(sumMetrics(rows), { views: 90, likes: 6, comments: 3, dms: 0, leads: 6 });
  assert.equal(channelBreakdown(rows).find(x => x.channel === 'A').count, 2);
  assert.equal(sumMetrics(daysOfWeek(p.reviewDays, '2026-11-30')).views, 100);
});

test('转入待办附上已审核判断和改进项，不带反馈原话，不改动旧待办', () => {
  const week = { id:'r', weekStart:'2026-11-23', judgment:'复核后确认', improve:'补充规格',
    feedback:'私下反馈', nextAction:'手工动作', nextWeekActions:['动作甲','动作乙','动作丙'] };
  const p = transferReviewActions({ reviewWeeks:[week] }, week).project;
  const todos = p.auxiliary.todos;
  assert.equal(todos.length, 4);
  assert.equal(todos[0].dueAt, '2026-11-29');
  assert.ok(todos.slice(1).every(t => t.dueAt === '2026-12-06'));
  assert.ok(todos.every(t => t.note === '复盘结论：复核后确认\n下次改进：补充规格'));
  assert.equal(transferReviewActions(p, { ...week, judgment:'后续判断' }).project, p);
  const only = transferReviewActions({}, { ...week, improve:'' }).project.auxiliary.todos;
  assert.ok(only.every(t => t.note === '复盘结论：复核后确认'));
});

test('已有日记录或周复盘显示进度，摘要不带客户原话，兼容旧正文和完成状态', () => {
  const p = { modules:{ reviewFeedback:{ status:'not_started', content:'' } } };
  assert.equal(reviewStatus(p), 'not_started');
  assert.equal(reviewSummary(p), '');
  const one = addDay(p, day('2026-11-23', 'A', '公开', 0));
  assert.equal(reviewStatus(one), 'in_progress');
  assert.match(reviewSummary(one), /日记录 1 条/);
  const reviewed = addWeek(p,{ weekStart:'2026-11-23', judgment:'已核对', feedback:'客户原话' });
  assert.equal(reviewStatus(reviewed), 'in_progress');
  assert.match(reviewSummary(reviewed), /已核对/);
  assert.doesNotMatch(reviewSummary(reviewed), /客户原话/);
  p.modules.reviewFeedback.content = '历史正文';
  assert.equal(reviewSummary(p), '历史正文');
  p.modules.reviewFeedback.status = 'completed';
  assert.equal(reviewStatus(reviewed), 'completed');
});
