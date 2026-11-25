import { Link, NavLink, useLocation } from 'react-router-dom';
import { Home, FolderOpen, Sparkles, Images, BookOpen, Users } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';

const NAV_ITEMS = [
  { path: '/', label: '工作台概况', icon: Home },
  { path: '/team', label: '团队工作台', icon: Users },
  { path: '/assets', label: '资产库', icon: FolderOpen },
  { path: '/materials', label: '素材库', icon: Images },
  { path: '/help', label: '帮助中心', icon: BookOpen },
];

export default function AppSidebar() {
  const { pathname } = useLocation();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-3 group-data-[state=collapsed]:px-0 group-data-[state=collapsed]:justify-center">
          <Link
            to="/help/about-xuanji"
            title="关于璇玑"
            aria-label="关于璇玑"
            className="size-8 shrink-0 rounded-[3px] bg-primary text-primary-foreground flex items-center justify-center overflow-hidden transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="group-data-[state=collapsed]:hidden text-[11px] font-semibold tracking-[0.02em]">璇玑</span>
            <span className="hidden group-data-[state=collapsed]:flex flex-col items-center justify-center text-[11px] font-semibold leading-[13px]">
              <span>璇</span>
              <span>玑</span>
            </span>
          </Link>
          <div className="flex-1 min-w-0 group-data-[state=collapsed]:hidden">
            <div className="text-sm font-semibold truncate">璇玑工作台</div>
            <div className="text-xs text-muted-foreground truncate">工厂出海 · 社媒获客</div>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="p-2">
          <SidebarMenu>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
              return (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton asChild tooltip={item.label} isActive={isActive}>
                    <NavLink to={item.path} end={item.path === '/'} className="flex items-center gap-2">
                      <Icon className="size-4 shrink-0" />
                      <span className="group-data-[state=collapsed]:hidden">{item.label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <div className="px-3 py-3 group-data-[state=collapsed]:px-1 group-data-[state=collapsed]:py-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground opacity-60 group-data-[state=collapsed]:justify-center">
            <Sparkles className="size-3.5 shrink-0" />
            <span className="group-data-[state=collapsed]:hidden">后续扩展：互动承接 / 线索管理 / 数据复盘</span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
