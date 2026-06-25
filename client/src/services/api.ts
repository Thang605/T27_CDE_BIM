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

/**
 * Upload request (multipart/form-data)
 */
async function uploadRequest<T>(path: string, formData: FormData): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body: formData,
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload Error');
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

// Companies
export const companiesApi = {
  list: () => request<any[]>('/companies'),
  create: (data: any) => request<any>('/companies', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => request(`/companies/${id}`, { method: 'DELETE' }),
};

// Folders
export const foldersApi = {
  list: (projectId: string) => request<any[]>(`/folders?projectId=${projectId}`),
  create: (data: { projectId: string; name: string; prefixCode?: string; parentId?: string }) =>
    request<any>('/folders', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: { name?: string; prefixCode?: string; parentId?: string }) =>
    request<any>(`/folders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request(`/folders/${id}`, { method: 'DELETE' }),
  importTemplate: (data: { projectId: string; treeData: any[] }) =>
    request<{ message: string }>('/folders/import', { method: 'POST', body: JSON.stringify(data) }),
};

// Users (Admin)
export const usersApi = {
  list: (params?: { companyId?: string; role?: string }) => {
    const query = new URLSearchParams();
    if (params?.companyId) query.set('companyId', params.companyId);
    if (params?.role) query.set('role', params.role);
    return request<any[]>(`/users?${query}`);
  },
  create: (data: { email: string; name: string; password?: string; role?: string; companyId?: string }) =>
    request<any>('/users', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<any>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<any>(`/users/${id}`, { method: 'DELETE' }),
  changePassword: (data: any) =>
    request<{ message: string }>('/users/change-password', { method: 'POST', body: JSON.stringify(data) }),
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

  updateStatus: (id: string, status: string, reason?: string, suitabilityCode?: string) =>
    request(`/documents/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason, suitabilityCode }),
    }),

  setSuitability: (id: string, suitabilityCode: string) =>
    request(`/documents/${id}/suitability`, {
      method: 'PATCH',
      body: JSON.stringify({ suitabilityCode }),
    }),

  move: (id: string, targetFolderId: string) =>
    request(`/documents/${id}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ targetFolderId }),
    }),

  rename: (id: string, nameCode: string) =>
    request<any>(`/documents/${id}/rename`, {
      method: 'PATCH',
      body: JSON.stringify({ nameCode }),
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

  listWithDocuments: (projectId?: string) =>
    request<{ documents: any[]; fragmentFiles: any[]; total: number }>(`/fragments/with-documents${projectId ? `?projectId=${projectId}` : ''}`),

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

  get: (id: string) =>
    request<any>(`/issues/${id}`),

  create: (data: any) =>
    request('/issues', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: any) =>
    request(`/issues/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  delete: (id: string) =>
    request<any>(`/issues/${id}`, { method: 'DELETE' }),

  addComment: (issueId: string, content: string) =>
    request(`/issues/${issueId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  getComments: (issueId: string) =>
    request<any[]>(`/issues/${issueId}/comments`),

  exportBcf: async (projectId: string): Promise<Blob> => {
    const token = getToken();
    const res = await fetch(`${BASE_URL}/issues/export-bcf?projectId=${encodeURIComponent(projectId)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: 'Export failed' }));
      throw new Error(data.error || 'Export failed');
    }
    return res.blob();
  },

  importBcf: (file: File, projectId: string) => {
    const formData = new FormData();
    formData.append('bcfFile', file);
    formData.append('projectId', projectId);
    return uploadRequest<{ imported: number; issues: any[] }>('/issues/import-bcf', formData);
  },
};

// RFI (Request for Information)
export const rfiApi = {
  list: (projectId: string, params?: { status?: string; assigneeId?: string }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.assigneeId) query.set('assigneeId', params.assigneeId);
    return request<any[]>(`/projects/${projectId}/rfis?${query}`);
  },

  get: (projectId: string, rfiId: string) =>
    request<any>(`/projects/${projectId}/rfis/${rfiId}`),

  create: (projectId: string, data: {
    code: string; title: string; question: string;
    priority?: string; assigneeId?: string; managerId?: string;
    dueDate?: string; linkedDocumentId?: string; elementId?: string;
  }) =>
    request<any>(`/projects/${projectId}/rfis`, {
      method: 'POST', body: JSON.stringify(data),
    }),

  update: (projectId: string, rfiId: string, data: any) =>
    request<any>(`/projects/${projectId}/rfis/${rfiId}`, {
      method: 'PATCH', body: JSON.stringify(data),
    }),

  addComment: (projectId: string, rfiId: string, content: string, isOfficialAnswer = false) =>
    request<any>(`/projects/${projectId}/rfis/${rfiId}/comments`, {
      method: 'POST', body: JSON.stringify({ content, isOfficialAnswer }),
    }),
};

// Projects
export const projectsApi = {
  list: () => request<any[]>('/projects'),
  get: (id: string) => request<any>(`/projects/${id}`),
  create: (data: { name: string; code: string; description?: string }) =>
    request<any>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<any>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<any>(`/projects/${id}`, { method: 'DELETE' }),
  getStats: (id: string) =>
    request<any>(`/projects/${id}/stats`),
  addMember: (id: string, userId: string, role?: string) =>
    request<any>(`/projects/${id}/members`, { method: 'POST', body: JSON.stringify({ userId, role }) }),
  removeMember: (id: string, userId: string) =>
    request<any>(`/projects/${id}/members/${userId}`, { method: 'DELETE' }),
  updateMember: (id: string, userId: string, role: string) =>
    request<any>(`/projects/${id}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  getCompanies: (id: string) =>
    request<any[]>(`/projects/${id}/companies`),
  addCompany: (id: string, companyId: string, role?: string) =>
    request<any>(`/projects/${id}/companies`, { method: 'POST', body: JSON.stringify({ companyId, role }) }),
  removeCompany: (id: string, companyId: string) =>
    request<any>(`/projects/${id}/companies/${companyId}`, { method: 'DELETE' }),
  listApprovalRules: (projectId: string) =>
    request<any[]>(`/projects/${projectId}/approval-rules`),
  upsertApprovalRule: (projectId: string, data: { discipline: string; role?: string; userId?: string | null }) =>
    request<any>(`/projects/${projectId}/approval-rules`, { method: 'POST', body: JSON.stringify(data) }),
  deleteApprovalRule: (projectId: string, discipline: string) =>
    request<any>(`/projects/${projectId}/approval-rules/${discipline}`, { method: 'DELETE' }),
};

// Notifications
export const notificationsApi = {
  list: (page = 1) =>
    request<{ notifications: any[]; total: number; unreadCount: number; page: number }>(`/notifications?page=${page}`),

  unreadCount: () =>
    request<{ count: number }>('/notifications/unread-count'),

  markRead: (id: string) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),

  markAllRead: () =>
    request('/notifications/read-all', { method: 'PATCH' }),
};

// Audit Logs
export const auditApi = {
  list: (filters?: { entity?: string; action?: string; page?: number }) => {
    const query = new URLSearchParams();
    if (filters?.entity) query.set('entity', filters.entity);
    if (filters?.action) query.set('action', filters.action);
    if (filters?.page) query.set('page', String(filters.page));
    return request<{ logs: any[]; total: number; page: number; totalPages: number }>(`/audit-logs?${query}`);
  },
};

// Dashboard
export const dashboardApi = {
  stats: () => request<any>('/dashboard/stats'),
};
