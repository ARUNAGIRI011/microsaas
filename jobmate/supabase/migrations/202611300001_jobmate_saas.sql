-- JobMate India multi-tenant SaaS foundation. Review before applying to the target project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  slug text not null unique,
  workspace_type text not null default 'personal' check (workspace_type in ('personal','career_center')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','counsellor','member')),
  created_at timestamptz not null default now(),
  unique (workspace_id,user_id)
);
create index if not exists workspace_members_user_idx on public.workspace_members(user_id);
create index if not exists workspace_members_workspace_idx on public.workspace_members(workspace_id);

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'My Resume',
  content jsonb not null default '{}'::jsonb,
  storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists resumes_workspace_user_unique on public.resumes(workspace_id,user_id);

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  company text not null check (char_length(company) between 1 and 180),
  role text not null check (char_length(role) between 1 and 180),
  location text, source text, url text,
  stage text not null default 'Saved' check (stage in ('Saved','Preparing','Applied','Assessment','Interview','Offer','Rejected','Withdrawn')),
  applied_at date not null default current_date,
  follow_up date, notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists applications_tenant_user_idx on public.job_applications(workspace_id,user_id);
create index if not exists applications_follow_up_idx on public.job_applications(workspace_id,follow_up) where follow_up is not null;

create table if not exists public.subscription_plans (
  code text primary key,
  name text not null,
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  billing_interval text not null check (billing_interval in ('month','year','none')),
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.subscription_plans (code,name,amount_paise,currency,billing_interval,features)
values
 ('free','Free',0,'INR','none','{"resume_versions":1,"applications":30,"job_match":true,"csv_export":true,"file_upload":false}'::jsonb),
 ('pro_monthly','JobMate Pro',19900,'INR','month','{"resume_versions":1,"applications":-1,"job_match":true,"csv_export":true,"file_upload":true}'::jsonb)
on conflict (code) do update set name=excluded.name,amount_paise=excluded.amount_paise,billing_interval=excluded.billing_interval,features=excluded.features;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  provider text not null check (provider in ('razorpay')),
  provider_subscription_id text not null unique,
  status text not null default 'created',
  quantity integer not null default 1 check (quantity >= 1),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_workspace_idx on public.subscriptions(workspace_id,updated_at desc);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  received_at timestamptz not null default now(),
  unique(provider,event_id)
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource_type text,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_events_tenant_created_idx on public.audit_events(workspace_id,created_at desc);

-- RLS is enabled on every exposed public table.
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.resumes enable row level security;
alter table public.job_applications enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.audit_events enable row level security;

-- This app accesses application tables through the authenticated Node API only.
-- Revoke direct browser table privileges; the server secret key is never shipped to the client.
revoke all on table public.profiles from anon, authenticated;
revoke all on table public.workspaces from anon, authenticated;
revoke all on table public.workspace_members from anon, authenticated;
revoke all on table public.resumes from anon, authenticated;
revoke all on table public.job_applications from anon, authenticated;
revoke all on table public.subscription_plans from anon, authenticated;
revoke all on table public.subscriptions from anon, authenticated;
revoke all on table public.webhook_events from anon, authenticated;
revoke all on table public.audit_events from anon, authenticated;

drop policy if exists "profile self select" on public.profiles;
create policy "profile self select" on public.profiles for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "profile self insert" on public.profiles;
create policy "profile self insert" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "profile self update" on public.profiles;
create policy "profile self update" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Members can read their own membership row. Membership writes are server-only.
drop policy if exists "members see own membership" on public.workspace_members;
create policy "members see own membership" on public.workspace_members for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "workspace member reads workspace" on public.workspaces;
create policy "workspace member reads workspace" on public.workspaces for select to authenticated
using (exists (select 1 from public.workspace_members m where m.workspace_id = workspaces.id and m.user_id = (select auth.uid())));
drop policy if exists "workspace owner updates workspace" on public.workspaces;
create policy "workspace owner updates workspace" on public.workspaces for update to authenticated
using (exists (select 1 from public.workspace_members m where m.workspace_id = workspaces.id and m.user_id = (select auth.uid()) and m.role in ('owner','admin')))
with check (exists (select 1 from public.workspace_members m where m.workspace_id = workspaces.id and m.user_id = (select auth.uid()) and m.role in ('owner','admin')));

drop policy if exists "resume member select" on public.resumes;
create policy "resume member select" on public.resumes for select to authenticated
using (exists (select 1 from public.workspace_members m where m.workspace_id = resumes.workspace_id and m.user_id = (select auth.uid())
  and (resumes.user_id = (select auth.uid()) or m.role in ('owner','admin','counsellor'))));
drop policy if exists "resume owner insert" on public.resumes;
create policy "resume owner insert" on public.resumes for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = resumes.workspace_id and m.user_id = (select auth.uid())));
drop policy if exists "resume owner update" on public.resumes;
create policy "resume owner update" on public.resumes for update to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = resumes.workspace_id and m.user_id = (select auth.uid())))
with check (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = resumes.workspace_id and m.user_id = (select auth.uid())));
drop policy if exists "resume owner delete" on public.resumes;
create policy "resume owner delete" on public.resumes for delete to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = resumes.workspace_id and m.user_id = (select auth.uid())));

drop policy if exists "applications member select" on public.job_applications;
create policy "applications member select" on public.job_applications for select to authenticated
using (exists (select 1 from public.workspace_members m where m.workspace_id = job_applications.workspace_id and m.user_id = (select auth.uid())
  and (job_applications.user_id = (select auth.uid()) or m.role in ('owner','admin','counsellor'))));
drop policy if exists "applications owner insert" on public.job_applications;
create policy "applications owner insert" on public.job_applications for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = job_applications.workspace_id and m.user_id = (select auth.uid())));
drop policy if exists "applications owner update" on public.job_applications;
create policy "applications owner update" on public.job_applications for update to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = job_applications.workspace_id and m.user_id = (select auth.uid())))
with check (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = job_applications.workspace_id and m.user_id = (select auth.uid())));
drop policy if exists "applications owner delete" on public.job_applications;
create policy "applications owner delete" on public.job_applications for delete to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id = job_applications.workspace_id and m.user_id = (select auth.uid())));

drop policy if exists "plans public read" on public.subscription_plans;
create policy "plans public read" on public.subscription_plans for select to authenticated using (active = true);
drop policy if exists "workspace members read subscription" on public.subscriptions;
create policy "workspace members read subscription" on public.subscriptions for select to authenticated
using (exists (select 1 from public.workspace_members m where m.workspace_id = subscriptions.workspace_id and m.user_id = (select auth.uid())));
-- Client-side write policies are intentionally absent for subscriptions and webhook events.
drop policy if exists "workspace members read audit events" on public.audit_events;
create policy "workspace members read audit events" on public.audit_events for select to authenticated
using (workspace_id is not null and exists (select 1 from public.workspace_members m where m.workspace_id = audit_events.workspace_id and m.user_id = (select auth.uid())));

-- Private resume bucket. Object path: workspace_uuid/user_uuid/random_filename.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('jobmate-resumes','jobmate-resumes',false,15728640,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public=false,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "jobmate resume objects select" on storage.objects;
create policy "jobmate resume objects select" on storage.objects for select to authenticated
using (bucket_id='jobmate-resumes' and (
 (storage.foldername(name))[2] = (select auth.uid())::text
 or exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1]
    and m.user_id = (select auth.uid()) and m.role in ('owner','admin','counsellor')
 )
));
drop policy if exists "jobmate resume objects insert" on storage.objects;
create policy "jobmate resume objects insert" on storage.objects for insert to authenticated
with check (bucket_id='jobmate-resumes' and (storage.foldername(name))[2] = (select auth.uid())::text
 and exists (
 select 1 from public.workspace_members m
 where m.workspace_id::text = (storage.foldername(name))[1] and m.user_id = (select auth.uid())
));
drop policy if exists "jobmate resume objects delete" on storage.objects;
create policy "jobmate resume objects delete" on storage.objects for delete to authenticated
using (bucket_id='jobmate-resumes' and (
 (storage.foldername(name))[2] = (select auth.uid())::text
 or exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1]
    and m.user_id = (select auth.uid()) and m.role in ('owner','admin')
 )
));
