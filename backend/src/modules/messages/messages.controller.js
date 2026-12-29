const messagesService = require('./messages.service');

async function addMessage(req, res, next) {
  try {
    const result = await messagesService.addMessage(req.params.id, req.body || {}, req.user);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  addMessage,
};
