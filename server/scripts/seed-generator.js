import { faker } from '@faker-js/faker';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import {
  Activity,
  Comment,
  Issue,
  Project,
  SeedManifest,
  User,
} from '../src/models/index.js';
import { ensureTransactionSupport } from '../src/config/db.js';

export const REFERENCE_DATE = new Date('2026-12-10T15:00:00.000Z');

export const PROJECTS_META = [
  {
    key: 'AUTH',
    name: 'Authentication Service',
    description: 'Session cookies, CSRF validation, and rate-limited login.',
    issueCount: 65,
  },
  {
    key: 'ECOM',
    name: 'E-Commerce Platform',
    description: 'Product catalog, cart state, checkout, and order lifecycle.',
    issueCount: 95,
  },
  {
    key: 'PORT',
    name: 'Customer Portal',
    description: 'Dashboard analytics, issue filters, and Kanban workflows.',
    issueCount: 75,
  },
  {
    key: 'CLOUD',
    name: 'Cloud Infrastructure',
    description: 'Container orchestration, autoscaling, and health probes.',
    issueCount: 60,
  },
  {
    key: 'PAY',
    name: 'Payment Gateway',
    description: 'Webhook idempotency, ledger reconciliation, and refunds.',
    issueCount: 55,
  },
  {
    key: 'MOB',
    name: 'Mobile Application',
    description: 'Responsive triage views, offline drafts, and push sync.',
    issueCount: 70,
  },
  {
    key: 'DATA',
    name: 'Analytics Platform',
    description: 'MongoDB aggregation pipelines, KPIs, and CSV exports.',
    issueCount: 45,
  },
  {
    key: 'DEVOPS',
    name: 'Deployment Pipeline',
    description: 'CI workflows, automated test runners, and release gates.',
    issueCount: 35,
  },
];

const CURATED_TITLES = [
  'JWT refresh token expires unexpectedly',
  'MongoDB aggregation returns incorrect totals',
  'Payment webhook creates duplicate transactions',
  'React dashboard fails to refresh after mutation',
  'AWS deployment health check returns 503',
  'Mobile navigation menu overlaps content',
  'GitHub Actions pipeline fails during testing',
  'API pagination returns duplicate records',
  'CSRF token mismatch on concurrent PATCH requests',
  'Kanban drag-and-drop fails to rollback on 403',
  'CSV export leaks formula-prefixed spreadsheet cells',
  'Session restoration flashes login screen on reload',
  'Overdue issue counter ignores UTC midnight boundary',
  'Project member removal leaves stale assignee reference',
  'Debounced search cancels active query prematurely',
  'Rate limiter blocks legitimate burst login retries',
];

const TECH_VERBS = [
  'Fix',
  'Optimize',
  'Refactor',
  'Harden',
  'Resolve',
  'Implement',
  'Stabilize',
  'Audit',
];

const TECH_SUBJECTS = [
  'cookie expiration handling on refresh',
  'aggregation pipeline index usage',
  'token rotation under concurrent requests',
  'optimistic UI rollback on network error',
  'spreadsheet formula injection sanitization',
  'pagination cursor drift under writes',
  'rate limiter threshold for auth endpoints',
  'transaction retry on write conflict',
  'search query cancellation race condition',
  'overdue calculation across UTC boundaries',
  'member authorization on nested routes',
  'drawer focus trap on mobile viewports',
];

const LABELS_POOL = [
  'backend',
  'frontend',
  'security',
  'performance',
  'database',
  'ux',
  'ci-cd',
  'api',
];

function buildExactPool(spec) {
  const arr = [];
  for (const [value, count] of Object.entries(spec)) {
    for (let i = 0; i < count; i += 1) arr.push(value);
  }
  return faker.helpers.shuffle(arr);
}

export function generateSyntheticDataset({
  referenceDate = REFERENCE_DATE,
  seedValue = 20261210,
  targetOwner = null,
} = {}) {
  faker.seed(seedValue);
  const nowMs = referenceDate.getTime();
  const windowMs = 180 * 24 * 60 * 60 * 1000;
  const startMs = nowMs - windowMs;

  // 24 fictional team members
  const users = [];
  for (let i = 0; i < 24; i += 1) {
    const _id = new mongoose.Types.ObjectId();
    if (i === 0) {
      users.push({
        _id,
        name: 'Alex Morgan',
        email: 'owner@devtrack.local',
      });
    } else if (i === 1) {
      users.push({
        _id,
        name: 'Sam Rivera',
        email: 'member@devtrack.local',
      });
    } else {
      const first = faker.person.firstName();
      const last = faker.person.lastName();
      users.push({
        _id,
        name: `${first} ${last}`,
        email: `eng${i + 1}.${first.toLowerCase().replace(/[^a-z]/g, '')}@devtrack.local`,
      });
    }
  }

  const effectiveOwnerId = targetOwner ? targetOwner._id : users[0]._id;

  // 8 projects with targetOwner (or users[0]) as owner and 6-8 team members
  const projects = PROJECTS_META.map((meta, idx) => {
    const memberPool = users.filter((u) => !u._id.equals(effectiveOwnerId));
    const chosen = faker.helpers.arrayElements(memberPool, 6 + (idx % 3));
    const members = chosen.map((u) => ({ user: u._id, role: 'member' }));
    const createdAt = new Date(startMs + idx * 2 * 24 * 60 * 60 * 1000);
    return {
      _id: new mongoose.Types.ObjectId(),
      name: meta.name,
      key: meta.key,
      description: meta.description,
      owner: effectiveOwnerId,
      members,
      issueSequence: meta.issueCount,
      status: 'active',
      createdAt,
      updatedAt: createdAt,
      roster: [effectiveOwnerId, ...members.map((m) => m.user)],
    };
  });

  // Exact 500-issue distributions
  const statusPool = buildExactPool({
    open: 100,
    in_progress: 75,
    resolved: 225,
    closed: 100,
  });
  const priorityPool = buildExactPool({
    critical: 45,
    high: 130,
    medium: 210,
    low: 115,
  });
  const typePool = buildExactPool({
    bug: 220,
    feature: 110,
    task: 120,
    improvement: 50,
  });

  const issues = [];
  const activities = [];
  const comments = [];
  let globalIdx = 0;

  for (const project of projects) {
    for (let seq = 1; seq <= project.issueSequence; seq += 1) {
      const i = globalIdx;
      globalIdx += 1;
      const issueKey = `${project.key}-${String(seq).padStart(3, '0')}`;
      const _id = new mongoose.Types.ObjectId();

      const minCreated = Math.max(startMs, project.createdAt.getTime());
      const createdMs = faker.number.int({
        min: minCreated,
        max: nowMs - 60 * 60 * 1000,
      });
      const createdAt = new Date(createdMs);

      const reporter = faker.helpers.arrayElement(project.roster);
      // Assign ~10% directly to effectiveOwnerId so My Issues is well-populated
      let assignee = null;
      if (i % 10 === 0) {
        assignee = effectiveOwnerId;
      } else if (faker.number.float({ min: 0, max: 1 }) >= 0.08) {
        assignee = faker.helpers.arrayElement(project.roster);
      }

      const status = statusPool[i];
      const priority = priorityPool[i];
      const type = typePool[i];

      const baseTitle =
        i < CURATED_TITLES.length
          ? `${CURATED_TITLES[i]} (${issueKey})`
          : `${faker.helpers.arrayElement(TECH_VERBS)} ${faker.helpers.arrayElement(TECH_SUBJECTS)} (${issueKey})`;
      const title = baseTitle.slice(0, 150);

      let resolvedAt;
      let updatedMs;
      if (status === 'resolved' || status === 'closed') {
        const resolveSpan = Math.min(
          nowMs - createdMs,
          faker.number.int({
            min: 2 * 3600 * 1000,
            max: 21 * 24 * 3600 * 1000,
          }),
        );
        const resolvedMs = createdMs + Math.max(1000, resolveSpan);
        resolvedAt = new Date(resolvedMs);
        updatedMs = resolvedMs;
      } else {
        updatedMs = faker.number.int({ min: createdMs, max: nowMs });
      }

      const dueDate =
        faker.number.float({ min: 0, max: 1 }) < 0.72
          ? new Date(
              createdMs +
                faker.number.int({ min: 3, max: 30 }) * 24 * 60 * 60 * 1000,
            )
          : undefined;

      const description = [
        `Component: ${project.name} (${project.key}).`,
        `Observed behavior: ${faker.hacker.phrase()}`,
        type === 'bug'
          ? `Steps to reproduce: 1) Trigger ${faker.hacker.noun()} flow. 2) Observe ${priority} failure state.`
          : `Acceptance criteria: Verify ${faker.hacker.noun()} integration and add test coverage.`,
      ].join('\n');

      issues.push({
        _id,
        issueKey,
        project: project._id,
        title,
        description,
        type,
        priority,
        status,
        reporter,
        assignee,
        labels: faker.helpers.arrayElements(LABELS_POOL, { min: 1, max: 3 }),
        dueDate,
        resolvedAt,
        createdAt,
        updatedAt: new Date(updatedMs),
        _roster: project.roster,
      });

      activities.push({
        project: project._id,
        issue: _id,
        actor: reporter,
        action: 'issue_created',
        changes: [{ field: 'issueKey', after: issueKey }],
        createdAt,
      });
    }
  }

  // 1,200 technical comments chronologically between createdAt and updatedAt
  for (let c = 0; c < 1200; c += 1) {
    const issue = issues[c % issues.length];
    const author = faker.helpers.arrayElement(issue._roster);
    const minMs = issue.createdAt.getTime();
    const maxMs = Math.max(minMs + 1000, issue.updatedAt.getTime());
    const commentAt = new Date(faker.number.int({ min: minMs, max: maxMs }));
    comments.push({
      issue: issue._id,
      author,
      content: `${faker.hacker.verb()} ${faker.hacker.noun()} check: ${faker.lorem.sentence()}`,
      createdAt: commentAt,
      updatedAt: commentAt,
    });
  }

  // 2,500 additional activities -> 3,000 total activity records
  for (let a = 0; a < 2500; a += 1) {
    const issue = issues[a % issues.length];
    const actor = faker.helpers.arrayElement(issue._roster);
    const minMs = issue.createdAt.getTime();
    const maxMs = Math.max(minMs + 1000, issue.updatedAt.getTime());
    const at = new Date(faker.number.int({ min: minMs, max: maxMs }));

    const kind = a % 10;
    if (kind === 0) {
      activities.push({
        project: issue.project,
        issue: issue._id,
        actor,
        action: 'status_changed',
        changes: [
          { field: 'status', before: 'resolved', after: 'in_progress' },
        ],
        createdAt: at,
      });
    } else if (kind < 5) {
      activities.push({
        project: issue.project,
        issue: issue._id,
        actor,
        action: 'status_changed',
        changes: [{ field: 'status', before: 'open', after: issue.status }],
        createdAt: at,
      });
    } else if (kind < 7) {
      activities.push({
        project: issue.project,
        issue: issue._id,
        actor,
        action: 'priority_changed',
        changes: [
          { field: 'priority', before: 'medium', after: issue.priority },
        ],
        createdAt: at,
      });
    } else if (kind < 9) {
      activities.push({
        project: issue.project,
        issue: issue._id,
        actor,
        action: 'comment_added',
        changes: [],
        createdAt: at,
      });
    } else {
      activities.push({
        project: issue.project,
        issue: issue._id,
        actor,
        action: 'assignee_changed',
        changes: [
          {
            field: 'assignee',
            before: 'unassigned',
            after: String(issue.assignee || 'unassigned'),
          },
        ],
        createdAt: at,
      });
    }
  }

  return { users, projects, issues, comments, activities };
}

export function generateCompactDataset({
  referenceDate = REFERENCE_DATE,
  seedValue = 20261210,
  targetOwner = null,
} = {}) {
  faker.seed(seedValue);
  const nowMs = referenceDate.getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const users = [
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Alex Morgan',
      email: 'owner@devtrack.local',
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Sam Rivera',
      email: 'member@devtrack.local',
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Jordan Lee',
      email: 'eng3.jordan@devtrack.local',
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Priya Nair',
      email: 'eng4.priya@devtrack.local',
    },
  ];

  const effectiveOwnerId = targetOwner ? targetOwner._id : users[0]._id;
  const members = users
    .filter((u) => !u._id.equals(effectiveOwnerId))
    .map((u) => ({ user: u._id, role: 'member' }));

  const compactProjectsMeta = PROJECTS_META.slice(0, 2).map((p) => ({
    ...p,
    issueCount: 5,
  }));
  compactProjectsMeta[1] = {
    ...PROJECTS_META[2],
    issueCount: 5,
  };

  const projects = compactProjectsMeta.map((meta, idx) => {
    const createdAt = new Date(nowMs - (30 - idx * 5) * dayMs);
    return {
      _id: new mongoose.Types.ObjectId(),
      name: meta.name,
      key: meta.key,
      description: meta.description,
      owner: effectiveOwnerId,
      members,
      issueSequence: 5,
      status: 'active',
      createdAt,
      updatedAt: createdAt,
      roster: [effectiveOwnerId, ...members.map((m) => m.user)],
    };
  });

  const statuses = [
    'open',
    'in_progress',
    'resolved',
    'closed',
    'open',
    'in_progress',
    'resolved',
    'resolved',
    'closed',
    'open',
  ];
  const priorities = [
    'critical',
    'high',
    'medium',
    'low',
    'high',
    'critical',
    'medium',
    'low',
    'medium',
    'high',
  ];
  const types = [
    'bug',
    'feature',
    'task',
    'improvement',
    'bug',
    'bug',
    'feature',
    'task',
    'feature',
    'bug',
  ];

  const issues = [];
  const comments = [];
  const activities = [];
  let idx = 0;

  for (const project of projects) {
    for (let seq = 1; seq <= 5; seq += 1) {
      const i = idx;
      idx += 1;
      const issueKey = `${project.key}-${String(seq).padStart(3, '0')}`;
      const _id = new mongoose.Types.ObjectId();
      const createdAt = new Date(nowMs - (20 - i) * dayMs);
      const status = statuses[i];
      const priority = priorities[i];
      const type = types[i];
      const reporter = project.roster[i % project.roster.length];
      const assignee =
        i % 2 === 0
          ? effectiveOwnerId
          : project.roster[1 % project.roster.length];
      const resolvedAt =
        status === 'resolved' || status === 'closed'
          ? new Date(createdAt.getTime() + 18 * 3600 * 1000)
          : undefined;
      const updatedAt =
        resolvedAt || new Date(createdAt.getTime() + 6 * 3600 * 1000);
      const dueDate = new Date(
        createdAt.getTime() + (i === 0 ? 2 : 14) * dayMs,
      );

      issues.push({
        _id,
        issueKey,
        project: project._id,
        title: `${CURATED_TITLES[i]} (${issueKey})`,
        description: `Component: ${project.name} (${project.key}).\nVerified reproduction and tracking details for ${issueKey}.`,
        type,
        priority,
        status,
        reporter,
        assignee,
        labels: [LABELS_POOL[i % LABELS_POOL.length]],
        dueDate,
        resolvedAt,
        createdAt,
        updatedAt,
        _roster: project.roster,
      });

      activities.push({
        project: project._id,
        issue: _id,
        actor: reporter,
        action: 'issue_created',
        changes: [{ field: 'issueKey', after: issueKey }],
        createdAt,
      });
      activities.push({
        project: project._id,
        issue: _id,
        actor: assignee,
        action: 'status_changed',
        changes: [{ field: 'status', before: 'open', after: status }],
        createdAt: updatedAt,
      });

      comments.push({
        issue: _id,
        author: assignee,
        content: `Investigated ${issueKey} and updated ${status.replace('_', ' ')} status.`,
        createdAt: updatedAt,
        updatedAt,
      });
    }
  }

  return { users, projects, issues, comments, activities };
}

function remapDatasetUserIds(dataset, idMap, validUserIds) {
  const remap = (id) => {
    if (!id) return id;
    const mapped = idMap.get(String(id)) ?? id;
    if (!validUserIds.has(String(mapped))) {
      throw new Error(`Dangling user reference detected during seed: ${id}`);
    }
    return mapped;
  };

  for (const project of dataset.projects) {
    project.owner = remap(project.owner);
    const seenMembers = new Set();
    const remappedMembers = [];
    for (const member of project.members) {
      const mappedUser = remap(member.user);
      const key = String(mappedUser);
      if (key !== String(project.owner) && !seenMembers.has(key)) {
        seenMembers.add(key);
        remappedMembers.push({ ...member, user: mappedUser });
      }
    }
    project.members = remappedMembers;
  }

  for (const issue of dataset.issues) {
    issue.reporter = remap(issue.reporter);
    if (issue.assignee) {
      issue.assignee = remap(issue.assignee);
    }
  }

  for (const comment of dataset.comments) {
    comment.author = remap(comment.author);
  }

  for (const activity of dataset.activities) {
    activity.actor = remap(activity.actor);
  }
}

async function collectManifestDeleteCounts(manifest, session) {
  const ownedProjectIds = manifest.ownedProjectIds || [];
  const ownedUserIds = manifest.ownedUserIds || [];
  const ownedIssueIds = ownedProjectIds.length
    ? await Issue.distinct('_id', {
        project: { $in: ownedProjectIds },
      }).session(session)
    : [];
  const [users, projects, issues, comments, activities] = await Promise.all([
    ownedUserIds.length
      ? User.countDocuments({ _id: { $in: ownedUserIds } }).session(session)
      : 0,
    ownedProjectIds.length
      ? Project.countDocuments({ _id: { $in: ownedProjectIds } }).session(
          session,
        )
      : 0,
    ownedIssueIds.length,
    ownedIssueIds.length
      ? Comment.countDocuments({ issue: { $in: ownedIssueIds } }).session(
          session,
        )
      : 0,
    ownedProjectIds.length
      ? Activity.countDocuments({ project: { $in: ownedProjectIds } }).session(
          session,
        )
      : 0,
  ]);
  return {
    ownedProjectIds,
    ownedUserIds,
    ownedIssueIds,
    counts: { users, projects, issues, comments, activities },
  };
}

export async function seedDatabase({
  reset = false,
  dryRun = false,
  compact = false,
  ownerEmail = null,
  referenceDate = new Date(),
  seedValue = 20261210,
} = {}) {
  await ensureTransactionSupport();

  let targetOwner = null;
  if (ownerEmail) {
    targetOwner = await User.findOne({
      email: ownerEmail.trim().toLowerCase(),
    });
    if (!targetOwner) {
      throw new Error(`Registered user not found for email: ${ownerEmail}`);
    }
  }

  const demoKeys = PROJECTS_META.map((p) => p.key);
  const existingDemoProjects = await Project.find({ key: { $in: demoKeys } });
  const existingManifest = await SeedManifest.findOne({
    name: 'devtrack-seed',
  });

  if (dryRun) {
    if (!existingManifest) {
      return {
        dryRun: true,
        skipped: existingDemoProjects.length === 0,
        countsToDelete: {
          users: 0,
          projects: 0,
          issues: 0,
          comments: 0,
          activities: 0,
        },
        message:
          existingDemoProjects.length > 0
            ? 'No seed manifest found; reset would abort safely.'
            : 'No seed manifest found; nothing to reset.',
      };
    }
    const { counts } = await collectManifestDeleteCounts(
      existingManifest,
      null,
    );
    return { dryRun: true, skipped: false, countsToDelete: counts };
  }

  if (!reset && existingManifest) {
    const ownedIds = existingManifest.ownedProjectIds || [];
    const [pCount, iCount, cCount, aCount] = await Promise.all([
      Project.countDocuments({ _id: { $in: ownedIds } }),
      Issue.countDocuments({ project: { $in: ownedIds } }),
      Comment.countDocuments({
        issue: {
          $in: await Issue.distinct('_id', { project: { $in: ownedIds } }),
        },
      }),
      Activity.countDocuments({ project: { $in: ownedIds } }),
    ]);
    const exp = existingManifest.expectedCounts || {};
    const isComplete =
      pCount >= (exp.projects || PROJECTS_META.length) &&
      iCount >= (exp.issues || 1) &&
      cCount >= (exp.comments || 1) &&
      aCount >= (exp.activities || 1);

    if (isComplete) {
      let updatedProjects = 0;
      if (targetOwner) {
        const projects = await Project.find({ _id: { $in: ownedIds } });
        for (const proj of projects) {
          const isOwner = proj.owner.equals(targetOwner._id);
          const isMember = proj.members.some((m) =>
            m.user.equals(targetOwner._id),
          );
          if (!isOwner && !isMember) {
            proj.members.push({ user: targetOwner._id, role: 'member' });
            await proj.save();
            updatedProjects += 1;
          }
        }
      }
      return { skipped: true, updatedProjects, counts: null };
    }
  } else if (!reset && existingDemoProjects.length > 0) {
    const existingIds = existingDemoProjects.map((p) => p._id);
    const [iCount, cCount, aCount] = await Promise.all([
      Issue.countDocuments({ project: { $in: existingIds } }),
      Comment.countDocuments({
        issue: {
          $in: await Issue.distinct('_id', { project: { $in: existingIds } }),
        },
      }),
      Activity.countDocuments({ project: { $in: existingIds } }),
    ]);
    if (
      existingDemoProjects.length === PROJECTS_META.length &&
      iCount > 0 &&
      cCount > 0 &&
      aCount > 0
    ) {
      let updatedProjects = 0;
      if (targetOwner) {
        for (const proj of existingDemoProjects) {
          const isOwner = proj.owner.equals(targetOwner._id);
          const isMember = proj.members.some((m) =>
            m.user.equals(targetOwner._id),
          );
          if (!isOwner && !isMember) {
            proj.members.push({ user: targetOwner._id, role: 'member' });
            await proj.save();
            updatedProjects += 1;
          }
        }
      }
      return { skipped: true, updatedProjects, counts: null };
    }
    throw new Error(
      `Project-key collision or incomplete legacy seed without manifest for keys: ${existingDemoProjects.map((p) => p.key).join(', ')}`,
    );
  }

  if (reset && !existingManifest && existingDemoProjects.length > 0) {
    throw new Error(
      'Cannot safely reset: no seed manifest found to establish ownership of existing projects.',
    );
  }

  const dataset = compact
    ? generateCompactDataset({ referenceDate, seedValue, targetOwner })
    : generateSyntheticDataset({ referenceDate, seedValue, targetOwner });
  const passwordHash = await bcrypt.hash('DemoPass123!', 10);

  return mongoose.connection.transaction(async (session) => {
    const manifest = await SeedManifest.findOne({
      name: 'devtrack-seed',
    }).session(session);

    if (manifest && (reset || existingDemoProjects.length > 0)) {
      const { ownedProjectIds, ownedUserIds, ownedIssueIds } =
        await collectManifestDeleteCounts(manifest, session);
      if (ownedProjectIds.length > 0) {
        await Promise.all([
          Activity.deleteMany(
            { project: { $in: ownedProjectIds } },
            { session },
          ),
          ownedIssueIds.length
            ? Comment.deleteMany({ issue: { $in: ownedIssueIds } }, { session })
            : Promise.resolve(),
          Issue.deleteMany({ project: { $in: ownedProjectIds } }, { session }),
          Project.deleteMany({ _id: { $in: ownedProjectIds } }, { session }),
        ]);
      }
      if (reset && ownedUserIds.length > 0) {
        await User.deleteMany({ _id: { $in: ownedUserIds } }, { session });
      }
      await SeedManifest.deleteOne({ _id: manifest._id }, { session });
    }

    // Check for any remaining project-key collisions with non-seed projects
    const colliding = await Project.find(
      { key: { $in: demoKeys } },
      'key',
    ).session(session);
    if (colliding.length > 0) {
      throw new Error(
        `Project-key collision with existing non-seed projects: ${colliding.map((p) => p.key).join(', ')}`,
      );
    }

    const idMap = new Map();
    const ownedUserIds = [];
    const reusedUserIds = [];
    const validUserIds = new Set();

    if (targetOwner) {
      validUserIds.add(String(targetOwner._id));
      reusedUserIds.push(targetOwner._id);
    }

    for (const u of dataset.users) {
      const normalizedEmail = u.email.trim().toLowerCase();
      const existing = await User.findOne({ email: normalizedEmail }).session(
        session,
      );
      if (existing) {
        idMap.set(String(u._id), existing._id);
        validUserIds.add(String(existing._id));
        if (!reusedUserIds.some((id) => id.equals(existing._id))) {
          reusedUserIds.push(existing._id);
        }
        u._id = existing._id;
      } else {
        const [created] = await User.create(
          [{ ...u, email: normalizedEmail, passwordHash }],
          { session },
        );
        idMap.set(String(u._id), created._id);
        validUserIds.add(String(created._id));
        ownedUserIds.push(created._id);
      }
    }

    remapDatasetUserIds(dataset, idMap, validUserIds);

    const projectDocs = dataset.projects.map((p) => {
      const copy = { ...p };
      delete copy.roster;
      return copy;
    });
    await Project.insertMany(projectDocs, { ordered: true, session });

    const issueDocs = dataset.issues.map((i) => {
      const copy = { ...i };
      delete copy._roster;
      return copy;
    });
    await Issue.insertMany(issueDocs, {
      ordered: true,
      timestamps: false,
      session,
    });

    await Comment.insertMany(dataset.comments, {
      ordered: true,
      timestamps: false,
      session,
    });

    await Activity.insertMany(dataset.activities, {
      ordered: true,
      timestamps: false,
      session,
    });

    const counts = {
      users: dataset.users.length,
      projects: dataset.projects.length,
      issues: dataset.issues.length,
      comments: dataset.comments.length,
      activities: dataset.activities.length,
    };

    await SeedManifest.create(
      [
        {
          name: 'devtrack-seed',
          referenceDate,
          seedValue,
          compact,
          ownedUserIds,
          reusedUserIds,
          ownedProjectIds: projectDocs.map((p) => p._id),
          expectedCounts: counts,
        },
      ],
      { session },
    );

    return {
      skipped: false,
      updatedProjects: 0,
      ownerEmail: targetOwner ? targetOwner.email : 'owner@devtrack.local',
      counts,
    };
  });
}
