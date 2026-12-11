import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useSession } from '../auth/context';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  commentSchema,
  issueSchema,
} from '../constants/tracking';
import { useToast } from '../context/ToastContext';
import {
  ErrorState,
  LoadingState,
  Modal,
  PriorityBadge,
  StatusBadge,
  TypeBadge,
  formatDate,
  isOverdue,
} from '../components/ui/Common';

const editIssueSchema = issueSchema.omit({ project: true, assignee: true });

export default function IssueDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const issueQuery = useQuery({
    queryKey: ['issue', id],
    queryFn: async ({ signal }) =>
      (await api.get(`/issues/${id}`, { signal })).data.data,
  });

  const projectId = issueQuery.data?.project?._id;
  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: async ({ signal }) =>
      (await api.get(`/projects/${projectId}`, { signal })).data.data,
    enabled: Boolean(projectId),
  });

  const commentsQuery = useQuery({
    queryKey: ['issue', id, 'comments'],
    queryFn: async ({ signal }) =>
      (await api.get(`/issues/${id}/comments?limit=100`, { signal })).data.data
        .items,
  });

  const activityQuery = useQuery({
    queryKey: ['issue', id, 'activity'],
    queryFn: async ({ signal }) =>
      (await api.get(`/issues/${id}/activity?limit=50`, { signal })).data.data
        .items,
  });

  const editForm = useForm({
    resolver: zodResolver(editIssueSchema),
    defaultValues: {
      title: '',
      type: 'bug',
      priority: 'medium',
      description: '',
      dueDate: '',
    },
  });

  const commentForm = useForm({
    resolver: zodResolver(commentSchema),
    defaultValues: { content: '' },
  });

  useEffect(() => {
    if (issueQuery.data && editOpen) {
      editForm.reset({
        title: issueQuery.data.title,
        type: issueQuery.data.type,
        priority: issueQuery.data.priority,
        description: issueQuery.data.description || '',
        dueDate: issueQuery.data.dueDate
          ? issueQuery.data.dueDate.slice(0, 10)
          : '',
      });
    }
  }, [issueQuery.data, editOpen, editForm]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['issue', id] });
    queryClient.invalidateQueries({ queryKey: ['issues'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const changeStatus = useMutation({
    mutationFn: async (status) =>
      (await api.patch(`/issues/${id}/status`, { status })).data.data,
    onSuccess: () => {
      invalidate();
      notify('Status updated', 'success');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  const changeAssignee = useMutation({
    mutationFn: async (assignee) =>
      (
        await api.patch(`/issues/${id}/assign`, {
          assignee: assignee || null,
        })
      ).data.data,
    onSuccess: () => {
      invalidate();
      notify('Assignee updated', 'success');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  const saveEdit = useMutation({
    mutationFn: async (values) => {
      const payload = {
        title: values.title,
        type: values.type,
        priority: values.priority,
        description: values.description || '',
        dueDate: values.dueDate || null,
      };
      return (await api.patch(`/issues/${id}`, payload)).data.data;
    },
    onSuccess: () => {
      setEditError('');
      setEditOpen(false);
      invalidate();
      notify('Issue updated', 'success');
    },
    onError: (err) => setEditError(errorMessage(err)),
  });

  const deleteIssue = useMutation({
    mutationFn: async () => (await api.delete(`/issues/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      notify('Issue deleted', 'success');
      navigate('/issues');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  const addComment = useMutation({
    mutationFn: async (values) =>
      (await api.post(`/issues/${id}/comments`, values)).data.data,
    onSuccess: () => {
      commentForm.reset();
      queryClient.invalidateQueries({ queryKey: ['issue', id, 'comments'] });
      queryClient.invalidateQueries({ queryKey: ['issue', id, 'activity'] });
      notify('Comment added', 'success');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  const deleteComment = useMutation({
    mutationFn: async (commentId) =>
      (await api.delete(`/comments/${commentId}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['issue', id, 'comments'] });
      queryClient.invalidateQueries({ queryKey: ['issue', id, 'activity'] });
      notify('Comment deleted', 'success');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  if (issueQuery.isPending) return <LoadingState label="Loading issue…" />;
  if (issueQuery.isError)
    return (
      <ErrorState
        message={errorMessage(issueQuery.error)}
        onRetry={() => issueQuery.refetch()}
      />
    );

  const issue = issueQuery.data;
  const members = projectQuery.data?.members || [];
  const isProjectOwner = projectQuery.data?.owner?._id === user.id;
  const isReporter = issue.reporter?._id === user.id;
  const canDelete = isProjectOwner || isReporter;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <Link to="/issues" className="back-link">
            <ArrowLeft size={15} />
            Back to issues
          </Link>
          <div className="title-row">
            <span className="mono key-pill">{issue.issueKey}</span>
            <h1>{issue.title}</h1>
          </div>
          <div className="badge-row">
            <StatusBadge status={issue.status} />
            <PriorityBadge priority={issue.priority} />
            <TypeBadge type={issue.type} />
          </div>
        </div>
        <div className="actions-row">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setEditError('');
              setEditOpen(true);
            }}
          >
            <Pencil size={15} />
            Edit
          </button>
          {canDelete && !confirmDelete && (
            <button
              type="button"
              className="danger"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={15} />
              Delete
            </button>
          )}
          {canDelete && confirmDelete && (
            <div className="actions-row">
              <button
                type="button"
                className="danger"
                disabled={deleteIssue.isPending}
                onClick={() => deleteIssue.mutate()}
              >
                {deleteIssue.isPending ? 'Deleting…' : 'Confirm delete'}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="detail-grid">
        <div className="page-stack">
          <section className="panel">
            <h2>Description</h2>
            <p className="issue-description">
              {issue.description || 'No description provided.'}
            </p>
          </section>

          <section className="panel">
            <h2>
              <MessageSquare size={16} aria-hidden="true" /> Comments (
              {commentsQuery.data?.length ?? 0})
            </h2>

            <form
              className="form-stack"
              onSubmit={commentForm.handleSubmit((v) => addComment.mutate(v))}
              noValidate
            >
              <div className="field-group">
                <label htmlFor="comment-box" className="sr-only">
                  Add a comment
                </label>
                <textarea
                  id="comment-box"
                  rows={3}
                  placeholder="Write a comment…"
                  {...commentForm.register('content')}
                />
                {commentForm.formState.errors.content && (
                  <span className="field-error">
                    {commentForm.formState.errors.content.message}
                  </span>
                )}
              </div>
              <div>
                <button
                  type="submit"
                  className="primary compact"
                  disabled={addComment.isPending}
                >
                  {addComment.isPending ? 'Posting…' : 'Post comment'}
                </button>
              </div>
            </form>

            {commentsQuery.isPending ? (
              <p className="muted">Loading comments…</p>
            ) : commentsQuery.data?.length ? (
              <ul className="comment-list">
                {commentsQuery.data.map((c) => {
                  const canRemove = c.author?._id === user.id || isProjectOwner;
                  return (
                    <li key={c._id} className="comment-item">
                      <div className="comment-head">
                        <div>
                          <strong>{c.author?.name || 'Member'}</strong>
                          <span className="muted small">
                            {' '}
                            · {formatDate(c.createdAt)}
                          </span>
                        </div>
                        {canRemove && (
                          <button
                            type="button"
                            className="icon"
                            aria-label="Delete comment"
                            onClick={() => deleteComment.mutate(c._id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <p className="comment-body">{c.content}</p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted">No comments yet.</p>
            )}
          </section>

          <section className="panel">
            <h2>Activity timeline</h2>
            {activityQuery.isPending ? (
              <p className="muted">Loading activity…</p>
            ) : activityQuery.data?.length ? (
              <ul className="compact-list">
                {activityQuery.data.map((item) => (
                  <li key={item._id} className="activity-row">
                    <div>
                      <strong>{item.actor?.name || 'Member'}</strong>{' '}
                      <span className="muted">
                        {item.action.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <small className="muted">
                      {formatDate(item.createdAt)}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No activity recorded.</p>
            )}
          </section>
        </div>

        <aside className="panel meta-panel" aria-label="Issue metadata">
          <h2>Details</h2>
          <div className="field-group">
            <label htmlFor="detail-status">Status</label>
            <select
              id="detail-status"
              value={issue.status}
              disabled={changeStatus.isPending}
              onChange={(e) => changeStatus.mutate(e.target.value)}
            >
              {ISSUE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="detail-assignee">Assignee</label>
            <select
              id="detail-assignee"
              value={issue.assignee?._id || ''}
              disabled={changeAssignee.isPending}
              onChange={(e) => changeAssignee.mutate(e.target.value)}
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.user._id} value={m.user._id}>
                  {m.user.name}
                </option>
              ))}
            </select>
          </div>

          <dl className="meta-dl">
            <div>
              <dt>Project</dt>
              <dd>
                {issue.project ? (
                  <Link to={`/projects/${issue.project._id}`}>
                    {issue.project.key} — {issue.project.name}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>Reporter</dt>
              <dd>{issue.reporter?.name || '—'}</dd>
            </div>
            <div>
              <dt>Due date</dt>
              <dd className={isOverdue(issue) ? 'text-danger' : ''}>
                {formatDate(issue.dueDate)}
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatDate(issue.createdAt)}</dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>{formatDate(issue.updatedAt)}</dd>
            </div>
          </dl>
        </aside>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit ${issue.issueKey}`}
      >
        <form
          className="form-stack"
          onSubmit={editForm.handleSubmit((v) => saveEdit.mutate(v))}
          noValidate
        >
          {editError && (
            <p className="error" role="alert">
              {editError}
            </p>
          )}
          <div className="field-group">
            <label htmlFor="edit-issue-title">Title</label>
            <input
              id="edit-issue-title"
              type="text"
              {...editForm.register('title')}
            />
            {editForm.formState.errors.title && (
              <span className="field-error">
                {editForm.formState.errors.title.message}
              </span>
            )}
          </div>

          <div className="form-row">
            <div className="field-group">
              <label htmlFor="edit-issue-type">Type</label>
              <select id="edit-issue-type" {...editForm.register('type')}>
                {ISSUE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="edit-issue-priority">Priority</label>
              <select
                id="edit-issue-priority"
                {...editForm.register('priority')}
              >
                {ISSUE_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="edit-issue-due">Due date</label>
            <input
              id="edit-issue-due"
              type="date"
              {...editForm.register('dueDate')}
            />
          </div>

          <div className="field-group">
            <label htmlFor="edit-issue-desc">Description</label>
            <textarea
              id="edit-issue-desc"
              rows={4}
              {...editForm.register('description')}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary"
              disabled={saveEdit.isPending}
            >
              {saveEdit.isPending ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
