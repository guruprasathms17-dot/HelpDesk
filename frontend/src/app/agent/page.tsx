'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardCharts } from '@/components/dashboard/DashboardCharts';
import { TicketCardGrid } from '@/components/tickets/TicketCardGrid';
import { TicketTable } from '@/components/tickets/TicketTable';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/apiClient';
import { MetricsSummary, Ticket, TicketListResponse, TicketStatus } from '@/types/helpdesk';

const STATUS_TABS: Array<{ value: '' | TicketStatus; label: string }> = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'waiting_on_customer', label: 'Waiting' },
  { value: 'reopened', label: 'Reopened' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Loading...
      </div>
    );
  }

  const isAdmin = user.role === 'admin';
  const openPendingCount = metrics
    ? (metrics.by_status.open || 0) +
      (metrics.by_status.in_progress || 0) +
      (metrics.by_status.waiting_on_customer || 0) +
      (metrics.by_status.reopened || 0)
    : 0;

  return (
    <AppShell
      user={user}
      onLogout={logout}
      title={isAdmin ? 'Admin Dashboard' : 'Support Ticket Queue'}
      subtitle={
        isAdmin
          ? 'Monitor live support KPIs, workflow distribution, and team workload.'
          : 'Triage incoming tickets, switch status tabs, and resolve customer issues.'
      }
    >
      {/* Admin: Editorial KPI Summary Cards + Real-Data Charts */}
      {isAdmin && metrics && (
        <>
          <div
            data-tour="kpi-cards"
            className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Total Tickets */}
            <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Total Tickets
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-resolvedesk-sky-bg text-resolvedesk-navy dark:bg-sky-950/70 dark:text-sky-300">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7z" />
                  </svg>
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="font-display text-3xl font-bold tabular-nums text-resolvedesk-navy dark:text-white">
                  {metrics.total}
                </p>
                <span className="rounded-full bg-resolvedesk-sky-bg px-2.5 py-0.5 text-xs font-semibold text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300">
                  {metrics.unassigned} unassigned
                </span>
              </div>
            </div>

            {/* Open / Pending */}
            <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Open / Pending
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-resolvedesk-amber-bg text-resolvedesk-amber-text dark:bg-amber-950/70 dark:text-amber-300">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
                  </svg>
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="font-display text-3xl font-bold tabular-nums text-resolvedesk-navy dark:text-white">
                  {openPendingCount}
                </p>
                <span className="rounded-full bg-resolvedesk-crimson-bg px-2.5 py-0.5 text-xs font-semibold text-resolvedesk-crimson-text dark:bg-red-950/70 dark:text-red-300">
                  {metrics.overdue_sla} overdue
                </span>
              </div>
            </div>

            {/* Resolved */}
            <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Resolved
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />
                  </svg>
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="font-display text-3xl font-bold tabular-nums text-resolvedesk-navy dark:text-white">
                  {metrics.by_status.resolved}
                </p>
                <span className="rounded-full bg-resolvedesk-emerald-bg px-2.5 py-0.5 text-xs font-semibold text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300">
                  {metrics.total > 0
                    ? `${Math.round((metrics.by_status.resolved / metrics.total) * 100)}%`
                    : '0%'}
                </span>
              </div>
            </div>

            {/* Closed */}
            <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Closed
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-dark-elevated dark:text-slate-300">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 1 1 0-4h14a2 2 0 1 1 0 4M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8m-9 4h4" />
                  </svg>
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="font-display text-3xl font-bold tabular-nums text-resolvedesk-navy dark:text-white">
                  {metrics.by_status.closed}
                </p>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-dark-elevated dark:text-slate-300">
                  {metrics.total > 0
                    ? `${Math.round((metrics.by_status.closed / metrics.total) * 100)}%`
                    : '0%'}
                </span>
              </div>
            </div>
          </div>

          <DashboardCharts metrics={metrics} tickets={tickets} />
        </>
      )}

      {/* Agent: Top Status-Filter Tabs with Live Counts */}
      {!isAdmin && (
        <div
          data-tour="status-tabs"
          className="mb-5 flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter tickets by status"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            const count = metrics
              ? tab.value === ''
                ? metrics.total
                : metrics.by_status[tab.value] || 0
              : null;

            return (
              <button
                key={tab.value || 'all'}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.value)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-resolvedesk-navy bg-resolvedesk-navy text-white shadow-sm dark:border-resolvedesk-sky dark:bg-resolvedesk-sky dark:text-resolvedesk-navy'
                    : 'border-resolvedesk-border bg-white text-slate-600 hover:border-resolvedesk-sky/50 hover:text-resolvedesk-navy dark:border-dark-border dark:bg-dark-surface dark:text-slate-300 dark:hover:bg-dark-elevated'
                }`}
              >
                <span>{tab.label}</span>
                {count !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white dark:bg-resolvedesk-navy/15 dark:text-resolvedesk-navy'
                        : 'bg-resolvedesk-cloud text-slate-600 dark:bg-dark-elevated dark:text-slate-300'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Filter Controls */}
      <div
        data-tour="queue-filters"
        className={`mb-5 grid gap-3 sm:grid-cols-2 ${
          isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        }`}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ticket #, title, category..."
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
        />
        {isAdmin && (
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
        )}
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="">All assignees</option>
          <option value="me">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      <div data-tour="ticket-list" aria-busy={fetching}>
        {fetching ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Loading ticket queue...
          </div>
        ) : isAdmin ? (
          <TicketTable
            tickets={tickets}
            baseHref="/agent/tickets"
            showCustomerColumn
            emptyMessage="No tickets match the current filters."
          />
        ) : (
          <TicketCardGrid
            tickets={tickets}
            baseHref="/agent/tickets"
            emptyMessage="No tickets match the current filters."
          />
        )}
      </div>
    </AppShell>
  );
}
