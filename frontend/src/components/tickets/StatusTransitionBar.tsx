'use client';

import { useState } from 'react';
import {
  getAllowedTransitions,
  TransitionOption,
} from '@/lib/ticketTransitions';
import { TicketStatus, UserRole } from '@/types/helpdesk';

interface StatusTransitionBarProps {
  currentStatus: TicketStatus;
  userRole: UserRole;
  onTransition: (toStatus: TicketStatus, reason?: string) => Promise<void>;
}

const BUTTON_STYLES: Record<TransitionOption['tone'], string> = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  warning: 'bg-amber-500 text-white hover:bg-amber-600',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  neutral: 'bg-slate-700 text-white hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-500',
};

export function StatusTransitionBar({
  currentStatus,
  userRole,
  onTransition,
}: StatusTransitionBarProps) {
  const options = getAllowedTransitions(currentStatus, userRole);
  const [selected, setSelected] = useState<TransitionOption | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (options.length === 0) {
    return (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        No status transitions available for your role from this status.
      </p>
    );
  }

  async function handleClick(option: TransitionOption) {
    setError('');
    if (option.requireReason) {
      setSelected(option);
      setReason('');
      return;
    }

    setSubmitting(true);
    try {
      await onTransition(option.to);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReasonSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (!reason.trim()) {
      setError('Please enter a reason for this status change.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onTransition(selected.to, reason.trim());
      setSelected(null);
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.to}
            type="button"
            disabled={submitting}
            onClick={() => handleClick(option)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${BUTTON_STYLES[option.tone]}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {selected && (
        <form
          onSubmit={handleReasonSubmit}
          className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800"
        >
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Reason required for <strong>{selected.label}</strong>:
          </label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Briefly explain why you are changing the ticket status..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              {submitting ? 'Updating...' : 'Confirm'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setError('');
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
