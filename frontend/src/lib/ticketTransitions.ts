import { TicketStatus, UserRole } from '@/types/helpdesk';

export interface TransitionOption {
  to: TicketStatus;
  label: string;
  requireReason: boolean;
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
}

interface TransitionRule {
  to: TicketStatus;
  label: string;
  roles: UserRole[];
  requireReason: boolean;
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
}

/**
 * Mirrors backend/src/modules/tickets/ticketStateMachine.js for UI button gating.
 * Note: The backend remains the single source of truth and re-validates every request.
 */
const TRANSITIONS_BY_STATUS: Record<TicketStatus, TransitionRule[]> = {
  open: [
    {
      to: 'in_progress',
      label: 'Start Progress',
      roles: ['agent', 'admin'],
      requireReason: false,
      tone: 'primary',
    },
    {
      to: 'closed',
      label: 'Close Ticket',
      roles: ['customer', 'admin'],
      requireReason: false,
      tone: 'neutral',
    },
  ],
  in_progress: [
    {
      to: 'waiting_on_customer',
      label: 'Wait on Customer',
      roles: ['agent', 'admin'],
      requireReason: false,
      tone: 'warning',
    },
    {
      to: 'resolved',
      label: 'Mark Resolved',
      roles: ['agent', 'admin'],
      requireReason: true,
      tone: 'success',
    },
  ],
  waiting_on_customer: [
    {
      to: 'in_progress',
      label: 'Resume Progress',
      roles: ['customer', 'agent', 'admin'],
      requireReason: false,
      tone: 'primary',
    },
    {
      to: 'resolved',
      label: 'Mark Resolved',
      roles: ['agent', 'admin'],
      requireReason: false,
      tone: 'success',
    },
  ],
  resolved: [
    {
      to: 'closed',
      label: 'Close Ticket',
      roles: ['customer', 'admin'],
      requireReason: false,
      tone: 'neutral',
    },
    {
      to: 'reopened',
      label: 'Reopen Ticket',
      roles: ['customer', 'agent', 'admin'],
      requireReason: true,
      tone: 'danger',
    },
  ],
  closed: [
    {
      to: 'reopened',
      label: 'Reopen Ticket',
      roles: ['admin'],
      requireReason: true,
      tone: 'danger',
    },
  ],
  reopened: [
    {
      to: 'in_progress',
      label: 'Resume Progress',
      roles: ['agent', 'admin'],
      requireReason: false,
      tone: 'primary',
    },
  ],
};

export function getAllowedTransitions(
  currentStatus: TicketStatus,
  role: UserRole
): TransitionOption[] {
  const rules = TRANSITIONS_BY_STATUS[currentStatus] || [];
  return rules
    .filter((rule) => rule.roles.includes(role))
    .map(({ to, label, requireReason, tone }) => ({
      to,
      label,
      requireReason,
      tone,
    }));
}

export function formatStatusLabel(status: TicketStatus | null): string {
  if (!status) return 'New';
  return status
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
