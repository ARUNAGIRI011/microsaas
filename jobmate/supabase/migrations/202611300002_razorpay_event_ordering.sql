-- Persist provider event ordering so delayed/out-of-order webhooks cannot regress billing state.
alter table public.subscriptions
  add column if not exists last_provider_event_at timestamptz;

create index if not exists subscriptions_provider_event_idx
  on public.subscriptions(provider, last_provider_event_at desc)
  where last_provider_event_at is not null;
