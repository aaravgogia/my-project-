import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { getSession } from '@/lib/session';

export type AppRole = 'customer' | 'agent' | 'admin';
export async function requireAppUser(...roles: AppRole[]) { const session = await getSession(); if (!session) throw new Response('Authentication required', { status: 401 }); const [user] = await getDb().select().from(users).where(eq(users.id, session.userId)).limit(1); if (!user) throw new Response('Account is unavailable', { status: 403 }); if (roles.length && !roles.includes(user.role)) throw new Response('Insufficient role', { status: 403 }); return user; }
