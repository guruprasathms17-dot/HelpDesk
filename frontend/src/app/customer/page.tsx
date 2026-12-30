'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { TicketTable } from '@/components/tickets/TicketTable';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/apiClient';
import { Ticket, TicketListResponse } from '@/types/helpdesk';

export default function CustomerDashboardPage() {
  const { user, loading, logout } = useAuth({ allowedRoles: ['customer'] });
  const userId = user?.id ?? null;
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const requestSeqRef = useRef(0);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ limit: '50' });
    if (statusFilter) params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  }, [search, statusFilter]);

  const fetchTickets = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setFetching(true);
    setError('');
    try {
      const data = await apiRequest<TicketListResponse>(`/tickets?${queryString}`);
      if (seq !== requestSeqRef.current) return;
      setTickets(data.tickets);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load tickets.');
    } finally {
      if (seq === requestSeqRef.current) {
        setFetching(false);
      }
    }
  }, [queryString]);

  useEffect(() => {
    if (!userId) return;
    fetchTickets();
    return () => {
      requestSeqRef.current += 1;
    };
  }, [userId, fetchTickets]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Loading...
      </div>
    );
  }

  return (
    <AppShell
      user={user}
      onLogout={logout}
      title="My Support Tickets"
      subtitle="Track your requests and reply to our support team."
      actions={
        <Link
          href="/customer/new"
          data-tour="new-ticket-cta"
          className="rounded-lg bg-resolvedesk-navy px-4 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
        >
          + New Ticket
        </Link>
      }
    >
      <div data-tour="queue-filters" className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ticket number, title, or category..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="waiting_on_customer">Waiting on Customer</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
          <option value="reopened">Reopened</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      <div data-tour="ticket-list" aria-busy={fetching}>
        {fetching ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Loading tickets...
          </div>
        ) : (
          <TicketTable
            tickets={tickets}
            baseHref="/customer/tickets"
            emptyMessage="You have not created any support tickets yet."
          />
        )}
      </div>
    </AppShell>
  );
}
