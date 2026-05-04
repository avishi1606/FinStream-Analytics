import { apiClient, tokenStore } from './api-client';

export type Me = {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  roleAssignments: { role: { name: string; permissions: string[] } }[];
};

export async function login(email: string, password: string) {
  const { data } = await apiClient.post<{ accessToken: string; refreshToken: string }>(
    '/auth/login',
    { email, password },
  );
  tokenStore.set(data.accessToken, data.refreshToken);
  return data;
}

export async function register(email: string, password: string) {
  const { data } = await apiClient.post<{ accessToken: string; refreshToken: string }>(
    '/auth/register',
    { email, password },
  );
  tokenStore.set(data.accessToken, data.refreshToken);
  return data;
}

export async function logout() {
  const refresh = tokenStore.refresh;
  try {
    if (refresh) await apiClient.post('/auth/logout', { refreshToken: refresh });
  } finally {
    tokenStore.clear();
  }
}

export async function fetchMe(): Promise<Me | null> {
  try {
    const { data } = await apiClient.get<Me>('/auth/me');
    return data;
  } catch {
    return null;
  }
}

export function permissionsFromMe(me: Me | null): Set<string> {
  if (!me) return new Set();
  return new Set(me.roleAssignments.flatMap((r) => r.role.permissions));
}
