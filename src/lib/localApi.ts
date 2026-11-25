import ports from '../../.codex-ports.json';

/** Read the registered local backend without restarting the existing Vite process. */
export function apiUrl(path: string): string {
  const backend = ports.services.filter((service) => service.name.startsWith('codex-ai')).at(-1);
  if (import.meta.env.DEV && backend) return `http://127.0.0.1:${backend.port}${path}`;
  return path;
}
