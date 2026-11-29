import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = process.env.NODE_ENV || 'development';

export const config = {
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT) || 3000,
  rootDir,
  staticDir: process.env.STATIC_DIR ? path.resolve(process.env.STATIC_DIR) : rootDir,
  dbPath: process.env.DB_PATH || path.join(rootDir, 'data', 'eclat.db'),
  adminToken: process.env.ADMIN_TOKEN || '',
  // Comma-separated origins allowed to call the API cross-origin (e.g. the GitHub Pages copy of the site).
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  // Number of reverse proxies in front of the app (needed for correct client IPs in rate limiting).
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  logLevel: process.env.LOG_LEVEL || (env === 'test' ? 'silent' : 'info'),
};

if (config.isProd && config.adminToken.length < 32) {
  throw new Error('ADMIN_TOKEN must be set to at least 32 characters in production');
}
