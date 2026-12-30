'use client';

import { MetricsSummary, Ticket, TicketPriority, TicketStatus } from '@/types/helpdesk';
import { formatStatusLabel } from '@/lib/ticketTransitions';

interface DashboardChartsProps {
  metrics: MetricsSummary;
  tickets: Ticket[];
}

const STATUS_META: Array<{ status: TicketStatus; bar: string; dot: string }> = [
  { status: 'open', bar: 'bg-[#0EA5E9]', dot: 'bg-[#0EA5E9]' },
  { status: 'in_progress', bar: 'bg-[#0F2942] dark:bg-sky-400', dot: 'bg-[#0F2942] dark:bg-sky-400' },
  { status: 'waiting_on_customer', bar: 'bg-[#F59E0B]', dot: 'bg-[#F59E0B]' },
  { status: 'reopened', bar: 'bg-[#E76F51]', dot: 'bg-[#E76F51]' },
  { status: 'resolved', bar: 'bg-[#10B981]', dot: 'bg-[#10B981]' },
  { status: 'closed', bar: 'bg-slate-400 dark:bg-slate-500', dot: 'bg-slate-400' },
];

const PRIORITY_META: Array<{ priority: TicketPriority; bar: string; label: string }> = [
  { priority: 'urgent', bar: 'bg-[#DC2626]', label: 'Urgent' },
  { priority: 'high', bar: 'bg-[#F59E0B]', label: 'High' },
  { priority: 'medium', bar: 'bg-[#0EA5E9]', label: 'Medium' },
  { priority: 'low', bar: 'bg-[#10B981]', label: 'Low' },
];

const CATEGORY_COLORS = [
  '#0F2942', // Midnight Navy
  '#0EA5E9', // Sky Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#E76F51', // Coral
  '#64748B', // Slate
];

export function DashboardCharts({ metrics, tickets }: DashboardChartsProps) {
  const totalTickets = Math.max(0, metrics.total);

  // Aggregate real category counts from the fetched tickets list
  const categoryCountsMap = new Map<string, number>();
  for (const t of tickets) {
    const cat = (t.category || 'Uncategorized').trim();
    categoryCountsMap.set(cat, (categoryCountsMap.get(cat) || 0) + 1);
  }
  const categoryEntries = Array.from(categoryCountsMap.entries()).sort(
    (a, b) => b[1] - a[1]
  );
  const categoryTotal = categoryEntries.reduce((sum, [, count]) => sum + count, 0);

  // Precompute SVG donut arcs
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;
  const donutSegments = categoryEntries.map(([name, count], idx) => {
    const fraction = categoryTotal > 0 ? count / categoryTotal : 0;
    const strokeLength = fraction * circumference;
    const seg = {
      name,
      count,
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      dashArray: `${strokeLength} ${circumference - strokeLength}`,
      dashOffset: -cumulativeOffset,
      pct: categoryTotal > 0 ? Math.round(fraction * 100) : 0,
    };
    cumulativeOffset += strokeLength;
    return seg;
  });

  return (
    <div
      data-tour="analytics-charts"
      className="mb-6 grid gap-5 lg:grid-cols-3"
    >
      {/* Category Breakdown Donut Chart */}
      <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-resolvedesk-navy dark:text-white">
              Tickets by Category
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribution across {categoryTotal} loaded ticket{categoryTotal === 1 ? '' : 's'}
            </p>
          </div>
          <span className="rounded-full bg-resolvedesk-cloud px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-dark-elevated dark:text-slate-300">
            Live
          </span>
        </div>

        {categoryTotal === 0 ? (
          <div className="flex h-44 items-center justify-center text-xs text-slate-400">
            No category data for current filter.
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth="17"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.name}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="17"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    className="transition-all duration-500"
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-xl font-bold tabular-nums text-resolvedesk-navy dark:text-white">
                  {categoryTotal}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Tickets
                </span>
              </div>
            </div>

            <ul className="w-full space-y-2 text-xs">
              {donutSegments.map((seg) => (
                <li
                  key={seg.name}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-300">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate font-medium">{seg.name}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-resolvedesk-navy dark:text-white">
                    {seg.pct}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Status Breakdown Bar Chart */}
      <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-resolvedesk-navy dark:text-white">
              Tickets by Status
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Workflow stage breakdown
            </p>
          </div>
          <span className="rounded-full bg-resolvedesk-sky-bg px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300">
            {totalTickets} total
          </span>
        </div>

        {totalTickets > 0 && (
          <div className="mb-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {STATUS_META.map(({ status, bar }) => {
              const count = metrics.by_status[status] || 0;
              if (count === 0) return null;
              const pct = (count / totalTickets) * 100;
              return (
                <div
                  key={status}
                  className={`${bar} transition-all duration-500`}
                  style={{ width: `${pct}%` }}
                  title={`${formatStatusLabel(status)}: ${count}`}
                />
              );
            })}
          </div>
        )}

        <div className="space-y-2.5">
          {STATUS_META.map(({ status, bar, dot }) => {
            const count = metrics.by_status[status] || 0;
            const pct = totalTickets > 0 ? Math.round((count / totalTickets) * 100) : 0;
            return (
              <div key={status} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <span className={`h-2 w-2 rounded-full ${dot}`} />
                    {formatStatusLabel(status)}
                  </span>
                  <span className="font-semibold tabular-nums text-resolvedesk-navy dark:text-white">
                    {count}{' '}
                    <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${bar} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Priority & SLA Health */}
      <div className="rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
        <div className="mb-4">
          <h2 className="font-display text-sm font-bold text-resolvedesk-navy dark:text-white">
            Priority &amp; SLA Health
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Urgency distribution across active queue
          </p>
        </div>

        <div className="space-y-3">
          {PRIORITY_META.map(({ priority, bar, label }) => {
            const count = metrics.by_priority[priority] || 0;
            const pct = totalTickets > 0 ? Math.round((count / totalTickets) * 100) : 0;
            return (
              <div key={priority} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {label}
                  </span>
                  <span className="font-semibold tabular-nums text-resolvedesk-navy dark:text-white">
                    {count}{' '}
                    <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${bar} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-dark-border">
          <div className="rounded-lg bg-resolvedesk-amber-bg p-3 dark:bg-amber-950/40">
            <div className="text-[11px] font-semibold text-resolvedesk-amber-text dark:text-amber-300">
              Unassigned
            </div>
            <div className="mt-0.5 font-display text-lg font-bold tabular-nums text-resolvedesk-navy dark:text-amber-200">
              {metrics.unassigned}
            </div>
          </div>
          <div className="rounded-lg bg-resolvedesk-crimson-bg p-3 dark:bg-red-950/40">
            <div className="text-[11px] font-semibold text-resolvedesk-crimson-text dark:text-red-300">
              Overdue SLA
            </div>
            <div className="mt-0.5 font-display text-lg font-bold tabular-nums text-resolvedesk-navy dark:text-red-200">
              {metrics.overdue_sla}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
