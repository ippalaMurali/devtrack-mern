import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LogOut } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useSession } from '../auth/context';
import { useToast } from '../context/ToastContext';

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(80, 'Display name cannot exceed 80 characters.'),
});

export default function Settings() {
  const { user, logout, retry } = useSession();
  const { notify } = useToast();
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name },
  });

  async function onSubmit(values) {
    setSaving(true);
    setServerError('');
    try {
      await api.patch('/auth/me', { name: values.name });
      notify('Profile updated', 'success');
      retry();
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">Manage your DevTrack workspace profile.</p>
        </div>
      </div>

      <div className="grid-2">
        <section className="panel">
          <h2>Profile</h2>
          <form
            className="form-stack"
            onSubmit={handleSubmit(onSubmit)}
            noValidate
          >
            {serverError && (
              <p className="error" role="alert">
                {serverError}
              </p>
            )}

            <div className="field-group">
              <label htmlFor="settings-name">Display name</label>
              <input id="settings-name" type="text" {...register('name')} />
              {errors.name && (
                <span className="field-error">{errors.name.message}</span>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="settings-email">Email address</label>
              <input
                id="settings-email"
                type="email"
                value={user.email}
                disabled
                readOnly
              />
            </div>

            <div>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <h2>Session</h2>
          <p className="muted">
            Signed in as <strong>{user.email}</strong>. Your session uses an
            HttpOnly cookie with CSRF protection.
          </p>
          <div style={{ marginTop: '1rem' }}>
            <button type="button" className="danger" onClick={logout}>
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
