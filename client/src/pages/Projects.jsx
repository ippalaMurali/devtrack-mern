import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Plus, Users } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { projectSchema } from '../constants/tracking';
import { useToast } from '../context/ToastContext';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  formatDate,
} from '../components/ui/Common';

export default function Projects() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [serverError, setServerError] = useState('');

  const projects = useQuery({
    queryKey: ['projects', { page, limit: 12 }],
    queryFn: async ({ signal }) =>
      (await api.get(`/projects?page=${page}&limit=12`, { signal })).data.data,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: '', key: '', description: '' },
  });

  const createProject = useMutation({
    mutationFn: async (values) =>
      (
        await api.post('/projects', {
          name: values.name,
          key: values.key.toUpperCase(),
          ...(values.description?.trim()
            ? { description: values.description.trim() }
            : {}),
        })
      ).data.data,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      notify(`Project ${created.key} created`, 'success');
      reset();
      setModalOpen(false);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  function openCreate() {
    setServerError('');
    reset({ name: '', key: '', description: '' });
    setModalOpen(true);
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="muted">
            Manage engineering projects, issue keys, and team memberships.
          </p>
        </div>
        <button type="button" className="primary" onClick={openCreate}>
          <Plus size={16} />
          New project
        </button>
      </div>

      {projects.isPending ? (
        <LoadingState label="Loading projects…" />
      ) : projects.isError ? (
        <ErrorState
          message={errorMessage(projects.error)}
          onRetry={() => projects.refetch()}
        />
      ) : projects.data.items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create your first project to start reporting and tracking issues."
          action={
            <button type="button" className="primary" onClick={openCreate}>
              <Plus size={16} />
              Create project
            </button>
          }
        />
      ) : (
        <>
          <div className="project-grid">
            {projects.data.items.map((project) => {
              const total = project.issueCounts?.total ?? 0;
              const activeCount =
                project.issueCounts?.active ??
                (project.issueCounts?.open ?? 0) +
                  (project.issueCounts?.inProgress ?? 0);
              const resolvedCount =
                (project.issueCounts?.resolved ?? 0) +
                (project.issueCounts?.closed ?? 0);
              const progress = total
                ? Math.round((resolvedCount / total) * 100)
                : 0;

              return (
                <article key={project._id} className="project-card">
                  <div className="project-card-head">
                    <span className="mono key-pill">{project.key}</span>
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

                  <Link
                    to={`/projects/${project._id}`}
                    className="project-title-link"
                  >
                    <h2>{project.name}</h2>
                  </Link>
                  <p className="muted clamp-2">
                    {project.description || 'No description provided.'}
                  </p>

                  <div className="progress-row">
                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${project.name} completion`}
                    >
                      <div
                        className="progress-fill"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="small muted">{progress}%</span>
                  </div>

                  <dl className="project-metrics">
                    <div>
                      <dt>Issues</dt>
                      <dd>{total}</dd>
                    </div>
                    <div>
                      <dt>Active</dt>
                      <dd>{activeCount}</dd>
                    </div>
                    <div>
                      <dt>Done</dt>
                      <dd>{resolvedCount}</dd>
                    </div>
                  </dl>

                  <div className="project-foot">
                    <span className="small muted">
                      Owner: {project.owner?.name || 'Unknown'}
                    </span>
                    <span className="small muted meta-inline">
                      <Users size={13} aria-hidden="true" />
                      {project.members?.length ?? 1}
                    </span>
                    <span className="small muted">
                      {formatDate(project.createdAt)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
          {projects.data.pagination.totalPages > 1 && (
            <nav className="pagination-bar" aria-label="Projects pagination">
              <button
                type="button"
                className="secondary compact"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span className="small muted">
                Page {projects.data.pagination.page} of{' '}
                {projects.data.pagination.totalPages} (
                {projects.data.pagination.total} projects)
              </span>
              <button
                type="button"
                className="secondary compact"
                disabled={page >= projects.data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create project"
      >
        <form
          className="form-stack"
          onSubmit={handleSubmit((values) => createProject.mutate(values))}
          noValidate
        >
          {serverError && (
            <p className="error" role="alert">
              {serverError}
            </p>
          )}

          <div className="field-group">
            <label htmlFor="proj-name">Project name</label>
            <input
              id="proj-name"
              type="text"
              placeholder="e.g. Authentication Service"
              {...register('name')}
            />
            {errors.name && (
              <span className="field-error">{errors.name.message}</span>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="proj-key">Project key</label>
            <input
              id="proj-key"
              type="text"
              placeholder="e.g. AUTH"
              maxLength={8}
              {...register('key')}
            />
            <span className="hint small">
              2–8 uppercase letters/numbers, starting with a letter.
            </span>
            {errors.key && (
              <span className="field-error">{errors.key.message}</span>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="proj-desc">Description</label>
            <textarea
              id="proj-desc"
              rows={3}
              placeholder="Optional summary of the project scope…"
              {...register('description')}
            />
            {errors.description && (
              <span className="field-error">{errors.description.message}</span>
            )}
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary"
              disabled={createProject.isPending}
            >
              {createProject.isPending ? 'Creating…' : 'Create project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
