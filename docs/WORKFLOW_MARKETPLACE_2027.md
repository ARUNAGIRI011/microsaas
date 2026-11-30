# BizMate Daily — Free-first Daily Business Utility SaaS

## Product direction
Build one practical daily-use application for Indian micro and small businesses. It is not an AI-content generator and not primarily a workflow-template marketplace. Customers should use it every working day to manage customers, sales, bills, expenses, stock, appointments and payment follow-ups.

Core operations must work without any LLM, paid inference API, or external AI service. Use deterministic calculations, validation, templates, database queries, scheduled jobs and PDF generation. No AI feature is required for MVP.

## Target first customer
Start with solo operators and small local businesses: repair/service shops, salons, tutors/coaching operators, small retailers, freelancers and home-service providers. Validate one narrow segment before adding industry-specific complexity.

## MVP modules
1. Customer book: name, phone, email (optional), notes, interaction history.
2. Products/services: item catalogue, price, tax configuration entered by the business, SKU (optional).
3. Quotes and invoices: sequential invoice numbers, line calculations, discounts, tax lines, paid/partial/unpaid status, PDF export and print.
4. Daily cashbook: income, expenses, categories, payment method, opening/closing cash and daily summary.
5. Payment follow-up: due-date list, manual click-to-copy WhatsApp/SMS/email reminder text. Do not automate outbound WhatsApp without an approved provider and consent.
6. Inventory: stock-in/out, low-stock threshold, stock movement history.
7. Appointments/tasks: calendar, status, due reminders in-app.
8. Reports: daily sales, expenses, gross margin estimate, unpaid invoices, top items, low stock; CSV/PDF export.
9. Backup/export: customer can export their own data in CSV/PDF; provide documented backup and restore path.

## Pricing hypothesis (test, not validated market pricing)
- Free: single business, limited records or monthly invoice count, core customer book, quotes/invoices, cashbook, manual exports.
- Plus: ₹149–₹299/month, higher limits, inventory, recurring reminders, reports, multiple devices and scheduled backups.
- Pro: ₹499–₹999/month, multiple staff, role permissions, multiple branches, audit history and advanced exports.
- Setup/data-import service: one-time fee only when customers request assistance.
Do not lock customer data or basic exports behind payment. Clearly disclose limits and cancellation terms. Test willingness to pay with real local businesses before finalizing prices.

## Zero-LLM / low-cost architecture
- Frontend: existing React + Vite application.
- API: existing Express + TypeScript backend.
- Database: Supabase PostgreSQL with tenant isolation and Row Level Security.
- Authentication: Supabase Auth; do not use demo `x-user-id` headers as customer authorization.
- PDF: browser print styles or a deterministic server-side PDF library.
- Reports: SQL aggregation and TypeScript calculations.
- Reminders: in-app notifications and scheduled database jobs; email via Resend only when configured and only for transactional events.
- Payments: Razorpay only for paid plan upgrades, after robust order persistence and server verification.
- Hosting: existing Vercel project if compatible with the backend runtime; validate background jobs and persistent storage constraints.
- No LLM calls for signup, CRUD, invoice generation, calculations, reminders, reports, exports, payment or email.
- Avoid per-message/per-run paid integrations in the free tier. Prefer manual share links and customer-owned channels initially.

## Data model requirements
Tenant/business, membership, customer, product_service, invoice, invoice_line, payment, expense, stock_movement, appointment, reminder, subscription, audit_event. Every tenant-owned row must carry tenant_id. Enforce RLS and test cross-tenant isolation. Store money as integer paise or exact decimal, never binary floating point. Invoice numbering must be concurrency-safe and unique per business/financial period.

## Security and operational requirements
- Server-side authorization on every tenant resource; RLS as defense in depth.
- Validate inputs and enforce ownership for all read/write/export operations.
- Rate limit auth, exports and public endpoints; protect against IDOR and mass assignment.
- Keep Razorpay keys, Supabase service role key and Resend API key server-only.
- Payment status must be derived from verified Razorpay API/webhook events, not client redirects.
- Idempotent payment/webhook processing and durable event audit.
- Email delivery failures must not undo successful payments; retry and show operator status.
- Privacy notice, data retention/deletion, export, refund policy and support contact before launch.
- Tax/GST calculations must be configurable and reviewed by a qualified Indian tax professional; do not claim GST compliance without validation.

## Launch sequence
1. Interview 10 small businesses in one segment and observe their current billing/cashbook workflow.
2. Build the free core: customer book, items/services, quotes/invoices, cashbook and PDF/CSV export.
3. Pilot with 3–5 businesses; observe daily use and record feature requests.
4. Add inventory and payment follow-up based on actual usage.
5. Add paid tiers only after users repeatedly use the free product and identify a limit they will pay to remove.
6. Implement Razorpay subscriptions, receipts and cancellation handling.
7. Verify Resend sender domain before sending customer emails. Current connected Resend account check returned no verified domains, so production sender setup is pending.
8. Security-test tenant isolation, invoice concurrency, backup/restore, payment replay, email retry and data export before public launch.

## Success metrics
Activation: first customer + first invoice created. Weekly active businesses. Invoices per active business. Cashbook entries per week. 4-week retention. Free-to-paid conversion. Support minutes per account. Gross margin after hosting, payment fees, email, tax, refunds and support. Do not treat registrations as product-market fit.

## Out of scope for MVP
LLM/chatbot/content generation, AI agents, paid image/video generation, customer-facing n8n editor, complex accounting/tax filing, automated WhatsApp messaging, payroll, banking integrations and multi-country tax handling.
