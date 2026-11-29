import pino from 'pino';
import { config } from './config.js';

export const logger = pino({
  level: config.logLevel,
  // Never write credentials to logs. Request bodies (personal data) are not logged at all.
  redact: ['req.headers.authorization', 'req.headers.cookie'],
});
