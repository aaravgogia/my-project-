# System Design — LastmileOS

LastmileOS is a Vercel-hosted Next.js application with three role-based surfaces: customers create and track shipments, delivery agents execute assigned jobs, and administrators configure the network and resolve exceptions. Server-side route handlers enforce authorization; credentials are salted and hashed with Node scrypt, and a signed, HTTP-only session cookie contains the authenticated user and role. Operational data is stored in Neon Postgres through Drizzle ORM. The model deliberately separates mutable current state (`orders`, `agents`) from append-only operational evidence (`tracking_events`, `notifications`, and `reschedule_requests`).

## Rate calculation engine

Pricing is data-driven, never hardcoded. Administrators configure delivery zones, postal-code areas, independent B2B/B2C rate cards, and COD surcharge records. A rate card has an origin zone, destination zone, customer type, minimum-weight band, base charge, per-kilogram amount, active flag, and update timestamp. This supports both intra-zone and inter-zone pricing without special-case code: an intra-zone shipment simply has the same origin and destination zone.

At quote time, the system resolves both address postal codes, then calculates volumetric weight as `length × breadth × height ÷ 5000`. The billable weight is `max(actual weight, volumetric weight)`. It selects the active card matching `(B2B/B2C, origin zone, destination zone)` and takes the highest applicable `minimum weight` band. The shipping price is:

`base charge + max(0, billable weight − minimum weight) × per-kg charge`

If payment type is COD, the active surcharge for the selected customer type is added. All currency values are handled in paise to avoid floating-point currency errors. When an order is confirmed, the resulting volumetric weight, billable weight, shipping charge, COD surcharge, and total are copied to the order. That immutable price snapshot ensures rate-card edits affect future quotes only, preserving financial auditability.

## Zone detection approach

Zone detection uses a deterministic postal-code mapping rather than ambiguous address text matching. Each `area` has one unique postal code and belongs to exactly one `zone`; an active-area lookup therefore returns a stable pickup and drop zone for pricing, filtering, and dispatch. Administrators can change the mapping when operations expand, and inactive records prevent accidental use of retired service areas. A zone also stores a centre latitude/longitude for reporting and possible routing fallbacks.

The API rejects a quote or order if either postal code has no active area mapping. This is intentional: silently guessing a zone would create incorrect prices and dispatch decisions. Indexes on `areas.postal_code`, rate-card lookup fields, and order status/zone queries keep these frequent operational reads efficient.

## Auto-assignment logic

An admin can assign an agent manually or call auto-assignment. The auto-assignment flow first limits candidates to agents who are `available` and currently in the pickup zone. This preserves local service coverage and avoids assigning an agent from an unrelated operating area. Candidates are ranked by Haversine distance between their last reported location and the pickup coordinate. Active workload is the deterministic tie-breaker, so the closest agent is selected while avoiding needless concentration of work.

The assignment update marks the chosen agent busy, increments active load, stores the agent on the order, and appends a tracking event in one database batch. The event records that the assignment was automatic, who initiated it, the timestamp, and the measured distance. A larger deployment can add a job queue plus row-version checks to protect against simultaneous dispatch workers, but the present design already makes the decision observable and replayable.

## Delivery lifecycle and failed-delivery handling

The normal lifecycle is `created → picked_up → in_transit → out_for_delivery → delivered`. Agents may only take valid next transitions for their own assigned orders; administrators may override a status when handling an operational exception. Every status change updates the order projection and creates a new `tracking_events` row with the actor, role, timestamp, optional note, and optional coordinates. Tracking history is never edited or deleted, so the customer timeline is also an audit log.

`failed` is a first-class status, not free text. The failure reason is saved on the order, and the notification adapter prepares email and SMS updates through Resend and Twilio while logging channel delivery state. Only a failed order may be rescheduled. A reschedule request captures the requested date, requester, and reason; the order becomes `rescheduled`, its existing agent assignment is cleared, and a new immutable event is written. Once the new date is approved, the order returns to `created` and runs through normal nearest-agent assignment. Clearing the prior agent prevents an old delivery attempt from leaking into the new one and makes every attempt traceable.
