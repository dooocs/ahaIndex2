-- Transactional rollback test for owner-authenticated community post moderation.
-- Run against the consolidated Aliyun Supabase database after applying
-- sql/site-admin/schema.sql and sql/community/20261220_owner_meet_review.sql.
begin;

do $$
declare
  v_owner_id uuid;
  v_other_id uuid := gen_random_uuid();
  v_post_id bigint;
  v_detail jsonb;
  v_listed jsonb;
  v_access jsonb;
  v_reviewer_tag text;
begin
  if has_function_privilege('anon', 'public.meet_review_owner_api(text,uuid,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.meet_review_owner_api(text,uuid,jsonb)', 'execute')
    or has_function_privilege('anon', 'public.review_meet_post(bigint,text,text,text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.review_meet_post(bigint,text,text,text,text)', 'execute') then
    raise exception 'Browser roles must not execute moderation functions';
  end if;

  if not has_function_privilege('service_role', 'public.meet_review_owner_api(text,uuid,jsonb)', 'execute')
    or not has_function_privilege('service_role', 'public.review_meet_post(bigint,text,text,text,text)', 'execute') then
    raise exception 'service_role must be able to execute moderation functions';
  end if;

  select user_id into strict v_owner_id from public.site_owner;

  begin
    perform public.meet_review_owner_api('access', v_other_id, '{}'::jsonb);
    raise exception 'Non-owner must be rejected';
  exception when sqlstate '42501' then
    null;
  end;

  begin
    perform public.meet_review_owner_api('access', null, '{}'::jsonb);
    raise exception 'Null actor must be rejected';
  exception when sqlstate '42501' then
    null;
  end;

  v_access := public.meet_review_owner_api('access', v_owner_id, '{}'::jsonb);
  if coalesce((v_access->>'owner')::boolean, false) is not true then
    raise exception 'Pinned owner access check failed';
  end if;

  -- Create a disposable verified author & pending post inside this rolled-back transaction.
  insert into auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (v_other_id, 'authenticated', 'authenticated', 'review-test-' || replace(v_other_id::text, '-', '') || '@example.test', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  insert into public.meet_posts (owner_id, nickname, age, gender, city, occupation, title, about, looking_for, status, consent_version)
  values (v_other_id, '审核回滚测试', 28, '女', '杭州', '工程师', '测试待审核标题', '这是一条用于回滚验证的测试帖子正文，不会被持久化。', '认真交流。', 'pending', '2026-10-11-public-photos')
  returning id into v_post_id;

  v_listed := public.meet_review_owner_api('list', v_owner_id, jsonb_build_object('status', 'pending'));
  if not exists (
    select 1 from jsonb_array_elements(v_listed->'posts') elem where (elem->>'id')::bigint = v_post_id
  ) then
    raise exception 'Created pending post missing from owner list';
  end if;

  v_detail := public.meet_review_owner_api('detail', v_owner_id, jsonb_build_object('id', v_post_id));
  if (v_detail->'snapshot'->'post'->>'id')::bigint <> v_post_id then
    raise exception 'Owner detail returned wrong post';
  end if;

  -- Direct review_meet_post with a forged owner UUID must fail with 42501.
  begin
    perform public.review_meet_post(v_post_id, v_detail->>'version', 'published', '', 'owner:' || v_other_id::text);
    raise exception 'Forged owner reviewer UUID must be rejected';
  exception when sqlstate '42501' then
    null;
  end;

  -- Stale version must fail with PT409.
  begin
    perform public.meet_review_owner_api('review', v_owner_id, jsonb_build_object(
      'id', v_post_id, 'version', repeat('0', 32), 'status', 'published', 'reason', ''
    ));
    raise exception 'Stale version must be rejected';
  exception when sqlstate 'PT409' then
    null;
  end;

  -- Approve via owner API.
  perform public.meet_review_owner_api('review', v_owner_id, jsonb_build_object(
    'id', v_post_id, 'version', v_detail->>'version', 'status', 'published', 'reason', ''
  ));

  select reviewer into v_reviewer_tag
  from public.meet_review_events
  where post_id = v_post_id
  order by id desc
  limit 1;
  if v_reviewer_tag <> 'owner:' || v_owner_id::text then
    raise exception 'Audit reviewer mismatch: %', v_reviewer_tag;
  end if;

  -- Withdraw requires a non-empty reason.
  v_detail := public.meet_review_owner_api('detail', v_owner_id, jsonb_build_object('id', v_post_id));
  begin
    perform public.meet_review_owner_api('review', v_owner_id, jsonb_build_object(
      'id', v_post_id, 'version', v_detail->>'version', 'status', 'withdrawn', 'reason', '   '
    ));
    raise exception 'Empty withdrawal reason must be rejected';
  exception when sqlstate '22023' then
    null;
  end;

  perform public.meet_review_owner_api('review', v_owner_id, jsonb_build_object(
    'id', v_post_id, 'version', v_detail->>'version', 'status', 'withdrawn', 'reason', '测试下架原因'
  ));

  if (select status from public.meet_posts where id = v_post_id) <> 'withdrawn' then
    raise exception 'Post did not transition to withdrawn';
  end if;

  raise notice 'VERIFY_OK: owner meet review SQL tests passed';
end $$;

rollback;
