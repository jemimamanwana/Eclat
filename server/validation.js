import { z } from 'zod';

export const LOCATIONS = ['paris', 'london', 'new-york', 'dubai', 'tokyo'];
export const STATUSES = ['new', 'contacted', 'confirmed', 'cancelled'];

// Strip ASCII control characters (keeps \t \n \r for free text) and trim.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const clean = (s) => s.replace(CONTROL_CHARS, '').trim();

const email = z
  .string()
  .max(254)
  .transform(clean)
  .pipe(z.email())
  .transform((s) => s.toLowerCase());

export const appointmentSchema = z.strictObject({
  name: z.string().max(100).transform(clean).pipe(z.string().min(2)),
  email,
  phone: z
    .string()
    .max(30)
    .transform(clean)
    .pipe(z.string().regex(/^\+?[0-9 ()-]{6,30}$/, 'Invalid phone number')),
  location: z.enum(LOCATIONS),
  message: z.string().max(2000).transform(clean).optional(),
  website: z.string().max(200).optional(), // honeypot: hidden field real visitors never fill in
});

export const newsletterSchema = z.strictObject({
  email,
  website: z.string().max(200).optional(),
});

export const statusSchema = z.strictObject({ status: z.enum(STATUSES) });

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
