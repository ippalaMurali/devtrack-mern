import { Issue } from '../models/index.js';
import { projectIds } from './tracking.js';
import { priorities, statuses } from '../validators/tracking.js';
export async function dashboard(user) {
  const ids = await projectIds(user);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const rows = await Issue.aggregate([
    { $match: { project: { $in: ids } } },
    {
      $group: {
        _id: { status: '$status', priority: '$priority' },
        count: { $sum: 1 },
        overdue: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$status', ['open', 'in_progress']] },
                  { $ne: [{ $ifNull: ['$dueDate', null] }, null] },
                  { $lt: ['$dueDate', today] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
  const byStatus = Object.fromEntries(statuses.map((s) => [s, 0])),
    byPriority = Object.fromEntries(priorities.map((p) => [p, 0]));
  let totalIssues = 0,
    overdue = 0;
  for (const row of rows) {
    byStatus[row._id.status] += row.count;
    byPriority[row._id.priority] += row.count;
    totalIssues += row.count;
    overdue += row.overdue;
  }
  return {
    totalProjects: ids.length,
    totalIssues,
    byStatus,
    byPriority,
    critical: byPriority.critical,
    overdue,
    resolutionPercentage: totalIssues
      ? ((byStatus.resolved + byStatus.closed) * 100) / totalIssues
      : 0,
  };
}
