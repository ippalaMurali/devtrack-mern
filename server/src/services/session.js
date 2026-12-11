import { randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { HttpError } from '../middleware/errors.js';

const audience = 'devtrack-client',
  issuer = 'devtrack-api';
export const cookieName = 'devtrack_session';
export const cookieOptions = (config) => ({
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
});
export const publicUser = (user) => ({
  id: String(user._id),
  email: user.email,
  name: user.name,
});
export function issueSession(res, user, config) {
  const csrfToken = randomBytes(32).toString('hex');
  const token = jwt.sign({ csrfToken }, config.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(user._id),
    issuer,
    audience,
    expiresIn: config.JWT_EXPIRES_IN,
  });
  const { iat, exp } = jwt.decode(token);
  res.cookie(cookieName, token, {
    ...cookieOptions(config),
    maxAge: (exp - iat) * 1000,
  });
  return { user: publicUser(user), csrfToken };
}
export function authenticate(config) {
  return async (req, res, next) => {
    let claims;
    try {
      claims = jwt.verify(req.cookies[cookieName], config.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer,
        audience,
      });
    } catch {
      throw new HttpError(401, 'Sign in required');
    }
    if (
      typeof claims.csrfToken !== 'string' ||
      !/^[a-f0-9]{24}$/.test(claims.sub)
    )
      throw new HttpError(401, 'Invalid session');
    const user = await User.findById(claims.sub);
    if (!user) throw new HttpError(401, 'Sign in required');
    req.user = user;
    req.csrfToken = claims.csrfToken;
    next();
  };
}
export function requireCsrf(req, res, next) {
  const expected = Buffer.from(req.csrfToken),
    supplied = Buffer.from(req.get('X-CSRF-Token') || '');
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  )
    throw new HttpError(403, 'Invalid CSRF token');
  next();
}
