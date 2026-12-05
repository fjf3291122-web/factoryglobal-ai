import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const srcDir = new URL('../src/', import.meta.url);
registerHooks({
  resolve(name, context, next) {
    if (name === '@lark-apaas/client-toolkit-lite') {
      return { url: 'data:text/javascript,export const logger = console;export const scopedStorage=globalThis.localStorage', shortCircuit: true };
    }
    if (name === 'pdfjs-dist') return {url:'data:text/javascript,export const GlobalWorkerOptions={}',shortCircuit:true};
    if (name.endsWith('?url')) return {url:'data:text/javascript,export default "worker"',shortCircuit:true};
    if (name.startsWith('@/')) return next(new URL(name.slice(2) + '.ts', srcDir).href, context);
    if (name.startsWith('.') && context.parentURL?.endsWith('.ts') && !/\.[a-z]+$/.test(name)) {
      return next(name + '.ts', context);
    }
    return next(name, context);
  },
});

const store = new Map();
const reads = [];
globalThis.localStorage = {
  getItem(key) { reads.push(key); return store.get(key) ?? null; },
  setItem(key, value) { if (blocked === key) throw Error("quota"); writes.push(key); store.set(key, value); },
  removeItem(key) { store.delete(key); },
};
globalThis.window = new EventTarget();
const { createInitialProject } = await import('../src/data/initialData.ts');
const writes = [];
let blocked;
const db = await import('../src/lib/storage.ts');
const { updateProject, getProjectById } = await import('../src/lib/projects.ts');
const { extractFileContent } = await import('../src/lib/fileExtract.ts');
const sample = id => ({ ...createInitialProject('样本' + id), id });
test.beforeEach(() => { store.clear(); reads.length = writes.length = 0; blocked = undefined; });

test('待核实项保存两次后导出与重开一致', async () => {
  const { addFactCheck } = await import('../src/lib/factChecks.ts');
  const { buildProjectMarkdown } = await import('../src/lib/projectDocs.ts');
  const { save } = isolated('facts');
  for (const n of [1,2]) {
    const p = save(x => addFactCheck(x, { claim:'待核对' + n }), 'marketResearch');
    assert.equal(p.factChecks.length,n);
    assert.ok(p.factChecks.every(f => f.status === 'pending'));
    assert.ok(buildProjectMarkdown(p).includes('待核实 ' + n + ' ·'));
  }
});

function isolated(id) {
  db.saveProjects([{ ...sample(id), updatedAt: 1 }]);
  const read = () => getProjectById(id);
  const save = (change, key) => {
    const stale = read();
    updateProject(change(read()), key);
    const saved = read();
    assert.throws(() => updateProject(stale, key), /数据已变/);
    assert.deepEqual(read(), saved);
    return saved;
  };
  return { read, save };
}

test('日记录重开后五项指标进入周汇总', async () => {
  const r = await import('../src/lib/reviews.ts');
  const { save } = isolated('days');
  const metrics = { views:100, likes:20, comments:5, dms:3, leads:1 };
  const p = save(x => r.addDay(x, { date:'2026-12-04', channel:'A', ...metrics }), 'reviewFeedback');
  const days = r.daysOfWeek(r.listDays(p), '2026-11-30');
  assert.equal(days.length, 1);
  assert.deepEqual(r.sumMetrics(days), metrics);
});

test('手写与审核周判断保留指标，三条动作转待办', async () => {
  const r = await import('../src/lib/reviews.ts');
  const { transferReviewActions } = await import('../src/lib/reviewTodos.ts');
  const { save } = isolated('week');
  const days = [1,2].map(i => ({ id:String(i), date:'2026-12-04', channel:String(i), views:100*i, leads:i, likes:0, comments:0, dms:0 }));
  save(x => ({ ...x, reviewDays:days }));
  const first = save(x => r.addWeek(x, { weekStart:'2026-11-30', judgment:'手写', highlight:'内容' }), 'reviewFeedback');
  assert.equal(first.reviewWeeks[0].judgment,'手写');
  assert.equal(first.reviewWeeks[0].highlight,'内容');
  const second = save(x => r.updateWeek(x, first.reviewWeeks[0].id, { judgment:'人工编辑', reviewedAt:123, nextWeekActions:['甲','乙','丙'] }), 'reviewFeedback');
  assert.equal(second.reviewWeeks[0].judgment,'人工编辑');
  assert.equal(second.reviewWeeks[0].reviewedAt,123);
  const p = save(x => transferReviewActions(x, x.reviewWeeks[0]).project);
  assert.deepEqual(p.auxiliary.todos.map(t => t.title),['甲','乙','丙']);
  assert.deepEqual(p.reviewDays,days);
  assert.deepEqual(r.sumMetrics(days),{ views:300, leads:3, likes:0, comments:0, dms:0 });
});

test('逾期线索重开、追加跟进和 CSV 交接', async () => {
  const l = await import('../src/lib/leads.ts');
  const { save } = isolated('lead');
  const lead = save(x => l.addLead(x,{ company:'Atlas', country:'Spain', nextFollowUp:'2026-12-03', nextAction:'回访', stage:'new' })).leads[0];
  assert.equal(l.followUpState(lead,'2026-12-04'),'overdue');
  const p = save(x => l.updateLead(x,lead.id,{note:'已回访'}));
  assert.equal(p.leads[0].nextAction,'回访');
  for (const value of ['Atlas','Spain','已回访','2026-12-03']) assert.ok(l.leadsToCsv(p.leads).includes(value));
});

test('关联会议后新增待办保留来源', async t => {
  t.mock.method(Date, 'now', () => 1900000000000);
  const m = await import('../src/lib/meetings.ts');
  const { addTodo } = await import('../src/lib/todos.ts');
  const { save } = isolated('meeting');
  const meeting = m.createMeetingRecord({title:'包装评审'},'auxiliary',false);
  save(x => m.upsertMeeting(x,meeting));
  save(x => m.linkMeeting(x,meeting.id,true));
  const p = save(x => addTodo(x,{ title:'出方案',source:meeting.values.title,status:'todo' }));
  assert.equal(p.auxiliary.meetings[0].linkedModule,'marketResearch');
  assert.deepEqual(p.auxiliary.todos.map(t=>t.source),['包装评审']);
  const { convertMeetingTodos } = await import('../src/lib/meetingTasks.ts');
  const todo = getProjectById('meeting').auxiliary.todos[0];
  assert.equal(await convertMeetingTodos('meeting',{owners:{[todo.id]:''},priority:'mid',dueAt:''}),1);
  const task = db.getTasks().find(t=>t.meetingTodoId===todo.id);
  assert.ok(task.desc.includes('包装评审'));
  assert.equal(getProjectById('meeting').auxiliary.todos[0].taskCode,task.code);
});

test('手册分次保存未存档文字与已存档引用', async () => {
  const m = await import('../src/lib/manualDocs.ts');
  const { save, read } = isolated('manual');
  for (const name of ['A','B']) {
    const ex = await extractFileContent(new File([name+'型 10mm'],name+'.txt',{type:'text/plain'}));
    save(x => m.addManualDocs(x,[{ name:ex.name, text:ex.text, group:'catalog', fileId:name==='B'?'ref':undefined }]));
  }
  const docs = m.listManualDocs(read());
  assert.deepEqual(docs.map(d=>[d.text,d.fileId]),[['B型 10mm','ref'],['A型 10mm',undefined]]);
  assert.equal(m.manualDocCounts(docs).catalog,2);
});

test('询盘只采纳原文明确字段，缺失的金额和需求保持空白', async () => {
  const { inquiryDraft, inquiryPrompt } = await import('../src/lib/inquiryDraft.ts');
  const source = 'Hello from Atlas, Spain. We met at the trade fair.';
  const template = {id:'reply-1',audience:'海外客户',scene:'询盘回复',zh:'感谢你的展会咨询',variants:{v_en_formal:'MARKER-A Thank you for visiting our booth.'}};
  const result = {company:'Atlas',country:'Spain',channel:'trade fair',demand:'100件',amount:'100',currency:'USD',nextFollowUp:'2026-12-05',nextTemplateId:'reply-1',nextTemplateVariant:'v_en_formal',nextAction:'不可信的模型自由发挥'};
  const templates = [template];
  const draft = inquiryDraft(JSON.stringify(result),source,'2026-12-04',templates);
  assert.deepEqual(draft,{company:'Atlas',country:'Spain',channel:'trade fair',nextFollowUp:'2026-12-05',nextAction:'MARKER-A Thank you for visiting our booth.'});
  assert.equal(inquiryDraft(JSON.stringify(result),source+' USD 100','2026-12-04',templates).amount,100);
  assert.equal(inquiryDraft(JSON.stringify(result),source,'2026-12-04',[]).nextAction,undefined);
  assert.ok(inquiryPrompt(source,'2026-12-04',templates).includes('MARKER-A'));
  assert.throws(()=>inquiryDraft('{}',source,'2026-12-04'),/日期/);
});

test('询盘只选择海外客户询盘回复模板并读取编辑后的内容', async () => {
  const { selectInquiryReplyTemplates } = await import('../src/lib/inquiryTemplates.ts');
  const items = [
    {id:'ok',section:'scripts',fields:{audience:'海外客户',scene:'展会询盘回复',zh:'问候',v_en_formal:'MARKER-A'},createdAt:1,updatedAt:1},
    {id:'wrong-audience',section:'scripts',fields:{audience:'工厂老板',scene:'询盘回复',zh:'内部模板'},createdAt:1,updatedAt:1},
    {id:'wrong-scene',section:'scripts',fields:{audience:'海外客户',scene:'报价跟进',zh:'报价模板'},createdAt:1,updatedAt:1},
  ];
  const first = selectInquiryReplyTemplates(items);
  assert.deepEqual(first.map(x=>x.id),['ok']);
  assert.equal(first[0].variants.v_en_formal,'MARKER-A');
  const edited = items.map(item => item.id==='ok' ? { ...item, fields:{ ...item.fields, v_en_formal:'MARKER-B'} } : item);
  const second = selectInquiryReplyTemplates(edited);
  assert.equal(second[0].variants.v_en_formal,'MARKER-B');
});

test('会议拆条依据、责任和期限可复核，仅确认项写入台账', async () => {
  const { splitMeetingText, parseMeetingCandidates, appendConfirmed } = await import('../src/lib/meetingCandidates.ts');
  const agenda = '需要调整样品包装。请测试员甲在周五前提交包装方案。';
  const items = splitMeetingText(agenda);
  assert.deepEqual(items.map(i=>i.kind),['需求','待办']);
  assert.equal(items[1].owner,'测试员甲');
  assert.equal(items[1].deadline,'周五前');
  const { createManualCandidate, hasGroundedCandidateEvidence } = await import('../src/lib/meetingCandidates.ts');
  const manual = { ...createManualCandidate(), evidence:items[0].evidence, content:'补充的包装要求' };
  assert.equal(hasGroundedCandidateEvidence(manual,agenda),true);
  assert.equal(hasGroundedCandidateEvidence({...manual,evidence:'原文没有的要求'},agenda),false);
  const aiItems = parseMeetingCandidates(JSON.stringify([{kind:'待办',evidence:items[1].evidence,content:'提交新包装方案',owner:'测试员甲',deadline:'周五前'}]),agenda);
  assert.equal(aiItems[0].content,'提交新包装方案');
  assert.deepEqual(parseMeetingCandidates(JSON.stringify([{kind:'待办',evidence:'编造的句子',content:'伪造',owner:'',deadline:''}]),agenda),[]);
  const { save } = isolated('split');
  const record = {id:'m',values:{title:'包装会',agenda},files:[],confirmedItems:[items[1]]};
  const p = save(x => appendConfirmed({...x, auxiliary:{meetings:[record],changes:[]}},record,[items[1]]));
  assert.equal(p.auxiliary.changes.length,0);
  assert.equal(p.auxiliary.todos.length,1);
  assert.ok(p.auxiliary.todos[0].note.includes(items[1].evidence));
  assert.deepEqual(p.auxiliary.meetings[0].confirmedItems,[items[1]]);
  assert.equal(appendConfirmed(p,record,[items[0]]).auxiliary.changes[0].values.after,items[0].evidence);
  const withManual = appendConfirmed(p,record,[manual]);
  assert.equal(withManual.auxiliary.changes[0].values.after,'补充的包装要求');
  assert.ok(withManual.auxiliary.changes[0].values.impact.includes(manual.evidence));
});

test('产品手册上传先复制文件列表再清空输入框', async () => {
  const { snapshotSelectedFiles } = await import('../src/lib/manualDocs.ts');
  const selected = [{ name:'型号参数.txt' }];
  let value = '型号参数.txt';
  const input = {
    files: selected,
    get value() { return value; },
    set value(next) { value = next; if (next === '') selected.length = 0; },
  };
  const files = snapshotSelectedFiles(input);
  assert.equal(files.length,1);
  assert.equal(files[0].name,'型号参数.txt');
  assert.equal(selected.length,0);
});

test('已有线索切换阶段后筛选和交接一致，其他字段和线索不变', async () => {
  const l = await import('../src/lib/leads.ts');
  const { save } = isolated('stage');
  const leads = ['Atlas','Other'].map(id=>({id,company:id,country:'Spain',stage:'new',nextFollowUp:'2026-12-03',updatedAt:1}));
  save(x=>({...x,leads}));
  const p = save(x=>l.updateLead(x,'Atlas',{stage:'contacted'}));
  assert.deepEqual(l.filterLeads(p.leads,{stage:'new'}),[leads[1]]);
  const contacted = l.filterLeads(p.leads,{stage:'contacted'});
  assert.equal(contacted.length,1);
  assert.deepEqual({...contacted[0],updatedAt:1},{...leads[0],stage:'contacted'});
  assert.match(l.leadsToCsv(contacted),/已联系/);
});

test('已有待办转任务后独立提交验收，任务和关联不变', async () => {
  const { convertMeetingTodos } = await import('../src/lib/meetingTasks.ts');
  const { setTodoStatus } = await import('../src/lib/todos.ts');
  const { save } = isolated('accept');
  const todos = [{id:'a', title:'包装', status:'todo', source:'周会', updatedAt:1}];
  save(x=>({...x,auxiliary:{meetings:[],changes:[],todos}}));
  const choices = {owners:{a:''},priority:'mid',dueAt:''};
  assert.equal(await convertMeetingTodos('accept',choices),1);
  const before = db.getTasks();
  const p = save(x=>setTodoStatus(x,'a','pending'));
  assert.equal(p.auxiliary.todos[0].status,'pending');
  assert.equal(p.auxiliary.todos[0].taskCode,before[0].code);
  assert.equal(before[0].meetingTodoId,'a');
  assert.equal(await convertMeetingTodos('accept',choices),0);
  assert.deepEqual(db.getTasks(),before);
});
