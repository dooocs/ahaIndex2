-- Isolated account database only. Requires a pinned owner and two fresh test users.
begin;
do $$
declare
  owner_id uuid;
  user_a uuid;
  user_b uuid;
  perk_id text;
  stamp timestamptz;
  result jsonb;
  binding text;
  token text := repeat('f',64);
begin
  select user_id into strict owner_id from public.site_owner;
  select id into strict user_a from auth.users where id<>owner_id
    and not exists (select from public.annual_memberships where user_id=id) order by id limit 1;
  select id into strict user_b from auth.users where id not in (owner_id,user_a)
    and not exists (select from public.annual_memberships where user_id=id) order by id limit 1;
  assert not has_function_privilege('authenticated','public.membership_api(text,uuid,jsonb)','execute');
  assert not has_table_privilege('anon','public.membership_perks','select');
  assert not has_table_privilege('authenticated','public.annual_membership_codes','select');
  set local role service_role;
  assert public.membership_api('issue',user_a,'{}')->>'error'='owner_required';
  assert public.membership_api('issue',owner_id,jsonb_build_object('digest',token))->>'issued'='true';
  result := public.membership_api('activate',user_a,jsonb_build_object('digest',token));
  stamp := (result->>'expiresAt')::timestamptz;
  assert result->>'active'='true' and stamp between now()+interval '364 days' and now()+interval '366 days';
  assert (public.membership_api('activate',user_a,jsonb_build_object('digest',token))->>'expiresAt')::timestamptz=stamp;
  assert public.membership_api('activate',user_b,jsonb_build_object('digest',token))->>'error'='invalid_code';
  perk_id := public.membership_api('publish',owner_id,jsonb_build_object('title','Test','details','Example',
    'url','https://example.test/use','coupon','QA-CODE','endsAt',now()+interval '1 day'))->>'id';
  assert perk_id is not null and public.membership_api('catalog',null,'{}')::text not like '%QA-CODE%';
  assert public.membership_api('reveal',user_b,jsonb_build_object('id',perk_id))->>'error'='inactive';
  assert public.membership_api('reveal',user_a,jsonb_build_object('id',perk_id))->>'code'='QA-CODE';
  assert jsonb_array_length(public.membership_api('wallet',user_a,'{}')->'cards')=0;
  perform public.membership_api('save',user_a,jsonb_build_object('id',perk_id));
  perform public.membership_api('save',user_a,jsonb_build_object('id',perk_id));
  assert jsonb_array_length(public.membership_api('wallet',user_a,'{}')->'cards')=1;
  binding := public.membership_api('checkout',user_b,'{}')->>'reference';
  result := jsonb_build_object('reference',binding,'order','209912122300000000000001');
  assert public.membership_api('verified_order',user_a,result)->>'error'='order_mismatch';
  stamp := (public.membership_api('verified_order',null,result)->>'expiresAt')::timestamptz;
  assert (public.membership_api('verified_order',user_b,result)->>'expiresAt')::timestamptz=stamp;
  assert public.membership_api('purchase_checkout',user_b,'{}')->>'reference'=binding;
  result := jsonb_build_object('reference',binding,'order','209912122300000000000002','years',2);
  assert public.membership_api('verified_purchase',user_a,result)->>'error'='order_mismatch';
  assert public.membership_api('verified_purchase',user_b,result || '{"years":4}') ->>'error'='order_mismatch';
  assert (public.membership_api('verified_purchase',user_b,result)->>'expiresAt')::timestamptz=stamp+interval '17520 hours';
  assert (public.membership_api('verified_purchase',null,result)->>'expiresAt')::timestamptz=stamp+interval '17520 hours';
  assert public.membership_api('verified_purchase',user_b,result || '{"years":3}')->>'error'='order_mismatch';
  result := jsonb_build_object('reference',binding,'order','209912122300000000000003','years',3);
  assert (public.membership_api('verified_purchase',null,result)->>'expiresAt')::timestamptz=stamp+interval '43800 hours';
  assert (select term_years from public.membership_orders where order_no=result->>'order')=3;
  assert jsonb_array_length(public.membership_api('wallet',user_b,'{}')->'cards')=0;
  assert public.membership_api('reveal',user_b,jsonb_build_object('id',perk_id))->>'code'='QA-CODE';
  assert public.membership_api('retire',user_b,jsonb_build_object('id',perk_id))->>'error'='owner_required';
  assert public.membership_api('retire',owner_id,jsonb_build_object('id',perk_id))->>'retired'='true';
  assert jsonb_array_length(public.membership_api('wallet',user_a,'{}')->'cards')=0;
end $$;
rollback;
