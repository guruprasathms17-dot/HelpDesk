'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  apiRequest,
  clearAuthSession,
  getStoredToken,
} from '@/lib/apiClient';
import { User, UserRole } from '@/types/helpdesk';

interface UseAuthOptions {
  redirectIfUnauthenticated?: boolean;
  allowedRoles?: UserRole[];
}

export function useAuth(options: UseAuthOptions = {}) {
  const { redirectIfUnauthenticated = true, allowedRoles } = options;
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Convert array option to a stable primitive key so inline literals like
  // useAuth({ allowedRoles: ['agent', 'admin'] }) never trigger re-fetch loops.
  const allowedRolesKey = allowedRoles ? allowedRoles.slice().sort().join(',') : '';

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadUser = useCallback(async () => {
    if (inFlightRef.current) return;

    const token = getStoredToken();
    if (!token) {
      if (mountedRef.current) {
        setUser(null);
        setLoading(false);
      }
      if (redirectIfUnauthenticated) {
        router.replace('/login');
      }
      return;
    }

    inFlightRef.current = true;
    try {
      const data = await apiRequest<{ user: User }>('/auth/me', {
        skipAuthRedirect: !redirectIfUnauthenticated,
      });

      if (!mountedRef.current) return;

      setUser(data.user);

      const allowedList = allowedRolesKey ? allowedRolesKey.split(',') : null;
      if (allowedList && !allowedList.includes(data.user.role)) {
        // Redirect authenticated users to their own home portal
        if (data.user.role === 'customer') {
          router.replace('/customer');
        } else {
          router.replace('/agent');
        }
      }
    } catch {
      clearAuthSession();
      if (mountedRef.current) {
        setUser(null);
      }
      if (redirectIfUnauthenticated) {
        router.replace('/login');
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [allowedRolesKey, redirectIfUnauthenticated, router]);

  // Fetch /auth/me once per mount (or if auth options actually change).
  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const logout = useCallback(() => {
    clearAuthSession();
    setUser(null);
    router.replace('/login');
  }, [router]);

  return { user, loading, logout, refreshUser: loadUser };
}
