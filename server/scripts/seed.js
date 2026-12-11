import 'dotenv/config';
import mongoose from 'mongoose';
import { readConfig } from '../src/config/env.js';
import {
  Activity,
  Comment,
  Issue,
  Project,
  User,
} from '../src/models/index.js';
import { PROJECTS_META, seedDatabase } from './seed-generator.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run development seed script in production.');
  process.exit(1);
}

const args = process.argv.slice(2);
const argSet = new Set(args);
const reset = argSet.has('--reset');
const dryRun = argSet.has('--dry-run');
const compact = argSet.has('--compact');
const verify = argSet.has('--verify');
const useDemoDb = argSet.has('--demo');
const ownerArg = args.find((a) => a.startsWith('--owner-email='));
const ownerEmail = ownerArg ? ownerArg.split('=')[1] : null;
const dateArg = args.find((a) => a.startsWith('--date='));
const referenceDate = dateArg ? new Date(dateArg.split('=')[1]) : new Date();

if (Number.isNaN(referenceDate.getTime())) {
  console.error('Invalid --date value. Use an ISO date such as 2026-12-10.');
  process.exit(1);
}

if (
  reset &&
  !dryRun &&
  !argSet.has('--confirm') &&
  process.env.SEED_RESET_CONFIRM !== 'yes'
) {
  console.error(
    'Destructive reset requires explicit confirmation: pass --confirm or set SEED_RESET_CONFIRM=yes (or pass --dry-run to preview).',
  );
  process.exit(1);
}

const config = readConfig(process.env);
let targetUri = process.env.SEED_MONGODB_URI || config.MONGODB_URI;
if (useDemoDb) {
  const url = new URL(targetUri);
  url.pathname = '/devtrack_demo';
  targetUri = url.toString();
}

await mongoose.connect(targetUri, { serverSelectionTimeoutMS: 5000 });

try {
  if (verify) {
    const [users, projects, issues, comments, activities] = await Promise.all([
      User.countDocuments(),
      Project.countDocuments(),
      Issue.countDocuments(),
      Comment.countDocuments(),
      Activity.countDocuments(),
    ]);
    const statusAgg = await Issue.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const priorityAgg = await Issue.aggregate([
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]);
    const typeAgg = await Issue.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]);
    console.info('Database verification:', {
      database: mongoose.connection.name,
      counts: { users, projects, issues, comments, activities },
      byStatus: Object.fromEntries(statusAgg.map((r) => [r._id, r.count])),
      byPriority: Object.fromEntries(priorityAgg.map((r) => [r._id, r.count])),
      byType: Object.fromEntries(typeAgg.map((r) => [r._id, r.count])),
    });
    if (ownerEmail) {
      const owner = await User.findOne({
        email: ownerEmail.trim().toLowerCase(),
      });
      const ownedCount = owner
        ? await Project.countDocuments({
            key: { $in: PROJECTS_META.map((p) => p.key) },
            $or: [{ owner: owner._id }, { 'members.user': owner._id }],
          })
        : 0;
      const assignedCount = owner
        ? await Issue.countDocuments({ assignee: owner._id })
        : 0;
      console.info('Owner verification:', {
        email: ownerEmail,
        accessibleDemoProjects: ownedCount,
        assignedIssues: assignedCount,
      });
    }
  } else {
    const result = await seedDatabase({
      reset,
      dryRun,
      compact,
      ownerEmail,
      referenceDate,
    });
    if (result.dryRun) {
      console.info('Seed reset dry-run:', result);
    } else if (result.skipped) {
      console.info('Dataset already seeded (idempotent check passed).', {
        updatedProjects: result.updatedProjects,
      });
    } else {
      console.info('Synthetic dataset seeded:', result.counts);
    }
    console.info(
      'Connected owner:',
      result.ownerEmail || ownerEmail || 'owner@devtrack.local',
    );
  }
} finally {
  await mongoose.disconnect();
}
