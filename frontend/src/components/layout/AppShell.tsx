'use client';

import { ReactNode, useEffect, useState } from 'react';
import { User } from '@/types/helpdesk';
import { useTheme } from '@/components/theme/ThemeProvider';
import { GuidedTour, getTourStorageKey } from '@/components/tour/GuidedTour';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  user: User;
  onLogout: () => void;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  user,
  onLogout,
  title,
  subtitle,
  actions,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const [tourOpen, setTourOpen] = useState(false);

  // Auto-launch the onboarding tour once per role on first visit
  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(getTourStorageKey(user.role));
      if (!seen) {
        const timer = window.setTimeout(() => setTourOpen(true), 450);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
    return undefined;
  }, [user.role]);

  return (
    <div className="flex min-h-screen flex-col bg-resolvedesk-cloud text-resolvedesk-navy transition-colors dark:bg-dark-canvas dark:text-slate-100 md:flex-row">
      <Sidebar user={user} onLogout={onLogout} />
      <main className="flex-1 overflow-x-hidden">
        <header className="flex flex-col gap-3 border-b border-resolvedesk-border bg-white/95 px-6 py-4 backdrop-blur dark:border-dark-border dark:bg-dark-surface/95 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-bold tracking-tight text-resolvedesk-navy dark:text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {actions}

            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-resolvedesk-border bg-white px-3 py-1.5 text-xs font-semibold text-resolvedesk-navy transition-colors hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <svg className="h-3.5 w-3.5 text-resolvedesk-sky" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
              Take Tour
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-resolvedesk-border bg-white px-3 py-1.5 text-xs font-semibold text-resolvedesk-navy transition-colors hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {theme === 'dark' ? (
                <>
                  <svg className="h-3.5 w-3.5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="4" />
                    <path strokeLinecap="round" d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                  </svg>
                  Light
                </>
              ) : (
                <>
                  <svg className="h-3.5 w-3.5 text-slate-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                  Dark
                </>
              )}
            </button>
          </div>
        </header>
        <div className="mx-auto max-w-7xl px-6 py-6">{children}</div>
      </main>

      <GuidedTour role={user.role} open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
