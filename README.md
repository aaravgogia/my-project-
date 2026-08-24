# LastmileOS

A delivery-management platform for zone-aware quotes, dispatch, status tracking, and failed-delivery recovery. The included dashboard is a polished operations demo; the route handlers and D1 schema provide the production backend contract.

## Quick start

1. Install Node 22.13+ and run `npm install`.
2. Copy `.env.example` to `.env.local` and add Resend/Twilio credentials if notifications should leave the queue.
3. Run `npm run db:generate`, apply the generated D1 migration, then seed zones, areas, rate cards, users, and agents.
4. Run `npm run dev` and open `http://localhost:3000`.

For a Sites deployment, retain `.openai/hosting.json` (it declares the `DB` D1 binding), set runtime variables in the hosting dashboard, then publish through the configured Sites flow.

## Roles

| Role | Allowed actions |
| --- | --- |
| Customer | Register/sign in, quote and place own orders, view tracking, request a new date after failure. |
| Delivery agent | View assigned jobs and perform valid lifecycle updates. |
| Admin | Manage zones, areas, rates and COD fees; create for a customer, set any status, and manually/automatically assign. |

The app uses the hosting identity header for sign-in and maps `auth_subject` to the `users` table. All authorization checks live in server handlers; the role selector in the demo UI is presentation-only.

## Rate calculation

1. Resolve pickup and drop postal codes through `areas` to their zones.
2. Calculate volumetric kg as `length_cm × breadth_cm × height_cm ÷ 5000`.
3. Bill `max(actual_weight_kg, volumetric_weight_kg)`.
4. Select an active `rate_cards` record using customer type plus origin and destination zone; choose the highest applicable `min_weight_kg` band.
5. Calculate shipping in paise: `base_charge + max(0, billable - min_weight) × per_kg`.
6. Add the active order-type COD fee only when payment type is `cod`.

Amounts, zones, areas, rate bands, and COD fees are stored in D1—there are no production pricing constants in the engine.

## API reference

| Endpoint | Role | Purpose |
| --- | --- | --- |
| `POST /api/quotes` | public/authenticated | Returns a quote before confirmation. Supply dimensions, actual kg, B2B/B2C, prepaid/COD, and both zone IDs. |
| `POST /api/orders/:id/auto-assign` | admin | Assigns the closest available agent in the pickup zone; uses Haversine distance then active load. |
| `POST /api/orders/:id/status` | agent/admin | Enforces the lifecycle and appends an immutable tracking event. Admin can override. |
| `POST /api/orders/:id/reschedule` | customer/admin | Accepts a requested date only after a failure; clears assignment and appends a history event. |

Sample quote payload:

```json
{"pickupZoneId":"zone-w1","dropZoneId":"zone-e2","lengthCm":32,"breadthCm":24,"heightCm":18,"actualWeightKg":1.8,"customerType":"B2C","paymentType":"cod"}
```

## Database schema

`users` and `agents` model access and agent availability/location. `zones` and `areas` resolve addresses. `rate_cards` and `cod_surcharges` are admin-managed commercial configuration. `orders` saves the price snapshot used at confirmation. `tracking_events` is append-only history. `reschedule_requests` records customer recovery requests, while `notifications` supplies an auditable email/SMS delivery log.

Useful indexes cover postal-code lookups, quote-card lookups, customer tracking, status/zone filtering, agent queues, and chronological order histories. Drizzle schema is in `db/schema.ts`.

## Notification integration

`lib/notifications.ts` is a provider adapter for Resend email and Twilio SMS. On every status transition, invoke it from the transaction/outbox worker and persist one `notifications` row per channel. If credentials are absent, email remains queued rather than silently pretending to send.

## Delivery lifecycle

`created → picked_up → in_transit → out_for_delivery → delivered`, with `failed` allowed from each in-flight state. A failed order can become `rescheduled`, then return to `created` after approval and auto-assignment. Every action appends to `tracking_events`; historical rows are never updated or deleted.
