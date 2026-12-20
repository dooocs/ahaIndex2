-- Repeatable Aliyun migration for owner-authenticated community post moderation.
-- Requires public.site_owner / public.site_admin_authorize(uuid) from sql/site-admin/schema.sql
-- and the community tables/functions from ahaIndexSync/sql/community.
-- Uses SECURITY INVOKER + service_role-only grants for Aliyun Supabase compatibility.
begin;

create or replace function public.review_meet_post(
  p_id bigint,
  p_version text,
  p_status text,
  p_reason text,
  p_reviewer text
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner uuid;
  v_snapshot jsonb;
  v_previous text;
  v_reviewer_id uuid;
begin
  if p_status is null or p_status not in ('published', 'rejected', 'withdrawn')
    or p_version is null or p_version !~ '^[0-9a-f]{32}$'
    or p_reviewer is null
    or (p_reviewer !~ '^link:[0-9a-f]{16}$'
      and p_reviewer !~ '^owner:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    or p_reason is null or char_length(btrim(p_reason)) > 500
    or (p_status in ('rejected', 'withdrawn') and btrim(p_reason) = '') then
    raise exception 'Invalid review' using errcode = '22023';
  end if;

  if p_reviewer like 'owner:%' then
    v_reviewer_id := substring(p_reviewer from 7)::uuid;
    if not public.site_admin_authorize(v_reviewer_id) then
      raise exception 'owner_required' using errcode = '42501';
    end if;
  end if;

  select owner_id into v_owner from public.meet_posts where id = p_id;
  if v_owner is null then raise exception 'Post missing' using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  perform 1 from public.meet_posts where id = p_id for update;
  v_snapshot := public.meet_review_snapshot(p_id);
  if v_snapshot is null then raise exception 'Post missing' using errcode = 'P0002'; end if;
  if md5(v_snapshot::text) <> p_version then raise exception 'Post changed' using errcode = 'PT409'; end if;

  v_previous := v_snapshot->'post'->>'status';
  if not ((v_previous = 'pending' and p_status in ('published', 'rejected'))
    or (v_previous = 'published' and p_status = 'withdrawn')) then
    raise exception 'Invalid transition' using errcode = '22023';
  end if;

  if p_status = 'published' and not exists (
    select 1 from auth.users
    where id = v_owner
      and email_confirmed_at is not null
      and not coalesce(is_anonymous, false)
      and (banned_until is null or banned_until <= now())
  ) then
    raise exception 'Verified owner required' using errcode = '22023';
  end if;

  update public.meet_posts
    set status = p_status,
        review_reason = btrim(p_reason),
        reviewed_at = now()
    where id = p_id;

  insert into public.meet_review_events(post_id, from_status, to_status, reason, reviewer)
    values (p_id, v_previous, p_status, btrim(p_reason), p_reviewer);
end $$;

create or replace function public.meet_review_owner_api(
  p_action text,
  p_actor uuid,
  p_payload jsonb default '{}'
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_status text;
  v_before bigint;
  v_id bigint;
  v_version text;
  v_reason text;
  v_rows jsonb;
  v_total integer;
  v_counts jsonb;
  v_detail jsonb;
begin
  if p_actor is null or not public.site_admin_authorize(p_actor) then
    raise exception 'owner_required' using errcode = '42501';
  end if;
  if jsonb_typeof(v_payload) <> 'object' then
    raise exception 'invalid_request' using errcode = '22023';
  end if;

  if p_action = 'access' then
    return jsonb_build_object(
      'owner', true,
      'pending_count', (select count(*)::int from public.meet_posts where status = 'pending')
    );
  end if;

  if p_action = 'list' then
    v_status := v_payload->>'status';
    if v_status is null or v_status not in ('pending', 'published', 'rejected', 'withdrawn') then
      raise exception 'invalid_request' using errcode = '22023';
    end if;
    if v_payload ? 'before' and jsonb_typeof(v_payload->'before') <> 'null' then
      if jsonb_typeof(v_payload->'before') <> 'number' or (v_payload->>'before') !~ '^[1-9][0-9]*$' then
        raise exception 'invalid_request' using errcode = '22023';
      end if;
      v_before := (v_payload->>'before')::bigint;
    end if;

    with batch as (
      select id, nickname, age, gender, city, title, status, created_at, updated_at
      from public.meet_posts
      where status = v_status
        and (v_before is null or id < v_before)
      order by id desc
      limit 21
    ),
    trimmed as (
      select * from batch order by id desc limit 20
    )
    select
      coalesce((select jsonb_agg(to_jsonb(t) order by t.id desc) from trimmed t), '[]'::jsonb),
      (select count(*)::int from batch)
    into v_rows, v_total;

    select jsonb_build_object(
      'pending', count(*) filter (where status = 'pending')::int,
      'published', count(*) filter (where status = 'published')::int,
      'rejected', count(*) filter (where status = 'rejected')::int,
      'withdrawn', count(*) filter (where status = 'withdrawn')::int
    )
    into v_counts
    from public.meet_posts;

    return jsonb_build_object(
      'posts', v_rows,
      'more', v_total > 20,
      'counts', v_counts
    );
  end if;

  if p_action = 'detail' then
    if jsonb_typeof(v_payload->'id') <> 'number' or (v_payload->>'id') !~ '^[1-9][0-9]*$' then
      raise exception 'invalid_request' using errcode = '22023';
    end if;
    v_id := (v_payload->>'id')::bigint;
    v_detail := public.get_meet_review_post(v_id);
    if v_detail is null then
      raise exception 'Post missing' using errcode = 'P0002';
    end if;
    return v_detail;
  end if;

  if p_action = 'review' then
    if jsonb_typeof(v_payload->'id') <> 'number' or (v_payload->>'id') !~ '^[1-9][0-9]*$' then
      raise exception 'invalid_request' using errcode = '22023';
    end if;
    v_id := (v_payload->>'id')::bigint;
    v_version := v_payload->>'version';
    v_status := v_payload->>'status';
    v_reason := v_payload->>'reason';
    perform public.review_meet_post(v_id, v_version, v_status, v_reason, 'owner:' || p_actor::text);
    return jsonb_build_object('ok', true);
  end if;

  raise exception 'invalid_request' using errcode = '22023';
end $$;

revoke all on function public.review_meet_post(bigint, text, text, text, text) from public, anon, authenticated;
grant execute on function public.review_meet_post(bigint, text, text, text, text) to service_role;

revoke all on function public.meet_review_owner_api(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.meet_review_owner_api(text, uuid, jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
