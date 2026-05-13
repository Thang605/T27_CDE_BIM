/**
 * API Client for CDE-OpenBIM
 * Handles auth tokens and API calls
 */

const BASE_URL = '/api';

function getToken(): string | null {
  return localStorage.getItem('accessToken');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    // Token expired - try refresh or redirect to login
    // Don't reload for dev/demo tokens to avoid infinite loop
    const currentToken = getToken();
    if (currentToken && currentToken !== 'dev-auto-token' && currentToken !== 'demo-token') {
      localStorage.removeItem('accessToken');
      window.location.reload();
    }
    throw new Error('Session expired');
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'API Error');
  return data;
}

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    request<{ user: any; accessToken: string; refreshToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (data: { email: string; password: string; name: string; role?: string }) =>
    request<{ user: any; accessToken: string; refreshToken: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// Documents
export const documentsApi = {
  list: (params?: { projectId?: string; discipline?: string; status?: string; page?: number }) => {
    const query = new URLSearchParams();
    if (params?.projectId) query.set('projectId', params.projectId);
    if (params?.discipline) query.set('discipline', params.discipline);
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    return request<{ documents: any[]; total: number; page: number; totalPages: number }>(`/documents?${query}`);
  },

  get: (id: string) =>
    request<any>(`/documents/${id}`),

  generateName: (data: { projectCode: string; zoneCode: string; discipline: string; level: string; docType: string; roleCode: string }) =>
    request<{ nameCode: string; validation: { valid: boolean; errors: string[] } }>('/documents/generate-name', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateStatus: (id: string, status: string) =>
    request(`/documents/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getVersions: (id: string) =>
    request<any[]>(`/documents/${id}/versions`),

  create: (data: any) =>
    request('/documents', { method: 'POST', body: JSON.stringify(data) }),

  revise: (id: string, data: any) =>
    request(`/documents/${id}/revise`, { method: 'POST', body: JSON.stringify(data) }),

  fragmentStatus: (id: string) =>
    request<{ isFragReady: boolean; hasFragmentFile: boolean; nameCode: string }>(`/documents/${id}/fragment-status`),

  triggerConvert: (id: string) =>
    request<{ success: boolean; sizeReduction: string; durationMs: number }>(`/documents/${id}/convert`, { method: 'POST' }),

  delete: (id: string) =>
    request(`/documents/${id}`, { method: 'DELETE' }),

  getFileUrl: (id: string) =>
    `${BASE_URL}/documents/${id}/file`,
};

// Fragments
export const fragmentsApi = {
  list: () =>
    request<{ fragments: { name: string; size: number; created: string }[]; total: number }>('/fragments'),

  listWithDocuments: () =>
    request<{ documents: any[]; fragmentFiles: any[]; total: number }>('/fragments/with-documents'),

  check: (name: string) =>
    request<{ exists: boolean }>(`/fragments/${name}/check`),

  getUrl: (name: string) =>
    `${BASE_URL}/fragments/${name}`,
};

// Issues
export const issuesApi = {
  list: (params?: { projectId?: string; status?: string; assigneeId?: string }) => {
    const query = new URLSearchParams();
    if (params?.projectId) query.set('projectId', params.projectId);
    if (params?.status) query.set('status', params.status);
    if (params?.assigneeId) query.set('assigneeId', params.assigneeId);
    return request<{ issues: any[]; total: number }>(`/issues?${query}`);
  },

  create: (data: any) =>
    request('/issues', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: any) =>
    request(`/issues/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  addComment: (issueId: string, content: string) =>
    request(`/issues/${issueId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
};

// Projects
export const projectsApi = {
  list: () => request<any[]>('/projects'),
  get: (id: string) => request<any>(`/projects/${id}`),
};
