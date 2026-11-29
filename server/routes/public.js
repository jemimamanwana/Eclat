import { Router } from 'express';
import { formLimiter, validate } from '../middleware.js';
import { appointmentSchema, newsletterSchema } from '../validation.js';

export function publicRoutes(db) {
  const router = Router();

  router.post('/appointments', formLimiter, validate(appointmentSchema), (req, res) => {
    const { website, ...appointment } = req.valid.body;
    // Honeypot filled in: pretend success so bots learn nothing, but store nothing.
    if (website) return res.status(201).json({ ok: true });
    const id = db.createAppointment(appointment);
    req.log.info({ appointmentId: id, location: appointment.location }, 'appointment requested');
    res.status(201).json({ ok: true, id });
  });

  router.post('/newsletter', formLimiter, validate(newsletterSchema), (req, res) => {
    const { email, website } = req.valid.body;
    if (!website) db.subscribe(email);
    // Same response whether or not the address was already subscribed (no email enumeration).
    res.status(201).json({ ok: true });
  });

  return router;
}
