import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMeetingsForPrompt } from '../src/lib/meetings.ts';

test('关联台账会议将议题、结论、待办及附件正文带入报告输入', () => {
  const meeting = {
    origin: 'auxiliary',
    values: { title: '模拟会议', agenda: '讨论试扫', conclusion: '确认配置', todos: '联系负责人' },
    files: [{ name: '纪要.md', text: '附件补充内容' }],
  };
  const prompt = buildMeetingsForPrompt([meeting]);
  for (const text of ['讨论试扫', '确认配置', '联系负责人', '纪要.md', '附件补充内容']) {
    assert.ok(prompt.includes(text), text);
  }
});

test('调研页原有会议保留纪要和待改点，附件正文不会重复', () => {
  const meeting = {
    origin: 'marketResearch',
    values: { title: '调研会议', minutes: '已纳入纪要的附件正文' },
    files: [{ name: '纪要.md', text: '已纳入纪要的附件正文' }],
    actions: [{ text: '修订报告', done: true }],
  };
  const prompt = buildMeetingsForPrompt([meeting]);
  assert.equal(prompt.split('已纳入纪要的附件正文').length - 1, 1);
  assert.ok(prompt.includes('[x] 修订报告'));
});
