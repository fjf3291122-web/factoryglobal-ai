import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Target, ArrowLeft } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { getProjectById } from '@/lib/projects';
import ModuleStamp from '@/components/ModuleStamp';
import type { IProject } from '@/lib/types';
import Plan90Tab from '@/pages/BrandStrategyPage/Plan90Tab';
import PositioningTab from '@/pages/BrandStrategyPage/PositioningTab';

type BrandTab = 'plan90' | 'positioning';

const TABS: { value: BrandTab; label: string; desc: string }[] = [
  { value: 'plan90', label: '90 天计划', desc: '基于调研报告的行动路线图' },
  { value: 'positioning', label: '品牌定位', desc: '目标客户 / 差异化 / 品牌表达' },
];

export default function BrandStrategyPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [project, setProject] = useState<IProject | null>(null);

  const tabParam = searchParams.get('tab');
  const activeTab: BrandTab = tabParam === 'positioning' ? 'positioning' : 'plan90';

  useEffect(() => {
    if (id && tabParam === 'shooting') {
      navigate(`/projects/${id}/content-production?tab=shooting`, { replace: true });
    }
  }, [id, tabParam, navigate]);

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

  if (!project) {
    return <div className="py-12 text-center text-muted-foreground">加载中...</div>;
  }

  const setTab = (tab: BrandTab) => setSearchParams({ tab }, { replace: true });

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-4"
      >
        <div className="flex items-center gap-2 text-sm">
          <NavLink to="/" className="text-muted-foreground hover:text-foreground transition-colors">
            工作台概况
          </NavLink>
          <span className="text-muted-foreground">/</span>
          <NavLink to={`/projects/${id}`} className="text-muted-foreground hover:text-foreground transition-colors">
            {project.name}
          </NavLink>
          <span className="text-muted-foreground">/</span>
          <span className="text-foreground font-medium">品牌定位与策略</span>
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Target className="size-5" />
              </div>
              <h1 className="text-2xl font-bold">02 品牌定位与策略</h1>
            </div>
            <p className="text-sm text-muted-foreground mt-2 ml-12">
              90 天行动路线图 + 品牌定位，明确目标客户、差异化优势与品牌表达。
            </p>
            {project && (
              <ModuleStamp
                project={project}
                // 90 天计划保留历史存储位置，品牌定位独立存储。
                moduleKey={activeTab === 'positioning' ? 'brandPositioning' : 'marketResearch'}
                className="mt-1.5 ml-12"
              />
            )}
          </div>
          <Button variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={() => navigate(`/projects/${id}`)}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </motion.div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setTab(v as BrandTab)} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="flex flex-col gap-0.5 py-2">
              <span>{t.label}</span>
              <span className="text-[10px] font-normal opacity-70 hidden sm:block">{t.desc}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="plan90" className="mt-5">
          <Plan90Tab />
        </TabsContent>
        <TabsContent value="positioning" className="mt-5">
          <PositioningTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
