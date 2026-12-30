import { TicketStatusHistory } from '@/types/helpdesk';
import { formatStatusLabel } from '@/lib/ticketTransitions';

export function StatusHistoryTimeline({
  history,
}: {
  history: TicketStatusHistory[];
}) {
  if (history.length === 0) {
    return (
      <p className="text-xs text-slate-400 dark:text-slate-500">
        No status history recorded.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-4 dark:border-slate-700">
      {history.map((item) => (
        <li key={item.id} className="relative">
          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600 dark:border-slate-900 dark:bg-blue-400" />
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            {item.from_status
              ? `${formatStatusLabel(item.from_status)} → ${formatStatusLabel(item.to_status)}`
              : `Created as ${formatStatusLabel(item.to_status)}`}
          </div>
          {item.reason && (
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {item.reason}
            </p>
          )}
          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
            {item.changed_by_name} ({item.changed_by_role}) •{' '}
            {new Date(item.created_at).toLocaleString()}
          </p>
        </li>
      ))}
    </ol>
  );
}
