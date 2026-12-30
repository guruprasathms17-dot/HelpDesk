const db = require('../../config/db');

async function getSummary() {
  const [totalRes, byStatusRes, byPriorityRes, unassignedRes, overdueRes] = await Promise.all([
    db.query('SELECT COUNT(*)::int AS total FROM tickets'),
    db.query(
      `SELECT status, COUNT(*)::int AS count
       FROM tickets
       GROUP BY status`
    ),
    db.query(
      `SELECT priority, COUNT(*)::int AS count
       FROM tickets
       GROUP BY priority`
    ),
    db.query(
      `SELECT COUNT(*)::int AS count
       FROM tickets
       WHERE assigned_agent_id IS NULL
         AND status NOT IN ('resolved', 'closed')`
    ),
    db.query(
      `SELECT COUNT(*)::int AS count
       FROM tickets
       WHERE sla_due_at IS NOT NULL
         AND sla_due_at < NOW()
         AND status NOT IN ('resolved', 'closed')`
    ),
  ]);

  const byStatus = {
    open: 0,
    in_progress: 0,
    waiting_on_customer: 0,
    resolved: 0,
    closed: 0,
    reopened: 0,
  };
  for (const row of byStatusRes.rows) {
    byStatus[row.status] = row.count;
  }

  const byPriority = {
    low: 0,
    medium: 0,
    high: 0,
    urgent: 0,
  };
  for (const row of byPriorityRes.rows) {
    byPriority[row.priority] = row.count;
  }

  return {
    total: totalRes.rows[0].total,
    by_status: byStatus,
    by_priority: byPriority,
    unassigned: unassignedRes.rows[0].count,
    overdue_sla: overdueRes.rows[0].count,
  };
}

module.exports = {
  getSummary,
};
