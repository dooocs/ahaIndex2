begin;

-- Article impressions and clicks continue to use public.user_events.
create table if not exists public.site_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event_type text not null check (event_type in (
    'page_view', 'search_query', 'paywall_view', 'membership_cta_click', 'subscribe_click'
  )),
  uid uuid not null,
  session_id uuid not null,
  path text not null check (left(path, 1) = '/' and length(path) <= 2048),
  referrer text check (length(referrer) <= 2048),
  utm_source text check (length(utm_source) <= 128),
  utm_medium text check (length(utm_medium) <= 128),
  payload jsonb not null default '{}'::jsonb check (
    jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 8192
  ),
  check (event_type <> 'search_query' or (
    payload ? 'query' and jsonb_typeof(payload->'query') = 'string'
    and length(trim(payload->>'query')) between 1 and 200
  ))
);

create index if not exists site_events_type_time on public.site_events (event_type, created_at);
create index if not exists site_events_session_time on public.site_events (session_id, created_at);

alter table public.site_events enable row level security;
revoke all privileges on public.site_events from public, anon, authenticated;
grant insert (event_type, uid, session_id, path, referrer, utm_source, utm_medium, payload)
  on public.site_events to anon, authenticated;
grant select on public.site_events to service_role;
drop policy if exists site_events_insert on public.site_events;
create policy site_events_insert on public.site_events for insert to anon, authenticated with check (true);

commit;
