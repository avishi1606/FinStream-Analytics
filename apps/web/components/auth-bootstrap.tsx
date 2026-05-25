'use client';

import { useEffect } from 'react';
import { login } from '@/lib/auth';
import { tokenStore } from '@/lib/api-client';

const DEV_EMAIL = process.env.NEXT_PUBLIC_SEED_ADMIN_EMAIL ?? 'admin@paymentsx.local';
const DEV_PASSWORD = process.env.NEXT_PUBLIC_SEED_ADMIN_PASSWORD ?? 'changeme_dev_only';

/** Signs in with seeded admin credentials when no session exists (no login UI). */
export function AuthBootstrap() {
  useEffect(() => {
    if (tokenStore.access) return;
    login(DEV_EMAIL, DEV_PASSWORD).catch(() => {
      // API may be down or DB not seeded — pages will show their own errors
    });
  }, []);

  return null;
}
