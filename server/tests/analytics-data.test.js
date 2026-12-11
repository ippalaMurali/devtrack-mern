import { randomBytes } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import {
  Activity,
  Comment,
  Issue,
  Project,
  User,
} from '../src/models/index.js';
import {
  generateSyntheticDataset,
  seedDatabase,
} from '../scripts/seed-generator.js';
import { sanitizeCsvCell } from '../src/services/data-center.js';

const origin = 'http://localhost:5173';
const config = readConfig({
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
  await mongoose.connect(replica.getUri('devtrack_analytics_test'));
  await Promise.all(
    [User, Project, Issue, Comment, Activity].map((m) => m.init()),
  );
  app = createApp(config);
}, 180000);

afterAll(async () => {
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

async function signIn(email, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .send({ email, password });
  return {
    cookie: res.headers['set-cookie'],
    csrf: res.body.data.csrfToken,
  };
}

describe('Seed data engineering, analytics, and Data Center', () => {
  it('generates a deterministic dataset with valid relationships and chronological consistency', () => {
    const ds1 = generateSyntheticDataset({
      referenceDate: new Date('2026-12-10T00:00:00Z'),
    });
    const ds2 = generateSyntheticDataset({
      referenceDate: new Date('2026-12-10T00:00:00Z'),
    });

    expect(ds1.users).toHaveLength(24);
    expect(ds1.projects).toHaveLength(8);
    expect(ds1.issues).toHaveLength(500);
    expect(ds1.comments).toHaveLength(1200);
    expect(ds1.activities).toHaveLength(3000);
    expect(ds1.issues[0].title).toBe(ds2.issues[0].title);

    const projectRoster = new Map(
      ds1.projects.map((p) => [String(p._id), new Set(p.roster.map(String))]),
    );

    for (const issue of ds1.issues) {
      const roster = projectRoster.get(String(issue.project));
      expect(roster.has(String(issue.reporter))).toBe(true);
      if (issue.assignee) {
        expect(roster.has(String(issue.assignee))).toBe(true);
      }
      expect(issue.updatedAt.getTime()).toBeGreaterThanOrEqual(
        issue.createdAt.getTime(),
      );
      if (issue.resolvedAt) {
        expect(issue.resolvedAt.getTime()).toBeGreaterThanOrEqual(
          issue.createdAt.getTime(),
        );
      }
    }
  });

  it('seeds MongoDB idempotently without duplicating records', async () => {
    const first = await seedDatabase({ reset: true });
    expect(first.skipped).toBe(false);
    expect(first.counts).toEqual({
      users: 24,
      projects: 8,
      issues: 500,
      comments: 1200,
      activities: 3000,
    });

    const second = await seedDatabase({ reset: false });
    expect(second.skipped).toBe(true);
    expect(await Issue.countDocuments()).toBe(500);
  });

  it('computes accurate analytics and isolates empty/unauthorized users', async () => {
    // Sign in as owner (owns/belongs to projects)
    const ownerSession = await signIn('owner@devtrack.local', 'DemoPass123!');
    const res = await request(app)
      .get('/api/v1/analytics')
      .set('Cookie', ownerSession.cookie);

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.summary.totalProjects).toBeGreaterThan(0);
    expect(data.summary.totalIssues).toBeGreaterThan(0);
    expect(data.summary.reopenedRate).toBeGreaterThan(0);
    expect(data.trends.length).toBeGreaterThan(0);
    expect(data.developerWorkload.length).toBeGreaterThan(0);
    expect(data.projectHealth.length).toBeGreaterThan(0);

    // Register a brand new user with zero projects -> empty analytics, no data leakage
    await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({
        name: 'Outsider User',
        email: 'outsider@devtrack.local',
        password: 'OutsiderPass123!',
        confirmPassword: 'OutsiderPass123!',
      });
    const outsiderSession = await signIn(
      'outsider@devtrack.local',
      'OutsiderPass123!',
    );

    const emptyRes = await request(app)
      .get('/api/v1/analytics')
      .set('Cookie', outsiderSession.cookie);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.summary.totalProjects).toBe(0);
    expect(emptyRes.body.data.summary.totalIssues).toBe(0);

    // Outsider cannot leak another project's analytics by passing its ID
    const someProject = await Project.findOne({ key: 'AUTH' });
    const leakRes = await request(app)
      .get(`/api/v1/analytics?project=${someProject._id}`)
      .set('Cookie', outsiderSession.cookie);
    expect(leakRes.status).toBe(200);
    expect(leakRes.body.data.summary.totalIssues).toBe(0);
  });

  it('enforces CSV validation, duplicate detection, authorization, and formula sanitization', async () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");

    // Unauthenticated export rejected
    const unauth = await request(app).get('/api/v1/data/export?format=csv');
    expect(unauth.status).toBe(401);

    const ownerSession = await signIn('owner@devtrack.local', 'DemoPass123!');
    const authProject = await Project.findOne({ key: 'AUTH' });

    // Preview with 1 valid, 1 duplicate-in-CSV, 1 invalid row
    const csv = [
      'title,type,priority,status,description',
      'Valid imported issue title,bug,high,open,Details here',
      'Valid imported issue title,bug,high,open,Duplicate in same file',
      'Bad,unknown_type,medium,open,Too short title and bad type',
    ].join('\n');

    const previewRes = await request(app)
      .post('/api/v1/data/import/preview')
      .set('Origin', origin)
      .set('Cookie', ownerSession.cookie)
      .set('X-CSRF-Token', ownerSession.csrf)
      .send({ project: String(authProject._id), csv });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.summary).toEqual({
      validCount: 1,
      duplicateCount: 1,
      invalidCount: 1,
    });

    // Commit import
    const commitRes = await request(app)
      .post('/api/v1/data/import')
      .set('Origin', origin)
      .set('Cookie', ownerSession.cookie)
      .set('X-CSRF-Token', ownerSession.csrf)
      .send({ project: String(authProject._id), csv });
    expect(commitRes.status).toBe(201);
    expect(commitRes.body.data.importedCount).toBe(1);

    // Outsider cannot import into or export AUTH project
    const outsiderSession = await signIn(
      'outsider@devtrack.local',
      'OutsiderPass123!',
    );
    const forbiddenImport = await request(app)
      .post('/api/v1/data/import')
      .set('Origin', origin)
      .set('Cookie', outsiderSession.cookie)
      .set('X-CSRF-Token', outsiderSession.csrf)
      .send({ project: String(authProject._id), csv });
    expect(forbiddenImport.status).toBe(404);

    const forbiddenExport = await request(app)
      .get(`/api/v1/data/export?format=json&project=${authProject._id}`)
      .set('Cookie', outsiderSession.cookie);
    expect(forbiddenExport.status).toBe(404);
  });
});
