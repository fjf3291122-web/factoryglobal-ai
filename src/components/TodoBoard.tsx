import { useState } from 'react';
import { CheckCircle2, Hourglass, ListTodo, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { TODO_COLUMNS, isTodoOverdue, todoCounts, type TodoInput } from '@/lib/todos';
import { PRIORITY_LABEL, TASK_PRIORITIES, listMembers } from '@/lib/team';
import { convertMeetingTodos } from '@/lib/meetingTasks';
import type { TaskPriority } from '@/lib/team';
import type { ITodo, TodoStatus } from '@/lib/types';

const ICONS: Record<TodoStatus, typeof ListTodo> = {
  todo: ListTodo,
  pending: Hourglass,
  done: CheckCircle2,
};

const EMPTY: TodoInput = { title: '', owner: '', dueAt: '', source: '', note: '', status: 'todo' };

/** 页内表单：新建与编辑共用（刻意不用弹层，避开 T36 的关闭残留） */
function TodoForm({
  initial,
  meetingOptions,
  submitLabel,
  onCancel,
  onSubmit,
  onDelete,
}: {
  initial?: TodoInput;
  meetingOptions: string[];
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (input: TodoInput) => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<TodoInput>({ ...EMPTY, ...initial });

  const submit = () => {
    if (!draft.title.trim()) {
      toast.error('先写要做什么');
      return;
    }
    onSubmit({
      ...draft,
      title: draft.title.trim(),
      owner: draft.owner.trim(),
      source: draft.source.trim(),
      note: draft.note.trim(),
    });
  };

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px] text-muted-foreground">要做什么 *</Label>
          <Input
            value={draft.title}
            placeholder="例：把阿语版产品手册给客户过一遍"
            className="h-8 text-sm"
            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">负责人</Label>
          <Input
            value={draft.owner}
            placeholder="谁做"
            className="h-8 text-xs"
            onChange={(e) => setDraft((d) => ({ ...d, owner: e.target.value }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">截止日期</Label>
          <Input
            type="date"
            value={draft.dueAt}
            className="h-8 text-xs"
            onChange={(e) => setDraft((d) => ({ ...d, dueAt: e.target.value }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">来源（哪次会议 / 谁提的）</Label>
          <Input
            value={draft.source}
            list="todo-source-options"
            placeholder="选会议或手填"
            className="h-8 text-xs"
            onChange={(e) => setDraft((d) => ({ ...d, source: e.target.value }))}
          />
          <datalist id="todo-source-options">
            {meetingOptions.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">备注</Label>
          <Input
            value={draft.note}
            placeholder="卡在哪 / 要谁配合"
            className="h-8 text-xs"
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" className="h-7 px-2.5 text-xs" onClick={submit}>
          {submitLabel}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onCancel}>
          取消
        </Button>
        {onDelete && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive gap-1 ml-auto"
            onClick={onDelete}
          >
            <Trash2 className="size-3" />
            删除这条
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * 勾选转团队任务：勾几条 → 每条指派负责人（默认按待办里写的名字去名册里找）→ 生成任务，
 * 并给任务留一条「来自会议待办」的进展记录。单向：待办状态不跟着任务变。
 */
function ConvertForm({
  todos,
  projectId,
  onConverted,
  onCancel,
}: {
  todos: ITodo[];
  projectId: string;
  onConverted: () => void;
  onCancel: () => void;
}) {
  const members = listMembers();
  const [owners, setOwners] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    todos.forEach((t) => {
      const hit = members.find((m) => t.owner.trim() && m.name.trim() === t.owner.trim());
      init[t.id] = hit?.id || '';
    });
    return init;
  });
  const [dueAt, setDueAt] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('mid');

  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const selectedOwners = Object.fromEntries(todos.map(t => [t.id, owners[t.id] || '']));
      const linked = await convertMeetingTodos(projectId, { owners: selectedOwners, dueAt, priority });
      onConverted();
      if (linked) toast.success(`已将 ${linked} 条待办关联到本机项目看板`);
      else toast.info('这些待办已转换、已办结或已移除，页面已更新');
      onCancel();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存任务失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-medium">把 {todos.length} 条待办转成团队任务</p>
        {members.length === 0 && (
          <Link to="/team?scope=local" className="text-[11px] text-primary hover:underline">
            成员名册还没有人，先去团队工作台加人
          </Link>
        )}
      </div>

      <div className="space-y-2">
        {todos.map((t) => (
          <div
            key={t.id}
            className="flex items-center gap-2 flex-wrap rounded-md border border-border/60 bg-background px-2.5 py-2"
          >
            <p className="text-[13px] flex-1 min-w-0 break-words">{t.title}</p>
            <Label className="text-[11px] text-muted-foreground shrink-0">负责人</Label>
            <select
              className="h-7 rounded-md border border-input bg-background px-1.5 text-[11px] max-w-[8rem]"
              aria-label={`${t.title}的任务负责人`}
              value={owners[t.id] || ''}
              onChange={(e) => setOwners((o) => ({ ...o, [t.id]: e.target.value }))}
            >
              <option value="">未指派</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div className="flex items-end gap-2 flex-wrap">
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">统一截止日期</Label>
          <Input aria-label="统一截止日期" type="date" value={dueAt} className="h-7 text-xs w-36" onChange={(e) => setDueAt(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">优先级</Label>
          <select
            className="h-7 rounded-md border border-input bg-background px-1.5 text-xs"
            aria-label="任务优先级"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
          >
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
        </div>
        <span className="text-[11px] text-muted-foreground">不填截止日就沿用每条待办自己的日期</span>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" className="h-7 px-2.5 text-xs" disabled={saving} onClick={submit}>
          生成团队任务
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={saving} onClick={onCancel}>
          取消
        </Button>
      </div>
    </div>
  );
}

/**
 * 会议待办看板：待办 → 待验收 → 已办。
 * 「待验收」单开一列，是为了把「我干完了」和「老板/客户确认过」分开——混在一起会让完成率虚高。
 */
export default function TodoBoard({
  todos,
  meetingOptions,
  projectId,
  onAdd,
  onUpdate,
  onDelete,
  onStatus,
  onTasksConverted,
}: {
  todos: ITodo[];
  /** 会议台账里已有会的「日期 主题」，供「来源」下拉 */
  meetingOptions: string[];
  /** 有项目 id 才开启「勾选转团队任务」 */
  projectId?: string;
  onAdd: (input: TodoInput) => boolean | void;
  onUpdate: (id: string, patch: Partial<TodoInput>) => boolean | void;
  onDelete: (id: string) => boolean | void;
  onStatus: (id: string, status: TodoStatus) => boolean | void;
  /** 通知台账重新读取已保存的待办 */
  onTasksConverted?: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [converting, setConverting] = useState(false);
  const counts = todoCounts(todos);
  const canConvert = !!projectId && !!onTasksConverted;
  const selectedTodos = todos.filter((t) => selected.includes(t.id) && !t.taskCode && t.status !== 'done');

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };


  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="text-base font-semibold">待办</h2>
        <span className="text-xs text-muted-foreground">
          会上定下的事按三栏推：待办 → 待验收 → 已办
        </span>
        {counts.overdue > 0 && (
          <span className="text-[11px] text-rose-600 font-medium tabular-nums">{counts.overdue} 项逾期</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground tabular-nums">
            共 {todos.length} 项 · 已办 {counts.done}
          </span>
        </div>
      </div>

      {creating && (
        <TodoForm
          meetingOptions={meetingOptions}
          submitLabel="加到待办"
          onCancel={() => setCreating(false)}
          onSubmit={(input) => {
            if (onAdd(input) === false) return;
            setCreating(false);
            toast.success('已加到待办');
          }}
        />
      )}

      {selectedTodos.length > 0 && !converting && (
        <div className="flex items-center gap-2 flex-wrap rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <span className="text-xs">已选 {selectedTodos.length} 条待办</span>
          <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => setConverting(true)}>
            转成团队任务
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setSelected([])}>
            取消选择
          </Button>
          <span className="text-[11px] text-muted-foreground">生成后可在本机项目看板查看，待办状态单独维护</span>
        </div>
      )}

      {converting && projectId && (
        <ConvertForm
          todos={selectedTodos}
          projectId={projectId}
          onConverted={() => onTasksConverted?.()}
          onCancel={() => {
            setConverting(false);
            setSelected([]);
          }}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TODO_COLUMNS.map((col) => {
          const Icon = ICONS[col.key];
          const items = todos.filter((t) => t.status === col.key);
          return (
            <Card key={col.key} className="border-border/60">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`size-4 ${
                        col.key === 'todo' ? 'text-primary' : col.key === 'done' ? 'text-emerald-600' : 'text-muted-foreground'
                      }`}
                    />
                    <CardTitle className="text-sm font-semibold">{col.label}</CardTitle>
                    <span className="text-xs text-muted-foreground tabular-nums">{items.length}</span>
                  </div>
                  {col.key === 'todo' && (
                    <button
                      type="button"
                      title="新增一条待办"
                      className="text-muted-foreground hover:text-primary transition-colors"
                      onClick={() => setCreating(true)}
                    >
                      <Plus className="size-4" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">{col.hint}</p>
              </CardHeader>
              <CardContent className="pt-0 space-y-2">
                {items.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border/60 py-6 text-center text-xs text-muted-foreground">
                    {col.key === 'todo' ? '还没有待办，点右上「+」加一条' : `暂无${col.label}`}
                  </div>
                ) : (
                  items.map((t) => {
                    const overdue = isTodoOverdue(t);
                    if (editingId === t.id) {
                      return (
                        <TodoForm
                          key={t.id}
                          initial={{
                            title: t.title,
                            owner: t.owner,
                            dueAt: t.dueAt,
                            source: t.source,
                            note: t.note,
                            status: t.status,
                          }}
                          meetingOptions={meetingOptions}
                          submitLabel="保存"
                          onCancel={() => setEditingId(null)}
                          onSubmit={(input) => {
                            if (onUpdate(t.id, input) === false) return;
                            setEditingId(null);
                            toast.success('已保存');
                          }}
                          onDelete={() => {
                            if (!window.confirm(`删掉「${t.title}」这条待办？`)) return;
                            if (onDelete(t.id) === false) return;
                            setEditingId(null);
                          }}
                        />
                      );
                    }
                    return (
                      <div
                        key={t.id}
                        className="rounded-lg border border-border/70 bg-background p-2.5 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          {canConvert && !t.taskCode && t.status !== 'done' && (
                            <input
                              type="checkbox"
                              className="mt-0.5 size-3.5 shrink-0 accent-primary"
                              checked={selected.includes(t.id)}
                              onChange={() => toggleSelect(t.id)}
                              title="选中后可转成团队任务"
                            />
                          )}
                          <p className="text-[13px] font-medium text-foreground leading-snug break-words flex-1">
                            {t.title}
                          </p>
                          <button
                            type="button"
                            title="编辑"
                            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                            onClick={() => setEditingId(t.id)}
                          >
                            <Pencil className="size-3" />
                          </button>
                        </div>

                        {t.taskCode && (
                          <p className="text-[11px] text-emerald-600 tabular-nums">已转本机任务 {t.taskCode}{projectId && <Link className="ml-2 underline" to={`/projects/${projectId}/board`}>打开项目看板</Link>}</p>
                        )}

                        {(t.owner || t.dueAt) && (
                          <p className="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
                            {t.owner && <span>{t.owner}</span>}
                            {t.dueAt && (
                              <span className={overdue ? 'text-rose-600 font-medium tabular-nums' : 'tabular-nums'}>
                                {t.dueAt}
                                {overdue && ' 逾期'}
                              </span>
                            )}
                          </p>
                        )}

                        {t.source && <p className="text-[11px] text-muted-foreground truncate">来源：{t.source}</p>}
                        {t.note && <p className="text-[11px] text-muted-foreground/80 break-words">{t.note}</p>}

                        <div className="flex items-center gap-1.5 pt-0.5">
                          {t.status === 'todo' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => onStatus(t.id, 'pending')}
                            >
                              提交验收
                            </Button>
                          )}
                          {t.status === 'pending' && (
                            <>
                              <Button size="sm" className="h-6 px-2 text-[11px]" onClick={() => onStatus(t.id, 'done')}>
                                验收通过
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px] gap-1"
                                onClick={() => onStatus(t.id, 'todo')}
                              >
                                <Undo2 className="size-3" />
                                退回
                              </Button>
                            </>
                          )}
                          {t.status === 'done' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px] gap-1 text-muted-foreground"
                              onClick={() => onStatus(t.id, 'todo')}
                            >
                              <X className="size-3" />
                              重开
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
