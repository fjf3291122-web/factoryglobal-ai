// EXPORTS: useModuleAutosave
import { useEffect, useRef } from 'react';
import { getProjectById, updateProjectModule } from '@/lib/projects';
import type { IProject, ModuleKey } from '@/lib/types';

/**
 * 把表单输入防抖写入项目模块，避免切页/刷新丢草稿。
 * 首次挂载不写（避免刚打开页面就把数据重写一遍）；
 * 值与已存内容完全相同时也不写——否则只是打开页面，板块页头的「最近更新」就会被刷成今天。
 */
export function useModuleAutosave<K extends ModuleKey>(
  projectId: string | undefined,
  moduleKey: K,
  value: Partial<IProject['modules'][K]>,
  delay = 800,
): void {
  const serialized = JSON.stringify(value);
  const lastProjectRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!projectId) return;
    // 首次挂载、或切换项目时先跳过：此时 value 还是上一个项目的旧值，直接写会串数据
    if (lastProjectRef.current !== projectId) {
      lastProjectRef.current = projectId;
      return;
    }
    const timer = setTimeout(() => {
      try {
        const parsed = JSON.parse(serialized) as Partial<IProject['modules'][K]>;
        const current = getProjectById(projectId)?.modules[moduleKey] as unknown as
          | Record<string, unknown>
          | undefined;
        if (current) {
          const unchanged = Object.keys(parsed).every(
            (k) => JSON.stringify(current[k]) === JSON.stringify((parsed as Record<string, unknown>)[k]),
          );
          if (unchanged) return;
        }
        updateProjectModule(projectId, moduleKey, parsed);
      } catch {
        /* 序列化失败时跳过本次自动保存 */
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [projectId, moduleKey, serialized, delay]);
}
