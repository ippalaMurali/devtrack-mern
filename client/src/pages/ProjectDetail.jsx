import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowLeft, Trash2, UserPlus } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useSession } from '../auth/context';
import { memberSchema, projectEditSchema } from '../constants/tracking';
import { useToast } from '../context/ToastContext';
import { ErrorState, LoadingState, formatDate } from '../components/ui/Common';

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [editError, setEditError] = useState('');
  const [memberError, setMemberError] = useState('');

  const projectQuery = useQuery({
    queryKey: ['project', id],
    queryFn: async ({ signal }) =>
      (await api.get(`/projects/${id}`, { signal })).data.data,
  });

  const activityQuery = useQuery({
    queryKey: ['project', id, 'activity'],
    queryFn: async ({ signal }) =>
      (await api.get(`/projects/${id}/activity?limit=12`, { signal })).data.data
        .items,
  });

  const editForm = useForm({
    resolver: zodResolver(projectEditSchema),
    defaultValues: { name: '', description: '' },
  });

  const memberForm = useForm({
    resolver: zodResolver(memberSchema),
    defaultValues: { email: '' },
  });

  useEffect(() => {
    if (projectQuery.data) {
      editForm.reset({
        name: projectQuery.data.name,
        description: projectQuery.data.description || '',
      });
    }
  }, [projectQuery.data, editForm]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['project', id] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const updateProject = useMutation({
    mutationFn: async (values) =>
      (await api.patch(`/projects/${id}`, values)).data.data,
    onSuccess: () => {
      setEditError('');
      invalidateAll();
      notify('Project updated', 'success');
    },
    onError: (err) => setEditError(errorMessage(err)),
  });

  const archiveProject = useMutation({
    mutationFn: async () =>
      (await api.patch(`/projects/${id}/archive`)).data.data,
    onSuccess: () => {
      invalidateAll();
      notify('Project archived', 'success');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  const addMember = useMutation({
    mutationFn: async (values) =>
      (await api.post(`/projects/${id}/members`, values)).data.data,
    onSuccess: () => {
      setMemberError('');
      memberForm.reset();
      invalidateAll();
      notify('Member added to project', 'success');
    },
    onError: (err) => setMemberError(errorMessage(err)),
  });

  const removeMember = useMutation({
    mutationFn: async (userId) =>
      (await api.delete(`/projects/${id}/members/${userId}`)).data.data,
    onSuccess: () => {
      invalidateAll();
      notify('Member removed', 'success');
    },
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  if (projectQuery.isPending) return <LoadingState label="Loading project…" />;
  if (projectQuery.isError)
    return (
      <ErrorState
        message={errorMessage(projectQuery.error)}
        onRetry={() => projectQuery.refetch()}
      />
    );

  const project = projectQuery.data;
  const isOwner = project.owner?._id === user.id;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <Link to="/projects" className="back-link">
            <ArrowLeft size={15} />
            Back to projects
          </Link>
          <div className="title-row">
            <span className="mono key-pill">{project.key}</span>
            <h1>{project.name}</h1>
            <span
              className={`badge ${
                project.status === 'archived'
                  ? 'badge-neutral'
                  : 'badge-status-resolved'
              }`}
            >
              {project.status}
            </span>
          </div>
          <p className="muted">
            Owner: {project.owner?.name} · Created{' '}
            {formatDate(project.createdAt)}
          </p>
        </div>
        <div className="actions-row">
          <Link className="secondary btn-link" to={`/issues?project=${id}`}>
            View project issues
          </Link>
          {isOwner && project.status !== 'archived' && (
            <button
              type="button"
              className="danger"
              disabled={archiveProject.isPending}
              onClick={() => archiveProject.mutate()}
            >
              <Archive size={15} />
              Archive project
            </button>
          )}
        </div>
      </div>

      <div className="grid-2">
        <section className="panel">
          <h2>Project settings</h2>
          {isOwner ? (
            <form
              className="form-stack"
              onSubmit={editForm.handleSubmit((v) => updateProject.mutate(v))}
              noValidate
            >
              {editError && (
                <p className="error" role="alert">
                  {editError}
                </p>
              )}
              <div className="field-group">
                <label htmlFor="edit-proj-name">Name</label>
                <input
                  id="edit-proj-name"
                  type="text"
                  {...editForm.register('name')}
                />
                {editForm.formState.errors.name && (
                  <span className="field-error">
                    {editForm.formState.errors.name.message}
                  </span>
                )}
              </div>
              <div className="field-group">
                <label htmlFor="edit-proj-desc">Description</label>
                <textarea
                  id="edit-proj-desc"
                  rows={3}
                  {...editForm.register('description')}
                />
              </div>
              <div>
                <button
                  type="submit"
                  className="primary"
                  disabled={updateProject.isPending}
                >
                  {updateProject.isPending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          ) : (
            <p className="muted">
              {project.description || 'No description provided.'}
            </p>
          )}
        </section>

        <section className="panel">
          <h2>Team members ({project.members?.length ?? 0})</h2>
          {isOwner && (
            <form
              className="inline-form"
              onSubmit={memberForm.handleSubmit((v) => addMember.mutate(v))}
              noValidate
            >
              <input
                type="email"
                aria-label="Member email address"
                placeholder="colleague@example.com"
                {...memberForm.register('email')}
              />
              <button
                type="submit"
                className="primary compact"
                disabled={addMember.isPending}
              >
                <UserPlus size={15} />
                Add
              </button>
            </form>
          )}
          {memberForm.formState.errors.email && (
            <span className="field-error">
              {memberForm.formState.errors.email.message}
            </span>
          )}
          {memberError && (
            <p className="error" role="alert">
              {memberError}
            </p>
          )}

          <ul className="member-list">
            {(project.members || []).map((m) => (
              <li key={m.user._id}>
                <div>
                  <strong>{m.user.name}</strong>
                  <span className="muted small"> · {m.user.email}</span>
                </div>
                <div className="actions-row">
                  <span className="badge badge-neutral">{m.role}</span>
                  {isOwner && m.role !== 'owner' && (
                    <button
                      type="button"
                      className="icon"
                      aria-label={`Remove ${m.user.name}`}
                      onClick={() => removeMember.mutate(m.user._id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="panel">
        <h2>Project activity</h2>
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
                  {item.issue ? (
                    <>
                      {' · '}
                      <Link
                        to={`/issues/${item.issue._id}`}
                        className="mono small"
                      >
                        {item.issue.issueKey}
                      </Link>{' '}
                      <span className="small muted">{item.issue.title}</span>
                    </>
                  ) : ![
                      'project_created',
                      'project_updated',
                      'project_archived',
                      'member_added',
                      'member_removed',
                    ].includes(item.action) ? (
                    <span className="small muted"> · (deleted issue)</span>
                  ) : null}
                </div>
                <small className="muted">{formatDate(item.createdAt)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No activity recorded for this project yet.</p>
        )}
      </section>
    </div>
  );
}
