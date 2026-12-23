begin;

alter table public.blog_posts
  add column if not exists slug text;

-- Backfill existing published posts with a deterministic placeholder slug
-- (<Beijing publish year>/post-<first 8 hex chars of id>) before enabling constraints.
-- Run scripts/backfill-blog-slugs.mjs afterward to translate placeholders into short English slugs.
update public.blog_posts
  set slug = to_char(published_at at time zone 'Asia/Shanghai', 'YYYY') || '/post-' || left(id::text, 8)
  where published_at is not null and slug is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.blog_posts'::regclass and conname = 'blog_posts_slug_format_check'
  ) then
    alter table public.blog_posts
      add constraint blog_posts_slug_format_check
      check (slug is null or (length(slug) <= 86 and slug ~ '^20[0-9]{2}/[a-z0-9]+(?:-[a-z0-9]+)*$'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.blog_posts'::regclass and conname = 'blog_posts_published_slug_check'
  ) then
    alter table public.blog_posts
      add constraint blog_posts_published_slug_check
      check (published_at is null or slug is not null);
  end if;
end $$;

create unique index if not exists blog_posts_slug_idx
  on public.blog_posts (slug) where slug is not null;

create or replace function public.blog_api(
  p_action text, p_id uuid default null, p_actor uuid default null,
  p_revision integer default null, p_version jsonb default null
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  post public.blog_posts%rowtype;
  result jsonb;
  v_year text;
  v_raw_slug text;
  v_segment text;
  v_candidate text;
  v_locked boolean;
  v_published_version jsonb;
begin
  if p_action = 'list' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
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
      'slug', slug,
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

  if p_action = 'slugs' then
    select coalesce(jsonb_agg(slug order by slug), '[]'::jsonb) into result
    from public.blog_posts
    where slug is not null and (p_id is null or id <> p_id);
    return result;
  end if;

  if p_action = 'drafts' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'slug', coalesce(slug, draft->>'slug'),
      'updatedAt', updated_at,
      'draft', jsonb_build_object('title', draft->'title')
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

  v_year := to_char(coalesce(post.published_at, now()) at time zone 'Asia/Shanghai', 'YYYY');
  v_locked := post.published_at is not null
    and post.slug is not null
    and post.slug !~ '^20[0-9]{2}/post-[0-9a-f]{8}$';

  if p_action = 'publish' then
    if v_locked then
      v_candidate := post.slug;
    else
      v_raw_slug := lower(btrim(coalesce(p_version->>'slug', '')));
      if v_raw_slug ~ '^20[0-9]{2}/.+' then
        v_segment := split_part(v_raw_slug, '/', 2);
      else
        v_segment := v_raw_slug;
      end if;
      if v_segment = '' then
        v_segment := 'post-' || left(p_id::text, 8);
      end if;
      if length(v_segment) < 2 or length(v_segment) > 80 or v_segment !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
        raise exception 'invalid_slug' using errcode = '22023';
      end if;
      v_candidate := v_year || '/' || v_segment;
    end if;
    v_published_version := jsonb_set(p_version, '{slug}', to_jsonb(split_part(v_candidate, '/', 2)), true);
  end if;

  if post.revision <> p_revision then
    -- A retry after losing the response can recover the previous successful write.
    if post.revision = p_revision + 1 and (
      (p_action = 'save' and post.draft = p_version)
      or (p_action = 'publish' and post.draft is null and (
        post.published = p_version or post.published = v_published_version
      ))
    ) then return to_jsonb(post); end if;
    return jsonb_build_object('error', 'revision_conflict');
  end if;

  if p_action = 'publish' and not v_locked then
    if exists (select 1 from public.blog_posts where slug = v_candidate and id <> p_id) then
      return jsonb_build_object('error', 'slug_conflict', 'slug', v_candidate);
    end if;
  end if;

  update public.blog_posts set
    revision = revision + 1,
    updated_at = now(),
    slug = case when p_action = 'publish' then v_candidate else slug end,
    draft = case when p_action = 'save' then p_version else null end,
    published = case when p_action = 'publish' then v_published_version else published end,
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
