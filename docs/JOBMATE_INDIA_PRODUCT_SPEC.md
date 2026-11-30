# JobMate India — Product Specification (2027)

## Product promise
A low-cost, mobile-first job-search workspace for Indian students, freshers and working professionals: create a clean single-column resume, check basic ATS readability, tailor a copy for each job using truthful keyword guidance, and track every application through follow-ups and interviews.

Do not promise "100% ATS pass", guaranteed interviews, automatic job placement, or fabricated experience. ATS products differ; the checker reports formatting and keyword signals only.

## Target user
- Indian college students, freshers, career switchers and professionals.
- Mobile-first users; responsive PWA-ready UI.
- English-first in MVP, with Tamil/Hindi UI translation planned.
- Personal workspace, not a recruiter ATS.

## MVP modules
1. **Profile vault**: contact details, summary, skills, education, projects, experience and certifications.
2. **Resume builder**: one-column, text-first templates; section ordering; preview; print-to-PDF; export DOCX later.
3. **Resume readability check**: required sections, contact details, headings, dates, text density, links, and single-column/graphics warning.
4. **Job description match**: paste a job description; deterministic keyword extraction; show matched/missing terms; user decides which truthful skills to add. No invented achievements.
5. **Application tracker**: company, role, job URL, location, salary range, source, date applied, status, next follow-up, notes and resume version used.
6. **Pipeline board**: Saved → Preparing → Applied → Assessment → Interview → Offer → Rejected / Withdrawn.
7. **Follow-up workflow**: reminders for application follow-up, interview, assessment deadline and recruiter response.
8. **Interview preparation**: user-entered questions, notes and round history.
9. **Exports**: resume PDF via print stylesheet; applications CSV; personal data export and account deletion.

## Proposed open-source components and licence checks
| Component | Intended use | Licence / constraints |
|---|---|---|
| OpenResume (xitanggg/open-resume) | Resume builder/parser reference or integrated service | AGPL-3.0. If modified and offered over a network, obtain legal review of AGPL §13 source-offer obligations; publish corresponding source as required. Do not rebrand as original work. |
| mquadros/job-tracker | Job application tracking reference / possible fork | MIT. Preserve copyright and licence notice; audit its auth, uploads and dependencies before reuse. |
| Activepieces Community Edition | Operator-managed reminder and notification workflows | MIT core; Enterprise/cloud features are commercially licensed. Do not expose paid/EE features or embed its builder for customers without written licence confirmation. |
| PostgreSQL / Supabase | User profile, jobs, reminders and subscriptions | PostgreSQL permissive licence; Supabase service terms and pricing apply. |

Open-source projects are components, not a substitute for security review. Pin exact upstream commits/releases, preserve NOTICE/LICENSE files, maintain a third-party software inventory, scan dependencies and publish source changes where the applicable licence requires it.

## Commercial differentiation for India
- ₹199/month target price hypothesis; annual plan test at ₹999/year.
- INR salary ranges, Indian phone format, Indian date conventions and city/remote/hybrid fields.
- Resume variants for IT, BPO, sales, operations, finance, manufacturing and freshers.
- Simple explanations in Tamil/Hindi later; resume output remains in the user's chosen professional language.
- Low-bandwidth interface, autosave, mobile editing, no mandatory AI key.
- Job application tracker with reminders and follow-up message templates.
- Privacy-first: never sell resumes, never use resumes to train models, provide delete/export controls.

## Pricing hypothesis
- Free: one active resume, up to 10 tracked applications, manual export.
- Premium: ₹199/month or test ₹999/year; multiple resume versions, unlimited application tracking, reminders, job-description keyword comparison, CSV export and interview notes.
- Do not charge for basic resume data export or account deletion.
- Validate willingness to pay before implementing recurring billing.

## Architecture target
- Frontend: React + TypeScript + Vite PWA.
- API: Node.js + Express (existing repository stack).
- Auth + DB: Supabase Auth + PostgreSQL, tenant isolation through user_id RLS.
- File storage: private Supabase Storage bucket; signed short-lived download URLs; malware/type/size validation.
- Resume parsing: OpenResume parser (AGPL compliance) or separately implemented parser after evaluating PDF.js / mammoth.js; extracted content must be user-reviewed.
- PDF: browser print CSS initially; deterministic renderer later.
- Workflow: Activepieces self-hosted for operator-owned notifications OR an internal PostgreSQL-backed job queue. All workflow actions must be idempotent.
- Payments: Razorpay subscription only after durable subscription state and verified webhook handling.
- No paid LLM dependency. Optional local inference can be explored later but is not an MVP dependency.

## Core data model
- profiles(user_id, name, email, phone, city, headline, summary, preferences)
- resumes(id, user_id, title, content_json, created_at, updated_at)
- resume_versions(id, resume_id, version_name, content_json, exported_at)
- job_applications(id, user_id, company, role, location, job_url, source, salary_min, salary_max, status, applied_at, next_action_at, notes, resume_version_id)
- application_events(id, application_id, user_id, event_type, event_at, notes)
- reminders(id, user_id, application_id, reminder_type, due_at, status, idempotency_key)
- subscriptions(user_id, provider_customer_id, provider_subscription_id, status, plan, current_period_end)
- audit_events(user_id, action, resource_type, resource_id, created_at)

Every query must be scoped to authenticated user_id and enforced by PostgreSQL RLS. Never trust a client-supplied user_id. Resume files are private. Use strict upload allowlists, file size limits, antivirus scanning where supported, and signed URLs.

## ATS checker rules
- Single-column layout; no tables, text boxes, decorative icons or image-only text.
- Use conventional headings: Summary, Skills, Experience, Education, Projects, Certifications.
- Keep contact details in the document body, not only header/footer.
- Use consistent dates and reverse chronological experience.
- Check selectable text after PDF export; recommend DOCX if the employer requests it.
- Keyword comparison is literal/normalised matching, not a proprietary ATS simulation.
- Never alter facts, inflate years of experience, invent skills, or fabricate metrics.

## Release gates
1. Prototype: local-only profile/resume editor and job tracker.
2. Alpha: Supabase Auth, PostgreSQL RLS, export, reminders.
3. Closed beta: 20–30 Indian job seekers; observe resume completion, weekly tracking, reminder usage and retention.
4. Paid pilot: test ₹199/month and ₹999/year with real users.
5. Public launch only after security tests, backup/restore, privacy policy, billing webhook verification and deletion/export checks.

## Success metrics
Resume completed; first job added; weekly active job seekers; applications tracked per active user; follow-up reminders completed; 4-week retention; paid conversion; refund rate; support cost; cost per active user.

## Out of scope for MVP
Automated scraping of LinkedIn/Naukri/Indeed; auto-applying to jobs; recruiter data harvesting; paid LLM resume generation; job placement guarantees; background checks; payroll; visa/legal advice.
