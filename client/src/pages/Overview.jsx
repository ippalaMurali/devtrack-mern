import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Folder,
  Layers,
  CircleDot,
  Timer,
  CheckCheck,
  Flame,
  CalendarClock,
  TrendingUp,
  Plus,
  Activity as ActivityIcon,
  BarChart3,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, errorMessage } from '../services/api';
import { useSession } from '../auth/context';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
  formatDate,
} from '../components/ui/Common';

const STATUS_COLORS = {
  open: '#38bdf8',
  in_progress: '#f59e0b',
  resolved: '#22c55e',
  closed: '#a1a1aa',
};

const PRIORITY_COLORS = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#8b5cf6',
  low: '#38bdf8',
};

const TOOLTIP_STYLE = {
  background: '#18181b',
  border: '1px solid #27272a',
  borderRadius: 8,
  color: '#fafafa',
};

export default function Overview() {
  const { user } = useSession();
  const outlet = useOutletContext();

  const stats = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: async ({ signal }) =>
      (await api.get('/dashboard/stats', { signal })).data.data,
    retry: false,
  });

  const analytics = useQuery({
    queryKey: ['analytics', 'overview-trend'],
    queryFn: async ({ signal }) =>
      (await api.get('/analytics', { signal })).data.data,
    enabled: (stats.data?.totalProjects ?? 0) > 0,
  });

  const activity = useQuery({
    queryKey: ['dashboard', 'activity'],
    queryFn: async ({ signal }) =>
      (await api.get('/dashboard/activity?limit=8', { signal })).data.data
        .items,
  });

  const recentIssues = useQuery({
    queryKey: ['issues', 'recent'],
    queryFn: async ({ signal }) =>
      (await api.get('/issues?limit=5&sort=-createdAt', { signal })).data.data
        .items,
  });

  const myIssues = useQuery({
    queryKey: ['issues', 'assigned-preview'],
    queryFn: async ({ signal }) =>
      (await api.get('/issues?assignee=me&limit=5&sort=-updatedAt', { signal }))
        .data.data.items,
  });

  const projectsPreview = useQuery({
    queryKey: ['projects', 'overview-preview'],
    queryFn: async ({ signal }) =>
      (await api.get('/projects?limit=8', { signal })).data.data.items,
  });

  const statusData = stats.data
    ? [
        { key: 'open', name: 'Open', count: stats.data.byStatus.open },
        {
          key: 'in_progress',
          name: 'In Progress',
          count: stats.data.byStatus.in_progress,
        },
        {
          key: 'resolved',
          name: 'Resolved',
          count: stats.data.byStatus.resolved,
        },
        { key: 'closed', name: 'Closed', count: stats.data.byStatus.closed },
      ]
    : [];

  const priorityData = stats.data
    ? [
        {
          key: 'critical',
          name: 'Critical',
          count: stats.data.byPriority.critical,
        },
        { key: 'high', name: 'High', count: stats.data.byPriority.high },
        { key: 'medium', name: 'Medium', count: stats.data.byPriority.medium },
        { key: 'low', name: 'Low', count: stats.data.byPriority.low },
      ]
    : [];

  const trendSlice = (analytics.data?.trends || []).slice(-30);

  const kpiCards = stats.data
    ? [
        {
          icon: Folder,
          label: 'Projects',
          value: stats.data.totalProjects,
          sub: 'Accessible workspaces',
          to: '/projects',
          tone: 'accent',
        },
        {
          icon: Layers,
          label: 'Total issues',
          value: stats.data.totalIssues,
          sub: `${stats.data.byStatus.closed} closed`,
          to: '/issues',
          tone: 'accent',
        },
        {
          icon: CircleDot,
          label: 'Open',
          value: stats.data.byStatus.open,
          sub: 'Awaiting triage',
          to: '/issues?status=open',
          tone: 'info',
        },
        {
          icon: Timer,
          label: 'In progress',
          value: stats.data.byStatus.in_progress,
          sub: 'Active engineering',
          to: '/issues?status=in_progress',
          tone: 'warning',
        },
        {
          icon: CheckCheck,
          label: 'Resolved',
          value: stats.data.byStatus.resolved,
          sub: 'Ready for close',
          to: '/issues?status=resolved',
          tone: 'success',
        },
        {
          icon: Flame,
          label: 'Critical',
          value: stats.data.critical,
          sub: 'Highest severity',
          to: '/issues?priority=critical',
          tone: 'danger',
        },
        {
          icon: CalendarClock,
          label: 'Overdue',
          value: stats.data.overdue,
          sub: 'Past target due date',
          to: '/issues?sort=dueDate',
          tone: 'danger',
        },
        {
          icon: TrendingUp,
          label: 'Resolution rate',
          value: `${Math.round(stats.data.resolutionPercentage)}%`,
          sub: 'Resolved + closed',
          to: '/analytics',
          tone: 'success',
        },
      ]
    : [];

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Welcome back, {user.name}</h1>
          <p className="muted">
            Live issue health and activity across your accessible projects.
          </p>
        </div>
        <div className="actions-row">
          <Link to="/analytics" className="secondary btn-link">
            <BarChart3 size={16} />
            Analytics
          </Link>
          {outlet?.openCreateIssue && (
            <button
              type="button"
              className="primary"
              onClick={outlet.openCreateIssue}
            >
              <Plus size={16} />
              Quick create issue
            </button>
          )}
        </div>
      </div>

      {stats.isPending ? (
        <LoadingState label="Loading workspace overview…" />
      ) : stats.isError ? (
        <ErrorState
          message={errorMessage(stats.error)}
          onRetry={() => stats.refetch()}
        />
      ) : (
        <>
          <section className="cards" aria-label="Workspace totals">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link key={card.label} to={card.to} className="kpi-link">
                  <article>
                    <div className="kpi-top">
                      <span className={`kpi-icon kpi-icon-${card.tone}`}>
                        <Icon size={17} aria-hidden="true" />
                      </span>
                      <span className="small muted">{card.sub}</span>
                    </div>
                    <h2>{card.label}</h2>
                    <strong>{card.value}</strong>
                  </article>
                </Link>
              );
            })}
          </section>

          {stats.data.totalProjects === 0 ? (
            <EmptyState
              icon={Folder}
              title="No projects yet"
              description="Create your first project to start tracking issues and team progress."
              action={
                <Link className="primary btn-link" to="/projects">
                  Go to Projects
                </Link>
              }
            />
          ) : (
            <>
              <div className="grid-2">
                <section className="panel" aria-label="Issues by status">
                  <div className="panel-head">
                    <h2>Issue distribution by status</h2>
                    <span className="muted small">
                      Resolved vs Closed separated
                    </span>
                  </div>
                  <div className="chart-box">
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={statusData}>
                        <CartesianGrid
                          stroke="#27272a"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          stroke="#a1a1aa"
                          fontSize={12}
                          tickLine={false}
                        />
                        <YAxis
                          stroke="#a1a1aa"
                          fontSize={12}
                          allowDecimals={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                        />
                        <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                          {statusData.map((entry) => (
                            <Cell
                              key={entry.key}
                              fill={STATUS_COLORS[entry.key]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="panel" aria-label="Issues by priority">
                  <div className="panel-head">
                    <h2>Issue distribution by priority</h2>
                    <span className="muted small">
                      Across accessible projects
                    </span>
                  </div>
                  <div className="chart-box">
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={priorityData}>
                        <CartesianGrid
                          stroke="#27272a"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          stroke="#a1a1aa"
                          fontSize={12}
                          tickLine={false}
                        />
                        <YAxis
                          stroke="#a1a1aa"
                          fontSize={12}
                          allowDecimals={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                        />
                        <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                          {priorityData.map((entry) => (
                            <Cell
                              key={entry.key}
                              fill={PRIORITY_COLORS[entry.key]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              {trendSlice.length > 0 && (
                <section className="panel" aria-label="Recent delivery trend">
                  <div className="panel-head">
                    <h2>Delivery velocity (recent 30 active days)</h2>
                    <Link to="/analytics" className="small">
                      Full analytics
                    </Link>
                  </div>
                  <div className="chart-box">
                    <ResponsiveContainer width="100%" height={200}>
                      <AreaChart data={trendSlice}>
                        <CartesianGrid
                          stroke="#27272a"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis dataKey="date" stroke="#a1a1aa" fontSize={11} />
                        <YAxis
                          stroke="#a1a1aa"
                          fontSize={11}
                          allowDecimals={false}
                        />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Area
                          type="monotone"
                          dataKey="created"
                          stroke="#38bdf8"
                          fill="#38bdf8"
                          fillOpacity={0.14}
                          name="Created"
                        />
                        <Area
                          type="monotone"
                          dataKey="resolved"
                          stroke="#22c55e"
                          fill="#22c55e"
                          fillOpacity={0.16}
                          name="Resolved"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              )}

              <div className="grid-3">
                <section className="panel">
                  <div className="panel-head">
                    <h2>Assigned to me</h2>
                    <Link to="/my-issues" className="small">
                      View all
                    </Link>
                  </div>
                  {myIssues.isPending ? (
                    <p className="muted">Loading…</p>
                  ) : myIssues.data?.length ? (
                    <ul className="compact-list">
                      {myIssues.data.map((issue) => (
                        <li key={issue._id}>
                          <Link
                            to={`/issues/${issue._id}`}
                            className="list-link"
                          >
                            <span className="mono">{issue.issueKey}</span>
                            <span className="truncate">{issue.title}</span>
                          </Link>
                          <PriorityBadge priority={issue.priority} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No issues assigned to you yet.</p>
                  )}
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <h2>Recently created</h2>
                    <Link to="/issues" className="small">
                      All issues
                    </Link>
                  </div>
                  {recentIssues.isPending ? (
                    <p className="muted">Loading…</p>
                  ) : recentIssues.data?.length ? (
                    <ul className="compact-list">
                      {recentIssues.data.map((issue) => (
                        <li key={issue._id}>
                          <Link
                            to={`/issues/${issue._id}`}
                            className="list-link"
                          >
                            <span className="mono">{issue.issueKey}</span>
                            <span className="truncate">{issue.title}</span>
                          </Link>
                          <StatusBadge status={issue.status} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No issues created yet.</p>
                  )}
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <h2>Recent activity</h2>
                    <ActivityIcon size={16} aria-hidden="true" />
                  </div>
                  {activity.isPending ? (
                    <p className="muted">Loading…</p>
                  ) : activity.data?.length ? (
                    <ul className="compact-list">
                      {activity.data.map((item) => (
                        <li key={item._id} className="activity-row">
                          <div>
                            <strong>{item.actor?.name || 'Member'}</strong>{' '}
                            <span className="muted">
                              {item.action.replaceAll('_', ' ')}
                            </span>
                            {item.issue ? (
                              <>
                                {' · '}
                                <Link
                                  to={`/issues/${item.issue._id}`}
                                  className="mono small"
                                >
                                  {item.issue.issueKey}
                                </Link>{' '}
                                <span className="small muted">
                                  {item.issue.title}
                                </span>
                              </>
                            ) : ![
                                'project_created',
                                'project_updated',
                                'project_archived',
                                'member_added',
                                'member_removed',
                              ].includes(item.action) ? (
                              <span className="small muted">
                                {' '}
                                · (deleted issue)
                              </span>
                            ) : null}
                          </div>
                          <small className="muted">
                            {formatDate(item.createdAt)}
                          </small>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No recent activity recorded.</p>
                  )}
                </section>
              </div>

              {projectsPreview.data?.length > 0 && (
                <section className="panel" aria-label="Project progress">
                  <div className="panel-head">
                    <h2>Project progress</h2>
                    <Link to="/projects" className="small">
                      Manage projects
                    </Link>
                  </div>
                  <div className="project-grid">
                    {projectsPreview.data.map((proj) => {
                      const total = proj.issueCounts?.total ?? 0;
                      const done =
                        (proj.issueCounts?.resolved ?? 0) +
                        (proj.issueCounts?.closed ?? 0);
                      const pct = total ? Math.round((done / total) * 100) : 0;
                      return (
                        <Link
                          key={proj._id}
                          to={`/projects/${proj._id}`}
                          className="project-mini-card"
                        >
                          <div className="project-card-head">
                            <span className="mono key-pill">{proj.key}</span>
                            <span className="small muted">
                              {done}/{total} ({pct}%)
                            </span>
                          </div>
                          <strong>{proj.name}</strong>
                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
