const db = require('../../config/db');
const { HttpError } = require('../../middlewares/errorHandler');
const { applyTransitionInTransaction } = require('../tickets/ticketStateMachine');

async function addMessage(ticketId, payload, actor) {
  const messageBody = typeof payload.message_body === 'string' ? payload.message_body.trim() : '';
  const isInternalNote = Boolean(payload.is_internal_note);

  if (!messageBody) {
    throw new HttpError(400, 'ValidationError', 'Message body cannot be empty.');
  }

  // RBAC: Customers are strictly forbidden from creating internal notes
  if (actor.role === 'customer' && isInternalNote) {
    throw new HttpError(
      403,
      'InternalNoteForbidden',
      'Customers are not allowed to post internal notes.'
    );
  }

  const client = await db.getClient();
  try {
    // Use a transaction so posting a customer reply and auto-transitioning
    // waiting_on_customer -> in_progress happen atomically.
    await client.query('BEGIN');

    const { rows: ticketRows } = await client.query(
      'SELECT * FROM tickets WHERE id = $1 FOR UPDATE',
      [ticketId]
    );

    if (ticketRows.length === 0) {
      throw new HttpError(404, 'TicketNotFound', 'Ticket not found.');
    }

    const ticket = ticketRows[0];

    if (actor.role === 'customer' && ticket.customer_id !== actor.id) {
      throw new HttpError(403, 'Forbidden', 'You can only reply to your own tickets.');
    }

    const { rows: insertedRows } = await client.query(
      `INSERT INTO ticket_messages (ticket_id, sender_id, message_body, is_internal_note)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [ticketId, actor.id, messageBody, isInternalNote]
    );

    const message = insertedRows[0];
    let autoTransition = null;

    // Auto-trigger waiting_on_customer -> in_progress when customer sends a public reply
    if (
      actor.role === 'customer' &&
      !isInternalNote &&
      ticket.status === 'waiting_on_customer'
    ) {
      autoTransition = await applyTransitionInTransaction(client, {
        ticketId,
        toStatus: 'in_progress',
        actor,
        reason: 'Customer replied while waiting for customer input',
      });
    } else {
      await client.query('UPDATE tickets SET updated_at = NOW() WHERE id = $1', [ticketId]);
    }

    await client.query('COMMIT');

    return {
      message: {
        ...message,
        sender_name: actor.full_name,
        sender_email: actor.email,
        sender_role: actor.role,
      },
      auto_transition: autoTransition ? autoTransition.ticket.status : null,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  addMessage,
};
