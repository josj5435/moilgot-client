export type Health = {
  status: 'ready' | 'unavailable';
  api: 'ok';
  database: 'connected' | 'unavailable';
  schema?: { status: 'current' | 'pending'; version: string | null; pending: string[] };
};

export async function getHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch('/api/health', { signal, credentials: 'same-origin' });
  const body: unknown = await response.json();
  if (!body || typeof body !== 'object' || !('status' in body) || !('database' in body)) {
    throw new Error('Unexpected health response.');
  }
  return body as Health;
}
