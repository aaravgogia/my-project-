import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { verifyPassword } from '@/lib/passwords';
import { applySession, createSessionToken } from '@/lib/session';

export async function POST(request: NextRequest) { try { const { email, password } = await request.json() as { email?: string; password?: string }; if (!email || !password) return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 }); const [user] = await getDb().select().from(users).where(eq(users.email, email.toLowerCase())).limit(1); if (!user || !verifyPassword(password, user.passwordHash)) return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 }); const response = NextResponse.json({ id: user.id, name: user.name, email: user.email, role: user.role }); return applySession(response, createSessionToken({ userId: user.id, role: user.role })); } catch { return NextResponse.json({ error: 'Login failed.' }, { status: 500 }); } }
