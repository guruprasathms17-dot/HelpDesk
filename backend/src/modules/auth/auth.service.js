const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../config/db');
const env = require('../../config/env');
const { HttpError } = require('../../middlewares/errorHandler');

function signToken(user) {
  // Store minimal claims in the token; auth middleware verifies current role in DB
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

async function register({ full_name, email, password }) {
  const normalizedName = typeof full_name === 'string' ? full_name.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedName || normalizedName.length < 2) {
    throw new HttpError(400, 'ValidationError', 'Full name must be at least 2 characters.');
  }
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new HttpError(400, 'ValidationError', 'A valid email address is required.');
  }
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'ValidationError', 'Password must be at least 8 characters.');
  }

  const existing = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rows.length > 0) {
    throw new HttpError(409, 'EmailInUse', 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // Security: Public registration ALWAYS forces role = 'customer' regardless of request body
  const { rows } = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'customer')
     RETURNING id, full_name, email, role, is_active, avatar_url, created_at, updated_at`,
    [normalizedName, normalizedEmail, passwordHash]
  );

  const user = sanitizeUser(rows[0]);
  const token = signToken(user);

  return { token, user };
}

async function login({ email, password }) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedEmail || typeof password !== 'string' || !password) {
    throw new HttpError(400, 'ValidationError', 'Email and password are required.');
  }

  const { rows } = await db.query(
    `SELECT id, full_name, email, password_hash, role, is_active, avatar_url, created_at, updated_at
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  if (rows.length === 0) {
    throw new HttpError(401, 'InvalidCredentials', 'Invalid email or password.');
  }

  const userRecord = rows[0];
  if (!userRecord.is_active) {
    throw new HttpError(
      403,
      'AccountDisabled',
      'Your account has been deactivated. Please contact an administrator.'
    );
  }

  const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
  if (!passwordMatches) {
    throw new HttpError(401, 'InvalidCredentials', 'Invalid email or password.');
  }

  const user = sanitizeUser(userRecord);
  const token = signToken(user);

  return { token, user };
}

async function getCurrentUser(userId) {
  const { rows } = await db.query(
    `SELECT id, full_name, email, role, is_active, avatar_url, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  if (rows.length === 0) {
    throw new HttpError(404, 'UserNotFound', 'Authenticated user record was not found.');
  }

  return sanitizeUser(rows[0]);
}

module.exports = {
  register,
  login,
  getCurrentUser,
};
