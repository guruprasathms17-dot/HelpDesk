const express = require('express');
const ticketsController = require('./tickets.controller');
const { authenticate } = require('../../middlewares/auth');
const { requireRole } = require('../../middlewares/rbac');

const router = express.Router();

// Every ticket route requires authentication
router.use(authenticate);

// List and create tickets (customers are scoped inside the service layer)
router.get('/', ticketsController.listTickets);
router.post('/', ticketsController.createTicket);

// Ticket detail (internal notes stripped server-side for customers)
router.get('/:id', ticketsController.getTicketById);

// Assignment & priority controls are restricted to agents and admins
router.patch('/:id/assign', requireRole('agent', 'admin'), ticketsController.assignTicket);
router.patch('/:id/priority', requireRole('agent', 'admin'), ticketsController.updateTicketPriority);

// Status transition endpoint checks per-transition role rules inside ticketStateMachine.js
router.patch('/:id/status', ticketsController.transitionTicketStatus);

module.exports = router;
