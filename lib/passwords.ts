import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

export function hashPassword(password: string) { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`; }
export function verifyPassword(password: string, stored: string) { const [salt, key] = stored.split(':'); if (!salt || !key) return false; const candidate = scryptSync(password, salt, 64); return timingSafeEqual(candidate, Buffer.from(key, 'hex')); }
