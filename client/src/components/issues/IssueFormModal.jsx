import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../services/api';
import {
  ISSUE_PRIORITIES,
  ISSUE_TYPES,
  issueSchema,
} from '../../constants/tracking';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../ui/Common';

export default function IssueFormModal({
  open,
  onClose,
  defaultProjectId = '',
}) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [serverError, setServerError] = useState('');

  const projectsQuery = useQuery({
    queryKey: ['projects', 'all'],
    queryFn: async ({ signal }) =>
      (await api.get('/projects?limit=100', { signal })).data.data.items,
    enabled: open,
  });

  const activeProjects = (projectsQuery.data || []).filter(
    (p) => p.status !== 'archived',
  );

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      project: defaultProjectId,
      title: '',
      type: 'bug',
      priority: 'medium',
      description: '',
      assignee: '',
      dueDate: '',
    },
  });

  const selectedProjectId = watch('project');

  const projectDetailQuery = useQuery({
    queryKey: ['project', selectedProjectId],
    queryFn: async ({ signal }) =>
      (await api.get(`/projects/${selectedProjectId}`, { signal })).data.data,
    enabled: open && Boolean(selectedProjectId),
  });

  useEffect(() => {
    if (open) {
      setServerError('');
      reset({
        project: defaultProjectId || activeProjects[0]?._id || '',
        title: '',
        type: 'bug',
        priority: 'medium',
        description: '',
        assignee: '',
        dueDate: '',
      });
    }
  }, [open, defaultProjectId, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const createIssue = useMutation({
    mutationFn: async (values) => {
      const payload = {
        project: values.project,
        title: values.title,
        type: values.type,
        priority: values.priority,
        ...(values.description?.trim()
          ? { description: values.description.trim() }
          : {}),
        ...(values.assignee ? { assignee: values.assignee } : {}),
        ...(values.dueDate ? { dueDate: values.dueDate } : {}),
      };
      return (await api.post('/issues', payload)).data.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      notify(`Created ${created.issueKey}`, 'success');
      onClose();
    },
    onError: (err) => {
      setServerError(errorMessage(err));
    },
  });

  const members = projectDetailQuery.data?.members || [];

  return (
    <Modal open={open} onClose={onClose} title="Create issue">
      <form
        className="form-stack"
        onSubmit={handleSubmit((values) => createIssue.mutate(values))}
        noValidate
      >
        {serverError && (
          <p className="error" role="alert">
            {serverError}
          </p>
        )}

        <div className="field-group">
          <label htmlFor="issue-project">Project</label>
          <select id="issue-project" {...register('project')}>
            <option value="">Select a project…</option>
            {activeProjects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.key} — {project.name}
              </option>
            ))}
          </select>
          {errors.project && (
            <span className="field-error">{errors.project.message}</span>
          )}
        </div>

        <div className="field-group">
          <label htmlFor="issue-title">Title</label>
          <input
            id="issue-title"
            type="text"
            placeholder="e.g. Fix session expiration redirect on mobile"
            {...register('title')}
          />
          {errors.title && (
            <span className="field-error">{errors.title.message}</span>
          )}
        </div>

        <div className="form-row">
          <div className="field-group">
            <label htmlFor="issue-type">Type</label>
            <select id="issue-type" {...register('type')}>
              {ISSUE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="issue-priority">Priority</label>
            <select id="issue-priority" {...register('priority')}>
              {ISSUE_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="field-group">
            <label htmlFor="issue-assignee">Assignee</label>
            <select
              id="issue-assignee"
              {...register('assignee')}
              disabled={!selectedProjectId}
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.user._id} value={m.user._id}>
                  {m.user.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="issue-due">Due date</label>
            <input id="issue-due" type="date" {...register('dueDate')} />
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="issue-description">Description</label>
          <textarea
            id="issue-description"
            rows={4}
            placeholder="Steps to reproduce, expected behavior, or context…"
            {...register('description')}
          />
          {errors.description && (
            <span className="field-error">{errors.description.message}</span>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={createIssue.isPending}
          >
            {createIssue.isPending ? 'Creating…' : 'Create issue'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
