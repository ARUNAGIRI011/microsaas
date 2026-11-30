# JobMate India — Configurable Open-Source Workflow Recipes

These are implementation recipes for Activepieces Community Edition (MIT core) or an equivalent self-hosted scheduler. They are not represented as pre-tested importable flow files. Build each in a private operator-managed Activepieces instance using only MIT/community pieces. Confirm each connector's own licence, API terms and pricing before production use.

## Workflow 01 — Application follow-up reminder
**Trigger:** Scheduled every 15 minutes.
**Query:** reminders where status = 'pending', due_at <= now(), and notification_sent_at is null.
**Steps:**
1. Load due reminder and related application, scoped to its owner.
2. Check idempotency_key; skip if already delivered.
3. Create in-app notification.
4. If email consent and verified address exist, send transactional email through configured provider.
5. Mark sent only after provider acceptance; retry transient failures with exponential backoff.
6. Record audit event.
**No paid messaging by default:** email provider cost may apply; in-app notification is free.

## Workflow 02 — Interview / assessment reminder
**Trigger:** Scheduled daily at 08:00 in the user's timezone.
**Query:** upcoming application_events / reminders in the next 24 hours.
**Steps:** create in-app reminder; optionally email; mark delivery idempotently.
**User control:** timezone, reminder lead time, channel preferences and quiet hours.

## Workflow 03 — Job description keyword comparison
**Trigger:** User pastes a job description and chooses a saved resume.
**Steps:** normalise text; extract keyword phrases using deterministic tokenisation and stop-word filtering; compare against resume sections; show matched and missing terms; let user edit. Never auto-add a skill or claim not supplied by the user.
**Execution:** synchronous TypeScript function; no workflow SaaS or LLM required.

## Workflow 04 — Resume export and quality check
**Trigger:** User clicks "Check resume" or "Export PDF".
**Steps:** validate required sections; flag missing contact fields; detect likely multi-column/table layout where possible; check date consistency; render preview; open print stylesheet; record export event.
**Caution:** no ATS score can guarantee how a specific employer's ATS will parse a file.

## Workflow 05 — Weekly job-search digest
**Trigger:** Monday 08:00 local time, if user opted in.
**Steps:** count applications by stage; list upcoming interviews and overdue follow-ups; show applications with no update for 7+ days; send one concise digest.
**Privacy:** user can disable it at any time.

## Workflow 06 — Subscription lifecycle
**Trigger:** verified Razorpay webhook.
**Steps:** verify signature against raw request body; validate event and subscription; deduplicate by provider event ID; update subscription state; grant/revoke premium entitlements; write audit record; send receipt/renewal notice after persistence.
**Never:** grant access from a browser redirect or unverified callback.

## Recommended workflow configuration model
Store workflow settings in the SaaS database rather than allowing customers to edit arbitrary automation code:
- enabled
- trigger_type
- schedule / timezone
- reminder_lead_hours
- channel_preferences
- quiet_hours
- retry_policy
- template_id
- last_run_at / last_error
This gives users easy configuration without exposing Activepieces credentials, arbitrary HTTP actions or the workflow editor.

## Activepieces deployment notes
- Use the MIT Community Edition only; Activepieces documentation states Enterprise/cloud features are under a commercial licence.
- Keep the automation editor private to JobMate operators; do not offer it as a customer-facing embedded workflow builder unless the vendor confirms the required commercial rights.
- Use a separate service account and secret store; never place provider secrets in browser code.
- Protect webhook endpoints with signature validation, replay protection and rate limits.
- Keep PII out of workflow logs; redact resume text, phone numbers and email addresses.
- Use a queue/outbox table to avoid losing reminders if the workflow runner is unavailable.
