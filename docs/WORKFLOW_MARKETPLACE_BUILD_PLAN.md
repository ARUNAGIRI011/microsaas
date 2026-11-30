# Workflow Market MVP — Engineering Handoff

This branch adds the product strategy document at `docs/WORKFLOW_MARKETPLACE_2027.md`.

## Recommended build sequence
### Milestone A — commercial validation (before coding checkout)
- Build a static catalogue page with 6 workflow packs.
- Provide a live demonstration for lead follow-up and appointment reminders.
- Add a contact / request-customization form.
- Record customer problem, current workaround, willingness to pay and preferred stack.
- Do not use generative AI or pay for external inference in these flows.

### Milestone B — paid digital delivery
- Add durable Supabase tables for products, orders, payment events, entitlements, and download audit events.
- One-time Razorpay order creation, server-verified capture state, raw-body webhook signature verification, idempotency.
- Resend receipt and signed expiring package link only after backend payment confirmation.
- Admin view: product sales, gross receipts, failed email deliveries, refunds, downloads.
- Add one workflow bundle ZIP with setup guide and sample data.

### Milestone C — implementation services
- Customers select a workflow pack and request installation.
- Admin manually scopes integrations and quotes implementation.
- Deploy into a client-owned environment or provide managed service only after reviewing each dependency's commercial licence.
- Maintenance plans need explicit uptime, support and data-retention commitments.

## Technical rules
- Keep the existing React + Vite frontend and Express API.
- Do not reuse demo `x-user-id` identity for customer commerce or file access.
- Keep Razorpay secret, Resend key and Supabase service role key server-only.
- Store download files in private object storage; generate short-lived signed links.
- Payment status is derived from verified provider events / provider API, never from a query parameter or browser redirect.
- Email outage must not reverse a successful payment; queue/retry delivery with idempotency and provide admin retry.
- No AI call for CRUD, routing, validation, catalogue, checkout, emails, file delivery, reminders or reporting.
- AI add-ons require explicit toggle, per-user/month budget, maximum output limits and transparent usage costs.

## QA acceptance
- Test order amount and currency are fixed from server-side product catalog.
- Invalid HMAC or webhook timestamp/replay is rejected.
- Repeated webhook/verification does not create duplicate entitlements.
- An order cannot access a different product or another buyer's download.
- Signed links expire and have bounded download count.
- Email is queued after paid state and retries safely.
- Missing Resend domain/API key produces an operator-visible delivery error and no fake sent status.
- Razorpay test mode end-to-end before live mode.
