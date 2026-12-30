const express = require('express');
const metricsController = require('./metrics.controller');
const { authenticate } = require('../../middlewares/auth');
const { requireRole } = require('../../middlewares/rbac');

const router = express.Router();

// Metrics dashboard is only available to agents and admins
router.use(authenticate, requireRole('agent', 'admin'));

router.get('/summary', metricsController.getSummary);

module.exports = router;
