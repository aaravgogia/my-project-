# LastmileOS — Delivery Management Platform

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20App-315fee?style=for-the-badge)](https://my-project-lovat-mu-83.vercel.app/)

## [View the live application →](https://my-project-lovat-mu-83.vercel.app/)

LastmileOS is a full-stack last-mile delivery operations platform. It provides zone-aware quotes, B2B/B2C rate cards, COD pricing, nearest-agent assignment, delivery tracking, failed-delivery recovery, and notification-provider hooks.

## Features

- Zone/area configuration with postal-code resolution
- Configurable intra/inter-zone B2B and B2C rate cards
- Volumetric billing: `L × B × H ÷ 5000`; higher of actual or volumetric weight is billed
- Configurable COD surcharge by order type
- Customer/admin ordering and price preview before confirmation
- Nearest available agent assignment using Haversine distance and active load
- Role-aware API authorization for customer, agent, and admin roles
- Immutable tracking-event history, failure recovery, and rescheduling
- Resend email and Twilio SMS provider adapter

## Run on another machine

### Prerequisites

- Git 2.40 or later
- Node.js **22.13+** (Node 22 LTS recommended)
- npm 10+

### Setup

```bash
git clone <your-github-repository-url>
cd lastmileos-delivery-tracker
npm ci
```

Create a local environment file:

```bash
# macOS/Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Start the application:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For the full API, create a Neon Postgres integration in Vercel, set `DATABASE_URL` and `SESSION_SECRET`, apply the included migration, and seed business configuration.

### Database setup

The initial Postgres migration is checked in at `drizzle/0001_initial.sql`. Apply it to your Neon database, then seed:

1. An admin, a customer, and an agent in `users`.
2. Zones and postal-code areas.
3. B2B and B2C rate cards for every required zone pair.
4. COD surcharges for B2B and B2C.
5. Agent coordinates, availability, and current zone.

The Drizzle data model is in `db/schema.ts`. To generate future migrations after schema changes:

```bash
npm run db:generate
```

### Verify the install

```bash
npm run lint
npm run build
```

## Environment variables

| Variable | Required | Use |
| --- | --- | --- |
| `RESEND_API_KEY` | No | Sends customer status emails through Resend. |
| `TWILIO_ACCOUNT_SID` | No | Twilio account ID for SMS. |
| `TWILIO_AUTH_TOKEN` | No | Twilio credential for SMS. |
| `TWILIO_FROM_NUMBER` | No | Twilio sender number. |
| `APP_BASE_URL` | No | Public URL used by notification links. |

Without provider credentials, notifications remain auditable as queued instead of pretending they were delivered.

## Rate calculation

1. Resolve pickup and drop postal codes through `areas` to configured zones.
2. Calculate volumetric kg: `length_cm × breadth_cm × height_cm ÷ 5000`.
3. Bill `max(actual_weight_kg, volumetric_weight_kg)`.
4. Select the active B2B/B2C card by origin and destination zone. The highest applicable weight band wins.
5. Calculate shipping: `base_charge + max(0, billable_weight - min_weight) × per_kg`.
6. Add a COD fee only for `cod` payment.

All amounts are calculated and stored in paise. A confirmed order saves a price snapshot, so later rate edits do not affect historic charges.

## API

| Endpoint | Role | Purpose |
| --- | --- | --- |
| `POST /api/quotes` | quote flow | Calculates a pre-confirmation quote. |
| `POST /api/orders` | customer/admin | Creates an order and can auto-assign an agent. |
| `POST /api/orders/:id/auto-assign` | admin | Chooses the closest available pickup-zone agent. |
| `POST /api/orders/:id/status` | agent/admin | Performs a lifecycle update and appends tracking history. |
| `POST /api/orders/:id/reschedule` | customer/admin | Records a requested date after failed delivery. |

Example quote payload:

```json
{"pickupZoneId":"zone-w1","dropZoneId":"zone-e2","lengthCm":32,"breadthCm":24,"heightCm":18,"actualWeightKg":1.8,"customerType":"B2C","paymentType":"cod"}
```

## Authorization and lifecycle

Hosting identity maps to `users.auth_subject`; role checks are enforced on the server. The UI role control illustrates personas only.

Normal lifecycle: `created → picked_up → in_transit → out_for_delivery → delivered`.

A live order may transition to `failed`. A customer can request a new date, moving it to `rescheduled`, clearing its existing agent, and appending a permanent tracking event. After approval it returns to `created` and follows normal assignment.

## Project structure

```text
app/                 Dashboard and API route handlers
db/schema.ts         Drizzle Postgres data model
drizzle/             Checked-in database migration
lib/rate-engine.ts   Volumetric pricing and distance calculations
lib/notifications.ts Email/SMS provider adapter
SYSTEM_DESIGN.md     Architecture write-up
```

## Deployment

Import the GitHub repository into Vercel, install the Neon Postgres Marketplace integration, set the values from `.env.example`, apply `drizzle/0001_initial.sql`, and deploy. Vercel auto-detects the standard Next.js build.
