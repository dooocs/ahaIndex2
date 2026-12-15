-- Account project. Older single-year checkouts and previously credited orders remain valid.
begin;
alter table public.membership_orders add column if not exists term_years smallint not null default 1
  check (term_years in (1,2,3));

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
  prior_years smallint;
  years smallint := 1;
  duration interval;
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
  if p_action in ('verified_order', 'verified_purchase') then
    if p_action = 'verified_purchase' then
      if coalesce(p_input->>'years','') not in ('1','2','3') then return '{"error":"order_mismatch"}'; end if;
      years := (p_input->>'years')::smallint;
    end if;
    duration := years * interval '8760 hours';
    select user_id into beneficiary from public.membership_checkout where reference=p_input->>'reference' for update;
    if not found or (p_actor is not null and beneficiary<>p_actor) then return '{"error":"order_mismatch"}'; end if;
    perform pg_advisory_xact_lock(hashtextextended(beneficiary::text, 881));
    select user_id, term_years into prior_user, prior_years from public.membership_orders where order_no=p_input->>'order';
    if found and (prior_user is distinct from beneficiary or prior_years <> years) then return '{"error":"order_mismatch"}'; end if;
    if not found then
      stamp := clock_timestamp();
      insert into public.annual_memberships as m values(beneficiary, stamp + duration)
        on conflict (user_id) do update set expires_at=greatest(m.expires_at, stamp)+duration
        returning expires_at into expires;
      insert into public.membership_orders(order_no,user_id,applied_at,granted_until,term_years)
        values(p_input->>'order',beneficiary,stamp,expires,years);
    end if;
    select expires_at into expires from public.annual_memberships where user_id=beneficiary;
    return jsonb_build_object('active', coalesce(expires>stamp,false), 'expiresAt', expires);
  end if;

  if p_actor is null then return '{"error":"login_required"}'; end if;
  if p_action = 'status' then
    select expires_at into expires from public.annual_memberships where user_id = p_actor;
    return jsonb_build_object('active', coalesce(expires > stamp, false), 'expiresAt', expires);
  end if;
  if p_action in ('checkout','purchase_checkout') then
    if p_action = 'checkout' and exists(select from public.annual_memberships where user_id=p_actor and expires_at>stamp) then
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
