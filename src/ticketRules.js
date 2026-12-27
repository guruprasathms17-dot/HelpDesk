'use strict';

const { ROLES, STAFF_ROLES, LEAD_ROLES, SLA_HOURS, STATUS_TRANSITIONS } = require('./config');

function isStaff(user) {
  return Boolean(user && STAFF_ROLES.has(user.role));
}

function isLeadOrAdmin(user) {
  return Boolean(user && LEAD_ROLES.has(user.role));
}

function isAdmin(user) {
  return Boolean(user && user.role === ROLES.ADMIN);
}

/**
 * Determines whether a user can read a given ticket record.
 * - Requesters: only their own tickets.
 * - Agents: assigned to them, unassigned tickets in queue, or tickets they requested.
 * - Team Leads & Admins: all tickets.
 */
function canViewTicket(user, ticket) {
  if (!user || !ticket) return false;
  if (isLeadOrAdmin(user)) return true;
  if (user.role === ROLES.AGENT) {
    return (
      ticket.assigned_to === user.id ||
      ticket.assigned_to === null ||
      ticket.requester_id === user.id
    );
  }
  return ticket.requester_id === user.id;
}

/**
 * Returns the list of valid next statuses a user may move the ticket to.
 */
function getAllowedNextStatuses(currentStatus, user, ticket) {
  const transitions = STATUS_TRANSITIONS[currentStatus] || {};
  const allowed = [];
  for (const [nextStatus, roles] of Object.entries(transitions)) {
    if (!roles.includes(user.role)) continue;
    // Agents can only transition tickets they own (unless picking up unassigned)
    if (
      user.role === ROLES.AGENT &&
      ticket &&
      ticket.assigned_to !== null &&
      ticket.assigned_to !== user.id
    ) {
      continue;
    }
    // Requesters can only transition their own tickets
    if (user.role === ROLES.REQUESTER && ticket && ticket.requester_id !== user.id) {
      continue;
    }
    allowed.push(nextStatus);
  }
  return allowed;
}

function validateStatusTransition(currentStatus, nextStatus, user, ticket) {
  if (currentStatus === nextStatus) {
    return {
      ok: false,
      statusCode: 400,
      error: `Ticket is already in "${currentStatus}" status.`,
    };
  }
  const transitions = STATUS_TRANSITIONS[currentStatus];
  if (!transitions || !transitions[nextStatus]) {
    return {
      ok: false,
      statusCode: 400,
      error: `Invalid status transition from "${currentStatus}" to "${nextStatus}".`,
    };
  }
  const allowedRoles = transitions[nextStatus];
  if (!allowedRoles.includes(user.role)) {
    return {
      ok: false,
      statusCode: 403,
      error: `Your role (${user.role}) is not permitted to transition tickets from "${currentStatus}" to "${nextStatus}".`,
    };
  }
  if (
    user.role === ROLES.AGENT &&
    ticket.assigned_to !== null &&
    ticket.assigned_to !== user.id
  ) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Agents can only update status on tickets assigned to them or unassigned tickets.',
    };
  }
  if (user.role === ROLES.REQUESTER && ticket.requester_id !== user.id) {
    return {
      ok: false,
      statusCode: 403,
      error: 'You can only update your own tickets.',
    };
  }
  return { ok: true };
}

function computeDueDate(priority, fromIso) {
  const base = fromIso ? new Date(fromIso) : new Date();
  const hours = SLA_HOURS[priority] || 24;
  return new Date(base.getTime() + hours * 3600 * 1000).toISOString();
}

function isTicketOverdue(ticket, nowMs = Date.now()) {
  if (!ticket) return false;
  if (ticket.status === 'Resolved' || ticket.status === 'Closed') return false;
  return new Date(ticket.due_at).getTime() < nowMs;
}

function logAudit(db, {
  actorId = null,
  actorRole = null,
  action,
  entityType,
  entityId = null,
  ticketId = null,
  details = {},
  ipAddress = '',
}) {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, ticket_id, details_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    actorId,
    actorRole,
    action,
    entityType,
    entityId !== null ? String(entityId) : null,
    ticketId,
    JSON.stringify(details || {}),
    ipAddress || '',
    new Date().toISOString()
  );
}

module.exports = {
  isStaff,
  isLeadOrAdmin,
  isAdmin,
  canViewTicket,
  getAllowedNextStatuses,
  validateStatusTransition,
  computeDueDate,
  isTicketOverdue,
  logAudit,
};
