import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { UserCheck } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { ISSUE_PRIORITIES, ISSUE_STATUSES } from '../constants/tracking';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
  TypeBadge,
  formatDate,
  isOverdue,
} from '../components/ui/Common';

export default function MyIssues() {
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [tab, setTab] = useState('active');

  const query = useQuery({
    queryKey: ['issues', 'my-issues', { statusFilter, priorityFilter }],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        assignee: 'me',
        limit: '100',
        sort: '-updatedAt',
      });
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      return (await api.get(`/issues?${params.toString()}`, { signal })).data
        .data.items;
    },
  });

  const all = query.data || [];
  const active = all.filter(
    (i) => i.status === 'open' || i.status === 'in_progress',
  );
  const overdue = all.filter((i) => isOverdue(i));
  const completed = all.filter(
    (i) => i.status === 'resolved' || i.status === 'closed',
  );

  const visible =
    tab === 'overdue' ? overdue : tab === 'completed' ? completed : active;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>My Issues</h1>
          <p className="muted">
            Issues assigned directly to you across all projects.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="tab-group" role="tablist" aria-label="My issue views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'active'}
            className={tab === 'active' ? 'tab active' : 'tab'}
            onClick={() => setTab('active')}
          >
            Active ({active.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overdue'}
            className={tab === 'overdue' ? 'tab active' : 'tab'}
            onClick={() => setTab('overdue')}
          >
            Overdue ({overdue.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'completed'}
            className={tab === 'completed' ? 'tab active' : 'tab'}
            onClick={() => setTab('completed')}
          >
            Completed ({completed.length})
          </button>
        </div>

        <select
          aria-label="Filter my issues by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter my issues by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        >
          <option value="">All priorities</option>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {query.isPending ? (
        <LoadingState label="Loading your issues…" />
      ) : query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => query.refetch()}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title={`No ${tab} issues`}
          description="Issues assigned to you matching these filters will appear here."
        />
      ) : (
        <div className="table-wrap">
          <table className="issue-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Project</th>
                <th>Type</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due date</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((issue) => (
                <tr key={issue._id}>
                  <td className="mono">{issue.issueKey}</td>
                  <td>
                    <Link
                      to={`/issues/${issue._id}`}
                      className="table-title-link"
                    >
                      {issue.title}
                    </Link>
                  </td>
                  <td>{issue.project?.key || '—'}</td>
                  <td>
                    <TypeBadge type={issue.type} />
                  </td>
                  <td>
                    <PriorityBadge priority={issue.priority} />
                  </td>
                  <td>
                    <StatusBadge status={issue.status} />
                  </td>
                  <td className={isOverdue(issue) ? 'text-danger' : ''}>
                    {formatDate(issue.dueDate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
