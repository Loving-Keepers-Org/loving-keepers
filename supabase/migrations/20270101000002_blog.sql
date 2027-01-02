-- The blog: posts written in Admin › Blog and read on /blog.
--
-- A post is a draft until an admin publishes it. A published post with a future published_at is
-- scheduled: visitors see it from that moment (public pages rebuild every few minutes). The body is
-- the editor's document (JSON), drawn on the site by our own renderer, so no stored HTML is ever
-- placed on a page. Pictures go in the public blog-images bucket; only admins can add or remove them.

begin;

create type public.blog_post_status as enum ('draft', 'published');

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title text not null default '' check (char_length(title) <= 160),
  excerpt text not null default '' check (char_length(excerpt) <= 300),
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb check (pg_column_size(content) <= 1048576),
  cover_path text check (cover_path is null or char_length(cover_path) <= 300),
  cover_alt text not null default '' check (char_length(cover_alt) <= 200),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  seo_title text not null default '' check (char_length(seo_title) <= 70),
  seo_description text not null default '' check (char_length(seo_description) <= 170),
  reading_minutes integer not null default 1 check (reading_minutes between 1 and 240),
  status public.blog_post_status not null default 'draft',
  published_at timestamptz,
  author_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint blog_posts_published_has_date check (status = 'draft' or published_at is not null),
  constraint blog_posts_published_has_title check (status = 'draft' or char_length(btrim(title)) >= 3)
);
comment on table public.blog_posts is 'Blog posts. Visitors see published posts whose published_at has passed.';
create index blog_posts_live on public.blog_posts (published_at desc) where status = 'published';
create index blog_posts_tags on public.blog_posts using gin (tags);

create trigger set_updated_at before update on public.blog_posts
  for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.blog_posts
  for each row execute function private.audit_row();

alter table public.blog_posts enable row level security;
create policy "anyone reads live posts" on public.blog_posts for select to anon, authenticated
  using (status = 'published' and published_at <= now());
create policy "admins read every post" on public.blog_posts for select to authenticated
  using ((select private.is_admin()));
create policy "admins write posts" on public.blog_posts for insert to authenticated
  with check ((select private.is_admin()));
create policy "admins change posts" on public.blog_posts for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins delete posts" on public.blog_posts for delete to authenticated
  using ((select private.is_admin()));

grant select on public.blog_posts to anon;
grant select, insert, update, delete on public.blog_posts to authenticated;

-- Pictures for posts: anyone can view them, only admins can add or remove them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-images', 'blog-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "admins add blog images" on storage.objects for insert to authenticated
  with check (bucket_id = 'blog-images' and (select private.is_admin()));
create policy "admins remove blog images" on storage.objects for delete to authenticated
  using (bucket_id = 'blog-images' and (select private.is_admin()));
create policy "admins list blog images" on storage.objects for select to authenticated
  using (bucket_id = 'blog-images' and (select private.is_admin()));

commit;
