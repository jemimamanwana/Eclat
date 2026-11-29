import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new HttpError(400, 'Validation failed', details));
  }
  req.valid = { ...req.valid, [source]: result.data };
  next();
};

// Constant-time bearer-token check for admin routes.
export function requireAdmin(req, _res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!config.adminToken || !token) return next(new HttpError(401, 'Unauthorized'));
  const a = crypto.createHash('sha256').update(token).digest();
  const b = crypto.createHash('sha256').update(config.adminToken).digest();
  if (!crypto.timingSafeEqual(a, b)) return next(new HttpError(401, 'Unauthorized'));
  next();
}

// Writes must be JSON. Browsers can't send cross-site JSON without a CORS preflight,
// so this blocks classic CSRF form posts.
export function requireJson(req, _res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return next(new HttpError(415, 'Content-Type must be application/json'));
  }
  next();
}

// Strict allowlist CORS: only origins listed in CORS_ORIGINS get CORS headers.
export function cors(req, res, next) {
  const origin = req.get('origin');
  if (origin && config.corsOrigins.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE');
    res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    res.set('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

const limiter = (windowMs, limit) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.env === 'test',
    handler: (_req, _res, next) => next(new HttpError(429, 'Too many requests, please try again later')),
  });

export const apiLimiter = limiter(15 * 60 * 1000, 300);
export const formLimiter = limiter(60 * 60 * 1000, 10);
export const adminLimiter = limiter(15 * 60 * 1000, 100);

// Only these file types are served as static assets. Source code, package files, .env,
// the database, Dockerfile etc. never are, even though the site lives in the repo root.
const STATIC_EXT = /\.(html|css|js|webp|jpe?g|png|avif|gif|svg|ico|woff2?)$/i;
const BLOCKED_DIRS = /^\/(server|test|node_modules|data)(\/|$)/i;

// Wraps a static handler so it only ever sees allowlisted paths.
export const guardedStatic = (serveStatic) => (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let p;
  try {
    p = decodeURIComponent(req.path);
  } catch {
    return next(new HttpError(400, 'Bad request'));
  }
  const hidden = p.split('/').some((seg) => seg.startsWith('.'));
  if (p === '/' || (STATIC_EXT.test(p) && !BLOCKED_DIRS.test(p) && !hidden)) return serveStatic(req, res, next);
  next();
};

export function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

export function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') err = new HttpError(400, 'Malformed JSON');
  if (err.type === 'entity.too.large') err = new HttpError(413, 'Payload too large');
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) req.log?.error({ err }, 'unhandled error');
  // Never leak stack traces or internal messages to clients.
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
    ...(err.details && { details: err.details }),
  });
}
