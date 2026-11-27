import ports from '../../.codex-ports.json';

/** Read the registered local backend without restarting the existing Vite process. */
export function apiUrl(path: string): string {
  if (!import.meta.env.DEV) return path;
  const oss = path.startsWith('/api/oss/') && ports.services.filter(service => /^oss-materials(?:-v\d+)?$/.test(service.name)).at(-1);
  const backend = oss || ports.services.filter((service) => service.name.startsWith('codex-ai')).at(-1);
  const host = window.location.hostname === 'localhost' ? 'localhost' : '127.0.0.1';
  if (backend) return `http://${host}:${backend.port}${path}`;
  return path;
}
