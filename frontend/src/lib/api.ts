const BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => request<any>('/api/v1/overview'),
  getSystemStatus: () => request<any>('/api/v1/system/status'),

  // Profile
  getProfile: () => request<any>('/api/v1/profile'),
  updateProfile: (data: any) => request<any>('/api/v1/profile', { method: 'PATCH', body: JSON.stringify(data) }),
  addSkill: (data: any) => request<any>('/api/v1/profile/skills', { method: 'POST', body: JSON.stringify(data) }),
  deleteSkill: (skillId: string) => request<any>(`/api/v1/profile/skills/${skillId}`, { method: 'DELETE' }),
  addGoal: (data: any) => request<any>('/api/v1/profile/goals', { method: 'POST', body: JSON.stringify(data) }),

  // DevIntel
  getDiscoveries: (params = '') => request<any>(`/api/v1/devintel/discoveries${params}`),
  getRepositories: () => request<any>('/api/v1/devintel/repositories'),
  addRepository: (data: any) => request<any>('/api/v1/devintel/repositories', { method: 'POST', body: JSON.stringify(data) }),
  runDevIntel: () => request<any>('/api/v1/devintel/run', { method: 'POST' }),

  // Opportunities
  getOpportunities: (params = '') => request<any>(`/api/v1/opportunities${params}`),
  getSkillGaps: () => request<any>('/api/v1/opportunities/skill-gaps'),
  updateOpportunityStatus: (id: string, status: string) =>
    request<any>(`/api/v1/opportunities/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  runOpportunities: () => request<any>('/api/v1/opportunities/run', { method: 'POST' }),

  // Performance
  getAnalytics: () => request<any>('/api/v1/performance/analytics'),
  getTasks: () => request<any>('/api/v1/performance/tasks'),
  createTask: (data: any) => request<any>('/api/v1/performance/tasks', { method: 'POST', body: JSON.stringify(data) }),
  completeTask: (id: string, data: any = {}) =>
    request<any>(`/api/v1/performance/tasks/${id}/complete`, { method: 'POST', body: JSON.stringify(data) }),
  postponeTask: (id: string) => request<any>(`/api/v1/performance/tasks/${id}/postpone`, { method: 'POST', body: JSON.stringify({}) }),
  logActivity: (data: any) => request<any>('/api/v1/performance/activities', { method: 'POST', body: JSON.stringify(data) }),
  runWeeklyAnalysis: () => request<any>('/api/v1/performance/run-weekly', { method: 'POST' }),

  // Intelligence & Notifications
  getRecommendations: () => request<any>('/api/v1/intelligence/recommendations'),
  updateRecommendationStatus: (id: string, status: string) =>
    request<any>(`/api/v1/intelligence/recommendations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  runSynthesis: () => request<any>('/api/v1/intelligence/synthesize', { method: 'POST' }),
  getNotifications: () => request<any>('/api/v1/notifications'),
  triggerMorning: () => request<any>('/api/v1/notifications/trigger-morning', { method: 'POST' }),
  triggerEvening: () => request<any>('/api/v1/notifications/trigger-evening', { method: 'POST' }),
  retryNotifications: () => request<any>('/api/v1/notifications/retry', { method: 'POST' }),
};
