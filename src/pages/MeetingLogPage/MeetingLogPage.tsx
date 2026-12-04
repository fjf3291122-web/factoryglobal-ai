import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import {
  ClipboardList,
  CalendarDays,
  GitCompare,
  Info,
  Check,
  ArrowLeft,
  Link2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { appendConfirmed } from '@/lib/meetingCandidates';
import type { MeetingCandidate } from '@/lib/types';
import { getProjectById, updateProject } from '@/lib/projects';
import { deleteMeeting, linkMeeting } from '@/lib/meetings';
import TodoBoard from '@/components/TodoBoard';
import { addTodo, deleteTodo, listTodos, setTodoStatus, updateTodo } from '@/lib/todos';
import type { IAuxRecord, IProject, TodoStatus } from '@/lib/types';
import RecordSection, { type IRecordFieldDef } from './RecordSection';

/** 会议台账字段 */
const MEETING_FIELDS: IRecordFieldDef[] = [
  { key: 'title', label: '会议主题', placeholder: '周会 / 临时沟通 / 客户来访…' },
  { key: 'date', label: '日期', type: 'date' },
  { key: 'attendees', label: '参会人', placeholder: '老板 / 我 / 运营…' },
  { key: 'agenda', label: '议题', type: 'textarea', placeholder: '这次会聊了什么', full: true },
  { key: 'conclusion', label: '结论', type: 'textarea', placeholder: '定下来的事', full: true },
  { key: 'todos', label: '待办事项', type: 'textarea', placeholder: '谁负责、什么时候要', full: true },
];

/** 需求变更字段 */
const CHANGE_FIELDS: IRecordFieldDef[] = [
  { key: 'date', label: '日期', type: 'date' },
  { key: 'proposer', label: '提出人', placeholder: '谁提的' },
  { key: 'before', label: '变更前（原方案）', type: 'textarea', placeholder: '原来是怎么定的', full: true },
  { key: 'after', label: '变更后（新方案）', type: 'textarea', placeholder: '改成什么样', full: true },
  { key: 'impact', label: '影响范围', type: 'textarea', placeholder: '影响哪些已完成的板块 / 文件', full: true },
];

type GroupKey = 'meetings' | 'changes';

/** 辅助板块：会议纪要 / 需求变更库（不计入主流程编号） */
export default function MeetingLogPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<IProject | null>(null);

  useEffect(() => {
    if (!id) return;
    const p = getProjectById(id);
    if (!p) {
      toast.error('项目不存在');
      navigate('/');
      return;
    }
    setProject(p);
  }, [id, navigate]);

  /** 保存一条记录到对应分组（按时间倒序，最新的在最上面） */
  const saveRecord = (group: GroupKey, record: IAuxRecord, original?: IAuxRecord, items: MeetingCandidate[] = []): boolean => {
    const latest = id && getProjectById(id);
    if (!latest) {
      toast.error('项目已不存在，请刷新后重试');
      return false;
    }
    const aux = latest.auxiliary ?? { meetings: [], changes: [] };
    const current = (aux[group] ?? []).find((item) => item.id === record.id);
    if (original && JSON.stringify(current) !== JSON.stringify(original)) {
      toast.error('这条记录已在其他页面修改，请复制草稿后刷新再试');
      return false;
    }
    const next: IProject = {
      ...latest,
      auxiliary: {
        ...aux,
        [group]: (aux[group] ?? []).some((item) => item.id === record.id)
          ? (aux[group] ?? []).map((item) => item.id === record.id ? record : item)
          : [record, ...(aux[group] ?? [])],
      },
    };
    const saved = appendConfirmed(next, record, items);
    updateProject(saved);
    setProject(saved);
    return true;
  };

  const deleteRecord = (group: GroupKey, recordId: string) => {
    const latest = id && getProjectById(id);
    if (!latest) return;
    const aux = latest.auxiliary ?? { meetings: [], changes: [] };
    const next: IProject = {
      ...latest,
      auxiliary: {
        ...aux,
        [group]: (aux[group] ?? []).filter((r) => r.id !== recordId),
      },
    };
    updateProject(next);
    setProject(next);
  };

  /** 会议台账里的会：关联 / 取消关联到 01 调研沟通记录 */
  const toggleLink = (recordId: string, linked: boolean) => {
    const latest = id && getProjectById(id);
    if (!latest) return;
    const next = linkMeeting(latest, recordId, linked);
    updateProject(next);
    setProject(next);
    toast.success(linked ? '已关联到 01 调研沟通记录' : '已取消关联');
  };

  /** 删除会议（同时清理历史遗留的 meetingMinutes 镜像） */
  const removeMeeting = (recordId: string) => {
    const latest = id && getProjectById(id);
    if (!latest) return;
    const next = deleteMeeting(latest, recordId);
    updateProject(next);
    setProject(next);
  };

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const meetings = project.auxiliary?.meetings ?? [];
  const changes = project.auxiliary?.changes ?? [];
  const todos = listTodos(project);
  /** 会议台账已有的会，供待办「来源」下拉直接选 */
  const meetingOptions = meetings
    .map((m) => `${m.values.date || ''} ${m.values.title || m.values.agenda || ''}`.trim())
    .filter(Boolean);

  /** 待办的所有改动都写回项目，跟着项目导出 / 备份走 */
  const applyTodos = (change: (latest: IProject) => IProject) => {
    const latest = id && getProjectById(id);
    if (!latest) { toast.error('项目已不存在'); return false; }
    if (JSON.stringify(listTodos(latest)) !== JSON.stringify(todos)) {
      toast.error('待办已在其他页面变动，请先复制输入并刷新核对。');
      return false;
    }
    const next = change(latest);
    updateProject(next);
    setProject(next);
    return true;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm flex-wrap">
        <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
          工作台概况
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <NavLink
          to={`/projects/${id}`}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          {project.name}
        </NavLink>
        <span className="text-muted-foreground">/</span>
        <span className="text-foreground font-medium">需求与会议台账</span>
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-4">
          <div className="size-10 rounded-lg bg-muted/70 text-foreground/70 flex items-center justify-center">
            <ClipboardList className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">需求与会议台账</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              老板随时随地提的需求、大会小会的内容，长期记在这里。
              跟 01 市场调研第 4 环节的「调研沟通记录」分工不同：那边只记这一次调研开的会（第一次见面 → 汇报初稿 → 定稿确认），这边是全项目的台账；
              同一场会只在一边录，另一边用「关联到 01」引用，不重复写两份。
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Badge variant="secondary" className="text-[11px] font-normal">
            可输入文字 · 可导入文件
          </Badge>
          <Badge variant="outline" className="text-[11px] font-normal">
            辅助板块 · 不计入主流程
          </Badge>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${id}`)}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </div>

      {/* 会议台账 */}
      <RecordSection
        projectId={project.id}
        icon={CalendarDays}
        title="会议台账"
        description="一次会议一条：日期、参会人、议题、结论、待办事项。跟这次市场调研有关的会，可以「关联到 01」，01 那边就能直接引用、不必再录一遍"
        fields={MEETING_FIELDS}
        records={meetings}
        emptyTitle="暂无会议记录"
        emptyHint="点右上「新建」手动录入，或导入 .md / .docx / 图片"
        titleOf={(v) =>
          v.title
            ? `${v.date || ''} ${v.title}`.trim()
            : `${v.date || ''} ${v.agenda || '（未填议题）'}`.trim()
        }
        onSave={(r, original, items) => saveRecord('meetings', { ...r, origin: 'auxiliary' }, original, items)}
        onDelete={(rid) => removeMeeting(rid)}
        rowBadge={(r) =>
          r.origin === 'marketResearch'
            ? '在 01 调研录入'
            : r.linkedModule === 'marketResearch'
              ? '已关联 01 调研'
              : null
        }
        canEdit={(r) => r.origin !== 'marketResearch'}
        rowActions={(r) => (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() => toggleLink(r.id, r.linkedModule !== 'marketResearch')}
          >
            <Link2 className="size-3.5" />
            {r.linkedModule === 'marketResearch' ? '取消关联' : '关联到 01'}
          </Button>
        )}
      />

      {/* 需求变更记录 */}
      <RecordSection
        projectId={project.id}
        icon={GitCompare}
        title="需求变更记录"
        description="谁在什么时候提的、原方案是什么、改成什么、影响哪些已完成的板块。同样支持粘贴文字或导入文件"
        fields={CHANGE_FIELDS}
        records={changes}
        emptyTitle="暂无需求变更"
        emptyHint="记录格式：日期 / 提出人 / 变更前 → 变更后 / 影响范围"
        titleOf={(v) => `${v.date || ''} ${v.after || v.before || '（未填变更内容）'}`.trim()}
        onSave={(r, original, items) => saveRecord('changes', r, original, items)}
        onDelete={(rid) => deleteRecord('changes', rid)}
      />

      {/* 待办 / 待验收 / 已办 */}
      <TodoBoard
        todos={todos}
        meetingOptions={meetingOptions}
        onAdd={(input) => applyTodos((latest) => addTodo(latest, input))}
        onUpdate={(tid, patch) => applyTodos((latest) => updateTodo(latest, tid, patch))}
        onDelete={(tid) => applyTodos((latest) => deleteTodo(latest, tid))}
        onStatus={(tid, status: TodoStatus) => applyTodos((latest) => setTodoStatus(latest, tid, status))}
        projectId={project.id}
        onTasksConverted={() => setProject(getProjectById(project.id) ?? null)}
      />

      {/* 说明 */}
      <div className="rounded-lg bg-muted/40 border border-border/40 px-4 py-3 flex items-start gap-2.5">
        <Info className="size-4 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground/80 mb-1">关于分工与后续扩展</p>
          会议、需求变更和待办存在项目数据里，随首页的项目备份保存。会议分两处：01 第 4 环节记「这次调研开的会」，这里记「全项目随时随地的会」，两处靠「关联到 01」共享同一条记录、只录一次。待办按「待办 → 待验收 → 已办」三栏记，来源可以直接选会议台账里的会。勾选待办可转成团队任务，任务进度与待办状态分别维护。
          上传图片后，可对照原图校对「图片识别正文」。没有识别出文字时，也可以手工录入后保存。
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">这个板块要做什么</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <ul className="space-y-2">
            {[
              '会议台账：手动输入或导入文件（Markdown / Word / 图片），按时间倒序排列；与 01 调研的会可关联、不双写',
              '需求变更记录：每条记清变更前后与影响范围，避免同一个需求反复改、没人记得改过几版',
              '导入 Markdown 或 Word 可提取正文。展开已保存的记录，可回看图片附件和校对后的文字',
              '待办三栏：待办 / 待验收 / 已办，一条记清标题、负责人、截止、来源；来源可选会议台账里的会，截止过了未验收会标红',
              '待办状态手动流转：提交验收 / 验收通过 / 退回 / 重开，三栏各自增删改',
              '待办可勾选转成团队任务；任务进度与待办状态分别维护',
            ].map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
                <Check className="size-3.5 text-primary shrink-0 mt-1" />
                <span className="text-foreground/90">{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
