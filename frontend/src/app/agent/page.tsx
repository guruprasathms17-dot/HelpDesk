'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { TicketTable } from '@/components/tickets/TicketTable';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/apiClient';
import { MetricsSummary, Ticket, TicketListResponse } from '@/types/helpdesk';

export default function AgentQueuePage() {
  const { user, loading, logout } = useAuth({ allowedRoles: ['agent', 'admin'] });
  const userId = user?.id ?? null;
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assignedFilter, setAssignedFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const requestSeqRef = useRef(0);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ limit: '50' });
    if (statusFilter) params.set('status', statusFilter);
    if (priorityFilter) params.set('priority', priorityFilter);
    if (assignedFilter) params.set('assigned_to', assignedFilter);
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  }, [assignedFilter, priorityFilter, search, statusFilter]);

  const loadDashboard = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setFetching(true);
    setError('');
    try {
      const [metricsData, listData] = await Promise.all([
        apiRequest<MetricsSummary>('/metrics/summary'),
        apiRequest<TicketListResponse>(`/tickets?${queryString}`),
      ]);

      if (seq !== requestSeqRef.current) return;
      setMetrics(metricsData);
      setTickets(listData.tickets);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load ticket queue.');
    } finally {
      if (seq === requestSeqRef.current) {
        setFetching(false);
      }
    }
  }, [queryString]);

  useEffect(() => {
    if (!userId) return;
    loadDashboard();
    return () => {
      // Invalidate in-flight response if unmounted or filters change
      requestSeqRef.current += 1;
    };
  }, [userId, loadDashboard]);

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
      title="Support Ticket Queue"
      subtitle="Triage incoming tickets, manage priorities, and resolve customer issues."
    >
      {metrics && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Total Tickets</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {metrics.total}
            </div>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 shadow-sm">
            <div className="text-xs font-medium text-blue-700">Open</div>
            <div className="mt-1 text-2xl font-bold text-blue-900">
              {metrics.by_status.open}
            </div>
          </div>
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
            <div className="text-xs font-medium text-indigo-700">In Progress</div>
            <div className="mt-1 text-2xl font-bold text-indigo-900">
              {metrics.by_status.in_progress}
            </div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
            <div className="text-xs font-medium text-amber-700">Unassigned</div>
            <div className="mt-1 text-2xl font-bold text-amber-900">
              {metrics.unassigned}
            </div>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
            <div className="text-xs font-medium text-rose-700">Overdue SLA</div>
            <div className="mt-1 text-2xl font-bold text-rose-900">
              {metrics.overdue_sla}
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ticket #, title, category..."
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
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
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <select
          value={assignedFilter}
          onChange={(e) => setAssignedFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All assignees</option>
          <option value="me">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {fetching ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading ticket queue...
        </div>
      ) : (
        <TicketTable
          tickets={tickets}
          baseHref="/agent/tickets"
          showCustomerColumn
          emptyMessage="No tickets match the current filters."
        />
      )}
    </AppShell>
  );
}
