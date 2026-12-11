import { Component } from 'react';
import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { useSession } from './auth/context';
import { ToastProvider } from './context/ToastContext';
import Auth from './pages/Auth';
import Overview from './pages/Overview';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Issues from './pages/Issues';
import MyIssues from './pages/MyIssues';
import Kanban from './pages/Kanban';
import IssueDetail from './pages/IssueDetail';
import Analytics from './pages/Analytics';
import DataCenter from './pages/DataCenter';
import Settings from './pages/Settings';
import Shell from './components/Shell';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <main className="standalone" role="alert">
          <h1>Something went wrong</h1>
          <p className="muted">
            An unexpected error occurred in the interface.
          </p>
          <button
            type="button"
            className="secondary"
            onClick={() => window.location.assign('/')}
          >
            Reload workspace
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

function Protected() {
  const session = useSession();
  const location = useLocation();
  return session.status === 'authenticated' ? (
    <Outlet />
  ) : (
    <Navigate
      to="/login"
      replace
      state={{ from: location.pathname + location.search + location.hash }}
    />
  );
}

export default function App() {
  const session = useSession();
  if (session.status === 'loading')
    return (
      <main className="standalone" role="status">
        Restoring your session…
      </main>
    );
  if (session.status === 'unavailable')
    return (
      <main className="standalone">
        <h1>Connection unavailable</h1>
        <p>DevTrack could not load your session.</p>
        <button className="secondary" onClick={session.retry}>
          Try again
        </button>
      </main>
    );
  return (
    <ErrorBoundary>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<Auth key="login" />} />
          <Route
            path="/register"
            element={<Auth key="register" registering />}
          />
          <Route element={<Protected />}>
            <Route element={<Shell />}>
              <Route index element={<Navigate to="/overview" replace />} />
              <Route path="/overview" element={<Overview />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="/issues" element={<Issues />} />
              <Route path="/issues/:id" element={<IssueDetail />} />
              <Route path="/kanban" element={<Kanban />} />
              <Route path="/my-issues" element={<MyIssues />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/data-center" element={<DataCenter />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/account" element={<Settings />} />
            </Route>
          </Route>
          <Route
            path="*"
            element={
              <main className="standalone">
                <h1>Page not found</h1>
                <p className="muted">
                  The requested page does not exist or has been moved.
                </p>
                <Link to="/">Return to workspace</Link>
              </main>
            }
          />
        </Routes>
      </ToastProvider>
    </ErrorBoundary>
  );
}
