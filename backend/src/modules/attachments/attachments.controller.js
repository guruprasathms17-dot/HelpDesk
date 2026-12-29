const attachmentsService = require('./attachments.service');

async function uploadAttachment(req, res, next) {
  try {
    const attachment = await attachmentsService.createAttachment({
      ticketId: req.params.id,
      messageId: req.body ? req.body.message_id : null,
      file: req.file,
      actor: req.user,
    });
    return res.status(201).json({ attachment });
  } catch (err) {
    return next(err);
  }
}

async function deleteAttachment(req, res, next) {
  try {
    const result = await attachmentsService.deleteAttachment(req.params.id, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uploadAttachment,
  deleteAttachment,
};
