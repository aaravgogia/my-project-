# System design

LastmileOS is a three-surface application: customer ordering/tracking, agent execution, and an admin control room. Browser traffic reaches standard Next.js route handlers on Vercel. Customers register with email and password; passwords are salted and hashed with Node’s scrypt function, while signed, HTTP-only cookies carry short-lived user and role claims. Every sensitive route verifies the session and role on the server against the Postgres `users` record.

## Rate calculation engine

Rates are configuration, not code. Admins maintain zones, postal-code areas, B2B and B2C rate cards, and one COD fee per customer type. When a user enters pickup and drop addresses, the address service resolves each postal code against `areas`; its `zone_id` is the authoritative pricing key. The quote request calculates volumetric weight using `L × B × H / 5000`, then bills the larger of actual and volumetric weight. The engine chooses the active card for `(customer type, pickup zone, drop zone)` and the highest eligible minimum-weight band. Shipping is base charge plus the charge for weight above that band. A COD fee is added only for COD. Values are returned in paise and the selected values are copied onto the order at confirmation. This price snapshot means later rate-card edits never rewrite a confirmed commercial transaction.

## Zone detection and assignment

Postal-code-to-area assignment is deterministic and admin-auditable. An area belongs to exactly one zone; zones also retain a centre point for fallback routing. Auto-assignment first searches available agents in the pickup zone. It ranks them using Haversine distance from current agent coordinates to pickup coordinates, with active work count as a deterministic tie-breaker. The selected agent is set busy and the assignment is added to order history in one database batch. This avoids duplicate assignment within a single request. A production extension can use an outbox queue and optimistic update/version field when dispatch runs concurrently across many workers.

## Lifecycle and failure handling

Normal progression is Created, Picked Up, In Transit, Out for Delivery, and Delivered. Agents can move only through valid transitions; admins can override when resolving operational exceptions. Status changes update the current order projection and append a `tracking_events` row containing actor, role, timestamp, optional note, and optional GPS point. The append-only event table is the immutable customer timeline and operational audit record.

Failure is a first-class state, not a comment. A failed scan carries a reason and triggers email/SMS through provider adapters, with each provider attempt saved in `notifications`. The customer can request a new date only while the delivery is failed. This creates a `reschedule_requests` record, changes the order to Rescheduled, clears the previous agent, and appends a timeline event. Once approved, the order re-enters Created and the normal nearest-agent flow runs for the new attempt. This prevents a stale agent assignment from leaking into a later delivery date.

## Data and resilience

Neon Postgres stores relational operational data with indexes matching real queue and tracking queries. The design separates mutable current state (`orders`, `agents`) from immutable history and notification records. Notification delivery should run through an outbox worker in production: write the status event and notification job in one transaction, then retry external email/SMS without delaying the customer-facing status update. This preserves a reliable audit trail even if a third-party provider is temporarily unavailable.
