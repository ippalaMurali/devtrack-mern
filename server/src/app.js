import express from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { authRoutes } from './routes/auth.js';
import { trackingRoutes } from './routes/tracking.js';
import { HttpError, handleError } from './middleware/errors.js';
const limiter = (limit, windowMs) =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests' },
  });
export function createApp(config) {
  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) {
    app.set('trust proxy', config.TRUST_PROXY);
  }
  app.use(
    pinoHttp({
      enabled: config.NODE_ENV !== 'test',
      serializers: {
        req: (req) => ({ id: req.id, method: req.method }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(
    helmet(),
    cors({ origin: config.CLIENT_URL, credentials: true }),
    limiter(300, 60_000),
  );
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.get('Origin') !== config.CLIENT_URL
    )
      throw new HttpError(403, 'Trusted origin required');
    next();
  });
  const standardJson = express.json({ limit: '32kb' });
  const csvImportJson = express.json({ limit: '768kb' });
  const csvImportPaths = new Set([
    '/api/v1/data/import',
    '/api/v1/data/import/preview',
  ]);
  app.use((req, res, next) =>
    (csvImportPaths.has(req.path) ? csvImportJson : standardJson)(
      req,
      res,
      next,
    ),
  );
  app.use(cookieParser());
  app.get('/api/v1/health', (req, res) =>
    res.json({ success: true, message: 'Available', data: null }),
  );
  app.get('/api/v1/ready', async (req, res) => {
    try {
      if (mongoose.connection.readyState !== 1) throw new Error();
      await mongoose.connection.db.admin().ping();
    } catch {
      throw new HttpError(503, 'Database unavailable');
    }
    res.json({ success: true, message: 'Ready', data: null });
  });
  app.use('/api/v1/auth', authRoutes(config, limiter(20, 15 * 60_000)));
  app.use('/api/v1', trackingRoutes(config));
  app.use((req, res, next) => next(new HttpError(404, 'Route not found')));
  app.use(handleError);
  return app;
}
