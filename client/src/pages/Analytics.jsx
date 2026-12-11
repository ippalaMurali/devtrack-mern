import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  CalendarClock,
  Clock,
  Folder,
  Layers,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, errorMessage } from '../services/api';
import { ISSUE_PRIORITIES, ISSUE_STATUSES } from '../constants/tracking';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/Common';

const TOOLTIP_STYLE = {
  background: '#18181b',
  border: '1px solid #27272a',
  borderRadius: 8,
  color: '#fafafa',
};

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

function heatColor(count) {
  if (count === 0) return '#202024';
  if (count < 5) return '#3b2866';
  if (count < 15) return '#5b39a8';
  if (count < 30) return '#7c4dff';
  return '#a78bfa';
}

export default function Analytics() {
  const [filters, setFilters] = useState({
    dateFrom: '',
    dateTo: '',
    project: '',
    priority: '',
    status: '',
    assignee: '',
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', 'analytics-list'],
    queryFn: async ({ signal }) => {
      const all = [];
      let page = 1;
      let totalPages = 1;
      while (page <= totalPages) {
        const res = (
          await api.get(`/projects?page=${page}&limit=100`, { signal })
        ).data.data;
        all.push(...(res.items || []));
        totalPages = res.pagination?.totalPages || 1;
        page += 1;
      }
      return all;
    },
  });

  const analyticsQuery = useQuery({
    queryKey: ['analytics', filters],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      for (const [key, val] of Object.entries(filters)) {
        if (val) params.set(key, val);
      }
      const qs = params.toString();
      return (await api.get(qs ? `/analytics?${qs}` : '/analytics', { signal }))
        .data.data;
    },
  });

  const updateFilter = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const resetFilters = () =>
    setFilters({
      dateFrom: '',
      dateTo: '',
      project: '',
      priority: '',
      status: '',
      assignee: '',
    });

  const data = analyticsQuery.data;
  const statusData = data
    ? [
        { key: 'open', name: 'Open', count: data.byStatus.open },
        {
          key: 'in_progress',
          name: 'In Progress',
          count: data.byStatus.in_progress,
        },
        { key: 'resolved', name: 'Resolved', count: data.byStatus.resolved },
        { key: 'closed', name: 'Closed', count: data.byStatus.closed },
      ]
    : [];

  const priorityData = data
    ? [
        { key: 'critical', name: 'Critical', count: data.byPriority.critical },
        { key: 'high', name: 'High', count: data.byPriority.high },
        { key: 'medium', name: 'Medium', count: data.byPriority.medium },
        { key: 'low', name: 'Low', count: data.byPriority.low },
      ]
    : [];

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Engineering Analytics</h1>
          <p className="muted">
            MongoDB-aggregated delivery metrics, workload, aging, and health
            scores.
          </p>
        </div>
      </div>

      <section className="filter-bar" aria-label="Analytics filters">
        <input
          type="date"
          aria-label="Start date"
          value={filters.dateFrom}
          onChange={(e) => updateFilter('dateFrom', e.target.value)}
        />
        <input
          type="date"
          aria-label="End date"
          value={filters.dateTo}
          onChange={(e) => updateFilter('dateTo', e.target.value)}
        />
        <select
          aria-label="Filter analytics by project"
          value={filters.project}
          onChange={(e) => updateFilter('project', e.target.value)}
        >
          <option value="">All projects</option>
          {(projectsQuery.data || []).map((p) => (
            <option key={p._id} value={p._id}>
              {p.key} — {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter analytics by priority"
          value={filters.priority}
          onChange={(e) => updateFilter('priority', e.target.value)}
        >
          <option value="">All priorities</option>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter analytics by status"
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
        >
          <option value="">All statuses</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter analytics by assignee"
          value={filters.assignee}
          onChange={(e) => updateFilter('assignee', e.target.value)}
        >
          <option value="">All assignees</option>
          <option value="me">Assigned to me</option>
        </select>
        <button
          type="button"
          className="secondary compact"
          onClick={resetFilters}
        >
          <RotateCcw size={14} />
          Reset
        </button>
      </section>

      {analyticsQuery.isPending ? (
        <LoadingState label="Computing analytics pipelines…" />
      ) : analyticsQuery.isError ? (
        <ErrorState
          message={errorMessage(analyticsQuery.error)}
          onRetry={() => analyticsQuery.refetch()}
        />
      ) : data.summary.totalIssues === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No issues match these filters"
          description="Try widening the date range or clearing filters."
        />
      ) : (
        <>
          <section className="cards" aria-label="Analytics summary">
            {[
              [Folder, 'Projects', data.summary.totalProjects],
              [Layers, 'Total issues', data.summary.totalIssues],
              [
                TrendingUp,
                'Resolution rate',
                `${data.summary.resolutionPercentage}%`,
              ],
              [Clock, 'Mean time to resolve', `${data.summary.mttrHours}h`],
              [CalendarClock, 'Overdue active', data.summary.overdueCount],
              [Activity, 'Reopened rate', `${data.summary.reopenedRate}%`],
            ].map(([Icon, label, val]) => (
              <article key={label}>
                <Icon size={18} aria-hidden="true" />
                <h2>{label}</h2>
                <strong>{val}</strong>
              </article>
            ))}
          </section>

          <div className="grid-2">
            <section className="panel">
              <h2>Creation vs Resolution Trend</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={230}>
                  <LineChart data={data.trends}>
                    <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                    <XAxis dataKey="date" stroke="#a1a1aa" fontSize={11} />
                    <YAxis
                      stroke="#a1a1aa"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="created"
                      stroke="#38bdf8"
                      dot={false}
                      name="Created"
                    />
                    <Line
                      type="monotone"
                      dataKey="resolved"
                      stroke="#22c55e"
                      dot={false}
                      name="Resolved"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel">
              <h2>Cumulative Backlog Growth</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={230}>
                  <AreaChart data={data.trends}>
                    <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                    <XAxis dataKey="date" stroke="#a1a1aa" fontSize={11} />
                    <YAxis
                      stroke="#a1a1aa"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Area
                      type="monotone"
                      dataKey="backlog"
                      stroke="#8b5cf6"
                      fill="#8b5cf6"
                      fillOpacity={0.22}
                      name="Net open backlog"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <div className="grid-2">
            <section className="panel">
              <h2>Status Distribution</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={statusData}>
                    <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} />
                    <YAxis
                      stroke="#a1a1aa"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {statusData.map((entry) => (
                        <Cell key={entry.key} fill={STATUS_COLORS[entry.key]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel">
              <h2>Priority Distribution</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={priorityData}>
                    <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} />
                    <YAxis
                      stroke="#a1a1aa"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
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

          <div className="grid-2">
            <section className="panel">
              <h2>Developer Workload</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={data.developerWorkload}>
                    <XAxis dataKey="name" stroke="#a1a1aa" fontSize={11} />
                    <YAxis
                      stroke="#a1a1aa"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                    <Bar
                      dataKey="open"
                      stackId="a"
                      fill="#f59e0b"
                      name="Active"
                    />
                    <Bar
                      dataKey="resolved"
                      stackId="a"
                      fill="#22c55e"
                      name="Resolved"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel">
              <h2>Open Issue Aging</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={data.issueAging}>
                    <XAxis dataKey="bucket" stroke="#a1a1aa" fontSize={12} />
                    <YAxis
                      stroke="#a1a1aa"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="count"
                      fill="#6366f1"
                      radius={[6, 6, 0, 0]}
                      name="Active issues"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="panel">
            <h2>Project Health Scores</h2>
            <div className="table-wrap">
              <table className="issue-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Total</th>
                    <th>Resolved</th>
                    <th>Overdue</th>
                    <th>Critical Open</th>
                    <th>Health Score</th>
                  </tr>
                </thead>
                <tbody>
                  {data.projectHealth.map((p) => (
                    <tr key={p.projectId}>
                      <td>
                        <span className="mono key-pill">{p.key}</span> {p.name}
                      </td>
                      <td>{p.total}</td>
                      <td>
                        {p.resolved} ({p.resolutionPercentage}%)
                      </td>
                      <td className={p.overdue > 0 ? 'text-danger' : ''}>
                        {p.overdue}
                      </td>
                      <td>{p.criticalOpen}</td>
                      <td>
                        <strong>{p.healthScore}/100</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Engineering Activity Heatmap</h2>
              <span className="muted small">
                {data.activityHeatmap.length} active days in range
              </span>
            </div>
            <div
              className="heatmap-grid"
              role="img"
              aria-label="Daily engineering activity heatmap"
            >
              {data.activityHeatmap.slice(-180).map((cell) => (
                <div
                  key={cell.date}
                  className="heatmap-cell"
                  style={{ backgroundColor: heatColor(cell.count) }}
                  title={`${cell.date}: ${cell.count} events`}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
