'use client';

import Link from 'next/link';
import { Ticket } from '@/types/helpdesk';
import { PriorityBadge, StatusBadge } from './StatusBadge';

interface TicketCardGridProps {
  tickets: Ticket[];
  baseHref: string;
  emptyMessage?: string;
}

export function TicketCardGrid({
  tickets,
  baseHref,
  emptyMessage = 'No tickets match the current filters.',
}: TicketCardGridProps) {
  if (tickets.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-resolvedesk-border bg-white p-12 text-center text-sm text-slate-500 dark:border-dark-border dark:bg-dark-surface dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      data-tour="ticket-cards"
      className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
    >
      {tickets.map((ticket) => (
        <Link
          key={ticket.id}
          href={`${baseHref}/${ticket.id}`}
          className="group flex flex-col justify-between rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-resolvedesk-sky/60 hover:shadow-md dark:border-dark-border dark:bg-dark-surface dark:hover:border-resolvedesk-sky/60"
        >
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold tracking-wide text-resolvedesk-sky-text dark:text-sky-400">
                {ticket.ticket_number}
              </span>
              <PriorityBadge priority={ticket.priority} />
            </div>

            <h3 className="line-clamp-2 font-display text-[15px] font-semibold leading-snug text-resolvedesk-navy transition-colors group-hover:text-resolvedesk-sky dark:text-white dark:group-hover:text-sky-400">
              {ticket.title}
            </h3>

            <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {ticket.category}
              {ticket.customer_name ? ` • ${ticket.customer_name}` : ''}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-dark-border">
            <StatusBadge status={ticket.status} />

            <div className="text-right text-xs">
              <div className="font-semibold text-resolvedesk-navy dark:text-slate-200">
                {ticket.assigned_agent_name || (
                  <span className="font-normal italic text-slate-400 dark:text-slate-500">
                    Unassigned
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500">
                {new Date(ticket.updated_at).toLocaleDateString()}
              </div>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
