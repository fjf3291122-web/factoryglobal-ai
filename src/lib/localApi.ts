// 新检出代码在本机首次分配端口前也可执行类型检查与构建。
type PortConfig = { services: { name: string; port: number }[] };
const files = import.meta.glob<PortConfig>('../../.codex-ports.json', { eager: true, import: 'default' });
const ports = files['../../.codex-ports.json'] ?? { services: [] };

/** Read the registered local backend without restarting the existing Vite process. */
export function apiUrl(path: string): string {
  if (!import.meta.env.DEV) return path;
  const oss = path.startsWith('/api/oss/') && ports.services.filter(service => /^oss-materials(?:-v\d+)?$/.test(service.name)).at(-1);
  const backend = oss || ports.services.filter((service) => service.name.startsWith('codex-ai')).at(-1);
  const host = window.location.hostname === 'localhost' ? 'localhost' : '127.0.0.1';
  if (backend) return `http://${host}:${backend.port}${path}`;
  return path;
}
