const express = require('express');
const attachmentsController = require('./attachments.controller');
const { authenticate } = require('../../middlewares/auth');
const { uploadSingleAttachment } = require('../../middlewares/upload');

// Router mounted at /api/v1/tickets -> POST /api/v1/tickets/:id/attachments
const ticketAttachmentsRouter = express.Router();
ticketAttachmentsRouter.use(authenticate);
ticketAttachmentsRouter.post(
  '/:id/attachments',
  uploadSingleAttachment,
  attachmentsController.uploadAttachment
);

// Router mounted at /api/v1/attachments -> DELETE /api/v1/attachments/:id
const attachmentsRouter = express.Router();
attachmentsRouter.use(authenticate);
attachmentsRouter.delete('/:id', attachmentsController.deleteAttachment);

module.exports = {
  ticketAttachmentsRouter,
  attachmentsRouter,
};
