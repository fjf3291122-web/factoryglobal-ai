import { useState } from 'react';
import { useNavigate, NavLink, useSearchParams } from 'react-router-dom';
import { ArrowLeft, LayoutGrid, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import TaskBoard from '@/components/TaskBoard';
import TaskDialog from '@/components/TaskDialog';
import { loadProjects } from '@/lib/projects';
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_PRIORITIES,
  isOverdue,
  listMembers,
  listTasks,
  memberName,
  todayText,
} from '@/lib/team';
import type { TaskPriority } from '@/lib/team';

function shiftDays(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00`);
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const SELECT_CLASS =
  'h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** 团队工作台 · 我的任务：跨项目汇总，看板 / 列表两种看法 */
export default function MyTasksPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [view, setView] = useState<'board' | 'list'>('board');
  const [ownerFilter, setOwnerFilter] = useState(() => searchParams.get('owner') || '');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [taskId, setTaskId] = useState<string | undefined>(undefined);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [, setTick] = useState(0);

  const projects = loadProjects();
  const members = listMembers();
  const allTasks = listTasks();
  const today = todayText();
  const in7 = shiftDays(today, 7);
  const projectNameOf = (id: string) => projects.find((p) => p.id === id)?.name || '未知项目';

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

  const stats = {
    total: allTasks.length,
    doing: allTasks.filter((t) => t.status === 'doing').length,
    done: allTasks.filter((t) => t.status === 'done').length,
    overdue: allTasks.filter(isOverdue).length,
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-sm mb-2">
            <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
              工作台概况
            </NavLink>
            <span className="text-muted-foreground">/</span>
            <NavLink to="/team" className="text-muted-foreground hover:text-foreground transition-colors">
              团队工作台
            </NavLink>
            <span className="text-muted-foreground">/</span>
            <span className="text-foreground font-medium">我的任务</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">我的任务</h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            跨项目汇总，任务卡带项目名。单机版里所有任务都算你的，接了后端后这里只显示指派给你的。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate('/team')}>
            <ArrowLeft className="size-4" />
            返回项目板
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: '全部任务', value: stats.total },
          { label: '正在进行', value: stats.doing },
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

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <select className={SELECT_CLASS} value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
            <option value="">全部负责人</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            <option value="__none__">未指派</option>
          </select>
          <select className={SELECT_CLASS} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="">全部优先级</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}优先级
              </option>
            ))}
          </select>
          <select className={SELECT_CLASS} value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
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
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => setView('board')}
            className={`h-7 px-2 rounded-md text-xs flex items-center gap-1 transition-colors ${
              view === 'board' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LayoutGrid className="size-3.5" />
            看板
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`h-7 px-2 rounded-md text-xs flex items-center gap-1 transition-colors ${
              view === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <List className="size-3.5" />
            列表
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 py-14 flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-muted-foreground">
            {allTasks.length === 0 ? '还没有任务，去项目看板加第一条' : '这组筛选下没有任务'}
          </p>
          {allTasks.length === 0 && projects.length > 0 && (
            <Button size="sm" variant="outline" className="mt-1" onClick={() => navigate(`/projects/${projects[0].id}/board`)}>
              去第一个项目的看板
            </Button>
          )}
        </div>
      ) : view === 'board' ? (
        <TaskBoard
          tasks={filtered}
          showProject
          projectNameOf={projectNameOf}
          onOpenTask={(id) => {
            setTaskId(id);
            setDialogOpen(true);
          }}
        />
      ) : (
        <div className="rounded-xl border border-border/70 overflow-hidden">
          <div className="hidden md:grid grid-cols-[86px_1fr_100px_80px_100px] gap-3 px-3 py-2 bg-muted/30 text-[11px] text-muted-foreground border-b border-border/60">
            <span>编号</span>
            <span>任务 / 项目</span>
            <span>负责人</span>
            <span>优先级</span>
            <span>截止</span>
          </div>
          {filtered.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTaskId(t.id);
                setDialogOpen(true);
              }}
              className="w-full grid grid-cols-1 md:grid-cols-[86px_1fr_100px_80px_100px] gap-1 md:gap-3 px-3 py-2.5 text-left border-b border-border/50 last:border-b-0 hover:bg-muted/20 transition-colors"
            >
              <span className="font-mono text-[11px] text-muted-foreground">{t.code}</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-foreground truncate">{t.title}</span>
                <span className="block text-[11px] text-muted-foreground truncate">
                  {projectNameOf(t.projectId)} · {STATUS_LABEL[t.status]}
                </span>
              </span>
              <span className="text-xs text-foreground truncate">
                {memberName(t.ownerId) || <span className="text-muted-foreground">未指派</span>}
              </span>
              <span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                  {PRIORITY_LABEL[t.priority]}
                </Badge>
              </span>
              <span className={`text-[11px] tabular-nums ${isOverdue(t) ? 'text-rose-600 font-medium' : 'text-muted-foreground'}`}>
                {t.dueAt || '未设'}
              </span>
            </button>
          ))}
        </div>
      )}

      <TaskDialog
        projectId={allTasks.find((t) => t.id === taskId)?.projectId || ''}
        taskId={taskId}
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) setTick((n) => n + 1);
        }}
        onChanged={() => setTick((n) => n + 1)}
      />
    </div>
  );
}
