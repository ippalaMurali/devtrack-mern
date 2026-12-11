import { Router } from 'express';
import { Activity, Comment } from '../models/index.js';
import { requireProject } from '../middleware/project-access.js';
import { authenticate, requireCsrf } from '../services/session.js';
import { validate, HttpError } from '../middleware/errors.js';
import * as schema from '../validators/tracking.js';
import * as service from '../services/tracking.js';
import { dashboard } from '../services/dashboard.js';
import { getAnalytics } from '../services/analytics.js';
import {
  commitCsvImport,
  exportDataset,
  getDatasetSummary,
  previewCsvImport,
} from '../services/data-center.js';

const send = (res, data, message, status = 200) =>
  res.status(status).json({ success: true, message, data });
const paging = (req) => schema.parse(schema.pageQuery, req.query);
const activity = (filter, page) =>
  service.paginate(
    Activity.find(filter)
      .populate('actor', 'name')
      .populate('issue', 'issueKey title')
      .sort({ createdAt: -1, _id: -1 }),
    page,
  );
export function trackingRoutes(config) {
  const router = Router();
  router.use(authenticate(config));
  router.use((req, res, next) =>
    ['GET', 'HEAD', 'OPTIONS'].includes(req.method)
      ? next()
      : requireCsrf(req, res, next),
  );
  router.param('id', (req, res, next, value) => {
    schema.parse(schema.id, value);
    next();
  });
  router.param('userId', (req, res, next, value) => {
    schema.parse(schema.id, value);
    next();
  });
  router.get('/projects', async (req, res) =>
    send(
      res,
      await service.projectSummaries(req.user._id, paging(req)),
      'Projects',
    ),
  );
  router.post('/projects', validate(schema.projectInput), async (req, res) =>
    send(
      res,
      await service.createProject(req.user._id, req.input),
      'Project created',
      201,
    ),
  );
  router.get('/projects/:id', requireProject(), async (req, res) => {
    await req.project.populate([
      { path: 'owner', select: 'name email' },
      { path: 'members.user', select: 'name email' },
    ]);
    send(res, req.project, 'Project');
  });
  const projectAction =
    (action, status = 200) =>
    async (req, res) =>
      send(
        res,
        await service.updateProject(
          req.user._id,
          req.params.id,
          action,
          action === 'member_removed' ? req.params : req.input,
        ),
        'Project saved',
        status,
      );
  router.patch(
    '/projects/:id',
    validate(schema.projectEdit),
    projectAction('updated'),
  );
  router.patch('/projects/:id/archive', projectAction('archived'));
  router.post(
    '/projects/:id/members',
    validate(schema.memberInput),
    projectAction('member_added', 201),
  );
  router.delete(
    '/projects/:id/members/:userId',
    projectAction('member_removed'),
  );
  router.get('/projects/:id/activity', requireProject(), async (req, res) =>
    send(
      res,
      await activity({ project: req.project._id }, paging(req)),
      'Project activity',
    ),
  );

  router.get('/issues', async (req, res) =>
    send(
      res,
      await service.listIssues(
        req.user._id,
        schema.parse(schema.issueQuery, req.query),
      ),
      'Issues',
    ),
  );
  router.post('/issues', validate(schema.issueInput), async (req, res) =>
    send(
      res,
      await service.createIssue(req.user._id, req.input),
      'Issue created',
      201,
    ),
  );
  router.get('/issues/:id', async (req, res) => {
    const issue = await service.visibleIssue(req.user._id, req.params.id);
    await issue.populate([
      { path: 'reporter assignee', select: 'name' },
      { path: 'project', select: 'name key status' },
    ]);
    send(res, issue, 'Issue');
  });
  const issueAction =
    (action, status = 200) =>
    async (req, res) =>
      send(
        res,
        await service.mutateIssue(
          req.user._id,
          req.params.id,
          action,
          req.input,
        ),
        action.replaceAll('_', ' '),
        status,
      );
  router.patch(
    '/issues/:id',
    validate(schema.issueEdit),
    issueAction('issue_updated'),
  );
  router.patch(
    '/issues/:id/status',
    validate(schema.statusInput),
    issueAction('status_changed'),
  );
  router.patch(
    '/issues/:id/assign',
    validate(schema.assignInput),
    issueAction('assignee_changed'),
  );
  router.delete('/issues/:id', issueAction('issue_deleted'));
  router.get('/issues/:id/activity', async (req, res) => {
    const issue = await service.visibleIssue(req.user._id, req.params.id);
    send(
      res,
      await activity({ issue: issue._id }, paging(req)),
      'Issue activity',
    );
  });
  router.get('/issues/:id/comments', async (req, res) => {
    const issue = await service.visibleIssue(req.user._id, req.params.id);
    send(
      res,
      await service.paginate(
        Comment.find({ issue: issue._id })
          .populate('author', 'name')
          .sort({ createdAt: 1, _id: 1 }),
        paging(req),
      ),
      'Comments',
    );
  });
  router.post(
    '/issues/:id/comments',
    validate(schema.commentInput),
    issueAction('comment_added', 201),
  );
  router.delete('/comments/:id', async (req, res) => {
    const comment = await Comment.findById(req.params.id, 'issue');
    if (!comment) throw new HttpError(404, 'Resource not found');
    send(
      res,
      await service.mutateIssue(
        req.user._id,
        comment.issue,
        'comment_deleted',
        { commentId: comment._id },
      ),
      'Comment deleted',
    );
  });
  router.get('/dashboard/stats', async (req, res) =>
    send(res, await dashboard(req.user._id), 'Dashboard statistics'),
  );
  router.get('/dashboard/activity', async (req, res) =>
    send(
      res,
      await activity(
        { project: { $in: await service.projectIds(req.user._id) } },
        paging(req),
      ),
      'Recent activity',
    ),
  );
  router.get('/analytics', async (req, res) =>
    send(
      res,
      await getAnalytics(
        req.user._id,
        schema.parse(schema.analyticsQuery, req.query),
      ),
      'Analytics',
    ),
  );
  router.get('/data/summary', async (req, res) =>
    send(res, await getDatasetSummary(req.user._id), 'Dataset summary'),
  );
  router.post(
    '/data/import/preview',
    validate(schema.csvImportInput),
    async (req, res) =>
      send(
        res,
        await previewCsvImport(req.user._id, req.input.project, req.input.csv),
        'Import preview',
      ),
  );
  router.post(
    '/data/import',
    validate(schema.csvImportInput),
    async (req, res) =>
      send(
        res,
        await commitCsvImport(req.user._id, req.input.project, req.input.csv),
        'Import completed',
        201,
      ),
  );
  router.get('/data/export', async (req, res) => {
    const query = schema.parse(schema.exportQuery, req.query);
    const result = await exportDataset(req.user._id, query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.body);
  });
  return router;
}
