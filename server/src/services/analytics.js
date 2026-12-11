import mongoose from 'mongoose';
import { Activity, Issue, Project } from '../models/index.js';
import { HttpError } from '../middleware/errors.js';
import { projectIds } from './tracking.js';
import { priorities, statuses } from '../validators/tracking.js';

export async function getAnalytics(userId, query = {}) {
  const accessibleIds = await projectIds(userId);
  const scopedIds = query.project
    ? accessibleIds.filter((id) => String(id) === String(query.project))
    : accessibleIds;

  const now = new Date();
  const toDate = query.dateTo ? new Date(`${query.dateTo}T23:59:59.999Z`) : now;
  const fromDate = query.dateFrom
    ? new Date(`${query.dateFrom}T00:00:00.000Z`)
    : new Date(toDate.getTime() - 180 * 24 * 60 * 60 * 1000);

  if (
    Number.isNaN(fromDate.getTime()) ||
    Number.isNaN(toDate.getTime()) ||
    fromDate > toDate
  ) {
    throw new HttpError(
      400,
      'Invalid date range: dateFrom must not exceed dateTo',
    );
  }

  if (scopedIds.length === 0) {
    return emptyAnalytics(fromDate, toDate);
  }

  const baseIssueFilter = { project: { $in: scopedIds } };
  if (query.priority) baseIssueFilter.priority = query.priority;
  if (query.status) baseIssueFilter.status = query.status;
  if (query.assignee) {
    baseIssueFilter.assignee =
      query.assignee === 'me'
        ? userId
        : new mongoose.Types.ObjectId(query.assignee);
  }

  const issueMatch = {
    ...baseIssueFilter,
    createdAt: { $gte: fromDate, $lte: toDate },
  };

  const reopenIssueMatch = {
    'issueDoc.project': { $in: scopedIds },
    'issueDoc.createdAt': { $gte: fromDate, $lte: toDate },
  };
  if (query.priority) reopenIssueMatch['issueDoc.priority'] = query.priority;
  if (query.status) reopenIssueMatch['issueDoc.status'] = query.status;
  if (query.assignee)
    reopenIssueMatch['issueDoc.assignee'] = baseIssueFilter.assignee;

  const hasIssueFilters = Boolean(
    query.priority || query.status || query.assignee,
  );
  const heatmapPipeline = [
    {
      $match: {
        project: { $in: scopedIds },
        createdAt: { $gte: fromDate, $lte: toDate },
        ...(hasIssueFilters ? { issue: { $ne: null } } : {}),
      },
    },
  ];
  if (hasIssueFilters) {
    const heatmapIssueMatch = { 'issueDoc.project': { $in: scopedIds } };
    if (query.priority) heatmapIssueMatch['issueDoc.priority'] = query.priority;
    if (query.status) heatmapIssueMatch['issueDoc.status'] = query.status;
    if (query.assignee) {
      heatmapIssueMatch['issueDoc.assignee'] = baseIssueFilter.assignee;
    }
    heatmapPipeline.push(
      {
        $lookup: {
          from: 'issues',
          localField: 'issue',
          foreignField: '_id',
          as: 'issueDoc',
        },
      },
      { $unwind: '$issueDoc' },
      { $match: heatmapIssueMatch },
    );
  }
  heatmapPipeline.push(
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  );

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const [
    issueFacet,
    resolutionTrendRows,
    workloadRows,
    healthRows,
    overdueByPriorityRows,
    agingRows,
    reopenRows,
    heatmapRows,
    projectCount,
  ] = await Promise.all([
    Issue.aggregate([
      { $match: issueMatch },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalIssues: { $sum: 1 },
                avgMttrHours: {
                  $avg: {
                    $cond: [
                      { $ne: [{ $ifNull: ['$resolvedAt', null] }, null] },
                      {
                        $divide: [
                          { $subtract: ['$resolvedAt', '$createdAt'] },
                          3600000,
                        ],
                      },
                      null,
                    ],
                  },
                },
                overdueCount: {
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
          ],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
          createdTrend: [
            {
              $group: {
                _id: {
                  $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
                },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]),
    Issue.aggregate([
      {
        $match: {
          ...baseIssueFilter,
          resolvedAt: { $gte: fromDate, $lte: toDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$resolvedAt' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Issue.aggregate([
      { $match: { ...issueMatch, assignee: { $ne: null } } },
      {
        $group: {
          _id: '$assignee',
          total: { $sum: 1 },
          open: {
            $sum: {
              $cond: [{ $in: ['$status', ['open', 'in_progress']] }, 1, 0],
            },
          },
          resolved: {
            $sum: {
              $cond: [{ $in: ['$status', ['resolved', 'closed']] }, 1, 0],
            },
          },
          critical: {
            $sum: { $cond: [{ $eq: ['$priority', 'critical'] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          userId: '$_id',
          name: '$user.name',
          total: 1,
          open: 1,
          resolved: 1,
          critical: 1,
        },
      },
      { $sort: { total: -1 } },
      { $limit: 12 },
    ]),
    Issue.aggregate([
      { $match: issueMatch },
      {
        $group: {
          _id: '$project',
          total: { $sum: 1 },
          resolved: {
            $sum: {
              $cond: [{ $in: ['$status', ['resolved', 'closed']] }, 1, 0],
            },
          },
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
          criticalOpen: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$status', ['open', 'in_progress']] },
                    { $eq: ['$priority', 'critical'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $lookup: {
          from: 'projects',
          localField: '_id',
          foreignField: '_id',
          as: 'project',
        },
      },
      { $unwind: '$project' },
      {
        $project: {
          _id: 0,
          projectId: '$_id',
          key: '$project.key',
          name: '$project.name',
          total: 1,
          resolved: 1,
          overdue: 1,
          criticalOpen: 1,
        },
      },
      { $sort: { key: 1 } },
    ]),
    Issue.aggregate([
      {
        $match: {
          ...issueMatch,
          status: { $in: ['open', 'in_progress'] },
          dueDate: { $lt: today },
        },
      },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      {
        $match: {
          ...issueMatch,
          status: { $in: ['open', 'in_progress'] },
        },
      },
      {
        $project: {
          ageDays: {
            $divide: [{ $subtract: [now, '$createdAt'] }, 86400000],
          },
        },
      },
      {
        $bucket: {
          groupBy: '$ageDays',
          boundaries: [0, 7, 15, 31],
          default: '31+',
          output: { count: { $sum: 1 } },
        },
      },
    ]),
    Activity.aggregate([
      {
        $match: {
          project: { $in: scopedIds },
          issue: { $ne: null },
          action: 'status_changed',
          createdAt: { $gte: fromDate, $lte: toDate },
          changes: {
            $elemMatch: {
              field: 'status',
              before: { $in: ['resolved', 'closed'] },
              after: { $in: ['open', 'in_progress'] },
            },
          },
        },
      },
      { $group: { _id: '$issue' } },
      {
        $lookup: {
          from: 'issues',
          localField: '_id',
          foreignField: '_id',
          as: 'issueDoc',
        },
      },
      { $unwind: '$issueDoc' },
      { $match: reopenIssueMatch },
      { $count: 'reopenedIssues' },
    ]),
    Activity.aggregate(heatmapPipeline),
    Project.countDocuments({ _id: { $in: scopedIds } }),
  ]);

  const facet = issueFacet[0] || {};
  const totalsRow = facet.totals?.[0] || {};
  const totalIssues = totalsRow.totalIssues || 0;
  const overdueCount = totalsRow.overdueCount || 0;
  const mttrHours =
    totalsRow.avgMttrHours != null
      ? Math.round(totalsRow.avgMttrHours * 10) / 10
      : 0;

  const byStatus = Object.fromEntries(statuses.map((s) => [s, 0]));
  for (const row of facet.byStatus || []) byStatus[row._id] = row.count;

  const byPriority = Object.fromEntries(priorities.map((p) => [p, 0]));
  for (const row of facet.byPriority || []) byPriority[row._id] = row.count;

  const resolvedTotal = byStatus.resolved + byStatus.closed;
  const resolutionPercentage = totalIssues
    ? Math.round((resolvedTotal * 1000) / totalIssues) / 10
    : 0;

  // Merge creation + resolution trends and compute cumulative backlog
  const trendMap = new Map();
  for (const row of facet.createdTrend || []) {
    trendMap.set(row._id, { date: row._id, created: row.count, resolved: 0 });
  }
  for (const row of resolutionTrendRows || []) {
    const existing = trendMap.get(row._id) || {
      date: row._id,
      created: 0,
      resolved: 0,
    };
    existing.resolved = row.count;
    trendMap.set(row._id, existing);
  }
  const sortedDates = [...trendMap.keys()].sort();
  let cumCreated = 0;
  let cumResolved = 0;
  const trends = sortedDates.map((d) => {
    const entry = trendMap.get(d);
    cumCreated += entry.created;
    cumResolved += entry.resolved;
    return {
      ...entry,
      backlog: Math.max(0, cumCreated - cumResolved),
    };
  });

  const projectHealth = (healthRows || []).map((p) => {
    const resRate = p.total ? (p.resolved / p.total) * 100 : 100;
    const overdueRate = p.total ? (p.overdue / p.total) * 100 : 0;
    const critRate = p.total ? (p.criticalOpen / p.total) * 100 : 0;
    const score = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          resRate * 0.6 + (100 - overdueRate) * 0.25 + (100 - critRate) * 0.15,
        ),
      ),
    );
    return {
      ...p,
      resolutionPercentage: Math.round(resRate * 10) / 10,
      healthScore: score,
    };
  });

  const agingLabels = {
    0: '< 7 days',
    7: '7–14 days',
    15: '15–30 days',
    '31+': '> 30 days',
  };
  const agingMap = {
    '< 7 days': 0,
    '7–14 days': 0,
    '15–30 days': 0,
    '> 30 days': 0,
  };
  for (const bucket of agingRows || []) {
    const label = agingLabels[bucket._id] || '> 30 days';
    agingMap[label] += bucket.count;
  }
  const issueAging = Object.entries(agingMap).map(([bucket, count]) => ({
    bucket,
    count,
  }));

  const overdueByPriority = Object.fromEntries(priorities.map((p) => [p, 0]));
  for (const row of overdueByPriorityRows || []) {
    overdueByPriority[row._id] = row.count;
  }

  const reopenedIssues = reopenRows[0]?.reopenedIssues || 0;
  const reopenedRate = totalIssues
    ? Math.round((reopenedIssues * 1000) / totalIssues) / 10
    : 0;

  return {
    range: {
      from: fromDate.toISOString().slice(0, 10),
      to: toDate.toISOString().slice(0, 10),
    },
    summary: {
      totalProjects: projectCount,
      totalIssues,
      resolvedTotal,
      resolutionPercentage,
      mttrHours,
      overdueCount,
      reopenedIssues,
      reopenedRate,
    },
    byStatus,
    byPriority,
    trends,
    developerWorkload: workloadRows || [],
    projectHealth,
    overdueByPriority,
    issueAging,
    activityHeatmap: (heatmapRows || []).map((r) => ({
      date: r._id,
      count: r.count,
    })),
  };
}

function emptyAnalytics(fromDate, toDate) {
  return {
    range: {
      from: fromDate.toISOString().slice(0, 10),
      to: toDate.toISOString().slice(0, 10),
    },
    summary: {
      totalProjects: 0,
      totalIssues: 0,
      resolvedTotal: 0,
      resolutionPercentage: 0,
      mttrHours: 0,
      overdueCount: 0,
      reopenedIssues: 0,
      reopenedRate: 0,
    },
    byStatus: Object.fromEntries(statuses.map((s) => [s, 0])),
    byPriority: Object.fromEntries(priorities.map((p) => [p, 0])),
    trends: [],
    developerWorkload: [],
    projectHealth: [],
    overdueByPriority: Object.fromEntries(priorities.map((p) => [p, 0])),
    issueAging: [
      { bucket: '< 7 days', count: 0 },
      { bucket: '7–14 days', count: 0 },
      { bucket: '15–30 days', count: 0 },
      { bucket: '> 30 days', count: 0 },
    ],
    activityHeatmap: [],
  };
}
