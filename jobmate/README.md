# JobMate India prototype

A standalone React + Vite prototype for an India-first personal job-search workspace.

## Run locally

```bash
cd jobmate
npm install
npm run dev
```

Build:

```bash
npm run build
npm run preview
```

## Current prototype features

- Dashboard with application pipeline, follow-up count and resume checklist.
- Resume editor with one-column print stylesheet and browser PDF export.
- Deterministic resume completeness/readability checklist.
- Paste a job description to compare keywords against resume text.
- Add, search, filter and update job applications.
- Follow-up date tracking and CSV export.
- Workflow recipe overview for reminders, interview alerts and weekly digest.
- Browser-local autosave using localStorage.

## Important prototype limitations

This is a frontend prototype only. Data is stored in the current browser profile and is not synced, backed up, or protected by server-side authentication. Do not enter sensitive personal information or use it as a production resume vault. Multi-device sync, Supabase Auth, PostgreSQL RLS, private file storage, real scheduled notifications, Razorpay subscriptions and account deletion are not implemented yet.

The ATS checklist is a basic formatting and content checklist. It does not simulate a particular employer's ATS and cannot guarantee shortlisting or parsing results. Users must verify that every resume claim is true.

## Open-source integration plan

See:
- `../docs/JOBMATE_INDIA_PRODUCT_SPEC.md`
- `../docs/JOBMATE_INDIA_WORKFLOWS.md`

Planned candidates:
- OpenResume (AGPL-3.0): resume builder/parser base, only after AGPL compliance review.
- mquadros/job-tracker (MIT): tracker reference / possible fork after security review.
- Activepieces Community Edition (MIT core): private operator-managed notification workflows. Enterprise features have separate commercial licensing.

Do not expose the Activepieces editor to customers or ship AGPL-derived code without a licence compliance review.
