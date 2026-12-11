// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../context/ToastContext';
import Kanban from '../pages/Kanban';
import { api } from '../services/api';

function renderKanban() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <Kanban />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { client, invalidateSpy };
}

describe('Kanban board component', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders loading and empty states', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/projects')) {
        return Promise.resolve({ data: { data: { items: [] } } });
      }
      return Promise.resolve({ data: { data: { items: [] } } });
    });

    renderKanban();
    expect(screen.getByText('Loading board…')).toBeInTheDocument();
    expect(
      await screen.findByText('No issues on this board'),
    ).toBeInTheDocument();
  });

  it('places issues in columns, updates optimistically, and rolls back on mutation error', async () => {
    const sampleIssues = [
      {
        _id: '507f1f77bcf86cd799439011',
        issueKey: 'AUTH-001',
        title: 'Fix cookie expiration',
        status: 'open',
        priority: 'high',
        type: 'bug',
        assignee: { name: 'Alex Morgan' },
      },
      {
        _id: '507f1f77bcf86cd799439012',
        issueKey: 'AUTH-002',
        title: 'Harden CSRF validation',
        status: 'resolved',
        priority: 'critical',
        type: 'task',
        assignee: null,
      },
    ];

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/projects')) {
        return Promise.resolve({
          data: {
            data: {
              items: [{ _id: 'proj1', key: 'AUTH', name: 'Auth Service' }],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { items: sampleIssues } } });
    });

    const patchSpy = vi
      .spyOn(api, 'patch')
      .mockRejectedValueOnce({
        response: { data: { message: 'Project is archived' } },
      })
      .mockResolvedValueOnce({
        data: { data: { ...sampleIssues[0], status: 'in_progress' } },
      });

    const user = userEvent.setup();
    const { invalidateSpy } = renderKanban();

    expect(await screen.findByText('AUTH-001')).toBeInTheDocument();
    const openColumn = screen.getByLabelText('Open column');
    const resolvedColumn = screen.getByLabelText('Resolved column');
    expect(openColumn).toHaveTextContent('AUTH-001');
    expect(resolvedColumn).toHaveTextContent('AUTH-002');

    // Select status change -> fails and rolls back to 'open' + shows error toast
    const select = screen.getByLabelText('Status for AUTH-001');
    await user.selectOptions(select, 'in_progress');

    expect(patchSpy).toHaveBeenCalledWith(
      '/issues/507f1f77bcf86cd799439011/status',
      { status: 'in_progress' },
    );
    expect(await screen.findByText('Project is archived')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Open column')).toHaveTextContent(
        'AUTH-001',
      );
    });

    // Second attempt succeeds and invalidates issues & dashboard queries
    await user.selectOptions(select, 'in_progress');
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['issues'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    });
  });
});
