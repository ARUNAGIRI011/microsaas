# JobMate India

India-first job-search SaaS for individual job seekers, with optional career-centre workspaces.

## Stack

- React + TypeScript + Vite frontend.
- Node.js + Express 5 REST API.
- Supabase Auth for email/password and Google OAuth (Google provider must be enabled in Supabase).
- Supabase PostgreSQL with workspace tenancy and RLS migration.
- Private Supabase Storage bucket for PDF/DOC/DOCX resume uploads (15 MB limit, file-signature validation and short-lived signed download URLs).
- Razorpay Subscriptions API for INR recurring billing, with signature-verified and idempotent webhooks.
- Activepieces Community Edition as a separately hosted, operator-managed workflow engine (planned integration).

## Local setup

1. Copy .env.example to .env.
2. Configure an ACTIVE Supabase project and its URL, publishable/anon key and server-only service-role key.
3. Apply supabase/migrations/202611300001_jobmate_saas.sql to that project after reviewing it.
4. In Supabase Auth, configure the site URL, email confirmation and redirect URLs. Enable Google OAuth only if you have configured its provider credentials.
5. Create a monthly ₹199 per-seat Razorpay plan in the Razorpay Dashboard and set its plan ID and API/webhook secrets in .env.
6. Configure a Razorpay webhook pointing to /api/webhooks/razorpay. Subscribe to subscription lifecycle events.
7. Install and run:

   npm install
   npm run dev

Vite runs on port 5173 and proxies /api to the Node API on port 4000. Run npm run typecheck and npm run build before deploying. The repository root TypeScript configuration excludes this standalone project; JobMate has its own frontend and Node API typecheck configurations.

## Environment

See .env.example. VITE_ variables are browser-visible; only the Supabase publishable/anon key belongs there. SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY), RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are server-only secrets. Never commit .env.

## Current implemented flows

- Supabase email/password sign-up and sign-in; Google OAuth UI is included and requires provider setup.
- Authenticated bootstrap creates a personal workspace for a new account.
- Workspace creation and switching for career-centre tenants.
- Resume content autosaves to Supabase PostgreSQL.
- Job applications are created, listed, updated and deleted through the Node API.
- Free plan enforces a 30-application cap per workspace/user.
- Pro-only private PDF/DOC/DOCX upload, 15 MB cap, signed 60-second download URLs and delete.
- ₹199/member/month Pro plan checkout link creation through Razorpay Subscriptions; quantity is calculated from workspace membership at checkout. Seat changes are not yet reconciled automatically.
- Razorpay webhook signature validation, event-id deduplication and subscription-state synchronization.
- Career-centre workspace membership and invitations through Supabase Auth.
- Plan & billing UI, basic resume checklist, keyword comparison, print-to-PDF and CSV export.

## Multi-tenant model

- Personal workspace for an individual.
- Career-centre workspace type for a coaching/training organisation.
- Workspace roles: owner, admin, counsellor and member.
- Each tenant-owned table carries workspace_id. API routes verify Supabase Auth JWT and workspace membership before service-role database operations.
- RLS is enabled on public application tables and private resume object paths are scoped by workspace membership.

The current UI supports creating and switching workspaces. Member invitation, student/client rosters, counsellor assignment, role-management screens and shared centre reporting are not yet implemented.

## Open-source components

- Standard SaaS Starter (MIT): architecture/reference for Supabase, Razorpay, webhook and admin patterns. Its Next.js/Drizzle/Bun stack is not a drop-in for this Vite + Express codebase.
- Activepieces Community Edition core (MIT): use as a separately hosted automation engine. Enterprise capabilities are commercially licensed; do not expose Enterprise-only embedded builders, multi-tenancy or governance features without a valid licence.
- JobMate's own tenant, billing and role tables are in the Supabase migration.

## CI validation

The `JobMate CI` GitHub Actions workflow has passed on the current branch head (`18ff773c5586aff747810168e125cb9a0a74e8ad`): `npm install`, frontend/backend `npm run typecheck`, and `npm run build` completed successfully in GitHub Actions. This is a code-build result, not a live Supabase integration or end-to-end production test.

## Important limitations / release gates

- The connected Supabase projects visible to the integration are INACTIVE. The migration has not been applied to a live database. Do not restore or incur project charges without approval.
- Razorpay integration is not live until real/test keys, a Razorpay plan ID and webhook secret are configured. The server creates a subscription link; access is granted only after a valid lifecycle webhook.
- DOCX/PDF content extraction, multiple resume versions, interview calendar, scheduled reminders, Activepieces flow wiring, account deletion/export and platform admin analytics remain to be implemented.
- Rate limiting currently uses in-memory express-rate-limit. Use a distributed store (for example Redis) before running multiple API instances.
- The API uses Supabase service-role credentials; this bypasses RLS. Every API route must continue to verify the caller and constrain every query by the authenticated user and workspace. Do not add unscoped service-role CRUD.
- The ATS checklist is a basic document completeness/readability checklist, not an employer ATS simulator or a promise of interview selection.
- Not production-ready until database, tenant-isolation, webhook, upload, backup, privacy, security and end-to-end tests pass.

## Deployment topology

- Frontend: Vercel or another static/Vite host.
- API: Node 22+/24 service on Render, Railway or Fly.io.
- Database/Auth/Storage: Supabase.
- Billing: Razorpay.
- Automation: self-hosted Activepieces Community Edition.

Configure APP_ORIGINS to the exact production frontend origin(s). Set VITE_API_BASE_URL if the API is on a different origin, and configure CORS accordingly.
