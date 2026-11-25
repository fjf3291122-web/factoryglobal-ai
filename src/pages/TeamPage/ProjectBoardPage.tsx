import { useState } from 'react';
import { useNavigate, useParams, NavLink } from 'react-router-dom';
import { ArrowLeft, CalendarDays, FileText, LayoutGrid, Plus, Target, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import TaskBoard from '@/components/TaskBoard';
import TaskDialog from '@/components/TaskDialog';
import WeeklyReportPanel from '@/components/WeeklyReportPanel';
import { getProjectById, setProjectMembers, setProjectTargetDate } from '@/lib/projects';
import { categoryLabelOf } from '@/lib/categories';
import {
  PRIORITY_LABEL,
  TASK_PRIORITIES,
  isOverdue,
  listMembers,
  listTasks,
  memberProgress,
  projectTaskStats,
  todayText,
} from '@/lib/team';
import type { TaskStatus } from '@/lib/team';

const SELECT_CLASS =
  'h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function shiftDays(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00`);
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 项目内 · 任务看板（团队工作台的项目视图） */
export default function ProjectBoardPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState(() => getProjectById(id));
  const [ownerFilter, setOwnerFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [taskId, setTaskId] = useState<string | undefined>(undefined);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [createStatus, setCreateStatus] = useState<TaskStatus>('todo');
  const [memberOpen, setMemberOpen] = useState(false);
  const [draftMembers, setDraftMembers] = useState<string[]>([]);
  const [draftTarget, setDraftTarget] = useState('');
  const [view, setView] = useState<'board' | 'weekly'>('board');
  const [, setTick] = useState(0);

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">项目不存在</div>;
  }

  const members = listMembers();
  const allTasks = listTasks(id);
  const stats = projectTaskStats(id);
  const today = todayText();
  const in7 = shiftDays(today, 7);
  const projectMembers = members.filter((m) => (project.memberIds || []).includes(m.id));

  const filtered = allTasks.filter((t) => {
    if (ownerFilter === '__none__') {
      if (t.ownerId) return false;
    } else if (ownerFilter && t.ownerId !== ownerFilter) {
      return false;
    }
    if (priorityFilter && t.priority !== priorityFilter) return false;
    if (dateFilter === 'today' && t.dueAt !== today) return false;
    if (dateFilter === 'week' && !(t.dueAt && t.dueAt >= today && t.dueAt <= in7)) return false;
    if (dateFilter === 'overdue' && !isOverdue(t)) return false;
    return true;
  });

  const refresh = () => {
    setProject(getProjectById(id));
    setTick((n) => n + 1);
  };

  const openMembers = () => {
    setDraftMembers(project.memberIds || []);
    setDraftTarget(project.targetDate || '');
    setMemberOpen(true);
  };

  const saveMembers = () => {
    setProjectMembers(id, draftMembers);
    setProjectTargetDate(id, draftTarget);
    setMemberOpen(false);
    refresh();
    toast.success('已更新成员与目标日期');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-sm mb-2 flex-wrap">
            <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
              工作台概况
            </NavLink>
            <span className="text-muted-foreground">/</span>
            <NavLink to="/team" className="text-muted-foreground hover:text-foreground transition-colors">
              团队工作台
            </NavLink>
            <span className="text-muted-foreground">/</span>
            <span className="text-foreground font-medium">{project.name}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-foreground">{project.name}</h1>
            <Badge variant="outline" className="text-[11px] font-normal">
              {categoryLabelOf(project.categoryId) || '未归类'}
            </Badge>
          </div>
          <div className="flex items-center gap-4 mt-1.5 text-[11px] text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1">
              <Target className="size-3" />
              目标 {project.targetDate || '未设定'}
            </span>
            <span className="flex items-center gap-1">
              <Users className="size-3" />
              {projectMembers.length} 人参与
            </span>
            <span>进度按「已完成任务 / 全部任务」算</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {view === 'board' && (
            <>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={openMembers}>
                <Users className="size-4" />
                成员与目标
              </Button>
              <Button
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  setTaskId(undefined);
                  setCreateStatus('todo');
                  setDialogOpen(true);
                }}
              >
                <Plus className="size-4" />
                新建任务
              </Button>
            </>
          )}
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${id}`)}>
            <ArrowLeft className="size-4" />
            返回项目
          </Button>
        </div>
      </div>

      {/* 视图切换：任务看板 / 对外周报 */}
      <div className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5">
        {[
          { key: 'board' as const, label: '任务看板', icon: LayoutGrid },
          { key: 'weekly' as const, label: '对外周报', icon: FileText },
        ].map((v) => {
          const active = view === v.key;
          return (
            <button
              key={v.key}
              type="button"
              onClick={() => setView(v.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-colors ${
                active ? 'bg-background text-foreground shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <v.icon className="size-3.5" />
              {v.label}
            </button>
          );
        })}
      </div>

      {view === 'weekly' ? (
        <WeeklyReportPanel projectId={id} projectName={project.name} onChanged={refresh} />
      ) : (
        <>
      {/* 成员与进展 */}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">项目成员与进展</h2>
        {projectMembers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/70 px-3 py-3 text-xs text-muted-foreground">
            还没挂成员。点右上「成员与目标」勾上参与的人，任务才能指派负责人。
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {projectMembers.map((m) => {
              const p = memberProgress(id, m.id);
              return (
                <div key={m.id} className="rounded-lg border border-border/70 bg-card px-3 py-2.5 space-y-1">
                  <p className="text-sm font-medium text-foreground truncate">{m.name}</p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    负责 {p.assigned} 项 · 已完成 {p.done} 项
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 统计 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: '全部任务', value: stats.total },
          { label: '正在进行', value: stats.doing + stats.review },
          { label: '已完成', value: stats.done },
          { label: '已逾期', value: stats.overdue, danger: stats.overdue > 0 },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-3.5">
              <p className={`text-lg font-bold tabular-nums leading-tight ${s.danger ? 'text-rose-600' : ''}`}>
                {s.value}
                <span className="text-xs font-normal text-muted-foreground ml-1">项</span>
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 筛选 */}
      <div className="flex items-center gap-2 flex-wrap">
        <select className={SELECT_CLASS} data-sample-live="true" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
          <option value="">全部负责人</option>
          {(projectMembers.length > 0 ? projectMembers : members).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
          <option value="__none__">未指派</option>
        </select>
        <select className={SELECT_CLASS} data-sample-live="true" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="">全部优先级</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}优先级
            </option>
          ))}
        </select>
        <select className={SELECT_CLASS} data-sample-live="true" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
          <option value="">全部日期</option>
          <option value="today">今天截止</option>
          <option value="week">未来 7 天</option>
          <option value="overdue">已经逾期</option>
        </select>
        {(ownerFilter || priorityFilter || dateFilter) && (
          <button
            type="button"
            className="text-[11px] text-muted-foreground hover:text-foreground underline"
            onClick={() => {
              setOwnerFilter('');
              setPriorityFilter('');
              setDateFilter('');
            }}
          >
            清除筛选
          </button>
        )}
        {filtered.length !== allTasks.length && (
          <span className="text-[11px] text-muted-foreground">
            筛出 {filtered.length} / {allTasks.length} 项
          </span>
        )}
        <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
          <CalendarDays className="size-3" />
          {today}
        </span>
      </div>

      {allTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 py-14 flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-muted-foreground">还没有任务，先给这个项目建第一条</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-1 gap-1.5"
            onClick={() => {
              setTaskId(undefined);
              setCreateStatus('todo');
              setDialogOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            新建任务
          </Button>
        </div>
      ) : (
        <TaskBoard
          tasks={filtered}
          onOpenTask={(tid) => {
            setTaskId(tid);
            setDialogOpen(true);
          }}
          onAddInColumn={(status) => {
            setTaskId(undefined);
            setCreateStatus(status);
            setDialogOpen(true);
          }}
        />
      )}
        </>
      )}

      {/* 成员与目标日期 */}
      <Dialog open={memberOpen} onOpenChange={setMemberOpen}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <DialogTitle>成员与目标日期</DialogTitle>
            <DialogDescription>
              勾上参与这个项目的人；这里只记分工，不代表访问权限（权限要等接后端后才能做）。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label>项目成员</Label>
              {members.length === 0 ? (
                <p className="text-xs text-muted-foreground">名册还没人。先到「团队工作台 → 成员名册」加人。</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {members.map((m) => {
                    const checked = draftMembers.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 cursor-pointer text-sm transition-colors ${
                          checked ? 'border-primary/50 bg-primary/5' : 'border-border'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          className="size-3.5 accent-primary"
                          onChange={(e) =>
                            setDraftMembers((ids) => (e.target.checked ? [...ids, m.id] : ids.filter((x) => x !== m.id)))
                          }
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="board-target">目标日期</Label>
              <Input id="board-target" type="date" value={draftTarget} onChange={(e) => setDraftTarget(e.target.value)} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setMemberOpen(false)}>
              取消
            </Button>
            <Button onClick={saveMembers}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TaskDialog
        projectId={id}
        taskId={taskId}
        initialStatus={createStatus}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onChanged={refresh}
      />
    </div>
  );
}
