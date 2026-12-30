const db = require('../../config/db');
const { HttpError } = require('../../middlewares/errorHandler');
const {
  VALID_STATUSES,
  computeSlaDueAt,
  applyTransitionInTransaction,
  generateTicketNumber,
} = require('./ticketStateMachine');

const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

function assertCanViewTicket(ticket, user) {
  // Customers are strictly scoped to tickets they own
  if (user.role === 'customer' && ticket.customer_id !== user.id) {
    throw new HttpError(403, 'Forbidden', 'You do not have permission to view this ticket.');
  }
}

async function listTickets(filters, user) {
  const page = Math.max(1, Number.parseInt(filters.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(filters.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  // RBAC: customers can only ever list their own tickets
  if (user.role === 'customer') {
    params.push(user.id);
    conditions.push(`t.customer_id = $${params.length}`);
  }

  if (filters.status) {
    if (!VALID_STATUSES.includes(filters.status)) {
      throw new HttpError(400, 'ValidationError', `Invalid status filter: ${filters.status}`);
    }
    params.push(filters.status);
    conditions.push(`t.status = $${params.length}`);
  }

  if (filters.priority) {
    if (!VALID_PRIORITIES.includes(filters.priority)) {
      throw new HttpError(400, 'ValidationError', `Invalid priority filter: ${filters.priority}`);
    }
    params.push(filters.priority);
    conditions.push(`t.priority = $${params.length}`);
  }

  if (filters.assigned_to && user.role !== 'customer') {
    if (filters.assigned_to === 'unassigned') {
      conditions.push('t.assigned_agent_id IS NULL');
    } else if (filters.assigned_to === 'me') {
      params.push(user.id);
      conditions.push(`t.assigned_agent_id = $${params.length}`);
    } else {
      params.push(filters.assigned_to);
      conditions.push(`t.assigned_agent_id = $${params.length}`);
    }
  }

  if (filters.search && filters.search.trim()) {
    params.push(`%${filters.search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(t.ticket_number ILIKE $${idx} OR t.title ILIKE $${idx} OR t.category ILIKE $${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const listParams = [...params, limit, offset];
  const limitParam = listParams.length - 1;
  const offsetParam = listParams.length;

  const [countResult, listResult] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM tickets t
       ${whereClause}`,
      params
    ),
    db.query(
      `SELECT
         t.*,
         c.full_name AS customer_name,
         c.email AS customer_email,
         a.full_name AS assigned_agent_name,
         a.email AS assigned_agent_email
       FROM tickets t
       JOIN users c ON c.id = t.customer_id
       LEFT JOIN users a ON a.id = t.assigned_agent_id
       ${whereClause}
       ORDER BY t.updated_at DESC
       LIMIT $${limitParam} OFFSET $${offsetParam}`,
      listParams
    ),
  ]);
  const total = countResult.rows[0].total;
  const { rows } = listResult;

  return {
    tickets: rows,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function createTicket(payload, actor) {
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';
  const category =
    typeof payload.category === 'string' && payload.category.trim()
      ? payload.category.trim()
      : 'General';
  const priority = payload.priority || 'medium';

  if (!title || title.length < 3) {
    throw new HttpError(400, 'ValidationError', 'Ticket title must be at least 3 characters.');
  }
  if (!description || description.length < 5) {
    throw new HttpError(
      400,
      'ValidationError',
      'Ticket description must be at least 5 characters.'
    );
  }
  if (!VALID_PRIORITIES.includes(priority)) {
    throw new HttpError(
      400,
      'ValidationError',
      `Invalid priority. Allowed values: ${VALID_PRIORITIES.join(', ')}.`
    );
  }

  // Staff may optionally create a ticket on behalf of a customer_id; customers always own theirs
  const customerId =
    actor.role !== 'customer' && payload.customer_id ? payload.customer_id : actor.id;
  const slaDueAt = computeSlaDueAt(priority);

  const client = await db.getClient();
  try {
    // Wrap ticket creation + initial status history entry in a single transaction
    // so every ticket is guaranteed to start with an immutable audit record.
    await client.query('BEGIN');

    const ticketNumber = await generateTicketNumber(client);

    const { rows: ticketRows } = await client.query(
      `INSERT INTO tickets (
         ticket_number, title, description, category, priority, status, customer_id, sla_due_at
       )
       VALUES ($1, $2, $3, $4, $5, 'open', $6, $7)
       RETURNING *`,
      [ticketNumber, title, description, category, priority, customerId, slaDueAt]
    );

    const ticket = ticketRows[0];

    await client.query(
      `INSERT INTO ticket_status_history (ticket_id, changed_by, from_status, to_status, reason)
       VALUES ($1, $2, NULL, 'open', $3)`,
      [ticket.id, actor.id, 'Ticket created']
    );

    await client.query('COMMIT');
    return ticket;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getTicketById(ticketId, user) {
  const { rows: ticketRows } = await db.query(
    `SELECT
       t.*,
       c.full_name AS customer_name,
       c.email AS customer_email,
       a.full_name AS assigned_agent_name,
       a.email AS assigned_agent_email
     FROM tickets t
     JOIN users c ON c.id = t.customer_id
     LEFT JOIN users a ON a.id = t.assigned_agent_id
     WHERE t.id = $1`,
    [ticketId]
  );

  if (ticketRows.length === 0) {
    throw new HttpError(404, 'TicketNotFound', 'Ticket not found.');
  }

  const ticket = ticketRows[0];
  assertCanViewTicket(ticket, user);

  // Critical RBAC rule: Strip internal notes server-side for customers so they can never leak
  const messageFilter =
    user.role === 'customer' ? 'AND m.is_internal_note = FALSE' : '';

  const [messagesRes, attachmentsRes, historyRes] = await Promise.all([
    db.query(
      `SELECT
         m.*,
         u.full_name AS sender_name,
         u.email AS sender_email,
         u.role AS sender_role
       FROM ticket_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = $1 ${messageFilter}
       ORDER BY m.created_at ASC`,
      [ticketId]
    ),
    db.query(
      `SELECT
         att.*,
         u.full_name AS uploaded_by_name
       FROM ticket_attachments att
       JOIN users u ON u.id = att.uploaded_by
       WHERE att.ticket_id = $1
       ORDER BY att.created_at ASC`,
      [ticketId]
    ),
    db.query(
      `SELECT
         h.*,
         u.full_name AS changed_by_name,
         u.role AS changed_by_role
       FROM ticket_status_history h
       JOIN users u ON u.id = h.changed_by
       WHERE h.ticket_id = $1
       ORDER BY h.created_at ASC`,
      [ticketId]
    ),
  ]);

  return {
    ticket,
    messages: messagesRes.rows,
    attachments: attachmentsRes.rows,
    status_history: historyRes.rows,
  };
}

async function assignTicket(ticketId, assignedAgentId) {
  let agentId = assignedAgentId || null;

  if (agentId) {
    const { rows: agentRows } = await db.query(
      `SELECT id, role, is_active FROM users WHERE id = $1`,
      [agentId]
    );
    if (agentRows.length === 0) {
      throw new HttpError(404, 'AgentNotFound', 'Assigned user was not found.');
    }
    if (!['agent', 'admin'].includes(agentRows[0].role)) {
      throw new HttpError(
        400,
        'InvalidAssignee',
        'Tickets can only be assigned to an agent or admin.'
      );
    }
  }

  const { rows } = await db.query(
    `UPDATE tickets
     SET assigned_agent_id = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [agentId, ticketId]
  );

  if (rows.length === 0) {
    throw new HttpError(404, 'TicketNotFound', 'Ticket not found.');
  }

  return rows[0];
}

async function updateTicketPriority(ticketId, priority) {
  if (!VALID_PRIORITIES.includes(priority)) {
    throw new HttpError(
      400,
      'ValidationError',
      `Invalid priority. Allowed values: ${VALID_PRIORITIES.join(', ')}.`
    );
  }

  const { rows: existing } = await db.query(
    'SELECT id, created_at FROM tickets WHERE id = $1',
    [ticketId]
  );
  if (existing.length === 0) {
    throw new HttpError(404, 'TicketNotFound', 'Ticket not found.');
  }

  const newSlaDueAt = computeSlaDueAt(priority, new Date(existing[0].created_at));

  const { rows } = await db.query(
    `UPDATE tickets
     SET priority = $1, sla_due_at = $2, updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [priority, newSlaDueAt, ticketId]
  );

  return rows[0];
}

async function transitionTicketStatus(ticketId, toStatus, actor, reason) {
  const client = await db.getClient();
  try {
    // Wrap the state check, row update, and audit insert in one atomic transaction
    await client.query('BEGIN');
    const result = await applyTransitionInTransaction(client, {
      ticketId,
      toStatus,
      actor,
      reason,
    });
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  VALID_PRIORITIES,
  listTickets,
  createTicket,
  getTicketById,
  assignTicket,
  updateTicketPriority,
  transitionTicketStatus,
};
