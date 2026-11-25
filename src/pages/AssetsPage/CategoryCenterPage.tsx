import { useEffect, useMemo, useState } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Compass,
  ArrowRight,
  ArrowLeft,
  Clock,
  FolderKanban,
  Plus,
  RefreshCw,
  Layers,
  Images,
  ClipboardCheck,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { listAssetItems, type IAssetItem } from '@/lib/assetItems';
import { childrenOf, listAllCategories } from '@/lib/categories';
import { itemMatchesCategory } from '@/lib/categoryFilter';
import { loadProjects } from '@/lib/projects';
import { ASSET_SECTIONS, assetItemTitle } from './sections';
import type { AssetSectionKey } from './sections';
import type { IProject } from '@/lib/types';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

const SEC_KEY_SET: AssetSectionKey[] = [
  'industry',
  'playbook',
  'scripts',
  'cases',
  'competitors',
  'glossary',
];

/** 板块 → 文案里的「口语名」，让模组好读 */
const SHORT_NAME: Record<AssetSectionKey, string> = {
  industry: '行业知识库',
  playbook: '渠道方法论库',
  scripts: '话术库',
  cases: '客户案例库',
  competitors: '竞品情报库',
  glossary: '多语言术语库',
};

export default function CategoryCenterPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<IAssetItem[]>([]);
  const [projects, setProjects] = useState<IProject[]>([]);
  const [cats, setCats] = useState(() => listAllCategories());
  const [topId, setTopId] = useState('');
  const [subId, setSubId] = useState('');

  const reload = (catId?: string) => {
    setItems(listAssetItems());
    setProjects(loadProjects());
    const list = listAllCategories();
    setCats(list);
    const tops = list.filter((c) => !c.parentId);
    // 从板块页的品类徽标跳进来会带 ?catId=，直接落到对应品类
    const target = catId ? list.find((c) => c.id === catId) : null;
    const wantTop = target ? target.parentId || target.id : '';
    const wantSub = target?.parentId ? target.id : '';
    setTopId((prev) => (tops.some((c) => c.id === (wantTop || prev)) ? wantTop || prev : tops[0]?.id || ''));
    setSubId((prev) => (wantSub !== prev ? wantSub : prev));
  };

  useEffect(() => {
    reload(new URLSearchParams(window.location.search).get('catId') || undefined);
  }, []);

  const tops = cats.filter((c) => !c.parentId);
  const topName = cats.find((c) => c.id === topId)?.name || '';
  const subs = topId ? childrenOf(topId) : [];
  const subName = subs.find((c) => c.id === subId)?.name || '';
  const path = subName ? `${topName} · ${subName}` : topName;

  const sectionStats = useMemo(() => {
    return SEC_KEY_SET.map((key) => {
      const meta = ASSET_SECTIONS.find((s) => s.key === key)!;
      const rows = items.filter(
        (it) => it.section === key && itemMatchesCategory(key, it.fields, topName, subName || undefined),
      );
      const latest = rows.reduce((acc, it) => Math.max(acc, it.updatedAt), 0);
      const previews = rows
        .slice()
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 2)
        .map((it) => assetItemTitle(meta, it.fields));
      return { key, meta, count: rows.length, latest, previews };
    });
  }, [items, topName, subName]);

  const projectRows = useMemo(() => {
    if (!topName) return [];
    const relatedIds = new Set<string>();
    if (subId) relatedIds.add(subId);
    else {
      relatedIds.add(topId);
      childrenOf(topId).forEach((c) => relatedIds.add(c.id));
    }
    return projects
      .filter((p) => p.categoryId && relatedIds.has(p.categoryId))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [projects, topId, subId, topName]);

  const totalItems = sectionStats.reduce((n, s) => n + s.count, 0);
  const totalProjects = projectRows.length;
  const latestOfAll = sectionStats.reduce((acc, s) => Math.max(acc, s.latest), 0);

  const goSection = (key: AssetSectionKey) => {
    const q = path ? `?cat=${encodeURIComponent(path)}` : '';
    navigate(`/assets/${key}${q}`);
  };

  return (
    <div className="space-y-6">
      {/* 页头 */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="flex items-start justify-between gap-4 flex-wrap"
      >
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
            <NavLink to="/assets" className="hover:text-foreground transition-colors">
              资产库
            </NavLink>
            <span>/</span>
            <span className="text-foreground font-medium">品类中心</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Compass className="size-5" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">品类中心</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
            选一个品类，一眼看全工作台里跟它有关的东西：六个资产板块的条目、挂着这个品类的项目。每块都能点进去，进去自动带上品类筛选。
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => reload()}>
            <RefreshCw className="size-3.5" />
            刷新
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate('/assets')}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </motion.div>

      {/* 选品类 */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-start gap-3 flex-wrap">
            <span className="text-xs text-muted-foreground shrink-0 mt-1.5">大行业</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {tops.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setTopId(c.id);
                    setSubId('');
                  }}
                  className={`h-7 rounded-full border px-3 text-xs transition-colors ${
                    topId === c.id
                      ? 'border-primary/50 bg-primary/10 text-primary font-medium'
                      : 'border-border/70 text-muted-foreground hover:border-border hover:text-foreground'
                  }`}
                >
                  {c.name}
                </button>
              ))}
              {tops.length === 0 && (
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate('/assets')}>
                  先去「管理品类」加一个
                </Button>
              )}
            </div>
          </div>

          {subs.length > 0 && (
            <div className="flex items-start gap-3 flex-wrap pt-1 border-t border-border/40">
              <span className="text-xs text-muted-foreground shrink-0 mt-1.5">子类目</span>
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <button
                  type="button"
                  onClick={() => setSubId('')}
                  className={`h-6 rounded-full border px-2.5 text-[11px] transition-colors ${
                    !subId
                      ? 'border-primary/40 bg-primary/5 text-primary'
                      : 'border-border/60 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  全部
                </button>
                {subs.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSubId(c.id)}
                    className={`h-6 rounded-full border px-2.5 text-[11px] transition-colors ${
                      subId === c.id
                        ? 'border-primary/40 bg-primary/5 text-primary'
                        : 'border-border/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 汇总条 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: '相关条目', value: totalItems, unit: '条' },
          { label: '相关项目', value: totalProjects, unit: '个' },
          {
            label: '覆盖板块',
            value: sectionStats.filter((s) => s.count > 0).length,
            unit: `/ ${SEC_KEY_SET.length}`,
          },
          { label: '最近更新', value: null, unit: '' },
        ].map((cell, i) => (
          <Card key={cell.label} className="h-full">
            <CardContent className="p-4">
              {cell.value === null ? (
                <p className="text-sm font-semibold text-foreground leading-tight">
                  {latestOfAll
                    ? formatDistanceToNow(latestOfAll, { addSuffix: true, locale: zhCN })
                    : '暂无'}
                </p>
              ) : (
                <p className="text-xl font-bold text-foreground tabular-nums leading-tight">
                  {cell.value}
                  <span className="text-xs font-normal text-muted-foreground ml-1">{cell.unit}</span>
                </p>
              )}
              <p className="text-[11px] text-muted-foreground mt-1">{cell.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 内容模组 */}
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              与「{path || '未选品类'}」有关的资产
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              点任意一块进去，板块页会自动按「{path || '当前品类'}」筛选
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sectionStats.map((s, idx) => {
            const Icon = s.meta.icon;
            return (
              <motion.div
                key={s.key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.04 }}
              >
                <Card
                  className="h-full cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group"
                  onClick={() => goSection(s.key)}
                >
                  <CardContent className="p-4 flex flex-col h-full">
                    <div className="flex items-center gap-2.5">
                      <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground truncate">{SHORT_NAME[s.key]}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {s.count > 0 ? `${s.count} 条` : '暂无内容'}
                        </p>
                      </div>
                      <span className="text-xl font-bold tabular-nums text-foreground shrink-0">{s.count}</span>
                    </div>

                    {s.count > 0 ? (
                      <>
                        <div className="mt-2.5 space-y-1 flex-1">
                          {s.previews.map((t, i) => (
                            <p key={i} className="text-[11px] text-muted-foreground truncate">
                              · {t}
                            </p>
                          ))}
                          {s.count > s.previews.length && (
                            <p className="text-[11px] text-muted-foreground/70">
                              还有 {s.count - s.previews.length} 条…
                            </p>
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Clock className="size-3" />
                            {formatDistanceToNow(s.latest, { addSuffix: true, locale: zhCN })}
                          </span>
                          <span className="text-xs text-primary flex items-center gap-0.5">
                            进去看
                            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-3 flex items-center gap-1 text-xs text-muted-foreground flex-1">
                        <Plus className="size-3.5" />
                        去加第一条
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 项目区 */}
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base font-semibold text-foreground">挂着这个品类的项目</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              按项目上的「所属品类」统计；只挂到「{topName}」这一级、没选子类目的项目，也会算在「{topName}」全部里
            </p>
          </div>
          <span className="text-xs text-muted-foreground">{totalProjects} 个项目</span>
        </div>

        {projectRows.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-5 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <FolderKanban className="size-4 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  「{path || '当前品类'}」下还没有项目，或者项目还没挂品类
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate('/')}>
                  去工作台概况
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {projectRows.map((p) => {
              const done = Object.values(p.modules).filter((m) => m.status === 'completed').length;
              return (
                <Card
                  key={p.id}
                  className="cursor-pointer transition-all duration-200 hover:shadow-md group"
                  onClick={() => navigate(`/projects/${p.id}`)}
                >
                  <CardContent className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{p.name}</p>
                      <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-2">
                        <span>
                          {done}/{Object.keys(p.modules).length} 已完成
                        </span>
                        <span>·</span>
                        <span>{formatDistanceToNow(p.updatedAt, { addSuffix: true, locale: zhCN })}</span>
                      </p>
                    </div>
                    <ArrowRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* 待开放 */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">还没接进来的</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              icon: Images,
              title: '素材库',
              desc: '图片、视频素材按品类归档后，这里会显示这个品类下的素材数量与最近上传。',
              note: '素材库已经能用，这里还没接上数据源',
            },
            {
              icon: ClipboardCheck,
              title: '复盘与反馈',
              desc: '按品类汇总复盘结论与客户反馈，用来判断这个品类到底值不值得继续投。',
              note: '复盘板块已经能用，这里还没接上数据源',
            },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <Card key={c.title} className="bg-muted/20">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="size-8 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                        <Icon className="size-4" />
                      </div>
                      <p className="text-sm font-medium text-foreground">{c.title}</p>
                    </div>
                    <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
                      待开放
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{c.desc}</p>
                  <p className="text-[11px] text-muted-foreground/80 mt-2">{c.note}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
        <Layers className="size-3.5 shrink-0 mt-0.5" />
        统计口径：行业库、竞品库能精确到子类目；方法论、话术、案例、术语四个板块只记到大行业，选子类目时它们按大行业统计。
      </p>
    </div>
  );
}
