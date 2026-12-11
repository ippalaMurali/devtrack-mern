import { randomBytes } from 'node:crypto';
import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  it,
  expect,
  vi,
} from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import {
  Activity,
  Comment,
  Issue,
  Project,
  SeedManifest,
  Session,
  User,
} from '../src/models/index.js';
import { seedDatabase } from '../scripts/seed-generator.js';

const origin = 'http://localhost:5173';
const baseConfig = readConfig({
  NODE_ENV: 'test',
  CLIENT_URL: origin,
  JWT_SECRET: randomBytes(48).toString('hex'),
  MONGODB_URI: 'mongodb://localhost/unused',
});

let replica;
let app;

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    binary: { version: '7.0.26' },
    replSet: {
      count: 1,
      args: process.platform === 'win32' ? [] : ['--nounixsocket'],
    },
  });
  await mongoose.connect(replica.getUri('devtrack_remediation_test'));
  await Promise.all(
    [User, Project, Issue, Comment, Activity, Session, SeedManifest].map((m) =>
      m.init(),
    ),
  );
  app = createApp(baseConfig);
}, 180000);

afterAll(async () => {
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

beforeEach(async () => {
  await Promise.all(
    [User, Project, Issue, Comment, Activity, Session, SeedManifest].map((m) =>
      m.deleteMany({}),
    ),
  );
});

async function registerAndSignIn(name, email, password = 'Password123!') {
  await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .send({ name, email, password, confirmPassword: password })
    .expect(201);
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .send({ email, password })
    .expect(200);
  return {
    user: res.body.data.user,
    cookie: res.headers['set-cookie'],
    csrf: res.body.data.csrfToken,
  };
}

describe('Security, API contract, Analytics, and DB integrity remediation', () => {
  it('SEC-01: revokes JWT session on logout without revoking unrelated sessions', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({
        name: 'Session User',
        email: 'session@example.org',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      })
      .expect(201);

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'session@example.org', password: 'Password123!' })
      .expect(200);
    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'session@example.org', password: 'Password123!' })
      .expect(200);

    const cookieA = loginA.headers['set-cookie'];
    const csrfA = loginA.body.data.csrfToken;
    const cookieB = loginB.headers['set-cookie'];

    // Logout session A
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .expect(200);

    // Replaying copied JWT cookie from session A is rejected with 401
    await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', cookieA)
      .expect(401);

    // Unrelated session B remains valid
    await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', cookieB)
      .expect(200);
  });

  it('SEC-03 & TEST-05: enforces scoped CSV body limits and consistent error envelopes', async () => {
    const auth = await registerAndSignIn('Owner', 'owner@example.org');
    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Origin', origin)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrf)
      .send({ name: 'Alpha Project', key: 'ALPHA' })
      .expect(201);

    expect(projRes.body.data.issueCounts).toBeUndefined();
    const projectId = projRes.body.data._id;

    // Ordinary JSON endpoint rejects >32 KB payload
    const largeDescription = 'a'.repeat(40 * 1024);
    await request(app)
      .post('/api/v1/projects')
      .set('Origin', origin)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrf)
      .send({ name: 'Large Proj', key: 'LARGE', description: largeDescription })
      .expect(413);

    // CSV import endpoint accepts >32 KB and <=512 KB CSV
    const rows = ['title,type,priority,status,description'];
    for (let i = 0; i < 120; i += 1) {
      rows.push(`Valid issue number ${i},bug,medium,open,${'x'.repeat(350)}`);
    }
    const mediumCsv = rows.join('\n');
    expect(Buffer.byteLength(mediumCsv, 'utf8')).toBeGreaterThan(32 * 1024);
    expect(Buffer.byteLength(mediumCsv, 'utf8')).toBeLessThan(512 * 1024);

    const previewRes = await request(app)
      .post('/api/v1/data/import/preview')
      .set('Origin', origin)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrf)
      .send({ project: projectId, csv: mediumCsv })
      .expect(200);
    expect(previewRes.body.data.summary.validCount).toBe(120);

    // CSV >512 KB is rejected with 413
    const oversizedCsv =
      'title,type,priority,status,description\n' +
      `Oversized row,bug,low,open,${'z'.repeat(530 * 1024)}`;
    await request(app)
      .post('/api/v1/data/import/preview')
      .set('Origin', origin)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrf)
      .send({ project: projectId, csv: oversizedCsv })
      .expect(413);

    // Malformed JSON returns 400 without leaking internals
    const malformed = await request(app)
      .post('/api/v1/projects')
      .set('Origin', origin)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrf)
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ success: false, message: 'Invalid JSON' });
  });

  it('SEC-02: rolls back CSV import atomically on failure and rejects archived/removed-member imports', async () => {
    const owner = await registerAndSignIn('Owner', 'owner2@example.org');
    const member = await registerAndSignIn('Member', 'member2@example.org');

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Origin', origin)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Atomic CSV', key: 'ATOM' })
      .expect(201);
    const projectId = projRes.body.data._id;

    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Origin', origin)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ email: 'member2@example.org' })
      .expect(201);

    const csv = [
      'title,type,priority,status',
      'First atomic issue,bug,high,open',
      'Second atomic issue,task,medium,open',
    ].join('\n');

    // Inject failure during Activity.create inside transaction -> full rollback
    const spy = vi
      .spyOn(Activity, 'create')
      .mockRejectedValueOnce(new Error('Simulated DB failure'));
    const failedImport = await request(app)
      .post('/api/v1/data/import')
      .set('Origin', origin)
      .set('Cookie', member.cookie)
      .set('X-CSRF-Token', member.csrf)
      .send({ project: projectId, csv });
    spy.mockRestore();

    expect(failedImport.status).toBe(500);
    expect(await Issue.countDocuments({ project: projectId })).toBe(0);
    expect((await Project.findById(projectId)).issueSequence).toBe(0);

    // Remove member, then member attempts import -> 404 and zero writes
    await request(app)
      .delete(`/api/v1/projects/${projectId}/members/${member.user.id}`)
      .set('Origin', origin)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .expect(200);

    await request(app)
      .post('/api/v1/data/import')
      .set('Origin', origin)
      .set('Cookie', member.cookie)
      .set('X-CSRF-Token', member.csrf)
      .send({ project: projectId, csv })
      .expect(404);
    expect(await Issue.countDocuments({ project: projectId })).toBe(0);

    // Archive project, then owner attempts import -> 409
    await request(app)
      .patch(`/api/v1/projects/${projectId}/archive`)
      .set('Origin', origin)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .expect(200);

    await request(app)
      .post('/api/v1/data/import')
      .set('Origin', origin)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ project: projectId, csv })
      .expect(409);
  }, 15000);

  it('SEC-04: validates TRUST_PROXY configuration safely', () => {
    expect(baseConfig.TRUST_PROXY).toBe(false);
    expect(() => readConfig({ ...baseConfig, TRUST_PROXY: 'true' })).toThrow(
      'TRUST_PROXY',
    );
    expect(() =>
      readConfig({ ...baseConfig, TRUST_PROXY: 'not-a-proxy' }),
    ).toThrow('TRUST_PROXY');

    const withHop = readConfig({ ...baseConfig, TRUST_PROXY: '1' });
    expect(withHop.TRUST_PROXY).toBe(1);
    const proxyApp = createApp(withHop);
    expect(proxyApp.get('trust proxy')).toBe(1);

    const withLoopback = readConfig({
      ...baseConfig,
      TRUST_PROXY: 'loopback',
    });
    expect(withLoopback.TRUST_PROXY).toBe('loopback');
  });

  it('ANA-01/03/04/05: prevents >100% reopened rate, includes older resolved issues in trends, filters heatmap, and validates dates', async () => {
    const auth = await registerAndSignIn('Analyst', 'analyst@example.org');
    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Origin', origin)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrf)
      .send({ name: 'Metrics Project', key: 'MET' })
      .expect(201);
    const projectId = projRes.body.data._id;

    // Invalid dateFrom > dateTo returns 400
    await request(app)
      .get('/api/v1/analytics?dateFrom=2026-12-10&dateTo=2026-12-01')
      .set('Cookie', auth.cookie)
      .expect(400);

    const oldCreated = new Date('2026-10-01T10:00:00.000Z');
    const inRangeCreated = new Date('2026-12-05T10:00:00.000Z');
    const inRangeEvent = new Date('2026-12-06T12:00:00.000Z');

    // Two older issues created before reporting window, reopened inside window,
    // plus one older issue resolved inside window
    const [old1, old2, , eligible1] = await Issue.insertMany(
      [
        {
          issueKey: 'MET-001',
          project: projectId,
          title: 'Older reopened issue one',
          type: 'bug',
          priority: 'high',
          status: 'open',
          reporter: auth.user.id,
          createdAt: oldCreated,
          updatedAt: inRangeEvent,
        },
        {
          issueKey: 'MET-002',
          project: projectId,
          title: 'Older reopened issue two',
          type: 'bug',
          priority: 'high',
          status: 'in_progress',
          reporter: auth.user.id,
          createdAt: oldCreated,
          updatedAt: inRangeEvent,
        },
        {
          issueKey: 'MET-003',
          project: projectId,
          title: 'Older issue resolved in window',
          type: 'task',
          priority: 'low',
          status: 'resolved',
          reporter: auth.user.id,
          createdAt: oldCreated,
          resolvedAt: inRangeEvent,
          updatedAt: inRangeEvent,
        },
        {
          issueKey: 'MET-004',
          project: projectId,
          title: 'Eligible issue not reopened',
          type: 'feature',
          priority: 'medium',
          status: 'open',
          reporter: auth.user.id,
          createdAt: inRangeCreated,
          updatedAt: inRangeCreated,
        },
      ],
      { timestamps: false },
    );

    await Activity.insertMany(
      [
        {
          project: projectId,
          issue: old1._id,
          actor: auth.user.id,
          action: 'status_changed',
          changes: [{ field: 'status', before: 'resolved', after: 'open' }],
          createdAt: inRangeEvent,
        },
        {
          project: projectId,
          issue: old2._id,
          actor: auth.user.id,
          action: 'status_changed',
          changes: [
            { field: 'status', before: 'closed', after: 'in_progress' },
          ],
          createdAt: inRangeEvent,
        },
        {
          project: projectId,
          issue: eligible1._id,
          actor: auth.user.id,
          action: 'issue_created',
          changes: [{ field: 'issueKey', after: 'MET-004' }],
          createdAt: inRangeCreated,
        },
      ],
      { timestamps: false },
    );

    const res = await request(app)
      .get('/api/v1/analytics?dateFrom=2026-12-01&dateTo=2026-12-10')
      .set('Cookie', auth.cookie)
      .expect(200);

    // Reproduction check: 1 eligible issue, 2 older reopened issues -> 0% (NOT 200%)
    expect(res.body.data.summary.totalIssues).toBe(1);
    expect(res.body.data.summary.reopenedIssues).toBe(0);
    expect(res.body.data.summary.reopenedRate).toBe(0);

    // Older issue resolved inside window appears in resolution trend
    const dec6 = res.body.data.trends.find((t) => t.date === '2026-12-06');
    expect(dec6?.resolved).toBe(1);

    // Filter by priority=medium excludes high-priority reopen events and project_created from heatmap
    const filtered = await request(app)
      .get(
        '/api/v1/analytics?dateFrom=2026-12-01&dateTo=2026-12-10&priority=medium',
      )
      .set('Cookie', auth.cookie)
      .expect(200);
    const totalHeat = filtered.body.data.activityHeatmap.reduce(
      (sum, d) => sum + d.count,
      0,
    );
    expect(totalHeat).toBe(1);
  });

  it('DB-01/02/03/04: remaps existing user IDs, recovers partial seeds, preserves unrelated data on reset', async () => {
    const existingPasswordHash = await bcrypt.hash('ExistingCustomPass!', 10);
    const preExistingOwner = await User.create({
      name: 'Custom Preexisting Owner',
      email: 'owner@devtrack.local',
      passwordHash: existingPasswordHash,
    });
    const unrelatedUser = await User.create({
      name: 'Unrelated User',
      email: 'unrelated@example.org',
      passwordHash: existingPasswordHash,
    });
    const unrelatedProject = await Project.create({
      name: 'Unrelated Project',
      key: 'UNREL',
      owner: unrelatedUser._id,
    });

    const seeded = await seedDatabase({ compact: true });
    expect(seeded.skipped).toBe(false);

    // Pre-existing owner preserved & all seeded projects/issues remapped to preExistingOwner._id
    const ownerAfter = await User.findById(preExistingOwner._id).select(
      '+passwordHash',
    );
    expect(ownerAfter.name).toBe('Custom Preexisting Owner');
    expect(ownerAfter.passwordHash).toBe(existingPasswordHash);

    const authProj = await Project.findOne({ key: 'AUTH' });
    expect(authProj.owner.equals(preExistingOwner._id)).toBe(true);

    const ownedIssues = await Issue.countDocuments({
      reporter: preExistingOwner._id,
    });
    expect(ownedIssues).toBeGreaterThan(0);

    // Partial seed recovery: delete issues of seeded project, re-run without reset
    await Issue.deleteMany({ project: authProj._id });
    const recovered = await seedDatabase({ compact: true });
    expect(recovered.skipped).toBe(false);
    const recoveredAuthProj = await Project.findOne({ key: 'AUTH' });
    expect(
      await Issue.countDocuments({ project: recoveredAuthProj._id }),
    ).toBeGreaterThan(0);

    // Dry-run reset reports counts without deleting
    const dryRun = await seedDatabase({ reset: true, dryRun: true });
    expect(dryRun.dryRun).toBe(true);
    expect(dryRun.countsToDelete.projects).toBe(2);
    expect(await Project.countDocuments({ key: 'AUTH' })).toBe(1);

    // Safe reset removes seed-owned records while preserving pre-existing owner and unrelated records
    await seedDatabase({ reset: true, compact: true });
    expect(await User.findById(preExistingOwner._id)).not.toBeNull();
    expect(await User.findById(unrelatedUser._id)).not.toBeNull();
    expect(await Project.findById(unrelatedProject._id)).not.toBeNull();
  });
});
