import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AtSign, UserRound, KeyRound, ArrowLeft } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { getProjectById } from '@/lib/projects';
import ModuleStamp from '@/components/ModuleStamp';
import type { IProject } from '@/lib/types';
import ProfileTab from './ProfileTab';
import CredentialsTab from './CredentialsTab';

type AccountTab = 'profile' | 'credentials';

const TABS: { value: AccountTab; label: string; desc: string }[] = [
  { value: 'profile', label: '账号资料', desc: '资料卡、主页搭建、维护' },
  { value: 'credentials', label: '登录凭据', desc: '账号与卡密' },
];

/** 03 账号搭建与维护 */
export default function AccountSetupPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [project, setProject] = useState<IProject | null>(null);

  const tabParam = searchParams.get('tab');
  const activeTab: AccountTab = tabParam === 'credentials' ? 'credentials' : 'profile';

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

  const setTab = (tab: AccountTab) => setSearchParams({ tab }, { replace: true });

  return (
    <div className="space-y-6">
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
          <span className="text-foreground font-medium">账号搭建与维护</span>
        </div>

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-4">
            <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
              <AtSign className="size-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">03 账号搭建与维护</h1>
              <p className="text-sm text-muted-foreground mt-1">
                海外社媒账号的资料卡、主页搭建、日常维护，以及各平台登录账号与卡密。
              </p>
              {project && <ModuleStamp project={project} moduleKey="accountSetup" className="mt-1.5" />}
            </div>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={() => navigate(`/projects/${id}`)}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </motion.div>

      <Tabs value={activeTab} onValueChange={(v) => setTab(v as AccountTab)} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="flex flex-col gap-0.5 py-2">
              <span className="flex items-center gap-1.5">
                {t.value === 'profile' ? <UserRound className="size-3.5" /> : <KeyRound className="size-3.5" />}
                {t.label}
              </span>
              <span className="text-[10px] font-normal opacity-70 hidden sm:block">{t.desc}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="profile" className="mt-5 space-y-5">
          <ProfileTab projectId={project.id} />
        </TabsContent>

        <TabsContent value="credentials" className="mt-5">
          <CredentialsTab projectId={project.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
