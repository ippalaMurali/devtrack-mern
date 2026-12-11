import { randomBytes } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import {
  User,
  Project,
  Issue,
  Comment,
  Activity,
} from '../src/models/index.js';
import { requireProject } from '../src/middleware/project-access.js';
import { cookieOptions } from '../src/services/session.js';
const origin = 'http://localhost:5173',
  base = '/api/v1/auth';
const config = readConfig({
  NODE_ENV: 'test',
  CLIENT_URL: origin,
  JWT_SECRET: randomBytes(48).toString('hex'),
  MONGODB_URI: 'mongodb://localhost/unused',
});
let replica, app;
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    binary: { version: '7.0.26' },
    replSet: {
      count: 1,
      args: process.platform === 'win32' ? [] : ['--nounixsocket'],
    },
  });
  await mongoose.connect(replica.getUri('devtrack_ephemeral'));
  await Promise.all(
    [User, Project, Issue, Comment, Activity].map((model) => model.init()),
  );
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await replica?.stop();
});
const registration = {
  name: 'Test Developer',
  email: 'DEV@example.org',
  password: 'example long password',
  confirmPassword: 'example long password',
};
const start = () => {
  app = createApp(config);
  return request(app);
};
describe('Phase 2 backend', () => {
  it('checks configuration and enables secure cookies for production', () => {
    expect(() => readConfig({})).toThrow('Invalid environment');
    expect(() => readConfig({ ...config, NODE_ENV: 'production' })).toThrow(
      'HTTPS',
    );
    expect(cookieOptions({ ...config, NODE_ENV: 'production' }).secure).toBe(
      true,
    );
  });
  it('reports liveness and database readiness', async () => {
    const api = start();
    await api.get('/api/v1/health').expect(200);
    await api.get('/api/v1/ready').expect(200);
  });
  it('runs the account lifecycle and enforces session, origin and CSRF checks', async () => {
    const api = start();
    await api
      .post(base + '/register')
      .send(registration)
      .expect(403);
    const created = await api
      .post(base + '/register')
      .set('Origin', origin)
      .send(registration)
      .expect(201);
    expect(created.body.data).toEqual({
      id: expect.any(String),
      name: registration.name,
      email: 'dev@example.org',
    });
    expect(
      (await User.findById(created.body.data.id)).passwordHash,
    ).toBeUndefined();
    expect(
      (await User.findById(created.body.data.id).select('+passwordHash'))
        .passwordHash,
    ).toMatch(/^\$2/);
    await api
      .post(base + '/register')
      .set('Origin', origin)
      .send({ ...registration, email: 'dev@example.org' })
      .expect(409);
    const credentials = {
      email: registration.email,
      password: registration.password,
    };
    await api
      .post(base + '/login')
      .set('Origin', origin)
      .send({ ...credentials, password: 'incorrect password' })
      .expect(401);
    const agent = request.agent(app);
    const login = await agent
      .post(base + '/login')
      .set('Origin', origin)
      .send(credentials)
      .expect(200);
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly');
    const token = login.body.data.csrfToken;
    const me = await agent.get(base + '/me').expect(200);
    expect(me.body.data.csrfToken).toBe(token);
    await agent
      .patch(base + '/me')
      .set('Origin', origin)
      .send({ name: 'New Name' })
      .expect(403);
    await agent
      .patch(base + '/me')
      .set('Origin', origin)
      .set('X-CSRF-Token', token)
      .send({ name: 'New Name' })
      .expect(200);
    expect((await agent.get(base + '/me')).body.data.user.name).toBe(
      'New Name',
    );
    await agent
      .post(base + '/logout')
      .set('Origin', 'https://other.example')
      .set('X-CSRF-Token', token)
      .expect(403);
    await agent
      .post(base + '/logout')
      .set('Origin', origin)
      .set('X-CSRF-Token', token)
      .expect(200);
    await agent.get(base + '/me').expect(401);
  });
  it.each([
    { email: 'bad' },
    { name: 'A' },
    { password: 'short' },
    { confirmPassword: 'mismatch' },
    { password: '🚀'.repeat(19), confirmPassword: '🚀'.repeat(19) },
    { role: 'owner' },
  ])('rejects invalid registration %#', async (overrides) => {
    await start()
      .post(base + '/register')
      .set('Origin', origin)
      .send({ ...registration, ...overrides })
      .expect(400);
  });
  it('rejects missing, malformed and expired sessions', async () => {
    const api = start();
    const expired = jwt.sign({ csrfToken: 'token' }, config.JWT_SECRET, {
      subject: String(new mongoose.Types.ObjectId()),
      expiresIn: -1,
      issuer: 'devtrack-api',
      audience: 'devtrack-client',
    });
    await api.get(base + '/me').expect(401);
    for (const token of [expired, 'invalid'])
      await api
        .get(base + '/me')
        .set('Cookie', 'devtrack_session=' + token)
        .expect(401);
  });
  it('resolves project role from current membership on every access', async () => {
    const [owner, member, outsider] = Array.from(
      { length: 3 },
      () => new mongoose.Types.ObjectId(),
    );
    const project = await Project.create({
      name: 'Test Project',
      key: 'QA',
      owner,
      members: [{ user: member }],
    });
    async function check(id, user, ownerOnly = false) {
      const req = { params: { id }, user: { _id: user } };
      await requireProject({ ownerOnly })(req, {}, () => {});
      return req.project.key;
    }
    expect(await check(project.id, owner, true)).toBe('QA');
    expect(await check(project.id, member)).toBe('QA');
    await expect(check(project.id, member, true)).rejects.toMatchObject({
      status: 403,
    });
    await expect(check(project.id, outsider)).rejects.toMatchObject({
      status: 404,
    });
    await expect(check('invalid', member)).rejects.toMatchObject({
      status: 400,
    });
    await Project.updateOne(
      { _id: project.id },
      { $pull: { members: { user: member } } },
    );
    await expect(check(project.id, member)).rejects.toMatchObject({
      status: 404,
    });
  });
  it('rate limits repeated login requests', async () => {
    const api = start();
    for (let i = 0; i < 20; i++)
      await api
        .post(base + '/login')
        .set('Origin', origin)
        .send({})
        .expect(400);
    await api
      .post(base + '/login')
      .set('Origin', origin)
      .send({})
      .expect(429);
  });
  it('reports unavailable database independently of liveness', async () => {
    const api = start();
    await mongoose.disconnect();
    try {
      await api.get('/api/v1/ready').expect(503);
      await api.get('/api/v1/health').expect(200);
    } finally {
      await mongoose.connect(replica.getUri('devtrack_ephemeral'));
    }
  });
});
