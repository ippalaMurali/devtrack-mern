// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Session } from '../auth/context';
import App from '../App';
afterEach(cleanup);
function mount(path, session = { status: 'anonymous' }) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Session.Provider value={session}>
        <App />
      </Session.Provider>
    </MemoryRouter>,
  );
}
it('requires sign-in at a private deep link', async () => {
  mount('/account');
  expect(
    await screen.findByRole('heading', { name: 'Welcome back' }),
  ).toBeTruthy();
});
it('keeps private content hidden during session restoration and offers retry on connection failure', async () => {
  const retry = vi.fn();
  const view = mount('/account', { status: 'loading' });
  expect(screen.getByRole('status').textContent).toContain('Restoring');
  view.unmount();
  mount('/account', { status: 'unavailable', retry });
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledOnce();
});
it('validates sign-in locally before sending credentials', async () => {
  const login = vi.fn();
  mount('/login', { status: 'anonymous', login });
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
  expect(screen.getByText('Enter your password.')).toBeTruthy();
  expect(login).not.toHaveBeenCalled();
});
it('rejects mismatched confirmation and exposes password visibility by keyboard', async () => {
  mount('/register');
  const user = userEvent.setup();
  const password = screen.getByLabelText('Password', { exact: true });
  await user.type(password, 'eight-characters');
  await user.type(screen.getByLabelText('Confirm password'), 'different');
  const toggle = screen.getByRole('button', { name: 'Show password' });
  toggle.focus();
  await user.keyboard('{Enter}');
  expect(password.type).toBe('text');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText('Passwords must match.')).toBeTruthy();
});
it('shows a rejected login while retaining the email', async () => {
  const login = vi.fn().mockRejectedValue({
    response: { data: { message: 'Invalid email or password' } },
  });
  mount('/login', { status: 'anonymous', login });
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email address'), 'test@example.org');
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'incorrect',
  );
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() =>
    expect(screen.getByRole('alert').textContent).toBe(
      'Invalid email or password',
    ),
  );
  expect(screen.getByLabelText('Email address').value).toBe('test@example.org');
});
