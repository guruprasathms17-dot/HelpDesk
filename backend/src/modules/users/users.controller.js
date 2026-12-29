const usersService = require('./users.service');

async function listUsers(req, res, next) {
  try {
    const users = await usersService.listUsers({ role: req.query.role });
    return res.status(200).json({ users });
  } catch (err) {
    return next(err);
  }
}

async function updateUserRole(req, res, next) {
  try {
    const { role } = req.body || {};
    const user = await usersService.updateUserRole(req.params.id, role, req.user.id);
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUsers,
  updateUserRole,
};
