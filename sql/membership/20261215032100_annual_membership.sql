-- Account project only. Apply after sql/site-admin/schema.sql. No production keys in SQL.
begin;
create table if not exists public.annual_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists public.annual_membership_codes (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  issued_by uuid not null, issued_at timestamptz not null default now(),
  redeemed_at timestamptz, redeemed_by uuid references auth.users(id) on delete set null,
  granted_until timestamptz,
  check ((redeemed_at is null) = (granted_until is null))
);
create index if not exists annual_membership_codes_user on public.annual_membership_codes(redeemed_by);
create table if not exists public.annual_membership_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null, attempts integer not null
);

-- An order reference is randomly issued to an authenticated account. It is
-- never derived from an email, never accepted from the browser as proof.
create table if not exists public.membership_checkout (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reference text unique not null check(reference ~ '^UP[A-F0-9]{24}$'),
  created_at timestamptz not null default now()
);
create table if not exists public.membership_orders (
  order_no text primary key check(order_no ~ '^[0-9]{12,48}$'),
  user_id uuid references auth.users(id) on delete set null,
  applied_at timestamptz not null, granted_until timestamptz not null
);
create index if not exists membership_orders_user on public.membership_orders(user_id);

-- One shared coupon per campaign. Saving is a bookmark, never a stock allocation.
create table if not exists public.membership_perks (
  id uuid primary key default gen_random_uuid(),
  title text not null check(char_length(trim(title)) between 1 and 80),
  details text not null check(char_length(trim(details)) between 1 and 600),
  url text not null check(url ~ '^https://[^[:space:]]+$' and char_length(url) <= 1200),
  coupon text not null check(char_length(trim(coupon)) between 1 and 256),
  published_at timestamptz not null default now(), ends_at timestamptz not null,
  enabled boolean not null default true, created_by uuid not null, check(ends_at > published_at)
);
create index if not exists membership_perks_live on public.membership_perks(published_at desc) where enabled;
create table if not exists public.membership_cards (
  user_id uuid not null references auth.users(id) on delete cascade,
  perk_id uuid not null references public.membership_perks(id),
  saved_at timestamptz not null default now(),
  primary key (user_id, perk_id)
);
create index if not exists membership_cards_perk on public.membership_cards(perk_id);

alter table public.annual_memberships enable row level security;
alter table public.annual_membership_codes enable row level security;
alter table public.annual_membership_attempts enable row level security;
alter table public.membership_checkout enable row level security;
alter table public.membership_orders enable row level security;
alter table public.membership_perks enable row level security;
alter table public.membership_cards enable row level security;
revoke all on public.annual_memberships, public.annual_membership_codes, public.annual_membership_attempts,
  public.membership_checkout, public.membership_orders, public.membership_perks, public.membership_cards
  from public, anon, authenticated;
grant select,insert,update on public.annual_memberships, public.annual_membership_codes, public.annual_membership_attempts,
  public.membership_checkout, public.membership_perks to service_role;
grant select,insert on public.membership_orders, public.membership_cards to service_role;

create or replace function public.membership_api(p_action text, p_actor uuid, p_input jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  stamp timestamptz := clock_timestamp();
  expires timestamptz;
  attempts_used integer;
  card_code public.annual_membership_codes%rowtype;
  benefit public.membership_perks%rowtype;
  beneficiary uuid;
  prior_user uuid;
  binding text;
  result jsonb;
begin
  if p_action = 'catalog' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'title', p.title, 'details', p.details, 'publishedAt', p.published_at, 'endsAt', p.ends_at
    ) order by p.published_at desc, p.id), '[]'::jsonb)
      into result from public.membership_perks p
      where p.enabled and p.published_at <= stamp and p.ends_at > stamp;
    return jsonb_build_object('offers', result);
  end if;

  -- The service is the only role allowed to submit an independently verified
  -- Afdian order. Webhooks have no logged-in actor. A manual check must match it.
  if p_action = 'verified_order' then
    select user_id into beneficiary from public.membership_checkout where reference=p_input->>'reference' for update;
    if not found or (p_actor is not null and beneficiary<>p_actor) then return '{"error":"order_mismatch"}'; end if;
    perform pg_advisory_xact_lock(hashtextextended(beneficiary::text, 881));
    select user_id into prior_user from public.membership_orders where order_no=p_input->>'order';
    if found and prior_user is distinct from beneficiary then return '{"error":"order_mismatch"}'; end if;
    if not found then
      stamp := clock_timestamp();
      insert into public.annual_memberships as m values(beneficiary, stamp + interval '8760 hours')
        on conflict (user_id) do update set expires_at=greatest(m.expires_at, stamp)+interval '8760 hours'
        returning expires_at into expires;
      insert into public.membership_orders values(p_input->>'order',beneficiary,stamp,expires);
    end if;
    select expires_at into expires from public.annual_memberships where user_id=beneficiary;
    return jsonb_build_object('active', coalesce(expires>stamp,false), 'expiresAt', expires);
  end if;

  if p_actor is null then return '{"error":"login_required"}'; end if;
  if p_action = 'status' then
    select expires_at into expires from public.annual_memberships where user_id = p_actor;
    return jsonb_build_object('active', coalesce(expires > stamp, false), 'expiresAt', expires);
  end if;
  if p_action = 'checkout' then
    if exists(select from public.annual_memberships where user_id=p_actor and expires_at>stamp) then
      return '{"error":"already_active"}';
    end if;
    insert into public.membership_checkout(user_id,reference) values(p_actor,'UP'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,24)))
      on conflict (user_id) do nothing;
    select reference into binding from public.membership_checkout where user_id=p_actor;
    return jsonb_build_object('reference',binding);
  end if;
  if p_action in ('activate', 'check_order') then
    insert into public.annual_membership_attempts as a values(p_actor, stamp, 1)
      on conflict (user_id) do update set
        attempts = case when a.started_at <= stamp - interval '10 minutes' then 1 else least(9, a.attempts + 1) end,
        started_at = case when a.started_at <= stamp - interval '10 minutes' then stamp else a.started_at end
      returning attempts into attempts_used;
    if attempts_used > 8 then return '{"error":"too_many_attempts"}'; end if;
    if p_action='check_order' then return '{"ok":true}'; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_actor::text, 881));
    select * into card_code from public.annual_membership_codes where digest = p_input->>'digest' for update;
    if not found or (card_code.redeemed_at is not null and card_code.redeemed_by is distinct from p_actor)
      then return '{"error":"invalid_code"}'; end if;
    select expires_at into expires from public.annual_memberships where user_id = p_actor for update;
    stamp := clock_timestamp();
    if card_code.redeemed_at is not null then
      return jsonb_build_object('active', coalesce(expires > stamp, false), 'expiresAt', expires, 'alreadyUsed', true);
    end if;
    if expires > stamp then return '{"error":"already_active"}'; end if;
    expires := stamp + interval '8760 hours';
    insert into public.annual_memberships values(p_actor, expires)
      on conflict (user_id) do update set expires_at = excluded.expires_at;
    update public.annual_membership_codes set redeemed_by=p_actor, redeemed_at=stamp, granted_until=expires
      where digest = card_code.digest;
    update public.annual_membership_attempts set attempts = 0 where user_id = p_actor;
    return jsonb_build_object('active', true, 'expiresAt', expires);
  end if;

  if p_action in ('wallet','reveal','save') then
    select expires_at into expires from public.annual_memberships where user_id=p_actor for share;
    if not found or expires <= clock_timestamp() then return '{"error":"inactive"}'; end if;
    if p_action='wallet' then
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'details', p.details,
        'url', p.url, 'endsAt', p.ends_at, 'code', case when p.ends_at>stamp then p.coupon end, 'savedAt', c.saved_at)
        order by c.saved_at desc), '[]'::jsonb)
        into result from public.membership_cards c join public.membership_perks p on p.id=c.perk_id
        where c.user_id = p_actor and p.enabled and p.published_at<=stamp;
      return jsonb_build_object('cards',result);
    end if;
    select * into benefit from public.membership_perks where id=(p_input->>'id')::uuid for share;
    if not found or not benefit.enabled or benefit.ends_at <= clock_timestamp() or benefit.published_at>stamp
      then return '{"error":"unavailable"}'; end if;
    if p_action='reveal' then
      return jsonb_build_object('code', benefit.coupon, 'url',benefit.url, 'saved',
        exists(select from public.membership_cards where perk_id=benefit.id and user_id=p_actor));
    end if;
    insert into public.membership_cards(user_id,perk_id) values(p_actor,benefit.id) on conflict do nothing;
    return '{"saved":true}';
  end if;

  if public.site_admin_authorize(p_actor) is not true then return '{"error":"owner_required"}'; end if;
  if p_action = 'issue' then
    insert into public.annual_membership_codes(digest, issued_by) values(p_input->>'digest', p_actor);
    return '{"issued":true}';
  elsif p_action='publish' then
    insert into public.membership_perks(title,details,url,coupon,ends_at,created_by)
      values(p_input->>'title',p_input->>'details',p_input->>'url',p_input->>'coupon',(p_input->>'endsAt')::timestamptz,p_actor)
      returning * into benefit;
    return jsonb_build_object('id',benefit.id);
  elsif p_action='retire' then
    update public.membership_perks set enabled=false where id=(p_input->>'id')::uuid;
    return jsonb_build_object('retired',found);
  end if;
  return '{"error":"invalid_request"}';
end
$$;
revoke all on function public.membership_api(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.membership_api(text,uuid,jsonb) to service_role;
commit;
