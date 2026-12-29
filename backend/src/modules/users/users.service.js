const db = require('../../config/db');
const { HttpError } = require('../../middlewares/errorHandler');

const VALID_ROLES = ['customer', 'agent', 'admin'];

async function listUsers({ role }) {
  const params = [];
  let whereClause = '';

  if (role) {
    if (!VALID_ROLES.includes(role)) {
      throw new HttpError(
        400,
        'ValidationError',
        `Invalid role filter. Allowed values: ${VALID_ROLES.join(', ')}.`
      );
    }
    params.push(role);
    whereClause = 'WHERE role = $1';
  }

  const { rows } = await db.query(
    `SELECT id, full_name, email, role, is_active, avatar_url, created_at, updated_at
     FROM users
     ${whereClause}
     ORDER BY created_at DESC`,
    params
  );

  return rows;
}

async function updateUserRole(targetUserId, newRole, actingAdminId) {
  if (!VALID_ROLES.includes(newRole)) {
    throw new HttpError(
      400,
      'ValidationError',
      `Invalid role. Allowed values: ${VALID_ROLES.join(', ')}.`
    );
  }

  // Prevent an admin from accidentally locking themselves out of admin access
  if (targetUserId === actingAdminId && newRole !== 'admin') {
    throw new HttpError(
      400,
      'SelfDemotionNotAllowed',
      'Administrators cannot remove their own admin role.'
    );
  }

  const { rows } = await db.query(
    `UPDATE users
     SET role = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, full_name, email, role, is_active, avatar_url, created_at, updated_at`,
    [newRole, targetUserId]
  );

  if (rows.length === 0) {
    throw new HttpError(404, 'UserNotFound', 'Target user was not found.');
  }

  return rows[0];
}

module.exports = {
  VALID_ROLES,
  listUsers,
  updateUserRole,
};
