-- Test against the configured site_owner, rolling back all writes.
begin;
do $$
begin
  if has_table_privilege('anon', 'public.blog_posts', 'select')
    or has_table_privilege('authenticated', 'public.blog_posts', 'select,insert,update')
    or has_function_privilege('anon', 'public.blog_api(text,uuid,uuid,integer,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.blog_api(text,uuid,uuid,integer,jsonb)', 'execute') then
    raise exception 'A browser role can access the internal blog tables or dispatcher';
  end if;
end $$;

set local role service_role;
do $$
declare
  owner_id uuid;
  id uuid := gen_random_uuid();
  duplicate_id uuid := gen_random_uuid();
  placeholder_id uuid := gen_random_uuid();
  version jsonb := '{"title":"Published title","summary":"","tags":["AI"],"slug":"published-title","doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Article body"}]}]}}';
  edited jsonb := jsonb_set(jsonb_set(version, '{title}', '"Private edit"'), '{slug}', '"changed-slug"');
  with_cover jsonb := '{"title":"Cover title","summary":"With photo","tags":["随笔"],"slug":"cover-title","doc":{"type":"doc","content":[{"type":"blogMedia","attrs":{"mediaId":"11111111-1111-4111-8111-111111111111.mp4","width":100,"alt":"Video"}},{"type":"blogMedia","attrs":{"mediaId":"22222222-2222-4222-8222-222222222222.jpg","width":100,"alt":"Cover photo"}}]}}';
  placeholder_version jsonb := '{"title":"Untitled fallback","summary":"","tags":[],"doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Body"}]}]}}';
  cover_id uuid := gen_random_uuid();
  saved jsonb;
  first_published_at timestamptz;
  first_slug text;
  expected_year text;
begin
  select user_id into strict owner_id from public.site_owner;
  begin
    perform public.blog_api('save', id, gen_random_uuid(), 0, version);
    raise exception 'Another account can save';
  exception when insufficient_privilege then null; end;
  saved := public.blog_api('save', id, owner_id, 0, version);
  if saved->'draft' is distinct from version or (saved->>'revision')::int <> 1 or saved->>'slug' is not null then
    raise exception 'Draft was not saved cleanly';
  end if;
  if public.blog_api('read', id) is not null or exists (
    select 1 from jsonb_array_elements(public.blog_api('list')) as post where post->>'id' = id::text
  ) then raise exception 'Draft is public'; end if;

  if (public.blog_api('save', id, owner_id, 0, edited)->>'error') is distinct from 'revision_conflict' then
    raise exception 'Stale writer was accepted';
  end if;
  if public.blog_api('save', id, owner_id, 0, version) is distinct from saved then
    raise exception 'Retry created a different version';
  end if;
  saved := public.blog_api('publish', id, owner_id, 1, version);
  first_published_at := (saved->>'published_at')::timestamptz;
  first_slug := saved->>'slug';
  expected_year := to_char(first_published_at at time zone 'Asia/Shanghai', 'YYYY');
  if first_slug is distinct from (expected_year || '/published-title') then
    raise exception 'Unexpected published slug: %', first_slug;
  end if;
  if (public.blog_api('read', id)->>'slug') is distinct from first_slug
    or (public.blog_api('read', id)->'published') is distinct from version
    or first_published_at is null
    or (public.blog_api('read', id)->>'publishedUpdatedAt')::timestamptz is distinct from first_published_at then
    raise exception 'Published article is missing or initial publishedUpdatedAt mismatched';
  end if;
  if (public.blog_api('publish', duplicate_id, owner_id, 0, version)->>'error') is distinct from 'slug_conflict' then
    raise exception 'Duplicate slug was accepted';
  end if;
  if not exists (
    select 1 from jsonb_array_elements_text(public.blog_api('slugs', duplicate_id, owner_id)) as s
    where s = first_slug
  ) then raise exception 'slugs action omitted existing slug'; end if;
  if not exists (
    select 1 from jsonb_array_elements(public.blog_api('list')) as post
    where post->>'id' = id::text and post->>'slug' = first_slug
      and post->'published'->>'title' = 'Published title'
      and (post->>'publishedUpdatedAt')::timestamptz = first_published_at
      and post->'coverMedia' = 'null'::jsonb
      and not (post->'published' ? 'doc') and not (post ? 'draft')
  ) then raise exception 'Blog list is missing the public summary'; end if;
  perform public.blog_api('publish', cover_id, owner_id, 0, with_cover);
  if not exists (
    select 1 from jsonb_array_elements(public.blog_api('list')) as post
    where post->>'id' = cover_id::text
      and post->>'slug' = (expected_year || '/cover-title')
      and post->'coverMedia'->>'mediaId' = '22222222-2222-4222-8222-222222222222.jpg'
      and post->'coverMedia'->>'alt' = 'Cover photo'
      and not (post->'published' ? 'doc')
  ) then raise exception 'Blog list did not extract the first image coverMedia'; end if;
  perform public.blog_api('save', id, owner_id, 2, edited);
  if (public.blog_api('read', id)->'published') is distinct from version
    or (public.blog_api('read', id)->>'publishedUpdatedAt')::timestamptz is distinct from first_published_at then
    raise exception 'Draft replaced public content or public update date';
  end if;
  saved := public.blog_api('publish', id, owner_id, 3, edited);
  if (saved->>'slug') is distinct from first_slug then
    raise exception 'Republishing altered a locked slug';
  end if;
  if (public.blog_api('read', id)->'published'->>'title') is distinct from 'Private edit'
    or (public.blog_api('read', id)->'published'->>'slug') is distinct from 'published-title'
    or (saved->>'published_at')::timestamptz is distinct from first_published_at
    or (saved->>'published_updated_at')::timestamptz < first_published_at then
    raise exception 'Republishing changed first publication date or did not update the article';
  end if;

  -- Placeholder slugs (post-<uuid8>) can be upgraded once to a semantic slug, then lock.
  saved := public.blog_api('publish', placeholder_id, owner_id, 0, placeholder_version);
  if (saved->>'slug') is distinct from (expected_year || '/post-' || left(placeholder_id::text, 8)) then
    raise exception 'Fallback placeholder slug mismatch';
  end if;
  saved := public.blog_api('publish', placeholder_id, owner_id, 1, jsonb_set(placeholder_version, '{slug}', '"upgraded-name"'));
  if (saved->>'slug') is distinct from (expected_year || '/upgraded-name') then
    raise exception 'Placeholder slug could not be upgraded';
  end if;
end $$;
rollback;
