import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Activity, Project, Issue, Comment } from '../src/models/index.js';
const origin = 'http://localhost:5173',
  base = '/api/v1';
const app = createApp({
  NODE_ENV: 'test',
  CLIENT_URL: origin,
  JWT_SECRET: randomBytes(40).toString('hex'),
  JWT_EXPIRES_IN: '1h',
});
let replica, owner, member, outsider;
async function account(name) {
  const agent = request.agent(app),
    email = name + '@example.org',
    password = 'only used for local tests';
  const result = await agent
    .post(base + '/auth/register')
    .set('Origin', origin)
    .send({ name, email, password, confirmPassword: password })
    .expect(201);
  const login = await agent
    .post(base + '/auth/login')
    .set('Origin', origin)
    .send({ email, password })
    .expect(200);
  return {
    id: result.body.data.id,
    email,
    call(method, path, body) {
      const req = agent[method](base + path)
        .set('Origin', origin)
        .set('X-CSRF-Token', login.body.data.csrfToken);
      return body ? req.send(body) : req;
    },
  };
}
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    binary: { version: '7.0.26' },
    replSet: {
      count: 1,
      args: process.platform === 'win32' ? [] : ['--nounixsocket'],
    },
  });
  await mongoose.connect(replica.getUri('tracking_test'));
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).init()));
  [owner, member, outsider] = await Promise.all(
    ['Owner', 'Member', 'Outsider'].map(account),
  );
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await replica?.stop();
});
async function project(key, includeMember = true) {
  const r = await owner
    .call('post', '/projects', { name: 'Release testing', key })
    .expect(201);
  const id = r.body.data._id;
  if (includeMember)
    await owner
      .call('post', '/projects/' + id + '/members', { email: member.email })
      .expect(201);
  return id;
}
const issueBody = (project, other = {}) => ({
  project,
  title: 'Checkout [failure]',
  type: 'bug',
  priority: 'high',
  ...other,
});
it('enforces owner-only membership, duplicate keys, project edits and archive rules', async () => {
  const id = await project('TEAM'),
    url = '/projects/' + id;
  await owner
    .call('post', '/projects', { name: 'Another project', key: 'TEAM' })
    .expect(409);
  await member.call('patch', url, { name: 'Test Rename' }).expect(403);
  await owner.call('patch', url, { name: 'Test Rename' }).expect(200);
  await owner
    .call('post', url + '/members', { email: member.email })
    .expect(409);
  await owner
    .call('post', url + '/members', { email: 'missing@example.org' })
    .expect(404);
  expect((await member.call('get', url)).body.data.name).toBe('Test Rename');
  await outsider.call('get', url).expect(404);
  await owner.call('patch', url + '/archive').expect(200);
  await owner.call('patch', url + '/archive').expect(200);
  await member.call('post', '/issues', issueBody(id)).expect(409);
  await owner.call('delete', url + '/members/' + member.id).expect(200);
  await member.call('get', url).expect(404);
});
it('persists issue transitions, comments and activity and scopes dashboards and reads', async () => {
  const id = await project('LIFE');
  const r = await member
    .call(
      'post',
      '/issues',
      issueBody(id, { assignee: member.id, dueDate: '2000-01-01' }),
    )
    .expect(201);
  const issue = r.body.data,
    url = '/issues/' + issue._id;
  expect(issue.issueKey).toBe('LIFE-001');
  await owner
    .call('patch', url + '/assign', { assignee: outsider.id })
    .expect(400);
  await owner
    .call('patch', url + '/assign', { assignee: owner.id })
    .expect(200);
  await member.call('patch', url, { priority: 'critical' }).expect(200);
  const active = await owner.call('get', '/dashboard/stats').expect(200);
  expect(active.body.data).toMatchObject({
    totalIssues: 1,
    critical: 1,
    overdue: 1,
  });
  for (const path of [
    url,
    url + '/comments',
    url + '/activity',
    '/projects/' + id + '/activity',
  ])
    await outsider.call('get', path).expect(404);
  await outsider
    .call('patch', url + '/status', { status: 'closed' })
    .expect(404);
  for (const path of ['/issues', '/dashboard/activity', '/projects'])
    expect((await outsider.call('get', path)).body.data.items).toEqual([]);
  expect(
    (await outsider.call('get', '/dashboard/stats')).body.data,
  ).toMatchObject({ totalIssues: 0, resolutionPercentage: 0 });
  const created = await member
    .call('post', url + '/comments', { content: 'Ready for retest' })
    .expect(201);
  expect(
    (await member.call('get', url + '/comments')).body.data.items[0].author
      .name,
  ).toBe('Member');
  await outsider
    .call('delete', '/comments/' + created.body.data._id)
    .expect(404);
  await owner.call('delete', '/comments/' + created.body.data._id).expect(200);
  const resolved = await member
    .call('patch', url + '/status', { status: 'resolved' })
    .expect(200);
  const closed = await member
    .call('patch', url + '/status', { status: 'closed' })
    .expect(200);
  expect(closed.body.data.resolvedAt).toEqual(resolved.body.data.resolvedAt);
  expect((await owner.call('get', '/dashboard/stats')).body.data).toMatchObject(
    { resolutionPercentage: 100, overdue: 0 },
  );
  expect(
    (await member.call('patch', url + '/status', { status: 'open' })).body.data
      .resolvedAt,
  ).toBeNull();
  expect(
    (await member.call('get', url + '/activity')).body.data.items.map(
      (a) => a.action,
    ),
  ).toContain('comment_added');
  await member
    .call('post', url + '/comments', { content: 'Retested' })
    .expect(201);
  await member.call('delete', url).expect(200);
  expect(await Comment.countDocuments({ issue: issue._id })).toBe(0);
  expect(await Activity.countDocuments({ issue: issue._id })).toBe(0);
  const history = await owner.call('get', '/projects/' + id + '/activity');
  expect(history.body.data.items[0].action).toBe('issue_deleted');
});
it('allocates distinct keys concurrently and composes bounded literal search and filtering', async () => {
  const id = await project('RACE'),
    body = issueBody(id, { assignee: member.id });
  const rows = await Promise.all(
    Array.from({ length: 5 }, () =>
      owner.call('post', '/issues', body).expect(201),
    ),
  );
  expect(new Set(rows.map((r) => r.body.data.issueKey)).size).toBe(5);
  const q =
    '/issues?project=' +
    id +
    '&assignee=me&search=%5B&priority=high&status=open&sort=title&limit=2&page=3';
  const data = (await member.call('get', q).expect(200)).body.data;
  expect(data.pagination).toMatchObject({ total: 5, totalPages: 3 });
  expect(data.items).toHaveLength(1);
  for (const qs of ['limit=101', 'sort=password', 'extra=1'])
    await owner.call('get', '/issues?' + qs).expect(400);
  for (const invalid of [
    { priority: 'urgent' },
    { title: 'x' },
    { dueDate: '2026-02-31' },
  ])
    await owner.call('post', '/issues', issueBody(id, invalid)).expect(400);
  const url = '/issues/' + rows[0].body.data._id;
  await member.call('delete', url).expect(403);
  const c = await owner
    .call('post', url + '/comments', { content: 'Owner note' })
    .expect(201);
  await member.call('delete', '/comments/' + c.body.data._id).expect(403);
  await owner
    .call('delete', '/projects/' + id + '/members/' + member.id)
    .expect(200);
  expect(await Issue.countDocuments({ project: id, assignee: member.id })).toBe(
    0,
  );
  await member.call('get', url).expect(404);
  await owner.call('delete', url).expect(200);
});
it('rolls back the issue and sequence if required history cannot be written', async () => {
  const id = await project('UNDO', false);
  const failure = vi
    .spyOn(Activity, 'create')
    .mockRejectedValueOnce(new Error('simulated write failure'));
  try {
    await owner.call('post', '/issues', issueBody(id)).expect(503);
  } finally {
    failure.mockRestore();
  }
  expect(await Issue.countDocuments({ project: id })).toBe(0);
  expect((await Project.findById(id)).issueSequence).toBe(0);
});

it('returns the final page and keeps archived projects in historical metrics', async () => {
  const id = await project('PAGE', false);
  const baseline = (await owner.call('get', '/dashboard/stats')).body.data;
  const rows = Array.from({ length: 101 }, (_, i) => ({
    ...issueBody(id),
    issueKey: 'PAGE-' + String(i + 1).padStart(3, '0'),
    reporter: owner.id,
    status: i === 0 ? 'closed' : i === 1 ? 'resolved' : 'open',
  }));
  await Issue.insertMany(rows);
  const result = await owner
    .call('get', '/issues?project=' + id + '&limit=100&page=2')
    .expect(200);
  expect(result.body.data.pagination).toEqual({
    total: 101,
    totalPages: 2,
    page: 2,
    limit: 100,
  });
  expect(result.body.data.items).toHaveLength(1);
  await owner.call('patch', '/projects/' + id + '/archive').expect(200);
  const data = (await owner.call('get', '/dashboard/stats').expect(200)).body
    .data;
  expect(data.totalIssues).toBe(baseline.totalIssues + 101);
  expect(data.byStatus.closed).toBe(baseline.byStatus.closed + 1);
  expect(data.byStatus.resolved).toBe(baseline.byStatus.resolved + 1);
  expect(data.resolutionPercentage).toBe(
    ((data.byStatus.closed + data.byStatus.resolved) * 100) / data.totalIssues,
  );
  const summary = (await owner.call('get', '/projects')).body.data.items.find(
    (p) => p._id === id,
  );
  expect(summary.issueCounts).toMatchObject({
    total: 101,
    open: 99,
    closed: 1,
    resolved: 1,
  });
});
it('keeps assignment and membership consistent when removal races an assignment', async () => {
  const id = await project('LOCK');
  const issue = (await owner.call('post', '/issues', issueBody(id)).expect(201))
    .body.data;
  const [assignment] = await Promise.all([
    owner.call('patch', '/issues/' + issue._id + '/assign', {
      assignee: member.id,
    }),
    owner
      .call('delete', '/projects/' + id + '/members/' + member.id)
      .expect(200),
  ]);
  expect([200, 400]).toContain(assignment.status);
  expect((await Issue.findById(issue._id)).assignee).toBeNull();
  await member.call('get', '/issues/' + issue._id).expect(404);
});
