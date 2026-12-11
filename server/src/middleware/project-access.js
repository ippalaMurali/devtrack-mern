import mongoose from 'mongoose';
import { Project } from '../models/index.js';
import { HttpError } from './errors.js';
export const projectScope = (userId) => ({
  $or: [{ owner: userId }, { 'members.user': userId }],
});
export function requireProject({ ownerOnly = false } = {}) {
  return async (req, res, next) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id))
      throw new HttpError(400, 'Invalid project ID');
    const project = await Project.findOne({
      _id: req.params.id,
      ...projectScope(req.user._id),
    });
    if (!project) throw new HttpError(404, 'Project not found');
    if (ownerOnly && !project.owner.equals(req.user._id))
      throw new HttpError(403, 'Project owner required');
    req.project = project;
    next();
  };
}
