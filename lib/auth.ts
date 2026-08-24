import { eq } from 'drizzle-orm';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { getDb } from '@/db';
import { users } from '@/db/schema';

export type AppRole = 'customer' | 'agent' | 'admin';
export async function requireAppUser(...roles: AppRole[]) { const identity = await getChatGPTUser(); if (!identity) throw new Response('Authentication required', { status: 401 }); const user = await getDb().select().from(users).where(eq(users.authSubject, identity.userId)).get(); if (!user) throw new Response('Account is not provisioned', { status: 403 }); if (roles.length && !roles.includes(user.role)) throw new Response('Insufficient role', { status: 403 }); return user; }
