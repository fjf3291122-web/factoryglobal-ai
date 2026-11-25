import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import AppSidebar from '@/components/AppSidebar';
import { Toaster } from '@/components/ui/sonner';
import { SAMPLE_PROJECT_ID } from '@/lib/sample';
import AIConnectionStatus from '@/components/AIConnectionStatus';
import { toast } from 'sonner';

export function Layout() {
  const { pathname } = useLocation();
  // 示例项目：只读。输入框一律灰掉不可点，翻页 / 切视图 / 看详情照常
  const isSample = pathname.includes(`/projects/${SAMPLE_PROJECT_ID}`);

  useEffect(() => {
    const onStorageError = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      toast.error(detail?.message || '浏览器本地数据保存失败，请检查存储空间。');
    };
    window.addEventListener('workbench:storage-error', onStorageError);
    return () => window.removeEventListener('workbench:storage-error', onStorageError);
  }, []);

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="flex flex-col h-svh min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-4 border-b border-border/30 bg-background/80 backdrop-blur-md px-4 md:px-6">
          <SidebarTrigger />
          <div className="flex-1" />
          <AIConnectionStatus />
        </header>
        {isSample && (
          <div className="border-b border-amber-200 bg-amber-50/70 px-4 md:px-6 py-2 text-xs leading-relaxed text-amber-800">
            <span className="rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-medium">示例</span>
            <span className="ml-2">
              这是站点自带的只读演示：可以随便翻、随便点开看，输入框灰掉不能填，改了也不会保存，更不会进你的数据。
            </span>
          </div>
        )}
        <main data-sample={isSample ? '' : undefined} className="flex-1 min-h-0 w-full overflow-y-auto px-4 md:px-6 lg:px-8 py-6">
          <Outlet />
        </main>
        <Toaster />
      </SidebarInset>
    </SidebarProvider>
  );
}
