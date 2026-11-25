import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Clapperboard, ArrowLeft } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { getProjectById } from '@/lib/projects';
import ModuleStamp from '@/components/ModuleStamp';
import type { IProject } from '@/lib/types';
import EditingScriptPage from '@/pages/EditingScriptPage/EditingScriptPage';
import VideoCoverPage from '@/pages/VideoCoverPage/VideoCoverPage';
import TranslationPage from '@/pages/TranslationPage/TranslationPage';
import ShootingScriptPage from '@/pages/ShootingScriptPage/ShootingScriptPage';

type ContentTab = 'shooting' | 'editing' | 'cover' | 'translation';

const TABS: { value: ContentTab; label: string; desc: string }[] = [
  { value: 'shooting', label: '拍摄脚本', desc: '镜头清单 / 真人出镜脚本' },
  { value: 'editing', label: '剪辑脚本', desc: '节奏、转场、字幕、BGM' },
  { value: 'cover', label: '封面图文', desc: '视频封面 / 图片轮播' },
  { value: 'translation', label: '多语言翻译', desc: '本地化与多语版本' },
];

export default function ContentProductionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [project, setProject] = useState<IProject | null>(null);

  const tabParam = searchParams.get('tab');
  const activeTab: ContentTab =
    tabParam === 'editing' || tabParam === 'cover' || tabParam === 'translation' ? tabParam : 'shooting';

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

  const setTab = (tab: ContentTab) => setSearchParams({ tab }, { replace: true });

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
          <span className="text-foreground font-medium">内容生产及发布</span>
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Clapperboard className="size-5" />
              </div>
              <h1 className="text-2xl font-bold">04 内容生产及发布</h1>
            </div>
            <p className="text-sm text-muted-foreground mt-2 ml-12">
              拍摄脚本 → 剪辑脚本 → 封面图文 → 多语言翻译，一条龙产出发布内容。
            </p>
            {project && (
              <ModuleStamp
                project={project}
                moduleKey={
                  activeTab === 'shooting' ? 'shootingScript' : activeTab === 'cover' ? 'videoCover' : activeTab === 'translation' ? 'translation' : 'editingScript'
                }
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
      <Tabs value={activeTab} onValueChange={(v) => setTab(v as ContentTab)} className="w-full">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="flex flex-col gap-0.5 py-2">
              <span>{t.label}</span>
              <span className="text-[10px] font-normal opacity-70 hidden sm:block">{t.desc}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="shooting" className="mt-5">
          <ShootingScriptPage embedded />
        </TabsContent>
        <TabsContent value="editing" className="mt-5">
          <EditingScriptPage embedded />
        </TabsContent>
        <TabsContent value="cover" className="mt-5">
          <VideoCoverPage embedded />
        </TabsContent>
        <TabsContent value="translation" className="mt-5">
          <TranslationPage embedded />
        </TabsContent>
      </Tabs>
    </div>
  );
}
