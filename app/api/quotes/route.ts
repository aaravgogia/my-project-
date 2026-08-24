import { and, desc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { codSurcharges, rateCards } from '@/db/schema';
import { calculateQuote, type QuoteInput } from '@/lib/rate-engine';

export async function POST(request: NextRequest) { try { const input = await request.json() as QuoteInput; const db = getDb(); const [rate] = await db.select().from(rateCards).where(and(eq(rateCards.customerType, input.customerType), eq(rateCards.originZoneId, input.pickupZoneId), eq(rateCards.destinationZoneId, input.dropZoneId), eq(rateCards.active, true))).orderBy(desc(rateCards.minWeightKg)).limit(1); if (!rate) return NextResponse.json({ error: 'No active rate card exists for this zone pair and order type.' }, { status: 422 }); const [surcharge] = await db.select().from(codSurcharges).where(and(eq(codSurcharges.customerType, input.customerType), eq(codSurcharges.active, true))).limit(1); return NextResponse.json({ ...calculateQuote(input, rate, surcharge?.amountPaise ?? 0), currency: 'INR', rateCardId: rate.id }); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid quote request' }, { status: 400 }); } }
