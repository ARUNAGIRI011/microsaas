type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  workspaceId?: string;
};

const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export async function apiRequest<T>(path: string, accessToken: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    authorization: 'Bearer ' + accessToken
  };
  if (options.workspaceId) headers['x-workspace-id'] = options.workspaceId;
  if (options.body !== undefined) headers['content-type'] = 'application/json';

  const response = await fetch(apiBase + '/api' + path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const payload = await response.json().catch(() => ({})) as { message?: string; error?: string };
  if (!response.ok) {
    throw new Error(payload.message ?? payload.error ?? 'The request could not be completed.');
  }
  return payload as T;
}

export async function uploadFile<T>(path: string, accessToken: string, workspaceId: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('resume', file);
  const response = await fetch(apiBase + '/api' + path, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + accessToken, 'x-workspace-id': workspaceId },
    body: form
  });
  const payload = await response.json().catch(() => ({})) as { message?: string; error?: string };
  if (!response.ok) throw new Error(payload.message ?? payload.error ?? 'The file upload could not be completed.');
  return payload as T;
}
