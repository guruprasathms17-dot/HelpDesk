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
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Ticket</th>
            <th className="px-4 py-3">Subject</th>
            {showCustomerColumn && <th className="px-4 py-3">Customer</th>}
            <th className="px-4 py-3">Priority</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Assignee</th>
            <th className="px-4 py-3">Updated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tickets.map((ticket) => (
            <tr key={ticket.id} className="hover:bg-slate-50 transition-colors">
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                <Link href={`${baseHref}/${ticket.id}`} className="hover:underline">
                  {ticket.ticket_number}
                </Link>
              </td>
              <td className="px-4 py-3">
                <Link
                  href={`${baseHref}/${ticket.id}`}
                  className="font-medium text-slate-900 hover:text-blue-700 hover:underline"
                >
                  {ticket.title}
                </Link>
                <div className="text-xs text-slate-500">{ticket.category}</div>
              </td>
              {showCustomerColumn && (
                <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                  <div>{ticket.customer_name || '—'}</div>
                  <div className="text-xs text-slate-400">
                    {ticket.customer_email}
                  </div>
                </td>
              )}
              <td className="whitespace-nowrap px-4 py-3">
                <PriorityBadge priority={ticket.priority} />
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <StatusBadge status={ticket.status} />
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {ticket.assigned_agent_name || (
                  <span className="italic text-slate-400">Unassigned</span>
                )}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                {new Date(ticket.updated_at).toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
