'use client';

import Link from 'next/link';
import { Ticket } from '@/types/helpdesk';
import { PriorityBadge, StatusBadge } from './StatusBadge';

interface TicketTableProps {
  tickets: Ticket[];
  baseHref: string;
  showCustomerColumn?: boolean;
  emptyMessage?: string;
}

export function TicketTable({
  tickets,
  baseHref,
  showCustomerColumn = false,
  emptyMessage = 'No tickets found.',
}: TicketTableProps) {
  if (tickets.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-resolvedesk-border bg-white shadow-sm dark:border-dark-border dark:bg-dark-surface">
      <table className="min-w-full divide-y divide-resolvedesk-border text-left text-sm dark:divide-dark-border">
        <thead className="bg-resolvedesk-cloud text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-dark-elevated dark:text-slate-400">
          <tr>
            <th className="px-4 py-3.5">Ticket ID</th>
            <th className="px-4 py-3.5">Subject</th>
            {showCustomerColumn && <th className="px-4 py-3.5">Customer</th>}
            <th className="px-4 py-3.5">Priority</th>
            <th className="px-4 py-3.5">Status</th>
            <th className="px-4 py-3.5">Assignee</th>
            <th className="px-4 py-3.5">Updated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-dark-border">
          {tickets.map((ticket) => (
            <tr
              key={ticket.id}
              className="transition-colors hover:bg-resolvedesk-cloud/60 dark:hover:bg-dark-elevated/50"
            >
              <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-resolvedesk-sky-text dark:text-sky-400">
                <Link href={`${baseHref}/${ticket.id}`} className="hover:underline">
                  {ticket.ticket_number}
                </Link>
              </td>
              <td className="px-4 py-3.5">
                <Link
                  href={`${baseHref}/${ticket.id}`}
                  className="font-semibold text-resolvedesk-navy hover:text-resolvedesk-sky hover:underline dark:text-slate-100 dark:hover:text-sky-400"
                >
                  {ticket.title}
                </Link>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {ticket.category}
                </div>
              </td>
              {showCustomerColumn && (
                <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 dark:text-slate-300">
                  <div>{ticket.customer_name || '—'}</div>
                  <div className="text-xs text-slate-400 dark:text-slate-500">
                    {ticket.customer_email}
                  </div>
                </td>
              )}
              <td className="whitespace-nowrap px-4 py-3.5">
                <PriorityBadge priority={ticket.priority} />
              </td>
              <td className="whitespace-nowrap px-4 py-3.5">
                <StatusBadge status={ticket.status} />
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-300">
                {ticket.assigned_agent_name || (
                  <span className="italic text-slate-400 dark:text-slate-500">
                    Unassigned
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {new Date(ticket.updated_at).toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
