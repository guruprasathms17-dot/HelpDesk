const ticketsService = require('./tickets.service');

async function listTickets(req, res, next) {
  try {
    const result = await ticketsService.listTickets(req.query, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function createTicket(req, res, next) {
  try {
    const ticket = await ticketsService.createTicket(req.body || {}, req.user);
    return res.status(201).json({ ticket });
  } catch (err) {
    return next(err);
  }
}

async function getTicketById(req, res, next) {
  try {
    const result = await ticketsService.getTicketById(req.params.id, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function assignTicket(req, res, next) {
  try {
    const { assigned_agent_id } = req.body || {};
    const ticket = await ticketsService.assignTicket(req.params.id, assigned_agent_id);
    return res.status(200).json({ ticket });
  } catch (err) {
    return next(err);
  }
}

async function updateTicketPriority(req, res, next) {
  try {
    const { priority } = req.body || {};
    const ticket = await ticketsService.updateTicketPriority(req.params.id, priority);
    return res.status(200).json({ ticket });
  } catch (err) {
    return next(err);
  }
}

async function transitionTicketStatus(req, res, next) {
  try {
    const { to_status, reason } = req.body || {};
    const result = await ticketsService.transitionTicketStatus(
      req.params.id,
      to_status,
      req.user,
      reason
    );
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTickets,
  createTicket,
  getTicketById,
  assignTicket,
  updateTicketPriority,
  transitionTicketStatus,
};
