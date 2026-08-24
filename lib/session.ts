import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export type Session = { userId: string; role: 'customer' | 'agent' | 'admin'; exp: number };
const COOKIE = 'lastmile_session';
function secret() { const value = process.env.SESSION_SECRET; if (!value || value.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.'); return value; }
export function createSessionToken(session: Omit<Session, 'exp'>) { const payload: Session = { ...session, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 }; const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url'); const signature = createHmac('sha256', secret()).update(encoded).digest('base64url'); return `${encoded}.${signature}`; }
export async function getSession() { const token = (await cookies()).get(COOKIE)?.value; if (!token) return null; const [encoded, signature] = token.split('.'); if (!encoded || !signature) return null; const expected = createHmac('sha256', secret()).update(encoded).digest('base64url'); if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null; try { const session = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as Session; return session.exp > Math.floor(Date.now() / 1000) ? session : null; } catch { return null; } }
export function applySession(response: NextResponse, token: string) { response.cookies.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 }); return response; }
export function clearSession(response: NextResponse) { response.cookies.set(COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 }); return response; }
