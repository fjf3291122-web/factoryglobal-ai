import { useState } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import { Users, FolderKanban, ListTodo, ArrowRight, CalendarDays, Target, Copy } from 'lucide-react';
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
import MembersDialog from '@/components/MembersDialog';
import { loadProjects, setProjectMembers, setProjectTargetDate } from '@/lib/projects';
import { SAMPLE_PROJECT, isSampleProjectId } from '@/lib/sample';
import { categoryLabelOf, listAllCategories } from '@/lib/categories';
import {
  MEMBER_ROLE_OPTIONS,
  latestProjectLog,
  listMembers,
  listTasks,
  projectTaskStats,
} from '@/lib/team';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

/**
 * 团队工作台 · 项目板
 * 一屏看到：哪些项目在跑、谁参与、进度到哪、最近一条进展、目标日期。
 * 只读本地数据，不涉及权限（权限体系属于第二刀，要接后端才谈）。
 */
export default function TeamBoardPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState(() => loadProjects());
  const [members, setMembers] = useState(() => listMembers());
  const [catFilter, setCatFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [membersOpen, setMembersOpen] = useState(false);
  const [manageId, setManageId] = useState<string | null>(null);
  const [draftMemberIds, setDraftMemberIds] = useState<string[]>([]);
  const [draftTarget, setDraftTarget] = useState('');

  const refresh = () => {
    setProjects(loadProjects());
    setMembers(listMembers());
  };

  const allTasks = listTasks();
  const openTasks = allTasks.filter((t) => t.status !== 'done').length;

  const tops = listAllCategories().filter((c) => !c.parentId);
  const allCats = listAllCategories();

  /** 名册里实际用到的角色：按预设口径排序，自定义的排在后面 */
  const usedRoles: string[] = [];
  for (const opt of MEMBER_ROLE_OPTIONS) {
    if (members.some((m) => m.roles.includes(opt))) usedRoles.push(opt);
  }
  for (const m of members) {
    for (const r of m.roles) {
      if (!usedRoles.includes(r)) usedRoles.push(r);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const roleMembers = roleFilter ? members.filter((m) => m.roles.includes(roleFilter)) : [];

  const filtered = projects.filter((p) => {
    if (catFilter) {
      if (!p.categoryId) return false;
      const hit =
        p.categoryId === catFilter || allCats.find((c) => c.id === p.categoryId)?.parentId === catFilter;
      if (!hit) return false;
    }
    if (roleFilter) {
      const ids = roleMembers.map((m) => m.id);
      return (p.memberIds || []).some((id) => ids.includes(id));
    }
    return true;
  });

  /**
   * 示例项目写在代码里，不进本地数据：放在列表最前面，让新环境一打开就有团队效果可看。
   * 筛选时跟本地项目走同一套规则（品类、角色），筛没了就藏起来。
   */
  const sampleVisible = (() => {
    const p = SAMPLE_PROJECT;
    if (catFilter) {
      if (!p.categoryId) return false;
      const hit =
        p.categoryId === catFilter ||
        allCats.find((c) => c.id === p.categoryId)?.parentId === catFilter;
      if (!hit) return false;
    }
    if (roleFilter) {
      const ids = roleMembers.map((m) => m.id);
      if (!(p.memberIds || []).some((id) => ids.includes(id))) return false;
    }
    return true;
  })();

  const shown = sampleVisible ? [SAMPLE_PROJECT, ...filtered] : filtered;

  const openManage = (projectId: string) => {
    const p = projects.find((x) => x.id === projectId);
    setDraftMemberIds(p?.memberIds || []);
    setDraftTarget(p?.targetDate || '');
    setManageId(projectId);
  };

  const saveManage = () => {
    if (!manageId) return;
    setProjectMembers(manageId, draftMemberIds);
    setProjectTargetDate(manageId, draftTarget);
    setManageId(null);
    refresh();
    toast.success('成员与目标日期已保存');
  };

  const exportForSharing = () => {
    const payload = { projects: projects.map((p) => ({ id: p.id, name: p.name, memberIds: p.memberIds || [] })), members: members.filter((m) => !m.isSample).map(({ id, name }) => ({ id, name })), tasks: listTasks() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = '团队共享迁移.json'; link.click(); URL.revokeObjectURL(url);
  };

  const currentManageProject = projects.find((p) => p.id === manageId);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-sm mb-2">
            <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
              工作台概况
            </NavLink>
            <span className="text-muted-foreground">/</span>
            <span className="text-foreground font-medium">团队工作台</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">团队工作台</h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            以项目为中心，看见分工、进度和下一步。项目挂上人，任务才有负责人。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportForSharing}>导出共享迁移文件</Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setMembersOpen(true)}>
            <Users className="size-4" />
            成员名册
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => navigate('/team/my-tasks')}>
            <ListTodo className="size-4" />
            我的任务
          </Button>
        </div>
      </div>

      {/* 统计 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: '共享项目', value: projects.length + 1, unit: '个', icon: FolderKanban },
          { label: '未完成任务', value: openTasks, unit: '项', icon: ListTodo },
          { label: '成员', value: members.length, unit: '人', icon: Users },
          {
            label: '已逾期',
            value: allTasks.filter((t) => t.dueAt && t.status !== 'done' && t.dueAt < new Date().toISOString().slice(0, 10)).length,
            unit: '项',
            icon: Target,
          },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardContent className="p-3.5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-bold tabular-nums leading-tight">
                    {s.value}
                    <span className="text-xs font-normal text-muted-foreground ml-1">{s.unit}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{s.label}</p>
                </div>
                <Icon className="size-4 text-muted-foreground/50 shrink-0" />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 角色筛选 */}
      {usedRoles.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted-foreground">角色</span>
            <button
              type="button"
              onClick={() => setRoleFilter('')}
              className={`h-7 px-2.5 rounded-full text-xs border transition-colors ${
                roleFilter === ''
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:border-primary/50'
              }`}
            >
              全部
            </button>
            {usedRoles.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(roleFilter === r ? '' : r)}
                className={`h-7 px-2.5 rounded-full text-xs border transition-colors ${
                  roleFilter === r
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:border-primary/50'
                }`}
              >
                {r}
                <span className="ml-1 opacity-60">
                  {members.filter((m) => m.roles.includes(r)).length}
                </span>
              </button>
            ))}
          </div>

          {roleFilter && (
            <Card>
              <CardContent className="p-3.5 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold">{roleFilter}</p>
                  <span className="text-[11px] text-muted-foreground">
                    {roleMembers.length} 人 · 下面只显示他们参与的项目
                  </span>
                </div>
                {roleMembers.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    名册里还没人挂这个角色，去「成员名册」加标签。
                  </p>
                ) : (
                  <div className="space-y-1">
                    {roleMembers.map((m) => {
                      const mine = allTasks.filter((t) => t.ownerId === m.id);
                      const open = mine.filter((t) => t.status !== 'done');
                      const overdue = open.filter((t) => t.dueAt && t.dueAt < today).length;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          title={`看「${m.name}」名下的任务`}
                          onClick={() => navigate(`/team/my-tasks?owner=${m.id}`)}
                          className="w-full flex items-center justify-between gap-2 text-xs rounded-md px-1 -mx-1 py-1 hover:bg-muted/40 transition-colors text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className="size-5 rounded-full bg-primary/10 text-primary text-[10px] flex items-center justify-center shrink-0">
                              {m.name.slice(0, 1)}
                            </span>
                            <span className="truncate">{m.name}</span>
                            {m.roles.length > 1 && (
                              <span className="text-[10px] text-muted-foreground truncate">
                                兼 {m.roles.slice(1).join('、')}
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] tabular-nums shrink-0">
                            未完成 <span className="font-semibold text-foreground">{open.length}</span> 项
                            {overdue > 0 && <span className="text-rose-600 ml-1.5">逾期 {overdue}</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 品类筛选 */}
      {tops.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">品类</span>
          <button
            type="button"
            onClick={() => setCatFilter('')}
            className={`h-7 px-2.5 rounded-full text-xs border transition-colors ${
              catFilter === '' ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:border-primary/50'
            }`}
          >
            全部
          </button>
          {tops.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(catFilter === c.id ? '' : c.id)}
              className={`h-7 px-2.5 rounded-full text-xs border transition-colors ${
                catFilter === c.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:border-primary/50'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* 项目卡 */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-semibold">共享项目</h2>
          <p className="text-[11px] text-muted-foreground">你的项目存在本机浏览器里（换设备看不到）；第一张是代码内置的示例，只读，随时可翻</p>
        </div>

        {shown.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 py-14 flex flex-col items-center gap-2 text-center">
            <FolderKanban className="size-7 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              {projects.length === 0
                ? '还没有项目，先去工作台概况建一个'
                : roleFilter
                  ? `挂着「${roleFilter}」的人还没进任何项目，去项目卡的「成员与目标」把人勾上`
                  : '这个品类下还没有项目'}
            </p>
            {projects.length === 0 && (
              <Button size="sm" variant="outline" className="mt-1" onClick={() => navigate('/')}>
                去工作台概况
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {shown.map((p) => {
              const stats = projectTaskStats(p.id);
              const recent = latestProjectLog(p.id);
              const pMembers = members.filter((m) => (p.memberIds || []).includes(m.id));
              return (
                <Card
                  key={p.id}
                  tabIndex={0}
                  role="button"
                  className="h-full cursor-pointer transition-all hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => navigate(`/projects/${p.id}/board`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/projects/${p.id}/board`);
                    }
                  }}
                >
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-foreground truncate">{p.name}</h3>
                          <Badge variant="outline" className="text-[11px] font-normal">
                            {categoryLabelOf(p.categoryId) || '未归类'}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {isSampleProjectId(p.id)
                            ? '代码内置示例 · 只读，改动不保存'
                            : `更新于 ${formatDistanceToNow(p.updatedAt, { addSuffix: true, locale: zhCN })}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        title="进入项目看板"
                        className="text-primary hover:text-primary/80 transition-colors shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/projects/${p.id}/board`);
                        }}
                      >
                        <ArrowRight className="size-4" />
                      </button>
                    </div>

                    {/* 成员 */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {pMembers.length === 0 ? (
                        <span className="text-[11px] text-muted-foreground">还没挂成员</span>
                      ) : (
                        pMembers.map((m) => (
                          <span
                            key={m.id}
                            className="h-6 px-2 rounded-full bg-muted/60 text-[11px] text-foreground flex items-center gap-1"
                          >
                            {m.name}
                          </span>
                        ))
                      )}
                      {isSampleProjectId(p.id) ? (
                        <span className="h-6 px-1.5 text-[11px] text-muted-foreground">
                          示例项目 · 成员固定
                        </span>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                          onClick={(e) => {
                            e.stopPropagation();
                            openManage(p.id);
                          }}
                        >
                          成员与目标
                        </Button>
                      )}
                    </div>

                    {/* 进度 */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground tabular-nums">
                          {stats.done} / {stats.total} 项已完成
                        </span>
                        <span className="font-semibold tabular-nums text-primary">{stats.pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary transition-all" style={{ width: `${stats.pct}%` }} />
                      </div>
                    </div>

                    {/* 最近进展 */}
                    <div className="rounded-lg bg-muted/25 px-2.5 py-2 min-h-[52px]">
                      {recent ? (
                        <p className="text-[11px] text-foreground leading-relaxed line-clamp-2">
                          <span className="text-muted-foreground tabular-nums mr-1.5">{recent.at}</span>
                          {recent.text}
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">还没有进展记录，进任务即可补。</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="size-3" />
                        目标 {p.targetDate ? p.targetDate : '未设定'}
                      </span>
                      {stats.overdue > 0 && <span className="text-rose-600 font-medium">{stats.overdue} 项逾期</span>}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <MembersDialog open={membersOpen} onOpenChange={setMembersOpen} onChanged={refresh} />

      {/* 成员与目标日期 */}
      <Dialog open={!!manageId} onOpenChange={(v) => !v && setManageId(null)}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <DialogTitle>成员与目标日期</DialogTitle>
            <DialogDescription>
              「{currentManageProject?.name}」· 勾上谁参与，任务就能指派给谁。这里只是分工记录，不代表访问权限。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label>项目成员</Label>
              {members.length === 0 ? (
                <p className="text-xs text-muted-foreground">名册还没人，先关掉这里去「成员名册」加人。</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {members.map((m) => {
                    const checked = draftMemberIds.includes(m.id);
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
                            setDraftMemberIds((ids) =>
                              e.target.checked ? [...ids, m.id] : ids.filter((x) => x !== m.id),
                            )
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
              <Label htmlFor="team-target">目标日期</Label>
              <Input
                id="team-target"
                type="date"
                value={draftTarget}
                onChange={(e) => setDraftTarget(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setManageId(null)}>
              取消
            </Button>
            <Button onClick={saveManage}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 本机数据边界说明 */}
      <div className="rounded-xl border border-border/60 bg-muted/20 p-3 flex items-start gap-2">
        <Copy className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          这里仍是本机版。需要多人协同时，使用「导出共享迁移文件」导出项目名称、成员和任务，再由管理员在共享入口导入；本机原数据不会被删除。
        </p>
      </div>
    </div>
  );
}
