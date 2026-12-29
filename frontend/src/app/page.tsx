'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, clearAuthSession, getStoredToken } from '@/lib/apiClient';
import { User } from '@/types/helpdesk';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      router.replace('/login');
      return;
    }

    apiRequest<{ user: User }>('/auth/me', { skipAuthRedirect: true })
      .then(({ user }) => {
        if (user.role === 'customer') {
          router.replace('/customer');
        } else {
          router.replace('/agent');
        }
      })
      .catch(() => {
        clearAuthSession();
        router.replace('/login');
      });
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
      Loading HelpDesk Pro...
    </div>
  );
}
