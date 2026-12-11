import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (name, required = true) => ({
  type: Schema.Types.ObjectId,
  ref: name,
  required,
});
const options = { timestamps: true, strict: 'throw' };
const user = new Schema(
  {
    name: {
      type: String,
      trim: true,
      required: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      required: true,
      unique: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    avatarUrl: String,
  },
  options,
);
const project = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80,
    },
    key: {
      type: String,
      required: true,
      immutable: true,
      unique: true,
      match: /^[A-Z][A-Z0-9]{1,7}$/,
    },
    description: { type: String, maxlength: 5000, default: '' },
    owner: { ...ref('User'), immutable: true, index: true },
    members: [
      new Schema(
        {
          user: ref('User'),
          role: { type: String, enum: ['member'], default: 'member' },
        },
        { _id: false },
      ),
    ],
    issueSequence: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  options,
);
project.index({ 'members.user': 1 });
project.path('members').validate(function (members) {
  const ids = members.map((member) => String(member.user));
  return new Set(ids).size === ids.length && !ids.includes(String(this.owner));
}, 'Membership must be unique');
const issue = new Schema(
  {
    issueKey: { type: String, required: true, unique: true, immutable: true },
    project: { ...ref('Project'), immutable: true },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 150,
    },
    description: { type: String, maxlength: 5000, default: '' },
    type: {
      type: String,
      enum: ['bug', 'feature', 'task', 'improvement'],
      required: true,
    },
    priority: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      required: true,
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved', 'closed'],
      default: 'open',
    },
    reporter: { ...ref('User'), immutable: true },
    assignee: { ...ref('User', false), default: null },
    labels: [String],
    dueDate: Date,
    resolvedAt: Date,
  },
  options,
);
issue.index({ project: 1, status: 1 });
issue.index({ project: 1, priority: 1 });
issue.index({ assignee: 1, status: 1 });
const comment = new Schema(
  {
    issue: ref('Issue'),
    author: ref('User'),
    content: { type: String, trim: true, required: true, maxlength: 5000 },
  },
  options,
);
comment.index({ issue: 1, createdAt: 1 });
const change = new Schema(
  {
    field: {
      type: String,
      required: true,
      enum: [
        'title',
        'type',
        'priority',
        'status',
        'assignee',
        'dueDate',
        'labels',
        'issueKey',
        'description',
      ],
    },
    before: String,
    after: String,
  },
  { _id: false },
);
const activity = new Schema(
  {
    project: ref('Project'),
    issue: ref('Issue', false),
    actor: ref('User'),
    action: { type: String, required: true },
    changes: [change],
  },
  { strict: 'throw', timestamps: { updatedAt: false } },
);
activity.index({ project: 1, createdAt: -1 });
activity.index({ issue: 1, createdAt: -1 });
const session = new Schema(
  {
    jti: { type: String, required: true, unique: true },
    user: ref('User'),
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { strict: 'throw', timestamps: { createdAt: true, updatedAt: false } },
);
session.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
session.index({ user: 1, revokedAt: 1 });
const seedManifest = new Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      default: 'devtrack-seed',
    },
    referenceDate: { type: Date, required: true },
    seedValue: { type: Number, required: true },
    compact: { type: Boolean, default: false },
    ownedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    reusedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    ownedProjectIds: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
    expectedCounts: {
      users: { type: Number, default: 0 },
      projects: { type: Number, default: 0 },
      issues: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
      activities: { type: Number, default: 0 },
    },
  },
  { timestamps: true, strict: 'throw' },
);
export const User = model('User', user),
  Project = model('Project', project),
  Issue = model('Issue', issue),
  Comment = model('Comment', comment),
  Activity = model('Activity', activity),
  Session = model('Session', session),
  SeedManifest = model('SeedManifest', seedManifest);
