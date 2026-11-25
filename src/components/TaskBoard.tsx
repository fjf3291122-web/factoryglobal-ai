import { Plus, CalendarDays } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { PRIORITY_LABEL, TASK_COLUMNS, isOverdue, memberName } from '@/lib/team';
import type { ITask, TaskStatus } from '@/lib/team';

const PRIORITY_CLASS: Record<string, string> = {
  high: 'border-rose-500/40 bg-rose-500/10 text-rose-600',
  mid: 'border-amber-500/40 bg-amber-500/10 text-amber-600',
  low: 'border-border bg-muted/40 text-muted-foreground',
};

/** 负责人首字头像：没有真头像，用名字首字 + 稳定色 */
const AVATAR_COLORS = ['bg-sky-500', 'bg-amber-500', 'bg-emerald-500', 'bg-violet-500', 'bg-rose-500', 'bg-cyan-500'];

function Avatar({ name }: { name: string }) {
  if (!name) {
    return (
      <span className="size-6 rounded-full border border-dashed border-border text-[10px] text-muted-foreground flex items-center justify-center">
        ?
      </span>
    );
  }
  const hash = name.split('').reduce((n, ch) => n + ch.charCodeAt(0), 0);
  return (
    <span
      className={`size-6 rounded-full text-[11px] font-medium text-white flex items-center justify-center shrink-0 ${
        AVATAR_COLORS[hash % AVATAR_COLORS.length]
      }`}
      title={name}
    >
      {name.slice(0, 1)}
    </span>
  );
}

/** 四列看板：待开始 / 进行中 / 待验收 / 已完成 */
export default function TaskBoard({
  tasks,
  showProject = false,
  projectNameOf,
  onOpenTask,
  onAddInColumn,
  emptyText = '暂时没有任务',
}: {
  tasks: ITask[];
  showProject?: boolean;
  projectNameOf?: (projectId: string) => string;
  onOpenTask: (taskId: string) => void;
  onAddInColumn?: (status: TaskStatus) => void;
  emptyText?: string;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
      {TASK_COLUMNS.map((col) => {
        const list = tasks.filter((t) => t.status === col.key);
        return (
          <div key={col.key} className="rounded-xl border border-border/70 bg-card flex flex-col min-h-[180px]">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border/60">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`size-2 rounded-full shrink-0 ${col.dot}`} />
                <span className="text-sm font-medium text-foreground">{col.label}</span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{list.length}</span>
              </div>
              {onAddInColumn && (
                <button
                  type="button"
                  className="text-muted-foreground hover:text-primary transition-colors"
                  title={`在「${col.label}」加一条`}
                  onClick={() => onAddInColumn(col.key)}
                >
                  <Plus className="size-4" />
                </button>
              )}
            </div>

            <div className="p-2 space-y-2 flex-1">
              {list.length === 0 ? (
                <div className="h-full min-h-[110px] rounded-lg border border-dashed border-border/60 flex flex-col items-center justify-center gap-1 text-center px-3">
                  <p className="text-[11px] text-muted-foreground">{emptyText}</p>
                  {onAddInColumn && (
                    <button
                      type="button"
                      className="text-[11px] text-primary hover:underline"
                      onClick={() => onAddInColumn(col.key)}
                    >
                      加一条
                    </button>
                  )}
                </div>
              ) : (
                list.map((task) => {
                  const overdue = isOverdue(task);
                  const owner = memberName(task.ownerId);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      className="w-full text-left rounded-lg border border-border/70 bg-background p-2.5 space-y-1.5 hover:border-primary/50 hover:shadow-sm transition-all"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-muted-foreground">{task.code}</span>
                        <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${PRIORITY_CLASS[task.priority]}`}>
                          {PRIORITY_LABEL[task.priority]}
                        </Badge>
                      </div>

                      <p className="text-[13px] font-medium text-foreground leading-snug break-words">{task.title}</p>

                      {task.desc && (
                        <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">{task.desc}</p>
                      )}

                      {task.acceptance ? (
                        <p className="text-[11px] text-foreground/80 leading-relaxed line-clamp-2">
                          <span className="text-muted-foreground">完成标准：</span>
                          {task.acceptance}
                        </p>
                      ) : (
                        task.status === 'review' && (
                          <p className="text-[11px] text-amber-600 leading-relaxed">缺完成标准，验收前先补</p>
                        )
                      )}

                      {showProject && projectNameOf && (
                        <p className="text-[11px] text-primary/80 truncate">{projectNameOf(task.projectId)}</p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <Avatar name={owner} />
                        {task.dueAt && (
                          <span
                            className={`flex items-center gap-1 text-[11px] tabular-nums ${
                              overdue ? 'text-rose-600 font-medium' : 'text-muted-foreground'
                            }`}
                          >
                            <CalendarDays className="size-3" />
                            {task.dueAt.slice(5)}
                            {overdue && ' 逾期'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
