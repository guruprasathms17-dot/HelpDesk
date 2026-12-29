'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { User } from '@/types/helpdesk';

interface SidebarProps {
  user: User;
  onLogout: () => void;
}

export function Sidebar({ user, onLogout }: SidebarProps) {
  const pathname = usePathname();

  const links =
    user.role === 'customer'
      ? [
          { href: '/customer', label: 'My Tickets' },
          { href: '/customer/new', label: 'New Ticket' },
        ]
      : [
          { href: '/agent', label: 'Ticket Queue' },
          ...(user.role === 'admin'
            ? [{ href: '/admin/users', label: 'Manage Users' }]
            : []),
        ];

  return (
    <aside className="flex w-full flex-col border-b border-slate-200 bg-slate-900 text-slate-100 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
      <div className="px-6 py-5 border-b border-slate-800">
        <div className="text-lg font-bold tracking-tight text-white">
          HelpDesk Pro
        </div>
        <div className="text-xs text-slate-400">Big Bucks Innovation</div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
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
              className={`block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 px-4 py-4">
        <div className="mb-3">
          <p className="truncate text-sm font-medium text-white">
            {user.full_name}
          </p>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
          <span className="mt-1 inline-block rounded bg-slate-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-200">
            {user.role}
          </span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full rounded-md border border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
