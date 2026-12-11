import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Eye,
  EyeOff,
  GitPullRequest,
  Check,
  Circle,
  Timer,
} from 'lucide-react';
import Brand from '../components/Brand';
import { useSession } from '../auth/context';
import { api, errorMessage } from '../services/api';

const credentials = z.object({
  email: z.string().trim().pipe(z.email('Enter a valid email address.')),
  password: z.string().min(1, 'Enter your password.'),
});
const registration = credentials
  .extend({
    name: z.string().trim().min(2, 'Enter at least two characters.').max(80),
    password: z
      .string()
      .min(8, 'Use at least eight characters.')
      .refine(
        (value) => new TextEncoder().encode(value).length <= 72,
        'Use at most 72 UTF-8 bytes.',
      ),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match.',
  });
function AuthArt() {
  return (
    <aside className="auth-art">
      <Brand />
      <div className="art-center">
        <div className="track-map" aria-hidden="true">
          <div className="track-line" />
          <span className="node first">
            <Circle />
          </span>
          <span className="node middle">
            <GitPullRequest />
          </span>
          <span className="node last">
            <Check />
          </span>
        </div>
        <h2>
          Track smarter.
          <br />
          Resolve faster.
          <br />
          <em>Ship confidently.</em>
        </h2>
      </div>
      <div className="legend">
        <span>
          <Circle size={13} />
          Open
        </span>
        <span>
          <Timer size={13} />
          In progress
        </span>
        <span>
          <Check size={13} />
          Resolved
        </span>
      </div>
    </aside>
  );
}
export default function Auth({ registering = false }) {
  const session = useSession(),
    location = useLocation(),
    navigate = useNavigate();
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registering ? registration : credentials),
    defaultValues: { email: location.state?.email || '' },
  });
  const from = location.state?.from || '/overview';
  if (session.status === 'authenticated') return <Navigate replace to={from} />;
  async function submit(values) {
    try {
      if (registering) {
        await api.post('/auth/register', values);
        navigate('/login', {
          replace: true,
          state: { email: values.email, registered: true, from },
        });
      } else await session.login(values);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  }
  function field(name, label, type, autoComplete, toggle = false) {
    return (
      <div className="field">
        <label htmlFor={name}>{label}</label>
        <div className="input-wrap">
          <input
            id={name}
            type={type}
            autoComplete={autoComplete}
            aria-invalid={!!errors[name]}
            aria-describedby={errors[name] ? name + '-error' : undefined}
            {...register(name)}
          />
          {toggle && (
            <button
              type="button"
              className="eye"
              aria-label={show ? 'Hide password' : 'Show password'}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          )}
        </div>
        {errors[name] && (
          <small id={name + '-error'} role="alert">
            {errors[name].message}
          </small>
        )}
      </div>
    );
  }
  return (
    <main className="auth-layout">
      <AuthArt />
      <section className="auth-panel">
        <div className="mobile-brand">
          <Brand />
        </div>
        <div className="form-card">
          <h1>{registering ? 'Create an account' : 'Welcome back'}</h1>
          <p className="muted">
            {registering
              ? 'Set up your DevTrack workspace account.'
              : 'Sign in to your DevTrack workspace.'}
          </p>
          {location.state?.registered && !registering && (
            <p className="notice" role="status">
              Account created. Sign in to continue.
            </p>
          )}
          <form noValidate onSubmit={handleSubmit(submit)}>
            {registering && field('name', 'Full name', 'text', 'name')}
            {field('email', 'Email address', 'email', 'email')}
            {field(
              'password',
              'Password',
              show ? 'text' : 'password',
              registering ? 'new-password' : 'current-password',
              true,
            )}
            {registering && (
              <>
                <p className="hint">Use at least 8 characters.</p>
                {field(
                  'confirmPassword',
                  'Confirm password',
                  show ? 'text' : 'password',
                  'new-password',
                )}
              </>
            )}
            {errors.root && (
              <p className="error" role="alert">
                {errors.root.message}
              </p>
            )}
            <button className="primary" disabled={isSubmitting}>
              {isSubmitting
                ? 'Please wait…'
                : registering
                  ? 'Create account'
                  : 'Sign in'}
              <ArrowRight size={17} />
            </button>
          </form>
          <p className="switch">
            {registering ? 'Already have an account?' : 'New to DevTrack?'}{' '}
            <Link to={registering ? '/login' : '/register'} state={{ from }}>
              {registering ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
