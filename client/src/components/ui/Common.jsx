import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bug,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Layers,
  Sparkles,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
} from '../../constants/tracking';

const STATUS_ICONS = {
  open: Circle,
  in_progress: Clock,
  resolved: CheckCircle2,
  closed: XCircle,
};

const PRIORITY_ICONS = {
  critical: Flame,
  high: ArrowUp,
  medium: ArrowRight,
  low: ArrowDown,
};

const TYPE_ICONS = {
  bug: Bug,
  feature: Sparkles,
  task: Layers,
  improvement: Wrench,
};

export function StatusBadge({ status }) {
  const Icon = STATUS_ICONS[status] || Circle;
  return (
    <span className={`badge badge-status-${status}`}>
      <Icon size={12} aria-hidden="true" />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const Icon = PRIORITY_ICONS[priority] || ArrowRight;
  return (
    <span className={`badge badge-priority-${priority}`}>
      <Icon size={12} aria-hidden="true" />
      {PRIORITY_LABELS[priority] || priority}
    </span>
  );
}

export function TypeBadge({ type }) {
  const Icon = TYPE_ICONS[type] || Layers;
  return (
    <span className="badge badge-neutral">
      <Icon size={12} aria-hidden="true" />
      {TYPE_LABELS[type] || type}
    </span>
  );
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isOverdue(issue) {
  if (!issue?.dueDate) return false;
  if (issue.status === 'resolved' || issue.status === 'closed') return false;
  const due = new Date(issue.dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

export function Modal({ open, onClose, title, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="state-box" role="status">
      <div className="skeleton-grid" aria-hidden="true">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
      <p className="muted">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-box error-box" role="alert">
      <AlertTriangle size={22} aria-hidden="true" />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty">
      {Icon && <Icon size={24} aria-hidden="true" />}
      <h2>{title}</h2>
      {description && <p className="muted">{description}</p>}
      {action}
    </div>
  );
}
