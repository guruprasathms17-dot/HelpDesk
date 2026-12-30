const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../config/db');

/**
 * Verifies the JWT Bearer token from the Authorization header.
 * We also re-read the user's current role and is_active flag from PostgreSQL
 * so role changes or account deactivations take effect immediately without
 * waiting for an older JWT to expire.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Missing or invalid Authorization Bearer token.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication token is empty.',
      });
    }

    const decoded = jwt.verify(token, env.jwtSecret);

    const { rows } = await db.query(
      `SELECT id, full_name, email, role, is_active, avatar_url, created_at, updated_at
       FROM users
       WHERE id = $1`,
      [decoded.sub]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User account no longer exists.',
      });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({
        error: 'AccountDisabled',
        message: 'Your account has been deactivated. Please contact an administrator.',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'TokenExpired',
        message: 'Your session has expired. Please log in again.',
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'InvalidToken',
        message: 'Invalid authentication token.',
      });
    }
    return next(err);
  }
}

module.exports = { authenticate };
