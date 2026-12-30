const fs = require('fs');
const path = require('path');
const db = require('../../config/db');
const env = require('../../config/env');
const { HttpError } = require('../../middlewares/errorHandler');

function removeDiskFile(fileUrl) {
  if (!fileUrl) return;
  const filename = path.basename(fileUrl);
  const fullPath = path.join(env.uploadDir, filename);
  if (fs.existsSync(fullPath)) {
    fs.unlink(fullPath, (err) => {
      if (err) {
        console.warn(`Could not remove attachment file ${fullPath}:`, err.message);
      }
    });
  }
}

async function createAttachment({ ticketId, messageId, file, actor }) {
  if (!file) {
    throw new HttpError(400, 'FileRequired', 'Please attach a file using the "file" field.');
  }

  const { rows: ticketRows } = await db.query(
    'SELECT id, customer_id FROM tickets WHERE id = $1',
    [ticketId]
  );

  if (ticketRows.length === 0) {
    removeDiskFile(file.filename);
    throw new HttpError(404, 'TicketNotFound', 'Ticket not found.');
  }

  const ticket = ticketRows[0];
  if (actor.role === 'customer' && ticket.customer_id !== actor.id) {
    removeDiskFile(file.filename);
    throw new HttpError(403, 'Forbidden', 'You can only upload attachments to your own tickets.');
  }

  if (messageId) {
    const { rows: msgRows } = await db.query(
      'SELECT id, ticket_id FROM ticket_messages WHERE id = $1',
      [messageId]
    );
    if (msgRows.length === 0 || msgRows[0].ticket_id !== ticketId) {
      removeDiskFile(file.filename);
      throw new HttpError(
        400,
        'InvalidMessageId',
        'message_id does not belong to the specified ticket.'
      );
    }
  }

  const fileUrl = `/uploads/${file.filename}`;

  const { rows } = await db.query(
    `INSERT INTO ticket_attachments (
       ticket_id, message_id, uploaded_by, file_name, file_url, mime_type, file_size_bytes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      ticketId,
      messageId || null,
      actor.id,
      file.originalname,
      fileUrl,
      file.mimetype,
      file.size,
    ]
  );

  return {
    ...rows[0],
    uploaded_by_name: actor.full_name,
  };
}

async function deleteAttachment(attachmentId, actor) {
  const { rows } = await db.query(
    `SELECT att.*, t.customer_id
     FROM ticket_attachments att
     JOIN tickets t ON t.id = att.ticket_id
     WHERE att.id = $1`,
    [attachmentId]
  );

  if (rows.length === 0) {
    throw new HttpError(404, 'AttachmentNotFound', 'Attachment not found.');
  }

  const attachment = rows[0];

  // Customers may only delete attachments they uploaded on their own tickets
  if (
    actor.role === 'customer' &&
    (attachment.customer_id !== actor.id || attachment.uploaded_by !== actor.id)
  ) {
    throw new HttpError(
      403,
      'Forbidden',
      'You do not have permission to delete this attachment.'
    );
  }

  await db.query('DELETE FROM ticket_attachments WHERE id = $1', [attachmentId]);
  removeDiskFile(attachment.file_url);

  return { deleted: true, id: attachmentId };
}

module.exports = {
  createAttachment,
  deleteAttachment,
};
