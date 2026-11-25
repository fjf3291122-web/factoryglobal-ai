// 板块页头的一行元信息：所属品类徽标（可跳品类中心）+ 这个板块最近一次更新时间
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Folder } from 'lucide-react';
import { categoryLabelOf } from '@/lib/categories';
import { getProjectById, PROJECT_CHANGED_EVENT } from '@/lib/projects';
import { dateOfTs, freshnessOf } from '@/lib/reviews';
import { cn } from '@/lib/utils';
import type { IProject, ModuleKey } from '@/lib/types';

interface ModuleStampProps {
  project: IProject;
  moduleKey: ModuleKey;
  className?: string;
}

/** 已完成且超过这个天数没动，补一句「可能过时」 */
const STALE_DAYS = 60;

export default function ModuleStamp({ project, moduleKey, className }: ModuleStampProps) {
  // 页内保存（比如 03 的账号卡存在独立 key）不会刷新父组件的 project，
  // 所以这里订阅一次「项目已保存」事件，就地重读最新数据。
  const [fresh, setFresh] = useState<IProject>(project);

  useEffect(() => {
    setFresh(project);
  }, [project]);

  useEffect(() => {
    const onChange = () => {
      const p = getProjectById(project.id);
      if (p) setFresh(p);
    };
    window.addEventListener(PROJECT_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(PROJECT_CHANGED_EVENT, onChange);
  }, [project.id]);

  const categoryLabel = categoryLabelOf(fresh.categoryId);
  const ts = fresh.moduleUpdatedAt?.[moduleKey] ?? fresh.updatedAt;
  const days = Math.max(0, Math.floor((Date.now() - ts) / 86400000));
  const status = fresh.modules[moduleKey].status;

  return (
    <div className={cn('flex items-center gap-1.5 flex-wrap text-xs', className)}>
      {categoryLabel && fresh.categoryId ? (
        <Link
          to={`/assets/category?catId=${encodeURIComponent(fresh.categoryId)}`}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          title="去品类中心看这个品类的全部资料"
        >
          <Folder className="size-3" />
          {categoryLabel}
        </Link>
      ) : (
        <span
          className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-1.5 py-0.5 text-muted-foreground/70"
          title="这个项目还没挂品类，项目详情页可以补"
        >
          <Folder className="size-3" />
          未归类
        </span>
      )}

      <span className="text-muted-foreground/50">·</span>

      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Clock className="size-3" />
        最近更新 {freshnessOf(dateOfTs(ts))}
        <span className="text-muted-foreground/60">（{dateOfTs(ts)}）</span>
      </span>

      {status === 'completed' && days >= STALE_DAYS && (
        <span className="text-amber-600 dark:text-amber-500">· {days} 天没动，可能过时</span>
      )}
    </div>
  );
}
