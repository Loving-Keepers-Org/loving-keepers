-- The blog: who can read and write posts, scheduling, and the rules on a published post.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000b1a1', 'blog.admin@example.test', '{"role":"family","full_name":"Blog Admin"}'),
  ('00000000-0000-0000-0000-00000000b1f1', 'blog.family@example.test', '{"role":"family","full_name":"Blog Reader"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000b1a1';

insert into public.blog_posts (id, slug, title, status, published_at) values
  ('00000000-0000-0000-0000-00000000b101', 'test-live-post', 'A live post', 'published', now() - interval '1 day'),
  ('00000000-0000-0000-0000-00000000b102', 'test-scheduled-post', 'A scheduled post', 'published', now() + interval '1 day'),
  ('00000000-0000-0000-0000-00000000b103', 'test-draft-post', 'A draft', 'draft', null);

select throws_ok($$ insert into public.blog_posts (slug, title, status) values ('test-no-date', 'No date', 'published') $$,
  '23514', null, 'a published post needs a date');
select throws_ok($$ insert into public.blog_posts (slug, title) values ('Not A Slug!', 'Bad slug') $$,
  '23514', null, 'slugs are lowercase words joined by hyphens');
select throws_ok($$ insert into public.blog_posts (slug, title) values ('test-live-post', 'Same slug') $$,
  '23505', null, 'each slug is used once');

set local role anon;
select results_eq($$ select slug from public.blog_posts where slug like 'test-%' order by slug $$, array['test-live-post'],
  'visitors see only published posts whose time has come');
select throws_ok($$ insert into public.blog_posts (slug, title) values ('test-anon', 'Anon') $$, '42501', null, 'visitors cannot write');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b1f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select slug from public.blog_posts where slug like 'test-%' order by slug $$, array['test-live-post'],
  'signed-in customers see the same');
select throws_ok($$ insert into public.blog_posts (slug, title) values ('test-family', 'Family') $$, '42501', null, 'customers cannot write');
select is_empty($$ update public.blog_posts set title = 'Changed' where slug = 'test-live-post' returning id $$, 'or change posts');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b1a1","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.blog_posts where slug like 'test-%'), 3, 'admins see drafts and scheduled posts');
select lives_ok($$ insert into public.blog_posts (slug, title) values ('test-admin-draft', 'New draft') $$, 'admins write posts');
select lives_ok($$ update public.blog_posts set status = 'published', published_at = now() where slug = 'test-draft-post' $$, 'and publish them');
reset role;

select is((select count(*)::int from storage.buckets where id = 'blog-images' and public), 1, 'blog pictures are public');

select * from finish();
rollback;
