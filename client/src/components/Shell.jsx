import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  ListChecks,
  KanbanSquare,
  UserCheck,
  BarChart3,
  Database,
  Settings,
  Menu,
  X,
  LogOut,
  ChevronRight,
  Plus,
  Search,
} from 'lucide-react';
import Brand from './Brand';
import IssueFormModal from './issues/IssueFormModal';
import { useSession } from '../auth/context';
import { errorMessage } from '../services/api';

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/issues', label: 'All Issues', icon: ListChecks },
  { to: '/kanban', label: 'Kanban Board', icon: KanbanSquare },
  { to: '/my-issues', label: 'My Issues', icon: UserCheck },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/data-center', label: 'Data Center', icon: Database },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function routeTitle(pathname) {
  if (pathname.startsWith('/projects/')) return 'Project details';
  if (pathname.startsWith('/issues/')) return 'Issue details';
  if (pathname === '/account') return 'Settings';
  const match = NAV_ITEMS.find((item) => item.to === pathname);
  return match ? match.label : 'Overview';
}

export default function Shell() {
  const { user, logout } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const drawer = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    drawer.current?.close();
  }, [location.pathname]);

  async function leave() {
    setBusy(true);
    try {
      await logout();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  function submitSearch(e) {
    e.preventDefault();
    const q = searchText.trim();
    navigate(q ? `/issues?search=${encodeURIComponent(q)}` : '/issues');
  }

  function navigation(inDrawer = false) {
    return (
      <>
        <nav aria-label="Workspace">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={inDrawer ? () => drawer.current.close() : undefined}
              >
                <Icon size={17} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <div className="identity">
          <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <div className="identity-meta">
            <span>{user.name}</span>
            <small className="muted">{user.email}</small>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Brand />
        {navigation()}
      </aside>
      <dialog ref={drawer} className="drawer" aria-label="Navigation">
        <div className="bar">
          <Brand />
          <button
            className="icon"
            aria-label="Close navigation"
            onClick={() => drawer.current.close()}
          >
            <X />
          </button>
        </div>
        {navigation(true)}
      </dialog>
      <div className="workspace">
        <header className="topbar">
          <button
            className="icon menu"
            aria-label="Open navigation"
            onClick={() => drawer.current.showModal()}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{routeTitle(location.pathname)}</strong>
          </div>
          <form className="topbar-search" onSubmit={submitSearch} role="search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search issues"
              placeholder="Search issues…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </form>
          <button
            type="button"
            className="primary compact"
            onClick={() => setCreateOpen(true)}
          >
            <Plus size={15} />
            Create issue
          </button>
          <button className="logout" disabled={busy} onClick={leave}>
            <LogOut size={15} />
            Sign out
          </button>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <main id="content" tabIndex={-1} className="content">
          <Outlet context={{ openCreateIssue: () => setCreateOpen(true) }} />
        </main>
      </div>
      <IssueFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
