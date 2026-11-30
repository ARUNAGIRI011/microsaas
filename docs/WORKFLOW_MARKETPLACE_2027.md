# BizMate Workflow Store — 2027 Marketplace MVP

## Product direction
Sell practical business automation packages and implementation services. Do not make generative AI calls part of the default customer journey. Workflow execution must be deterministic (webhooks, schedules, rules, templates, CSV/PDF exports). LLM features, if later added, are opt-in, quota-limited, customer-paid, and disclosed.

## Initial target segments
1. Indian local service businesses: lead capture, missed-lead follow-up, appointment confirmations/reminders, review requests.
2. Micro and small businesses: quotations, invoices, payment-due reminders, daily sales reports, stock alerts.
3. E-commerce sellers: new-order notifications, shipment status, low-stock alerts, return/refund case routing.
4. Coaching centres: enquiry-to-admission pipeline, batch reminders, fee due notifications, attendance follow-up.
5. Recruiters: candidate intake, deduplication, interview scheduling, status notifications.

These are hypotheses to validate with 10–20 customer interviews and paid pilots, not guaranteed 2027 market forecasts. Recent Indian SMB research points to increased CRM workflow automation, payment-link usage, and WhatsApp communication. Sources: Zoho India SMB growth report (2026); IndiaSMEForum/META digital adoption survey (2024–25); Government of India MSME/ONDC answer (March 2026).

## Revenue model
- Downloadable workflow kit: ₹299–₹799 (proposed test pricing)
- Industry bundle: ₹1,499 (proposed)
- Guided setup: ₹2,999–₹9,999 (quoted after scope)
- Maintenance: ₹499–₹1,999/month (SLA/hosting/support scope dependent)

Gross sales are not net income. Deduct Razorpay fees, GST/taxes where applicable, hosting, WhatsApp/SMS/email provider charges, refunds and support time.

## Included MVP catalogue
- Lead-to-CRM starter workflow
- Quote / invoice and due-payment reminders (invoice calculation must use customer-supplied tax rules; do not advertise tax compliance without CA validation)
- Appointment booking and reminders
- E-commerce order and inventory alerts
- Coaching enquiry and fee follow-up
- Recruitment intake and interview scheduling

Each purchased kit should contain: workflow JSON or source files where licensing permits, README setup guide, environment-variable template without credentials, sample input/output, test checklist, troubleshooting guide, data-handling note, dependency/license inventory, version, changelog and support scope.

## Low-token / low-cost principles
- No LLM call for catalogue browsing, checkout, provisioning, file delivery, receipts, reminders, calculations or reports.
- Use static product metadata and pre-generated workflow packages.
- Use code-based transformations and validation.
- Prefer self-hostable permissively licensed components (e.g. Node.js/TypeScript, PostgreSQL, n8n alternatives under permissive licenses, or customer-owned tools).
- Any AI feature must be off by default; add explicit enablement, cost ceiling, usage meter, fallback and no silent model switch.
- Do not bundle or resell a runtime without reviewing its license. n8n's Sustainable Use License allows service delivery where the provider builds/runs workflows for clients without client editor access; customer self-service configuration, hosted access and white-labeling may require an n8n commercial license. Verify the applicable license before use.

## Payment and delivery requirements
- Create Razorpay orders server-side using server-side secret.
- Persist order and product/order line items in durable database (not process memory).
- Validate Razorpay payment signature with constant-time comparison.
- Confirm captured/paid state with Razorpay API or signed webhook; do not rely only on browser callback.
- Verify webhook signature against raw request body.
- Idempotently mark order paid and issue one entitlement/download token.
- Send Resend transactional email only after verified paid state; email contains order summary and secure, expiring download link.
- Use Resend verified sender domain. Never send secrets to browser or commit them.
- Log failure and support manual fulfilment; never mark paid based only on client redirect.
- Include terms, privacy, refund/cancellation, support contact, seller legal details and GST/tax fields after operator validation.

## Before production
1. Replace current in-memory payment persistence with Supabase/Postgres durable order + entitlement tables and RLS.
2. Revisit current demo legacy identity headers; do not use `x-user-id` for public customer authorization.
3. Implement server-side verified payment and signed webhook path for one-time product purchases, separate from current subscriptions.
4. Build signed download endpoint with single-use/expiry controls or authenticated object storage.
5. Add tests: forged signature, wrong amount/currency, unknown order, duplicate webhook, repeated verify, email provider outage, expired download, cross-user access.
6. Configure Razorpay TEST credentials, Resend API key and verified sender domain in Vercel environment variables. Resend account was checked during implementation and returned no verified domains; real customer emails therefore remain blocked until a domain is verified.
7. Deploy Preview and run test-mode purchases. Switch to Live only after legal, security, tax and operational checks.

## Success validation
Interview 10 target customers; show one working demo; seek 3 paid pilots before building more catalogue categories. Measure lead response time, no-show rate, overdue-payment recovery, stockout incidents or admin hours saved. Stop or revise a workflow if a buyer will not pay for its measured outcome.
