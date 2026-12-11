import mongoose from 'mongoose';
import { User, Project, Issue, Comment, Activity } from '../models/index.js';
import { projectScope } from '../middleware/project-access.js';
import { HttpError } from '../middleware/errors.js';
const missing = () => new HttpError(404, 'Resource not found');
export const projectIds = (user) => Project.distinct('_id', projectScope(user));
export async function paginate(query, { page, limit }) {
  const [items, total] = await Promise.all([
    query
      .clone()
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    query.model.countDocuments(query.getFilter()),
  ]);
  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
export function projectPeople(query) {
  return query
    .populate('owner', 'name email')
    .populate('members.user', 'name email');
}
export function issuePeople(query) {
  return query
    .populate('project', 'key name status')
    .populate('reporter assignee', 'name');
}
export async function visibleIssue(user, id) {
  const issue = await Issue.findOne({
    _id: id,
    project: { $in: await projectIds(user) },
  });
  if (!issue) throw missing();
  return issue;
}
export async function projectSummaries(user, paging) {
  const result = await paginate(
    projectPeople(
      Project.find(projectScope(user)).sort({ createdAt: -1, _id: -1 }),
    ),
    paging,
  );
  const counts = await Issue.aggregate([
    { $match: { project: { $in: result.items.map((p) => p._id) } } },
    {
      $group: {
        _id: { project: '$project', status: '$status' },
        n: { $sum: 1 },
      },
    },
  ]);
  for (const project of result.items) {
    const buckets = Object.fromEntries(
      counts
        .filter((c) => c._id.project.equals(project._id))
        .map((c) => [c._id.status, c.n]),
    );
    const total = Object.values(buckets).reduce((a, b) => a + b, 0);
    const openCount = buckets.open ?? 0;
    const inProgressCount = buckets.in_progress ?? 0;
    const resolvedCount = buckets.resolved ?? 0;
    const closedCount = buckets.closed ?? 0;
    project.issueCounts = {
      total,
      open: openCount,
      inProgress: inProgressCount,
      active: openCount + inProgressCount,
      resolved: resolvedCount,
      closed: closedCount,
    };
    project.progress = total
      ? (100 * (resolvedCount + closedCount)) / total
      : 0;
  }
  return result;
}
// Every mutation of an existing project or its children takes the same document
// write lock. Transaction retries recheck membership and archive state.
export async function lockedProject(
  user,
  id,
  session,
  { owner = false, allowArchived = false } = {},
) {
  const project = await Project.findOneAndUpdate(
    { _id: id, ...projectScope(user) },
    { $inc: { __v: 1 } },
    { returnDocument: 'after', session },
  );
  if (!project) throw missing();
  if (owner && !project.owner.equals(user))
    throw new HttpError(403, 'Project owner required');
  if (!allowArchived && project.status === 'archived')
    throw new HttpError(409, 'Project is archived');
  return project;
}
async function record(project, actor, action, session, issue, changes = []) {
  try {
    await Activity.create([{ project, actor, action, issue, changes }], {
      session,
    });
  } catch (error) {
    if (error.hasErrorLabel?.('TransientTransactionError')) throw error;
    throw new HttpError(503, 'Activity could not be saved');
  }
}
export const transaction = (work) => mongoose.connection.transaction(work);
export function createProject(user, input) {
  return transaction(async (session) => {
    const [project] = await Project.create([{ ...input, owner: user }], {
      session,
    });
    await record(project._id, user, 'project_created', session);
    return project;
  });
}
export function updateProject(user, id, action, input) {
  return transaction(async (session) => {
    const project = await lockedProject(user, id, session, {
      owner: true,
      allowArchived: ['archived', 'member_removed'].includes(action),
    });
    switch (action) {
      case 'updated':
        project.set(input);
        break;
      case 'archived':
        if (project.status === 'archived') return project;
        project.status = 'archived';
        break;
      case 'member_added': {
        const account = await User.findOne({ email: input.email }).session(
          session,
        );
        if (!account) throw new HttpError(404, 'Registered user not found');
        if (participates(project, account._id))
          throw new HttpError(409, 'User already participates');
        project.members.push({ user: account._id });
        break;
      }
      case 'member_removed': {
        if (project.owner.equals(input.userId))
          throw new HttpError(403, 'Cannot remove project owner');
        if (!project.members.some((m) => m.user.equals(input.userId)))
          throw missing();
        project.members = project.members.filter(
          (m) => !m.user.equals(input.userId),
        );
        const assigned = await Issue.find(
          {
            project: id,
            assignee: input.userId,
            status: { $in: ['open', 'in_progress'] },
          },
          '_id',
        ).session(session);
        await Issue.updateMany(
          { _id: { $in: assigned.map((i) => i._id) } },
          { $set: { assignee: null } },
          { session },
        );
        for (const issue of assigned)
          await record(id, user, 'assignee_changed', session, issue._id, [
            { field: 'assignee', before: input.userId, after: null },
          ]);
        break;
      }
      default:
        throw new Error('Unknown project operation');
    }
    await project.save({ session });
    await record(id, user, 'project_' + action, session);
    return project;
  });
}
function participates(project, user) {
  return (
    project.owner.equals(user) ||
    project.members.some((m) => m.user.equals(user))
  );
}
function checkAssignee(project, id) {
  if (id && !participates(project, id))
    throw new HttpError(400, 'Assignee must belong to the project');
}
export function createIssue(user, input) {
  return transaction(async (session) => {
    const project = await lockedProject(user, input.project, session);
    checkAssignee(project, input.assignee);
    project.issueSequence++;
    await project.save({ session });
    const issueKey =
      project.key + '-' + String(project.issueSequence).padStart(3, '0');
    const [issue] = await Issue.create(
      [{ ...input, reporter: user, issueKey }],
      { session },
    );
    await record(project._id, user, 'issue_created', session, issue._id);
    return issue;
  });
}
const completed = (status) => ['resolved', 'closed'].includes(status);
export async function mutateIssue(user, id, action, input = {}) {
  const parent = (await visibleIssue(user, id)).project;
  return transaction(async (session) => {
    const project = await lockedProject(user, parent, session);
    const issue = await Issue.findOne({ _id: id, project: parent }).session(
      session,
    );
    if (!issue) throw missing();
    if (action === 'issue_deleted') {
      if (!project.owner.equals(user) && !issue.reporter.equals(user))
        throw new HttpError(403, 'Owner or reporter required');
      await Comment.deleteMany({ issue: id }, { session });
      await Activity.deleteMany({ issue: id }, { session });
      await issue.deleteOne({ session });
      await record(parent, user, action, session, null, [
        { field: 'issueKey', before: issue.issueKey },
      ]);
      return null;
    }
    if (action === 'comment_added') {
      const [comment] = await Comment.create(
        [{ issue: id, author: user, content: input.content }],
        { session },
      );
      await record(parent, user, action, session, id);
      return comment;
    }
    if (action === 'comment_deleted') {
      const comment = await Comment.findOne({
        _id: input.commentId,
        issue: id,
      }).session(session);
      if (!comment) throw missing();
      if (!project.owner.equals(user) && !comment.author.equals(user))
        throw new HttpError(403, 'Owner or comment author required');
      await comment.deleteOne({ session });
      await record(parent, user, action, session, id);
      return null;
    }
    checkAssignee(project, input.assignee);
    if (input.status && completed(input.status) !== completed(issue.status))
      issue.resolvedAt = completed(input.status) ? new Date() : null;
    let updates = input;
    if (
      input.status &&
      !completed(input.status) &&
      issue.assignee &&
      !participates(project, issue.assignee)
    ) {
      updates = { ...input, assignee: null };
    }
    const changes = [];
    for (const [field, value] of Object.entries(updates)) {
      const before = issue.get(field);
      issue.set(field, value);
      if (issue.isModified(field))
        changes.push({
          field,
          before: display(before),
          after: display(issue.get(field)),
        });
    }
    if (changes.length) {
      await issue.save({ session });
      await record(parent, user, action, session, id, changes);
    }
    return issue;
  });
}
function display(value) {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return Array.isArray(value) ? JSON.stringify(value) : String(value);
}
export async function listIssues(user, query) {
  const ids = await projectIds(user);
  const filter = {
    project: {
      $in: query.project ? ids.filter((id) => id.equals(query.project)) : ids,
    },
  };
  for (const field of ['priority', 'status'])
    if (query[field]) filter[field] = query[field];
  if (query.assignee)
    filter.assignee = query.assignee === 'me' ? user : query.assignee;
  if (query.search) {
    const literal = RegExp.escape(query.search);
    filter.$or = ['title', 'issueKey'].map((field) => ({
      [field]: { $regex: literal, $options: 'i' },
    }));
  }
  const direction = query.sort.startsWith('-') ? -1 : 1;
  return paginate(
    issuePeople(Issue.find(filter)).sort({
      [query.sort.replace(/^-/, '')]: direction,
      _id: direction,
    }),
    query,
  );
}
