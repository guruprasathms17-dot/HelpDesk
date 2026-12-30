const { HttpError } = require('../../middlewares/errorHandler');

/**
 * SLA target durations (in hours) by priority.
 */
const SLA_HOURS_BY_PRIORITY = {
  low: 72,
  medium: 24,
  high: 8,
  urgent: 4,
};

function computeSlaDueAt(priority, fromDate = new Date()) {
  const hours = SLA_HOURS_BY_PRIORITY[priority] || SLA_HOURS_BY_PRIORITY.medium;
  return new Date(fromDate.getTime() + hours * 60 * 60 * 1000);
}

/**
 * Explicit ticket workflow transition table.
 * Each key is the current status; each value maps a valid next status to:
 *  - roles: which user roles may trigger this transition
 *  - requireReason: whether a non-empty reason is mandatory for the audit log
 *  - autoAssignIfNull: assigns the acting agent/admin if ticket is unassigned
 *  - setResolvedAt: sets resolved_at = NOW()
 *  - clearResolvedAt: sets resolved_at = NULL
 *  - setClosedAt: sets closed_at = NOW()
 *  - clearClosedAt: sets closed_at = NULL
 */
const TRANSITION_MAP = {
  open: {
    in_progress: {
      roles: ['agent', 'admin'],
      requireReason: false,
      autoAssignIfNull: true,
    },
    closed: {
      roles: ['customer', 'admin'],
      requireReason: false,
      setClosedAt: true,
    },
  },
  in_progress: {
    waiting_on_customer: {
      roles: ['agent', 'admin'],
      requireReason: false,
    },
    resolved: {
      roles: ['agent', 'admin'],
      requireReason: true,
      setResolvedAt: true,
    },
  },
  waiting_on_customer: {
    in_progress: {
      roles: ['customer', 'agent', 'admin'],
      requireReason: false,
    },
    resolved: {
      roles: ['agent', 'admin'],
      requireReason: false,
      setResolvedAt: true,
    },
  },
  resolved: {
    closed: {
      roles: ['customer', 'admin'],
      requireReason: false,
      setClosedAt: true,
    },
    reopened: {
      roles: ['customer', 'agent', 'admin'],
      requireReason: true,
      clearResolvedAt: true,
    },
  },
  closed: {
    reopened: {
      roles: ['admin'],
      requireReason: true,
      clearClosedAt: true,
    },
  },
  reopened: {
    in_progress: {
      roles: ['agent', 'admin'],
      requireReason: false,
      autoAssignIfNull: true,
    },
  },
};

const VALID_STATUSES = Object.keys(TRANSITION_MAP);

/**
 * Checks whether a transition is permitted for the given user role and reason.
 * Throws a clear HttpError if invalid.
 */
function assertTransitionAllowed(fromStatus, toStatus, userRole, reason) {
  if (!VALID_STATUSES.includes(toStatus)) {
    throw new HttpError(
      400,
      'InvalidStatus',
      `Unknown target status "${toStatus}". Allowed statuses: ${VALID_STATUSES.join(', ')}.`
    );
  }

  const allowedTargets = TRANSITION_MAP[fromStatus] || {};
  const rule = allowedTargets[toStatus];

  if (!rule) {
    throw new HttpError(
      409,
      'InvalidStatusTransition',
      `Cannot transition ticket from "${fromStatus}" to "${toStatus}".`
    );
  }

  if (!rule.roles.includes(userRole)) {
    throw new HttpError(
      403,
      'TransitionNotAllowedForRole',
      `Role "${userRole}" is not allowed to transition a ticket from "${fromStatus}" to "${toStatus}".`
    );
  }

  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (rule.requireReason && !trimmedReason) {
    throw new HttpError(
      400,
      'ReasonRequired',
      `A reason is required when transitioning a ticket from "${fromStatus}" to "${toStatus}".`
    );
  }

  return { rule, trimmedReason: trimmedReason || null };
}

/**
 * Executes a status transition inside an already-started SQL transaction (client).
 * Uses SELECT ... FOR UPDATE to lock the ticket row so concurrent updates cannot
 * race past the state machine checks.
 */
async function applyTransitionInTransaction(client, { ticketId, toStatus, actor, reason }) {
  const { rows: lockedRows } = await client.query(
    `SELECT * FROM tickets WHERE id = $1 FOR UPDATE`,
    [ticketId]
  );

  if (lockedRows.length === 0) {
    throw new HttpError(404, 'TicketNotFound', 'Ticket not found.');
  }

  const ticket = lockedRows[0];

  // Customers may only transition their own tickets
  if (actor.role === 'customer' && ticket.customer_id !== actor.id) {
    throw new HttpError(403, 'Forbidden', 'You can only update your own tickets.');
  }

  const { rule, trimmedReason } = assertTransitionAllowed(
    ticket.status,
    toStatus,
    actor.role,
    reason
  );

  // Build dynamic SET clauses safely with parameterized values
  const updates = ['status = $1', 'updated_at = NOW()'];
  const params = [toStatus];

  if (rule.autoAssignIfNull && !ticket.assigned_agent_id && actor.role !== 'customer') {
    params.push(actor.id);
    updates.push(`assigned_agent_id = $${params.length}`);
  }
  if (rule.setResolvedAt) {
    updates.push('resolved_at = NOW()');
  }
  if (rule.clearResolvedAt) {
    updates.push('resolved_at = NULL');
  }
  if (rule.setClosedAt) {
    updates.push('closed_at = NOW()');
  }
  if (rule.clearClosedAt) {
    updates.push('closed_at = NULL');
  }

  params.push(ticketId);
  const { rows: updatedRows } = await client.query(
    `UPDATE tickets
     SET ${updates.join(', ')}
     WHERE id = $${params.length}
     RETURNING *`,
    params
  );

  const historyReason =
    trimmedReason || `Status changed from ${ticket.status} to ${toStatus}`;

  const { rows: historyRows } = await client.query(
    `INSERT INTO ticket_status_history (ticket_id, changed_by, from_status, to_status, reason)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [ticketId, actor.id, ticket.status, toStatus, historyReason]
  );

  return {
    ticket: updatedRows[0],
    historyEntry: historyRows[0],
  };
}

/**
 * Generates the next human-readable ticket number (e.g. TKT-1007)
 * using the PostgreSQL sequence created in 001_init.sql.
 */
async function generateTicketNumber(client) {
  const { rows } = await client.query("SELECT nextval('ticket_number_seq') AS seq");
  return `TKT-${rows[0].seq}`;
}

module.exports = {
  SLA_HOURS_BY_PRIORITY,
  TRANSITION_MAP,
  VALID_STATUSES,
  computeSlaDueAt,
  assertTransitionAllowed,
  applyTransitionInTransaction,
  generateTicketNumber,
};
