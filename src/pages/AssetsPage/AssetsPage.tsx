import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Info, FolderTree, Plus, Pencil, Trash2, X, Compass } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { countBySection } from '@/lib/assetItems';
import {
  addCategory,
  childrenOf,
  listAllCategories,
  removeCategory,
  renameCategory,
  topCategories,
} from '@/lib/categories';
import type { ICategory } from '@/lib/types';
import { ASSET_SECTIONS, type AssetSectionKey } from './sections';

/** 品类字典管理：两级（大行业 → 子类目），改完立刻对六个板块生效 */
function CategoryManager({ onClose }: { onClose: () => void }) {
  const [cats, setCats] = useState<ICategory[]>(() => listAllCategories());
  const [selTop, setSelTop] = useState<string>(() => topCategories()[0]?.id || '');
  const [newTop, setNewTop] = useState('');
  const [newChild, setNewChild] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editValue, setEditValue] = useState('');

  const refresh = () => setCats(listAllCategories());
  const tops = cats.filter((c) => !c.parentId);
  const selTopName = cats.find((c) => c.id === selTop)?.name || '';
  const subs = selTop && selTopName ? childrenOf(selTop) : [];

  const submitNewTop = () => {
    const res = addCategory(newTop, null);
    if (!res.ok) {
      toast.error(res.message || '添加失败');
      return;
    }
    setNewTop('');
    refresh();
    if (!selTop && res.id) setSelTop(res.id);
    toast.success('已加大行业');
  };

  const submitNewChild = () => {
    if (!selTopName) {
      toast.error('先左边选一个大行业');
      return;
    }
    const res = addCategory(newChild, selTop);
    if (!res.ok) {
      toast.error(res.message || '添加失败');
      return;
    }
    setNewChild('');
    refresh();
    toast.success('已加子类目');
  };

  const submitRename = () => {
    const res = renameCategory(editingId, editValue);
    if (!res.ok) {
      toast.error(res.message || '改名失败');
      return;
    }
    setEditingId('');
    setEditValue('');
    refresh();
    toast.success('已改名，历史条目同步更新');
  };

  const submitRemove = (c: ICategory) => {
    const hasChildren = childrenOf(c.id).length > 0;
    const tip = hasChildren
      ? `删除「${c.name}」会连它下面的子类目一起删掉，已有条目里的旧值会保留但不属于任何品类。确定？`
      : `删除「${c.name}」？已有条目里的旧值会保留。`;
    if (!window.confirm(tip)) return;
    const res = removeCategory(c.id);
    if (!res.ok) {
      toast.error(res.message || '删除失败');
      return;
    }
    if (selTop === c.id) setSelTop('');
    refresh();
    toast.success('已删除');
  };

  const row = (c: ICategory) => (
    <div key={c.id} className="flex items-center gap-1.5 rounded-md border border-border/60 px-2 py-1.5">
      {editingId === c.id ? (
        <>
          <Input
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="h-7 text-sm"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitRename();
              if (e.key === 'Escape') setEditingId('');
            }}
          />
          <Button size="sm" className="h-7 px-2" onClick={submitRename}>
            存
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditingId('')}>
            <X className="size-3.5" />
          </Button>
        </>
      ) : (
        <>
          <button
            type="button"
            className={`flex-1 text-left text-sm truncate ${c.parentId ? '' : 'font-medium'}`}
            onClick={() => {
              if (!c.parentId) setSelTop(c.id);
            }}
            title={c.parentId ? undefined : '选中这个行业，右边看它的子类目'}
          >
            {c.name}
          </button>
          {!c.parentId && (
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {childrenOf(c.id).length} 子类
            </span>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-muted-foreground"
            title="改名"
            onClick={() => {
              if (!c.parentId) setSelTop(c.id);
              setEditingId(c.id);
              setEditValue(c.name);
            }}
          >
            <Pencil className="size-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-muted-foreground hover:text-destructive"
            title="删除"
            onClick={() => submitRemove(c)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </>
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>管理品类</DialogTitle>
          <DialogDescription>
            两级结构：大行业 → 子类目。改完立刻对六个板块下拉生效；改名会同步回写已有条目，老数据照样筛得出来。
          </DialogDescription>
        </DialogHeader>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">大行业</p>
            <div className="space-y-1.5 max-h-[46vh] overflow-y-auto pr-1">
              {tops.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3">还没有，下面加一个</p>
              ) : (
                tops.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-md ${selTop === c.id ? 'ring-1 ring-primary/40' : ''}`}
                    onClick={() => !editingId && setSelTop(c.id)}
                  >
                    {row(c)}
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-1.5">
              <Input
                value={newTop}
                onChange={(e) => setNewTop(e.target.value)}
                placeholder="新增大行业，如 户外照明"
                className="h-8 text-sm"
                onKeyDown={(e) => e.key === 'Enter' && submitNewTop()}
              />
              <Button size="sm" className="h-8 shrink-0" onClick={submitNewTop}>
                <Plus className="size-3.5" />
                添加
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              子类目{selTopName ? `（挂在「${selTopName}」下）` : '（先选左边的大行业）'}
            </p>
            <div className="space-y-1.5 max-h-[46vh] overflow-y-auto pr-1">
              {!selTopName ? (
                <p className="text-xs text-muted-foreground py-3">点左边任一大行业，这里显示它的子类目</p>
              ) : subs.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3">还没有子类目，下面加一个（也可以不加）</p>
              ) : (
                subs.map((c) => row(c))
              )}
            </div>
            <div className="flex gap-1.5">
              <Input
                value={newChild}
                onChange={(e) => setNewChild(e.target.value)}
                placeholder="新增子类目，如 太阳能路灯"
                className="h-8 text-sm"
                onKeyDown={(e) => e.key === 'Enter' && submitNewChild()}
              />
              <Button size="sm" className="h-8 shrink-0" onClick={submitNewChild} disabled={!selTopName}>
                <Plus className="size-3.5" />
                添加
              </Button>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          术语库只用到「大行业」这一级；行业库是「大行业 + 子类目」两格；案例库多选大行业；竞品库选到「大行业 ·
          子类目」。条目里已经写过的旧品类名会自动并进这份字典（只跑一次）。
        </p>
      </DialogContent>
    </Dialog>
  );
}

export default function AssetsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AssetSectionKey>('industry');
  const [catOpen, setCatOpen] = useState(false);
  const counts = countBySection();

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex items-start justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold text-foreground">资产库</h1>
          <p className="text-sm text-muted-foreground mt-1">
            出海业务的资产中枢：6 个板块沉淀行业洞察、平台打法、话术、案例、竞品与术语，最终目标是 AI
            生成内容时能自动调取，不用每次人工翻找粘贴
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button className="gap-1.5" onClick={() => navigate('/assets/category')}>
            <Compass className="size-4" />
            品类中心
          </Button>
          <Button variant="outline" className="shrink-0" onClick={() => setCatOpen(true)}>
            <FolderTree className="size-4" />
            管理品类
          </Button>
        </div>
      </motion.div>

      {/* 重构说明 */}
      <div className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3 flex items-start gap-2.5">
        <Info className="size-4 text-muted-foreground shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          资产库已按新方案重构为 6 个板块，原「产品卖点库 / 客户画像 / 品牌调性 / 历史优质内容 / 话术库」不再使用（历史数据仍保留在本机，未删除）。
          6 个板块现在都已开放基础录入：新建、编辑、删除、搜索、导出 Markdown；各板块的专业功能（打分雷达图、组合筛选等）后续单独设计。
          品类现在统一走「管理品类」这份字典，各板块下拉都从它读。
        </p>
      </div>

      {/* 6 个板块统计卡（可点击进入） */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {ASSET_SECTIONS.map((section, idx) => {
          const Icon = section.icon;
          return (
            <motion.div
              key={section.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: idx * 0.05 }}
            >
              <Card
                className="cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group h-full"
                onClick={() => navigate(`/assets/${section.key}`)}
              >
                <CardContent className="p-4">
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-lg font-bold tabular-nums leading-tight">{counts[section.key] || 0}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{section.unit}</p>
                    </div>
                    <ArrowRight className="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </div>
                  <p className="text-xs font-medium text-foreground mt-2 truncate">{section.label}</p>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as AssetSectionKey)}
        className="space-y-4"
      >
        <TabsList className="flex-wrap h-auto p-1">
          {ASSET_SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <TabsTrigger key={section.key} value={section.key} className="gap-1.5">
                <Icon className="size-3.5" />
                {section.short}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {ASSET_SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <TabsContent key={section.key} value={section.key}>
              <Card
                className="cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group"
                onClick={() => navigate(`/assets/${section.key}`)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="size-5" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{section.label}</CardTitle>
                        <CardDescription className="mt-1 max-w-2xl">{section.purpose}</CardDescription>
                      </div>
                    </div>
                    <Badge variant="secondary" className="gap-1 shrink-0">
                      已可录入
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-4">
                  <div className="rounded-lg border border-border/50 bg-card p-4">
                    <p className="text-xs font-medium text-muted-foreground mb-2.5">这个板块要做什么</p>
                    <ul className="space-y-2">
                      {section.capabilities.map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
                          <Check className="size-3.5 text-primary shrink-0 mt-1" />
                          <span className="text-foreground/90">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {section.note && (
                    <div className="rounded-lg bg-muted/40 border border-border/40 px-3 py-2 flex items-start gap-2">
                      <Info className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
                      <p className="text-xs text-muted-foreground leading-relaxed">{section.note}</p>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-border/60 px-4 py-5">
                    <div>
                      <p className="text-sm text-muted-foreground">
                        {(counts[section.key] || 0) > 0
                          ? `已有 ${counts[section.key]} ${section.unit}`
                          : '暂无内容 · 进去新建第一条'}
                      </p>
                      <p className="text-xs text-muted-foreground/80 mt-1">共 {counts[section.key] || 0} {section.unit}</p>
                    </div>
                    <span className="flex items-center text-sm text-primary font-medium shrink-0 group-hover:gap-2 transition-all">
                      进入板块
                      <ArrowRight className="size-4 ml-1" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          );
        })}
      </Tabs>

      {catOpen && <CategoryManager onClose={() => setCatOpen(false)} />}
    </div>
  );
}
