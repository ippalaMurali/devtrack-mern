import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, KanbanSquare } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { ISSUE_STATUSES } from '../constants/tracking';
import { useToast } from '../context/ToastContext';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  TypeBadge,
  formatDate,
  isOverdue,
} from '../components/ui/Common';

function KanbanCard({ issue, onStatusChange }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: issue._id,
      data: { status: issue.status },
    });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className="kanban-card"
      aria-label={`${issue.issueKey}: ${issue.title}`}
    >
      <div className="kanban-card-top">
        <span className="mono small">{issue.issueKey}</span>
        <button
          type="button"
          className="drag-handle"
          aria-label={`Drag ${issue.issueKey}`}
          {...listeners}
          {...attributes}
        >
          <GripVertical size={14} />
        </button>
      </div>

      <Link to={`/issues/${issue._id}`} className="kanban-title">
        {issue.title}
      </Link>

      <div className="kanban-badges">
        <PriorityBadge priority={issue.priority} />
        <TypeBadge type={issue.type} />
      </div>

      <div className="kanban-meta">
        <span className="small muted">
          {issue.assignee?.name || 'Unassigned'}
        </span>
        {issue.dueDate && (
          <span
            className={`small ${isOverdue(issue) ? 'text-danger' : 'muted'}`}
          >
            {formatDate(issue.dueDate)}
          </span>
        )}
      </div>

      <div className="kanban-status-select">
        <label className="sr-only" htmlFor={`status-${issue._id}`}>
          Status for {issue.issueKey}
        </label>
        <select
          id={`status-${issue._id}`}
          value={issue.status}
          onChange={(e) => onStatusChange(issue._id, e.target.value)}
        >
          {ISSUE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
    </article>
  );
}

function KanbanColumn({ status, label, issues, onStatusChange }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      className={`kanban-col ${isOver ? 'kanban-col-over' : ''}`}
      aria-label={`${label} column`}
    >
      <header className="kanban-col-head">
        <h2>{label}</h2>
        <span className="count-pill">{issues.length}</span>
      </header>
      <div className="kanban-list">
        {issues.map((issue) => (
          <KanbanCard
            key={issue._id}
            issue={issue}
            onStatusChange={onStatusChange}
          />
        ))}
        {issues.length === 0 && (
          <p className="muted small kanban-empty">No issues</p>
        )}
      </div>
    </section>
  );
}

export default function Kanban() {
  const [projectId, setProjectId] = useState('');
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const projectsQuery = useQuery({
    queryKey: ['projects', 'kanban-list'],
    queryFn: async ({ signal }) =>
      (await api.get('/projects?limit=100', { signal })).data.data.items,
  });

  const queryKey = ['issues', 'kanban', projectId];
  const issuesQuery = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: '100', sort: '-updatedAt' });
      if (projectId) params.set('project', projectId);
      return (await api.get(`/issues?${params.toString()}`, { signal })).data
        .data.items;
    },
  });

  const moveIssue = useMutation({
    mutationFn: async ({ issueId, status }) =>
      (await api.patch(`/issues/${issueId}/status`, { status })).data.data,
    onMutate: async ({ issueId, status }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);
      queryClient.setQueryData(queryKey, (old = []) =>
        old.map((item) => (item._id === issueId ? { ...item, status } : item)),
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      notify(errorMessage(err), 'error');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const handleStatusChange = (issueId, nextStatus) => {
    const current = (issuesQuery.data || []).find((i) => i._id === issueId);
    if (!current || current.status === nextStatus) return;
    moveIssue.mutate({ issueId, status: nextStatus });
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over) return;
    const issueId = String(active.id);
    const nextStatus = String(over.id);
    if (!ISSUE_STATUSES.some((s) => s.value === nextStatus)) return;
    handleStatusChange(issueId, nextStatus);
  };

  const items = issuesQuery.data || [];

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Kanban Board</h1>
          <p className="muted">
            Drag cards between columns or use the status selector on each card.
          </p>
        </div>
        <select
          aria-label="Filter board by project"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">All projects</option>
          {(projectsQuery.data || []).map((p) => (
            <option key={p._id} value={p._id}>
              {p.key} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {issuesQuery.isPending ? (
        <LoadingState label="Loading board…" />
      ) : issuesQuery.isError ? (
        <ErrorState
          message={errorMessage(issuesQuery.error)}
          onRetry={() => issuesQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={KanbanSquare}
          title="No issues on this board"
          description="Create an issue or select a different project filter."
        />
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="kanban-board">
            {ISSUE_STATUSES.map((col) => (
              <KanbanColumn
                key={col.value}
                status={col.value}
                label={col.label}
                issues={items.filter((i) => i.status === col.value)}
                onStatusChange={handleStatusChange}
              />
            ))}
          </div>
        </DndContext>
      )}
    </div>
  );
}
