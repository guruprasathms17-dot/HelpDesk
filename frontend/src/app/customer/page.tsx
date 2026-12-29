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
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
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
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          + New Ticket
        </Link>
      }
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ticket number, title, or category..."
          className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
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
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {fetching ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading tickets...
        </div>
      ) : (
        <TicketTable
          tickets={tickets}
          baseHref="/customer/tickets"
          emptyMessage="You have not created any support tickets yet."
        />
      )}
    </AppShell>
  );
}
