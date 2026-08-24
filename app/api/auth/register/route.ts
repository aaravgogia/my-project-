import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { hashPassword } from '@/lib/passwords';
import { applySession, createSessionToken } from '@/lib/session';

export async function POST(request: NextRequest) { try { const { name, email, password } = await request.json() as { name?: string; email?: string; password?: string }; if (!name?.trim() || !email?.includes('@') || !password || password.length < 8) return NextResponse.json({ error: 'Name, valid email, and an 8-character password are required.' }, { status: 400 }); const db = getDb(); const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.toLowerCase())).limit(1); if (existing) return NextResponse.json({ error: 'An account already exists for this email.' }, { status: 409 }); const user = { id: crypto.randomUUID(), name: name.trim(), email: email.toLowerCase(), passwordHash: hashPassword(password), role: 'customer' as const, createdAt: new Date().toISOString() }; await db.insert(users).values(user); const response = NextResponse.json({ id: user.id, name: user.name, email: user.email, role: user.role }, { status: 201 }); return applySession(response, createSessionToken({ userId: user.id, role: user.role })); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Registration failed.' }, { status: 500 }); } }
