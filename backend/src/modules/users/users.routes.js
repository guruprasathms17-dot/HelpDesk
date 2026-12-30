const express = require('express');
const usersController = require('./users.controller');
const { authenticate } = require('../../middlewares/auth');
const { requireRole } = require('../../middlewares/rbac');

const router = express.Router();

// All user management endpoints require authentication
router.use(authenticate);

// Agents and admins can list users (e.g. GET /api/v1/users?role=agent for assignment dropdowns)
router.get('/', requireRole('agent', 'admin'), usersController.listUsers);

// Each authenticated user can only read or update their own preferences.
router.get('/me/settings', usersController.getCurrentUserSettings);
router.patch('/me/settings', usersController.updateCurrentUserSettings);

// Only admins may change user roles
router.patch('/:id/role', requireRole('admin'), usersController.updateUserRole);

module.exports = router;
