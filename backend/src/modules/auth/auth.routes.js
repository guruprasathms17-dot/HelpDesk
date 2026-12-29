const express = require('express');
const authController = require('./auth.controller');
const { authenticate } = require('../../middlewares/auth');

const router = express.Router();

// Public routes
router.post('/register', authController.register);
router.post('/login', authController.login);

// Protected route
router.get('/me', authenticate, authController.me);

module.exports = router;
