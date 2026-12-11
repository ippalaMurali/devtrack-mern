import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User } from '../models/index.js';
import { validate, HttpError } from '../middleware/errors.js';
import {
  authenticate,
  requireCsrf,
  publicUser,
  issueSession,
  revokeSession,
  cookieName,
  cookieOptions,
} from '../services/session.js';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const name = z.string().trim().min(2).max(80);
const password = z
  .string()
  .min(8)
  .refine(
    (value) => Buffer.byteLength(value) <= 72,
    'Password exceeds 72 UTF-8 bytes',
  );
const registration = z
  .strictObject({ name, email, password, confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match',
  });
const login = z.strictObject({ email, password });
const dummyHash = bcrypt.hashSync('unused comparison credential', 12);
export function authRoutes(config, loginLimiter) {
  const router = Router();
  router.post(
    '/register',
    loginLimiter,
    validate(registration),
    async (req, res) => {
      const { name, email, password } = req.input;
      const user = await User.create({
        name,
        email,
        passwordHash: await bcrypt.hash(password, 12),
      });
      res.status(201).json({
        success: true,
        message: 'Account created',
        data: publicUser(user),
      });
    },
  );
  router.post('/login', loginLimiter, validate(login), async (req, res) => {
    const user = await User.findOne({ email: req.input.email }).select(
      '+passwordHash',
    );
    const matches = await bcrypt.compare(
      req.input.password,
      user?.passwordHash ?? dummyHash,
    );
    if (!user || !matches)
      throw new HttpError(401, 'Invalid email or password');
    res.json({
      success: true,
      message: 'Signed in',
      data: await issueSession(res, user, config),
    });
  });
  router.use(authenticate(config));
  router.get('/me', (req, res) =>
    res.json({
      success: true,
      message: 'Current session',
      data: { user: publicUser(req.user), csrfToken: req.csrfToken },
    }),
  );
  router.patch(
    '/me',
    requireCsrf,
    validate(z.strictObject({ name })),
    async (req, res) => {
      req.user.name = req.input.name;
      await req.user.save();
      res.json({
        success: true,
        message: 'Profile updated',
        data: publicUser(req.user),
      });
    },
  );
  router.post('/logout', requireCsrf, async (req, res) => {
    await revokeSession(req.sessionJti);
    res.clearCookie(cookieName, cookieOptions(config));
    res.json({ success: true, message: 'Signed out', data: null });
  });
  return router;
}
