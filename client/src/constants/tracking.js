import { z } from 'zod';

export const ISSUE_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

export const ISSUE_PRIORITIES = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export const ISSUE_TYPES = [
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature' },
  { value: 'task', label: 'Task' },
  { value: 'improvement', label: 'Improvement' },
];

export const STATUS_LABELS = Object.fromEntries(
  ISSUE_STATUSES.map((s) => [s.value, s.label]),
);

export const PRIORITY_LABELS = Object.fromEntries(
  ISSUE_PRIORITIES.map((p) => [p.value, p.label]),
);

export const TYPE_LABELS = Object.fromEntries(
  ISSUE_TYPES.map((t) => [t.value, t.label]),
);

export const projectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Project name must be at least 3 characters.')
    .max(80, 'Project name cannot exceed 80 characters.'),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z][A-Z0-9]{1,7}$/,
      'Key must be 2–8 uppercase letters or digits starting with a letter.',
    ),
  description: z
    .string()
    .max(5000, 'Description cannot exceed 5000 characters.')
    .optional(),
});

export const projectEditSchema = projectSchema.omit({ key: true });

export const issueSchema = z.object({
  project: z.string().min(1, 'Select a project.'),
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters.')
    .max(150, 'Title cannot exceed 150 characters.'),
  type: z.enum(['bug', 'feature', 'task', 'improvement']),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  description: z
    .string()
    .max(5000, 'Description cannot exceed 5000 characters.')
    .optional(),
  assignee: z.string().optional(),
  dueDate: z.string().optional(),
});

export const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(5000, 'Comment cannot exceed 5000 characters.'),
});

export const memberSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});
