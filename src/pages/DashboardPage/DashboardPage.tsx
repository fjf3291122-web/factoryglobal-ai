import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Plus, FolderKanban, Sparkles, Clock, CheckCircle2, Database, ArrowUpFromLine, ArrowDownToLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { exportBackupFile, importBackupFile } from '@/lib/backup';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import ProjectCard from '@/components/ProjectCard';
import { loadProjects, createProject, deleteProject } from '@/lib/projects';
import { childrenOf, listAllCategories } from '@/lib/categories';
import type { IProject } from '@/lib/types';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { SAMPLE_PROJECT_ID } from '@/lib/sample';

export default function DashboardPage() {
  const [projects, setProjects] = useState<IProject[]>([]);
  const [newName, setNewName] = useState('');
  const [newTop, setNewTop] = useState('');
  const [newSub, setNewSub] = useState('');
  const [cats, setCats] = useState(() => listAllCategories());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const navigate = useNavigate();
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProjects(loadProjects());
  }, []);

  const stats = {
    total: projects.length,
    inProgress: projects.filter((p) =>
      Object.values(p.modules).some((m) => m.status === 'in_progress'),
    ).length,
    completed: projects.filter((p) =>
      Object.values(p.modules).every((m) => m.status === 'completed'),
    ).length,
  };

  const handleCreate = () => {
    if (!newName.trim()) {
      toast.error('请输入项目名称');
      return;
    }
    const topItem = cats.find((c) => !c.parentId && c.name === newTop);
    const subItem = topItem ? childrenOf(topItem.id).find((c) => c.name === newSub) : undefined;
    const categoryId = subItem?.id || topItem?.id || '';
    const project = createProject(newName.trim(), categoryId || undefined);
    setProjects(loadProjects());
    setDialogOpen(false);
    setNewName('');
    setNewTop('');
    setNewSub('');
    toast.success('项目创建成功');
    navigate(`/projects/${project.id}`);
  };

  const handleDelete = (id: string) => {
    setDeleteId(id);
  };

  const confirmDelete = () => {
    if (deleteId) {
      deleteProject(deleteId);
      setProjects(loadProjects());
      toast.success('项目已删除');
    }
    setDeleteId(null);
  };

  const handleExportBackup = () => {
    const res = exportBackupFile();
    toast.success(
      `已导出备份：${res.projects} 个项目、${res.assetItems} 条资产、${res.tasks} 条任务、${res.materials} 条素材`,
    );
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const res = await importBackupFile(file);
      setProjects(loadProjects());
      toast.success(
        `${res.migrated ? '已按旧版备份恢复' : '已恢复'}：${res.projects} 个项目、${res.assetItems} 条资产、${res.tasks} 条任务；恢复前快照已存为「${res.snapshotFile}」`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '备份导入失败');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-start justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold text-foreground">工作台概况</h1>
          <p className="text-sm text-muted-foreground mt-1">
            管理你的出海项目，AI 助力社媒获客全流程
          </p>
          <p className="text-xs text-[var(--brand)] mt-1.5">以璇玑之准，量四海之市。</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2">
                <Database className="size-4" />
                数据备份
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="cursor-pointer" onClick={handleExportBackup}>
                <ArrowUpFromLine className="size-4 mr-2" />
                导出备份（.json）
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => backupInputRef.current?.click()}
              >
                <ArrowDownToLine className="size-4 mr-2" />
                从备份恢复
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void handleImportBackup(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (open) setCats(listAllCategories());
          }}
        >
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="size-4" />
              新建项目
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>新建项目</DialogTitle>
              <DialogDescription>
                输入项目名称并选所属品类，系统将自动生成包含 5 大板块的标准项目目录。
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="project-name">项目名称 <span className="text-destructive">*</span></Label>
                <Input
                  id="project-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="例如：五金工具出海项目"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate();
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="project-category-top">所属品类</Label>
                  <select
                    id="project-category-top"
                    value={newTop}
                    onChange={(e) => {
                      setNewTop(e.target.value);
                      setNewSub('');
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">未归类</option>
                    {cats
                      .filter((c) => !c.parentId)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="project-category-sub">子类目（可留空）</Label>
                  <select
                    id="project-category-sub"
                    value={newSub}
                    onChange={(e) => setNewSub(e.target.value)}
                    disabled={!newTop}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    <option value="">不细分</option>
                    {(newTop ? childrenOf(cats.find((c) => !c.parentId && c.name === newTop)?.id || '') : []).map(
                      (c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>
              <div className="rounded-lg bg-muted/50 p-4 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">将自动生成以下板块：</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-primary" />01 市场调研报告</span>
                  <span className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-primary" />02 品牌定位与策略</span>
                  <span className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-primary" />03 账号搭建与维护</span>
                  <span className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-primary" />04 内容生产及发布</span>
                  <span className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-primary" />05 复盘与反馈</span>
                  <span className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-muted-foreground/30" />+ 扩展位</span>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
              <Button onClick={handleCreate}>创建项目</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      </motion.div>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="size-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <FolderKanban className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground tabular-nums">{stats.total}</p>
              <p className="text-sm text-muted-foreground">项目总数</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="size-11 rounded-lg bg-warning/10 text-warning flex items-center justify-center shrink-0">
              <Clock className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground tabular-nums">{stats.inProgress}</p>
              <p className="text-sm text-muted-foreground">进行中项目</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="size-11 rounded-lg bg-success/10 text-success flex items-center justify-center shrink-0">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground tabular-nums">{stats.completed}</p>
              <p className="text-sm text-muted-foreground">已完成项目</p>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Projects Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">我的项目</h2>
          <span className="text-sm text-muted-foreground">{projects.length} 个真实项目</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 示例项目：站点自带、只读，给同事看「填成什么样算好」 */}
          <button
            type="button"
            onClick={() => navigate(`/projects/${SAMPLE_PROJECT_ID}`)}
            className="text-left rounded-xl border border-dashed border-border bg-muted/30 p-4 transition hover:border-primary/40 hover:bg-muted/50"
          >
            <div className="flex items-center gap-2">
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                只读示例
              </span>
              <span className="text-sm font-semibold text-foreground">示例项目 · 咖啡机出海</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              每个板块都放了示例：随便点、随便翻，改动不会保存，也不会进你的数据。
            </p>
          </button>
          {projects.map((project, idx) => (
            <ProjectCard
              key={project.id}
              project={project}
              onDelete={handleDelete}
              index={idx}
            />
          ))}
        </div>

        {projects.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-6 text-center"
          >
            <div className="size-11 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
              <Sparkles className="size-5 text-muted-foreground" />
            </div>
            <h3 className="text-base font-semibold mb-1">还没有真实项目</h3>
            <p className="text-sm text-muted-foreground mb-4">
              上面的卡片是只读示例；点击右上角「新建项目」即可创建自己的出海项目。
            </p>
            <Button onClick={() => setDialogOpen(true)} className="gap-2">
              <Plus className="size-4" />
              新建项目
            </Button>
          </motion.div>
        )}
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除项目？</AlertDialogTitle>
            <AlertDialogDescription>
              此操作不可恢复。项目下所有板块数据（报告、脚本、翻译等）将被永久删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirmDelete}>
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
