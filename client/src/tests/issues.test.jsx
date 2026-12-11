// @vitest-environment jsdom
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../services/api';
import { Session } from '../auth/context';
import { ToastProvider } from '../context/ToastContext';
import Issues from '../pages/Issues';
import IssueFormModal from '../components/issues/IssueFormModal';

beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute('open');
    };
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderWithProviders(ui, initialEntries = ['/issues']) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>
        <Session.Provider
          value={{
            status: 'authenticated',
            user: { id: 'u1', name: 'Tester', email: 't@example.org' },
          }}
        >
          <ToastProvider>{ui}</ToastProvider>
        </Session.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Issues page and creation form', () => {
  beforeEach(() => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: { data: {} } });
  });

  it('validates issue creation form before submitting', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          items: [
            { _id: 'p1', key: 'DEV', name: 'DevTrack', status: 'active' },
          ],
        },
      },
    });
    renderWithProviders(<IssueFormModal open={true} onClose={() => {}} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Create issue' }));
    expect(await screen.findByText('Select a project.')).toBeTruthy();
    expect(
      screen.getByText('Title must be at least 5 characters.'),
    ).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('renders loading state while fetching issues', () => {
    vi.spyOn(api, 'get').mockImplementation(() => new Promise(() => {}));
    renderWithProviders(<Issues />);
    expect(screen.getByRole('status').textContent).toContain('Loading issues');
  });

  it('renders error state when fetching issues fails', async () => {
    vi.spyOn(api, 'get').mockRejectedValue({
      response: { data: { message: 'Failed to load issues' } },
    });
    renderWithProviders(<Issues />);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'Failed to load issues',
      ),
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('renders empty state when no issues exist', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          items: [],
          pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
        },
      },
    });
    renderWithProviders(<Issues />);
    expect(await screen.findByText('No issues yet')).toBeTruthy();
  });

  it('updates API query when status filter changes', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          items: [],
          pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
        },
      },
    });
    renderWithProviders(<Issues />);
    await screen.findByText('No issues yet');
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'open');
    await waitFor(() => {
      expect(
        getSpy.mock.calls.some(([url]) => url.includes('status=open')),
      ).toBe(true);
    });
  });
});
