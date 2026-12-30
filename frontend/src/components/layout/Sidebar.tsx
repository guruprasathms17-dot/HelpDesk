'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ResolveDeskLogo } from '@/components/brand/ResolveDeskLogo';
import { User } from '@/types/helpdesk';

interface SidebarProps {
  user: User;
  onLogout: () => void;
}

function NavIcon({ name }: { name: 'tickets' | 'new' | 'dashboard' | 'users' | 'settings' }) {
  if (name === 'new') {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
      </svg>
    );
  }
  if (name === 'dashboard') {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (name === 'users') {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    );
  }
  if (name === 'settings') {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7z" />
    </svg>
  );
}

export function Sidebar({ user, onLogout }: SidebarProps) {
  const pathname = usePathname();

  const roleSubtitle =
    user.role === 'admin'
      ? 'Admin Console'
      : user.role === 'agent'
      ? 'Agent Workspace'
      : 'Customer Portal';

  const links: Array<{
    href: string;
    label: string;
    icon: 'tickets' | 'new' | 'dashboard' | 'users' | 'settings';
    tourId?: string;
  }> =
    user.role === 'customer'
      ? [
          { href: '/customer', label: 'My Tickets', icon: 'tickets', tourId: 'nav-customer' },
          { href: '/customer/new', label: 'New Ticket', icon: 'new', tourId: 'new-ticket' },
          { href: '/settings', label: 'Settings', icon: 'settings', tourId: 'nav-settings' },
        ]
      : [
          {
            href: '/agent',
            label: user.role === 'admin' ? 'Dashboard' : 'Ticket Queue',
            icon: user.role === 'admin' ? 'dashboard' : 'tickets',
            tourId: 'nav-queue',
          },
          ...(user.role === 'admin'
            ? [
                {
                  href: '/admin/users',
                  label: 'Manage Users',
                  icon: 'users' as const,
                  tourId: 'nav-admin-users',
                },
              ]
            : []),
          { href: '/settings', label: 'Settings', icon: 'settings', tourId: 'nav-settings' },
        ];

  return (
    <aside className="flex w-full flex-col border-b border-resolvedesk-border bg-white text-slate-700 transition-colors dark:border-dark-border dark:bg-dark-surface dark:text-slate-100 md:min-h-screen md:w-[232px] md:border-b-0 md:border-r">
      <div className="border-b border-resolvedesk-border px-5 py-4 dark:border-dark-border">
        <ResolveDeskLogo subtitle={roleSubtitle} />
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Workspace
        </p>
        {links.map((link) => {
          const isActive =
            pathname === link.href ||
            (link.href !== '/customer' &&
              link.href !== '/agent' &&
              pathname.startsWith(link.href));

          return (
            <Link
              key={link.href}
              href={link.href}
              data-tour={link.tourId}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-resolvedesk-sky-bg text-resolvedesk-navy dark:bg-sky-950/70 dark:text-sky-300'
                  : 'text-slate-600 hover:bg-resolvedesk-cloud hover:text-resolvedesk-navy dark:text-slate-300 dark:hover:bg-dark-elevated dark:hover:text-white'
              }`}
            >
              <NavIcon name={link.icon} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-resolvedesk-border px-4 py-4 dark:border-dark-border">
        <Link
          href="/settings"
          className="mb-3 block rounded-xl border border-resolvedesk-border bg-resolvedesk-cloud/70 p-3 transition-colors hover:border-resolvedesk-sky/50 dark:border-dark-border dark:bg-dark-elevated dark:hover:border-sky-800"
        >
          <p className="truncate text-sm font-semibold text-resolvedesk-navy dark:text-white">
            {user.full_name}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {user.email}
          </p>
          <span className="mt-2 inline-block rounded-full bg-resolvedesk-sky-bg px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-resolvedesk-sky-text dark:bg-sky-950/80 dark:text-sky-300">
            {user.role}
          </span>
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className="w-full rounded-lg border border-resolvedesk-border bg-white px-3 py-2 text-sm font-semibold text-resolvedesk-navy transition-colors hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
