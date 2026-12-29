import { TicketPriority, TicketStatus } from '@/types/helpdesk';
import { formatStatusLabel } from '@/lib/ticketTransitions';

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-resolvedesk-sky-bg text-resolvedesk-sky-text border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
  in_progress: 'bg-[#E0F2FE] text-[#0F2942] border-sky-200 dark:bg-slate-800 dark:text-sky-300 dark:border-sky-800/60',
  waiting_on_customer: 'bg-resolvedesk-amber-bg text-resolvedesk-amber-text border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  resolved: 'bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  closed: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  reopened: 'bg-resolvedesk-crimson-bg text-resolvedesk-crimson-text border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
};

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  low: 'bg-resolvedesk-emerald-bg/70 text-resolvedesk-emerald-text border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  medium: 'bg-resolvedesk-sky-bg text-resolvedesk-sky-text border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  high: 'bg-resolvedesk-amber-bg text-resolvedesk-amber-text border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  urgent: 'bg-resolvedesk-crimson-bg text-resolvedesk-crimson-text border-red-200/80 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60',
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[status]}`}
    >
      {formatStatusLabel(status)}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${PRIORITY_STYLES[priority]}`}
    >
      {priority}
    </span>
  );
}
