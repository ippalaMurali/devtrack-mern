import { z } from 'zod';
import { Activity, Comment, Issue, Project } from '../models/index.js';
import { projectScope } from '../middleware/project-access.js';
import { HttpError } from '../middleware/errors.js';
import { lockedProject, projectIds, transaction } from './tracking.js';

const MAX_CSV_BYTES = 512 * 1024;
const MAX_IMPORT_ROWS = 250;

const csvRowSchema = z.object({
  title: z.string().trim().min(5).max(150),
  type: z.enum(['bug', 'feature', 'task', 'improvement']).default('task'),
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).default('open'),
  description: z.string().max(5000).optional().default(''),
  dueDate: z.iso.date().optional().or(z.literal('')),
});

export function sanitizeCsvCell(value) {
  const str = value == null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function parseCsv(text) {
  if (typeof text !== 'string') {
    throw new HttpError(400, 'CSV content must be a string');
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_CSV_BYTES) {
    throw new HttpError(413, 'CSV upload exceeds 512 KB limit');
  }

  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== '')) rows.push(row);

  if (rows.length < 2) {
    throw new HttpError(
      400,
      'CSV must include a header row and at least one data row',
    );
  }
  if (rows.length - 1 > MAX_IMPORT_ROWS) {
    throw new HttpError(
      400,
      `CSV import is limited to ${MAX_IMPORT_ROWS} rows per upload`,
    );
  }

  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((values, idx) => {
    const record = {};
    for (let c = 0; c < headers.length; c += 1) {
      record[headers[c]] = (values[c] ?? '').trim();
    }
    return { rowNumber: idx + 2, raw: record };
  });
}

async function authorizeProject(userId, projectId) {
  const project = await Project.findOne({
    _id: projectId,
    ...projectScope(userId),
  });
  if (!project) throw new HttpError(404, 'Resource not found');
  if (project.status === 'archived') {
    throw new HttpError(400, 'Cannot import issues into an archived project');
  }
  return project;
}

function classifyParsedRows(parsedRows, existingTitleSet) {
  const seenInUpload = new Set();
  const validRows = [];
  const duplicateRows = [];
  const invalidRows = [];

  for (const { rowNumber, raw } of parsedRows) {
    const result = csvRowSchema.safeParse({
      title: raw.title,
      type: raw.type ? raw.type.toLowerCase() : undefined,
      priority: raw.priority ? raw.priority.toLowerCase() : undefined,
      status: raw.status ? raw.status.toLowerCase() : undefined,
      description: raw.description,
      dueDate: raw.dueDate || undefined,
    });

    if (!result.success) {
      invalidRows.push({
        rowNumber,
        title: raw.title || '',
        errors: result.error.issues.map(
          (i) => `${i.path.join('.') || 'row'}: ${i.message}`,
        ),
      });
      continue;
    }

    const normalizedTitle = result.data.title.toLowerCase();
    if (
      existingTitleSet.has(normalizedTitle) ||
      seenInUpload.has(normalizedTitle)
    ) {
      duplicateRows.push({
        rowNumber,
        title: result.data.title,
        reason: existingTitleSet.has(normalizedTitle)
          ? 'Already exists in project'
          : 'Duplicate row in CSV',
      });
      continue;
    }

    seenInUpload.add(normalizedTitle);
    validRows.push({ rowNumber, ...result.data });
  }

  return { validRows, duplicateRows, invalidRows };
}

export async function previewCsvImport(userId, projectId, csvText) {
  const project = await authorizeProject(userId, projectId);
  const parsedRows = parseCsv(csvText);

  const existingTitles = new Set(
    (await Issue.find({ project: project._id }, 'title').lean()).map((i) =>
      i.title.trim().toLowerCase(),
    ),
  );
  const { validRows, duplicateRows, invalidRows } = classifyParsedRows(
    parsedRows,
    existingTitles,
  );

  return {
    project: { id: project._id, key: project.key, name: project.name },
    totalRows: parsedRows.length,
    validRows,
    duplicateRows,
    invalidRows,
    summary: {
      validCount: validRows.length,
      duplicateCount: duplicateRows.length,
      invalidCount: invalidRows.length,
    },
  };
}

export async function commitCsvImport(userId, projectId, csvText) {
  const parsedRows = parseCsv(csvText);

  return transaction(async (session) => {
    const project = await lockedProject(userId, projectId, session);
    const existingDocs = await Issue.find({ project: project._id }, 'title')
      .session(session)
      .lean();
    const existingTitles = new Set(
      existingDocs.map((i) => i.title.trim().toLowerCase()),
    );

    const { validRows, duplicateRows, invalidRows } = classifyParsedRows(
      parsedRows,
      existingTitles,
    );
    if (validRows.length === 0) {
      throw new HttpError(400, 'No valid non-duplicate rows to import');
    }

    const startSeq = project.issueSequence;
    await Project.updateOne(
      { _id: project._id },
      { $inc: { issueSequence: validRows.length } },
      { session },
    );

    const now = new Date();
    const issueDocs = validRows.map((row, idx) => {
      const seq = startSeq + idx + 1;
      const issueKey = `${project.key}-${String(seq).padStart(3, '0')}`;
      return {
        issueKey,
        project: project._id,
        title: row.title,
        description: row.description || '',
        type: row.type,
        priority: row.priority,
        status: row.status,
        reporter: userId,
        dueDate: row.dueDate ? new Date(row.dueDate) : undefined,
        ...(row.status === 'resolved' || row.status === 'closed'
          ? { resolvedAt: now }
          : {}),
      };
    });

    const createdIssues = await Issue.create(issueDocs, {
      session,
      ordered: true,
    });
    const activityDocs = createdIssues.map((issue) => ({
      project: project._id,
      issue: issue._id,
      actor: userId,
      action: 'issue_created',
      changes: [{ field: 'issueKey', after: issue.issueKey }],
    }));
    await Activity.create(activityDocs, { session, ordered: true });

    return {
      importedCount: createdIssues.length,
      skippedDuplicates: duplicateRows.length,
      invalidCount: invalidRows.length,
      created: createdIssues.map((issue) => ({
        id: issue._id,
        issueKey: issue.issueKey,
        title: issue.title,
      })),
    };
  });
}

export async function exportDataset(userId, { format = 'json', project } = {}) {
  const accessibleIds = await projectIds(userId);
  let scopedIds = accessibleIds;
  if (project) {
    const allowed = accessibleIds.some((id) => String(id) === String(project));
    if (!allowed) throw new HttpError(404, 'Resource not found');
    scopedIds = accessibleIds.filter((id) => String(id) === String(project));
  }

  const issues = await Issue.find({ project: { $in: scopedIds } })
    .populate('project', 'key name')
    .populate('reporter assignee', 'name')
    .sort({ createdAt: -1 })
    .lean();

  if (format === 'csv') {
    const header = [
      'issueKey',
      'projectKey',
      'title',
      'type',
      'priority',
      'status',
      'reporter',
      'assignee',
      'dueDate',
      'createdAt',
    ].join(',');

    const lines = issues.map((issue) =>
      [
        issue.issueKey,
        issue.project?.key || '',
        issue.title,
        issue.type,
        issue.priority,
        issue.status,
        issue.reporter?.name || '',
        issue.assignee?.name || '',
        issue.dueDate ? new Date(issue.dueDate).toISOString().slice(0, 10) : '',
        issue.createdAt ? new Date(issue.createdAt).toISOString() : '',
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );

    return {
      contentType: 'text/csv; charset=utf-8',
      filename: 'devtrack-issues-export.csv',
      body: [header, ...lines].join('\n'),
    };
  }

  return {
    contentType: 'application/json; charset=utf-8',
    filename: 'devtrack-issues-export.json',
    body: JSON.stringify({ count: issues.length, issues }, null, 2),
  };
}

export async function getDatasetSummary(userId) {
  const accessibleIds = await projectIds(userId);
  if (accessibleIds.length === 0) {
    return { projects: 0, issues: 0, comments: 0, activities: 0 };
  }
  const issueIds = await Issue.distinct('_id', {
    project: { $in: accessibleIds },
  });
  const [issues, comments, activities] = await Promise.all([
    Issue.countDocuments({ project: { $in: accessibleIds } }),
    Comment.countDocuments({ issue: { $in: issueIds } }),
    Activity.countDocuments({ project: { $in: accessibleIds } }),
  ]);
  return {
    projects: accessibleIds.length,
    issues,
    comments,
    activities,
  };
}
