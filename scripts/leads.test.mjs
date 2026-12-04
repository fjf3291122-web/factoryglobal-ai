import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import {
  channelList, filterLeads, followUpState, leadAmountSummary, leadsToCsv, sortLeads,
} from '../src/lib/leads.ts';

const base = {
  id: 'base', company: '测试客户', contact: '', country: '', channel: '展会', product: 'S8', demand: '',
  stage: 'new', nextFollowUp: '', nextAction: '', owner: '', note: '', createdAt: 1000, updatedAt: 1000,
};

test('CSV round trips contact text, multiline notes and amounts with the same currency as the list', () => {
  const first = {
    ...base, company: '格美, "验收"', phone: '+12025550108', note: '第一行\n第二行,"样品"',
    amount: 0, currency: undefined,
  };
  const second = { ...base, phone: '0012345678', amount: 1200.25, currency: ' eur ', owner: '=文字标签' };
  const csv = leadsToCsv([first, second, { ...base, channel: undefined }]);
  const book = XLSX.read(csv, { type: 'string', raw: true });
  const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: '' });
  assert.ok(rows.every(r => r.length === 17));
  assert.deepEqual(rows.map(r => r[3]), ['电话 / WhatsApp', '+12025550108', '0012345678', '']);
  assert.equal(rows[1][0], first.company);
  assert.equal(rows[1][14], first.note);
  assert.deepEqual(rows.slice(1).map(r => r.slice(8, 10)), [['0', 'USD'], ['1200.25', 'EUR'], ['', '']]);
  assert.equal(rows[2][13], "'=文字标签");
  assert.equal(second.owner, '=文字标签');
  assert.deepEqual(leadAmountSummary([second]), [{ currency: 'EUR', total: 1200.25, count: 1 }]);
});

test('due filter includes undated and upcoming open leads across year end, including older rows without a channel', () => {
  const dates = ['2026-12-30', '2026-12-31', '2027-01-03', '2027-01-04', '', '2026-12-15'];
  const leads = dates.map((date, i) => ({
    ...base, id: String(i), nextFollowUp: date, channel: i === 4 ? undefined : ' 展会 ',
    stage: i === 5 ? 'won' : 'new',
  }));
  const today = '2026-12-31';
  assert.deepEqual(leads.map(l => followUpState(l, today)), ['overdue', 'today', 'soon', 'ok', 'none', 'closed']);
  assert.deepEqual(channelList(leads), ['展会']);
  assert.deepEqual(filterLeads(leads, { onlyDue: true }, today).map(l => l.id), ['0', '1', '2', '4']);
  assert.deepEqual(filterLeads(leads, { onlyDue: true, channel: '展会', query: 's8' }, today).map(l => l.id), ['0', '1', '2']);
});

test('closed leads sort consistently by follow-up date, with undated leads last', () => {
  const early = { ...base, id: 'early', stage: 'won', nextFollowUp: '2027-01-01', createdAt: 1 };
  const late = { ...early, id: 'late', nextFollowUp: '2027-02-01', createdAt: 3 };
  const undated = { ...early, id: 'undated', nextFollowUp: '', createdAt: 2 };
  for (const leads of [[late, undated, early], [undated, early, late], [early, late, undated]]) {
    assert.deepEqual(sortLeads(leads, 'followup').map(l => l.id), ['early', 'late', 'undated']);
  }
});
