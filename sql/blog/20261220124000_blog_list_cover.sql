begin;

alter table public.blog_posts
  add column if not exists published_updated_at timestamptz;

update public.blog_posts
  set published_updated_at = published_at
  where published_at is not null and published_updated_at is null;

create index if not exists blog_posts_published_updated_at_idx
  on public.blog_posts (coalesce(published_updated_at, published_at) desc, id)
  where published_at is not null;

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
      'id', p.id,
      'publishedAt', p.published_at,
      'publishedUpdatedAt', coalesce(p.published_updated_at, p.published_at),
      'published', jsonb_build_object(
        'title', p.published->'title',
        'summary', p.published->'summary',
        'tags', p.published->'tags'
      ),
      'coverMedia', first_media.cover
    ) order by coalesce(p.published_updated_at, p.published_at) desc, p.id), '[]'::jsonb) into result
    from public.blog_posts p
    left join lateral (
      with recursive walk(node, path) as (
        select p.published->'doc', array[0]::int[]
        union all
        select elem.val, w.path || elem.ord::int
        from walk w
        cross join lateral jsonb_array_elements(w.node->'content') with ordinality as elem(val, ord)
        where jsonb_typeof(w.node->'content') = 'array'
      )
      select jsonb_build_object(
        'mediaId', node->'attrs'->>'mediaId',
        'alt', coalesce(node->'attrs'->>'alt', '')
      ) as cover
      from walk
      where node->>'type' = 'blogMedia'
        and (node->'attrs'->>'mediaId') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|gif|webp|avif)$'
      order by path
      limit 1
    ) as first_media on true
    where p.published_at is not null;
    return result;
  end if;

  if p_action = 'read' then
    select jsonb_build_object(
      'id', id,
      'publishedAt', published_at,
      'publishedUpdatedAt', coalesce(published_updated_at, published_at),
      'published', published
    )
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
    published_at = case when p_action = 'publish' then coalesce(published_at, now()) else published_at end,
    published_updated_at = case when p_action = 'publish' then now() else published_updated_at end
  where id = p_id returning * into post;

  return to_jsonb(post);
end;
$$;

revoke all on function public.blog_api(text, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.blog_api(text, uuid, uuid, integer, jsonb) to service_role;

notify pgrst, 'reload schema';

commit;
