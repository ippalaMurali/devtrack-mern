import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ListChecks, Plus, RotateCcw, Search } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { ISSUE_PRIORITIES, ISSUE_STATUSES } from '../constants/tracking';
import IssueFormModal from '../components/issues/IssueFormModal';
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

export default function Issues() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);

  const status = searchParams.get('status') || '';
  const priority = searchParams.get('priority') || '';
  const project = searchParams.get('project') || '';
  const assignee = searchParams.get('assignee') || '';
  const sort = searchParams.get('sort') || '-createdAt';
  const page = Number(searchParams.get('page') || '1');
  const urlSearch = searchParams.get('search') || '';

  const [searchInput, setSearchInput] = useState(urlSearch);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== urlSearch) {
        const next = new URLSearchParams(searchParams);
        if (trimmed) next.set('search', trimmed);
        else next.delete('search');
        next.set('page', '1');
        setSearchParams(next, { replace: true });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, searchParams, setSearchParams]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const projectsQuery = useQuery({
    queryKey: ['projects', 'filter-list'],
    queryFn: async ({ signal }) =>
      (await api.get('/projects?limit=100', { signal })).data.data.items,
  });

  const issuesQuery = useQuery({
    queryKey: [
      'issues',
      { status, priority, project, assignee, sort, page, search: urlSearch },
    ],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        sort,
      });
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      if (project) params.set('project', project);
      if (assignee) params.set('assignee', assignee);
      if (urlSearch) params.set('search', urlSearch);
      return (await api.get(`/issues?${params.toString()}`, { signal })).data
        .data;
    },
  });

  const hasFilters = Boolean(
    status || priority || project || assignee || urlSearch,
  );
  const items = issuesQuery.data?.items || [];
  const pagination = issuesQuery.data?.pagination || {
    page: 1,
    totalPages: 1,
    total: 0,
  };

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>All Issues</h1>
          <p className="muted">
            Search, filter, and manage issues across your projects.
          </p>
        </div>
        <button
          type="button"
          className="primary"
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={16} />
          Create issue
        </button>
      </div>

      <section className="filter-bar" aria-label="Issue filters">
        <div className="search-field">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter issues by keyword"
            placeholder="Search by title or key…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => updateParam('status', e.target.value)}
        >
          <option value="">All statuses</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={priority}
          onChange={(e) => updateParam('priority', e.target.value)}
        >
          <option value="">All priorities</option>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by project"
          value={project}
          onChange={(e) => updateParam('project', e.target.value)}
        >
          <option value="">All projects</option>
          {(projectsQuery.data || []).map((p) => (
            <option key={p._id} value={p._id}>
              {p.key} — {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by assignee"
          value={assignee}
          onChange={(e) => updateParam('assignee', e.target.value)}
        >
          <option value="">Any assignee</option>
          <option value="me">Assigned to me</option>
        </select>

        <select
          aria-label="Sort issues"
          value={sort}
          onChange={(e) => updateParam('sort', e.target.value)}
        >
          <option value="-createdAt">Newest first</option>
          <option value="createdAt">Oldest first</option>
          <option value="-updatedAt">Recently updated</option>
          <option value="dueDate">Due soonest</option>
          <option value="title">Title A–Z</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            className="secondary compact"
            onClick={clearFilters}
          >
            <RotateCcw size={14} />
            Clear
          </button>
        )}
      </section>

      {issuesQuery.isPending ? (
        <LoadingState label="Loading issues…" />
      ) : issuesQuery.isError ? (
        <ErrorState
          message={errorMessage(issuesQuery.error)}
          onRetry={() => issuesQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={hasFilters ? 'No matching issues' : 'No issues yet'}
          description={
            hasFilters
              ? 'Try adjusting or clearing your active filters.'
              : 'Create an issue to start tracking bugs, features, or tasks.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                className="secondary"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                onClick={() => setCreateOpen(true)}
              >
                <Plus size={16} />
                Create issue
              </button>
            )
          }
        />
      ) : (
        <>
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
                  <th>Assignee</th>
                  <th>Due</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((issue) => (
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
                    <td>{issue.assignee?.name || 'Unassigned'}</td>
                    <td className={isOverdue(issue) ? 'text-danger' : ''}>
                      {formatDate(issue.dueDate)}
                    </td>
                    <td className="muted">{formatDate(issue.updatedAt)}</td>
                    <td>
                      <Link to={`/issues/${issue._id}`} className="small">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination-bar">
            <span className="muted small">
              Page {pagination.page} of {Math.max(pagination.totalPages, 1)} (
              {pagination.total} total)
            </span>
            <div className="actions-row">
              <button
                type="button"
                className="secondary compact"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="secondary compact"
                disabled={page >= pagination.totalPages}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      <IssueFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultProjectId={project}
      />
    </div>
  );
}
