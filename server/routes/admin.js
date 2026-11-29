import { Router } from 'express';
import { z } from 'zod';
import { adminLimiter, HttpError, requireAdmin, validate } from '../middleware.js';
import { idParamSchema, paginationSchema, statusSchema } from '../validation.js';

export function adminRoutes(db) {
  const router = Router();
  router.use(adminLimiter, requireAdmin);
  // Admin responses contain personal data: never cache them anywhere.
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/appointments', validate(paginationSchema, 'query'), (req, res) => {
    const { limit, offset } = req.valid.query;
    res.json({ data: db.listAppointments(limit, offset), limit, offset });
  });

  router.patch(
    '/appointments/:id',
    validate(idParamSchema, 'params'),
    validate(statusSchema),
    (req, res, next) => {
      const updated = db.setAppointmentStatus(req.valid.params.id, req.valid.body.status);
      if (!updated) return next(new HttpError(404, 'Appointment not found'));
      res.json({ ok: true });
    }
  );

  router.get('/subscribers', validate(paginationSchema, 'query'), (req, res) => {
    const { limit, offset } = req.valid.query;
    res.json({ data: db.listSubscribers(limit, offset), limit, offset });
  });

  router.delete(
    '/subscribers',
    validate(z.object({ email: z.email().transform((s) => s.toLowerCase()) }), 'query'),
    (req, res, next) => {
      if (!db.unsubscribe(req.valid.query.email)) return next(new HttpError(404, 'Subscriber not found'));
      res.json({ ok: true });
    }
  );

  return router;
}
