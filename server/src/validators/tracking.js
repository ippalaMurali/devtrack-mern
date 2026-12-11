import { z } from 'zod';
import { HttpError } from '../middleware/errors.js';
export const id = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid resource ID');
const name = z.string().trim().min(3).max(80),
  description = z.string().max(5000);
export const projectInput = z.strictObject({
  name,
  description: description.optional(),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,7}$/),
});
const nonempty = (value) => Object.keys(value).length > 0;
export const projectEdit = projectInput
  .omit({ key: true })
  .partial()
  .refine(nonempty, 'Supply a change');
export const memberInput = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});
export const statuses = ['open', 'in_progress', 'resolved', 'closed'],
  priorities = ['critical', 'high', 'medium', 'low'];
const status = z.enum(statuses),
  priority = z.enum(priorities),
  assignee = id.nullable();
const fields = {
  title: z.string().trim().min(5).max(150),
  type: z.enum(['bug', 'feature', 'task', 'improvement']),
  priority,
  description: description.optional(),
  labels: z.array(z.string().trim().min(1).max(48)).max(20).optional(),
  dueDate: z.iso.date().nullable().optional(),
};
export const issueInput = z.strictObject({
  ...fields,
  project: id,
  assignee: assignee.optional(),
});
export const issueEdit = z
  .strictObject(fields)
  .partial()
  .refine(nonempty, 'Supply a change');
export const statusInput = z.strictObject({ status }),
  assignInput = z.strictObject({ assignee });
export const commentInput = z.strictObject({
  content: z.string().trim().min(1).max(5000),
});
export const pageQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const issueQuery = pageQuery.extend({
  search: z.string().trim().max(100).optional(),
  project: id.optional(),
  assignee: z.union([id, z.literal('me')]).optional(),
  status: status.optional(),
  priority: priority.optional(),
  sort: z
    .enum([
      'createdAt',
      '-createdAt',
      'updatedAt',
      '-updatedAt',
      'dueDate',
      '-dueDate',
      'title',
      '-title',
    ])
    .default('-createdAt'),
});
export const analyticsQuery = z
  .strictObject({
    dateFrom: z.iso.date().optional(),
    dateTo: z.iso.date().optional(),
    project: id.optional(),
    priority: priority.optional(),
    status: status.optional(),
    assignee: z.union([id, z.literal('me')]).optional(),
  })
  .refine(
    (data) => !data.dateFrom || !data.dateTo || data.dateFrom <= data.dateTo,
    {
      path: ['dateFrom'],
      message: 'dateFrom must not be later than dateTo',
    },
  );

export const csvImportInput = z.strictObject({
  project: id,
  csv: z.string().min(1),
});

export const exportQuery = z.strictObject({
  format: z.enum(['json', 'csv']).default('json'),
  project: id.optional(),
});

export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new HttpError(
      400,
      'Invalid request',
      result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    );
  return result.data;
}
