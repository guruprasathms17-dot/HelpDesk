/**
 * Role-based access control (RBAC) middleware factory.
 * Checks req.user.role (populated by authenticate middleware) against an
 * explicit allowlist so unauthorized roles are rejected before controller logic runs.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication is required to access this resource.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }

    return next();
  };
}

module.exports = { requireRole };
