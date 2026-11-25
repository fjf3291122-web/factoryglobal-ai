import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PRIORITY_LABEL, STATUS_LABEL, TASK_COLUMNS, TASK_PRIORITIES, addTaskLog, createTask, deleteTask, deleteTaskLog, getTask, listMembers, todayText, updateTask } from '@/lib/team';
import type { ITask, TaskPriority, TaskStatus } from '@/lib/team';

type Draft = {
  title: string;
  desc: string;
  acceptance: string;
  status: TaskStatus;
  priority: TaskPriority;
  ownerId: string;
  startAt: string;
  dueAt: string;
};

const emptyDraft = (status: TaskStatus): Draft => ({
  title: '',
  desc: '',
  acceptance: '',
  status,
  priority: 'mid',
  ownerId: '',
  startAt: todayText(),
  dueAt: '',
});

/**
 * 任务弹层：新建与编辑共用。
 * 编辑态额外带「进展记录」——一条日期 + 一句话，最新的在上。
 */
export default function TaskDialog({
  projectId,
  taskId,
  open,
  onOpenChange,
  onChanged,
  initialStatus = 'todo',
}: {
  projectId: string;
  taskId?: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onChanged: () => void;
  initialStatus?: TaskStatus;
}) {
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(initialStatus));
  const [task, setTask] = useState<ITask | undefined>(undefined);
  const [logDate, setLogDate] = useState(todayText());
  const [logText, setLogText] = useState('');
  const members = listMembers();

  useEffect(() => {
    if (!open) return;
    if (taskId) {
      const t = getTask(taskId);
      setTask(t);
      setDraft(
        t
          ? {
              title: t.title,
              desc: t.desc,
              acceptance: t.acceptance || '',
              status: t.status,
              priority: t.priority,
              ownerId: t.ownerId,
              startAt: t.startAt,
              dueAt: t.dueAt,
            }
          : emptyDraft(initialStatus),
      );
    } else {
      setTask(undefined);
      setDraft(emptyDraft(initialStatus));
    }
    setLogDate(todayText());
    setLogText('');
  }, [open, taskId, initialStatus]);

  const save = () => {
    if (!draft.title.trim()) {
      toast.error('任务标题不能空');
      return;
    }
    if (task) {
      updateTask({
        ...task,
        title: draft.title.trim(),
        desc: draft.desc.trim(),
        acceptance: draft.acceptance.trim(),
        status: draft.status,
        priority: draft.priority,
        ownerId: draft.ownerId,
        startAt: draft.startAt,
        dueAt: draft.dueAt,
      });
      const fresh = getTask(task.id);
      setTask(fresh);
      toast.success('任务已保存');
    } else {
      createTask({
        projectId,
        title: draft.title,
        desc: draft.desc,
        acceptance: draft.acceptance,
        priority: draft.priority,
        ownerId: draft.ownerId,
        startAt: draft.startAt,
        dueAt: draft.dueAt,
      });
      toast.success('任务已创建');
      onOpenChange(false);
    }
    onChanged();
  };

  const submitLog = () => {
    if (!task) return;
    if (!logText.trim()) {
      toast.error('写一句话再记');
      return;
    }
    const next = addTaskLog(task.id, logDate || todayText(), logText);
    if (next) setTask(next);
    setLogText('');
    toast.success('进展已记下');
    onChanged();
  };

  const removeLog = (logId: string) => {
    if (!task) return;
    const next = deleteTaskLog(task.id, logId);
    if (next) setTask(next);
    onChanged();
  };

  const remove = () => {
    if (!task) return;
    if (!window.confirm(`删除任务「${task.title}」？进展记录会一起删掉。`)) return;
    deleteTask(task.id);
    toast.success('任务已删除');
    onOpenChange(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[620px] max-h-[86vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {task ? (
              <>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {task.code}
                </Badge>
                <span className="truncate">{task.title || '未命名任务'}</span>
              </>
            ) : (
              '新建任务'
            )}
          </DialogTitle>
          <DialogDescription>
            {task
              ? '状态、负责人、日期都可以在这里改；进展记录一行一条，交接时直接翻这里。'
              : '任务编号自动生成（TP-序号），建完可以随时改状态、补进展。'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">任务标题</Label>
            <Input
              id="task-title"
              value={draft.title}
              placeholder="例：改完账号矩阵，开通 3 个 TK 号"
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc">一句话说明（可空）</Label>
            <Textarea
              id="task-desc"
              value={draft.desc}
              placeholder="要做什么、交什么，别超过两行"
              className="min-h-[64px] text-sm"
              onChange={(e) => setDraft({ ...draft, desc: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-acceptance">完成标准（怎么算做完）</Label>
            <Textarea
              id="task-acceptance"
              value={draft.acceptance}
              placeholder="例：3 条 TK 视频各过 5000 播放；或「客户收到报价单并回复确认」"
              className="min-h-[64px] text-sm"
              onChange={(e) => setDraft({ ...draft, acceptance: e.target.value })}
            />
            <p className="text-[11px] text-muted-foreground">
              写数量、交付物或通过条件，别写「做好就行」；留空也能存，但进「待验收」时会提示补。
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-status">状态</Label>
              <select
                id="task-status"
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as TaskStatus })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {TASK_COLUMNS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-priority">优先级</Label>
              <select
                id="task-priority"
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: e.target.value as TaskPriority })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-owner">负责人</Label>
              <select
                id="task-owner"
                value={draft.ownerId}
                onChange={(e) => setDraft({ ...draft, ownerId: e.target.value })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">未指派</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.roles[0] ? `${m.name} · ${m.roles[0]}` : m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-due">截止日期</Label>
              <Input
                id="task-due"
                type="date"
                value={draft.dueAt}
                onChange={(e) => setDraft({ ...draft, dueAt: e.target.value })}
              />
            </div>
          </div>

          {task && (
            <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
              <p className="text-xs font-medium text-foreground">进展记录 {task.logs.length > 0 && `· ${task.logs.length} 条`}</p>

              <div className="flex items-end gap-2">
                <div className="w-[132px] shrink-0 space-y-1">
                  <Label htmlFor="log-date" className="text-[11px] text-muted-foreground">
                    日期
                  </Label>
                  <Input
                    id="log-date"
                    type="date"
                    value={logDate}
                    className="h-8 text-xs"
                    onChange={(e) => setLogDate(e.target.value)}
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <Label htmlFor="log-text" className="text-[11px] text-muted-foreground">
                    这次做了什么
                  </Label>
                  <Input
                    id="log-text"
                    value={logText}
                    placeholder="例：封面换成双语版，主标题上移"
                    className="h-8 text-xs"
                    onChange={(e) => setLogText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitLog();
                    }}
                  />
                </div>
                <Button size="sm" className="h-8 gap-1" onClick={submitLog}>
                  <Plus className="size-3.5" />
                  记一条
                </Button>
              </div>

              {task.logs.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">还没有进展记录。</p>
              ) : (
                <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                  {task.logs.map((l) => (
                    <div key={l.id} className="flex items-start gap-2 text-xs">
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">{l.at}</span>
                      <span className="flex-1 text-foreground break-words">{l.text}</span>
                      <button
                        type="button"
                        title="删掉这条"
                        className="shrink-0 text-muted-foreground hover:text-destructive transition-colors"
                        onClick={() => removeLog(l.id)}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <div>
            {task && (
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive gap-1.5" onClick={remove}>
                <Trash2 className="size-3.5" />
                删除任务
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              关闭
            </Button>
            <Button onClick={save}>{task ? '保存修改' : '创建任务'}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const taskStatusLabel = (s: TaskStatus) => STATUS_LABEL[s];
