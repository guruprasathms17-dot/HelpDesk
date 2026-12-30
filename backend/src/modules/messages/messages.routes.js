const express = require('express');
const messagesController = require('./messages.controller');
const { authenticate } = require('../../middlewares/auth');

const router = express.Router();

router.use(authenticate);

// Mounted under /api/v1/tickets so full path is POST /api/v1/tickets/:id/messages
router.post('/:id/messages', messagesController.addMessage);

module.exports = router;
