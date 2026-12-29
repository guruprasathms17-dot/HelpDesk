'use client';

import { ReactNode } from 'react';
import { User } from '@/types/helpdesk';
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
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar user={user} onLogout={onLogout} />
      <main className="flex-1 overflow-x-hidden">
        <header className="flex flex-col gap-3 border-b border-slate-200 bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
            {subtitle && (
              <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
        <div className="mx-auto max-w-6xl px-6 py-6">{children}</div>
      </main>
    </div>
  );
}
