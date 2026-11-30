begin;

create table if not exists public.blog_posts (
  id uuid primary key,
  revision integer not null default 0 check (revision >= 0),
  draft jsonb,
  published jsonb,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((published is null) = (published_at is null)),
  check (draft is null or jsonb_typeof(draft) = 'object'),
  check (published is null or jsonb_typeof(published) = 'object')
);

create index if not exists blog_posts_published_at_idx
  on public.blog_posts (published_at desc, id) where published_at is not null;

alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from public, anon, authenticated;
grant select, insert, update on public.blog_posts to service_role;

create or replace function public.blog_api(
  p_action text, p_id uuid default null, p_actor uuid default null,
  p_revision integer default null, p_version jsonb default null
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  post public.blog_posts%rowtype;
  result jsonb;
begin
  if p_action = 'list' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'publishedAt', published_at,
      'published', jsonb_build_object(
        'title', published->'title', 'summary', published->'summary', 'tags', published->'tags')
    ) order by published_at desc, id), '[]'::jsonb) into result
    from public.blog_posts where published_at is not null;
    return result;
  end if;

  if p_action = 'read' then
    select jsonb_build_object('id', id, 'publishedAt', published_at, 'published', published)
      into result from public.blog_posts where id = p_id and published_at is not null;
    return result;
  end if;

  if not public.site_admin_authorize(p_actor) then
    raise exception 'owner_required' using errcode = '42501';
  end if;

  if p_action = 'drafts' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'updatedAt', updated_at, 'draft', jsonb_build_object('title', draft->'title')
    ) order by updated_at desc), '[]'::jsonb) into result from public.blog_posts where draft is not null;
    return result;
  end if;

  if p_action = 'edit' then
    select to_jsonb(p) into result from public.blog_posts p where id = p_id;
    return result;
  end if;

  if p_action is null or p_action not in ('save', 'publish') or p_id is null
    or p_revision is null or p_revision < 0
    or jsonb_typeof(p_version) is distinct from 'object'
    or jsonb_typeof(p_version->'title') is distinct from 'string'
    or jsonb_typeof(p_version->'summary') is distinct from 'string'
    or jsonb_typeof(p_version->'tags') is distinct from 'array'
    or p_version->'doc'->>'type' is distinct from 'doc'
    or (p_action = 'publish' and btrim(p_version->>'title') = '') then
    raise exception 'invalid_request' using errcode = '22023';
  end if;

  if p_revision = 0 then
    insert into public.blog_posts (id) values (p_id) on conflict (id) do nothing;
  end if;
  select * into post from public.blog_posts where id = p_id for update;
  if not found then return jsonb_build_object('error', 'revision_conflict'); end if;

  if post.revision <> p_revision then
    -- A retry after losing the response can recover the previous successful write.
    if post.revision = p_revision + 1 and (
      (p_action = 'save' and post.draft = p_version)
      or (p_action = 'publish' and post.draft is null and post.published = p_version)
    ) then return to_jsonb(post); end if;
    return jsonb_build_object('error', 'revision_conflict');
  end if;

  update public.blog_posts set
    revision = revision + 1,
    updated_at = now(),
    draft = case when p_action = 'save' then p_version else null end,
    published = case when p_action = 'publish' then p_version else published end,
    published_at = case when p_action = 'publish' then coalesce(published_at, now()) else published_at end
  where id = p_id returning * into post;

  return to_jsonb(post);
end;
$$;

revoke all on function public.blog_api(text, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.blog_api(text, uuid, uuid, integer, jsonb) to service_role;

notify pgrst, 'reload schema';

commit;
