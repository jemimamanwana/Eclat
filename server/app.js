import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { logger } from './logger.js';
import { apiLimiter, cors, errorHandler, notFound, requireJson, guardedStatic } from './middleware.js';
import { adminRoutes } from './routes/admin.js';
import { publicRoutes } from './routes/public.js';

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/healthz' } }));

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://unpkg.com'],
          // The site's JS injects <style> tags, so inline styles are required.
          styleSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com', 'https://fonts.googleapis.com', 'https://cdn.jsdelivr.net'],
          fontSrc: ["'self'", 'https://cdnjs.cloudflare.com', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'https://images.unsplash.com'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          baseUri: ["'self'"],
          upgradeInsecureRequests: config.isProd ? [] : null,
        },
      },
      strictTransportSecurity: config.isProd ? { maxAge: 63072000, includeSubDomains: true } : false,
      crossOriginEmbedderPolicy: false, // allow the third-party CDN fonts/styles
    })
  );
  app.use(helmet.permittedCrossDomainPolicies());
  app.use((_req, res, next) => {
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    next();
  });

  // Health checks for Docker / load balancers.
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', (_req, res) => {
    try {
      db.ping();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  const api = express.Router();
  api.use(cors, apiLimiter, requireJson, express.json({ limit: '10kb', strict: true }));
  api.use('/', publicRoutes(db));
  api.use('/admin', adminRoutes(db));
  api.use(notFound);
  app.use('/api', api);

  app.use(
    guardedStatic(
      express.static(config.staticDir, {
        index: 'index.html',
        dotfiles: 'deny',
        maxAge: config.isProd ? '7d' : 0,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) res.set('Cache-Control', 'no-cache');
        },
      })
    )
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
