begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-media', 'blog-media', false, 52428800,
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif',
        'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists blog_media_no_browser_access on storage.objects;
create policy blog_media_no_browser_access on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'blog-media') with check (bucket_id <> 'blog-media');

commit;
