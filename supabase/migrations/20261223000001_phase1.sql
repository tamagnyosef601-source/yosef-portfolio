-- Phase 1: admin access, site text, videos, thumbnails.
-- Safe to run once on a new Supabase project (SQL Editor > New query > paste > Run).

-- ---------------------------------------------------------------------------
-- Who is the admin
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Every write rule below asks this one question.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins a where a.user_id = (select auth.uid())) $$;

-- Run by you, once, in the SQL Editor:  select make_admin('you@example.com');
create function public.make_admin(p_email text) returns text
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_id is null then
    raise exception 'No user with the email %. Add it first: Authentication > Users > Add user.', p_email;
  end if;
  insert into public.admins (user_id) values (v_id) on conflict do nothing;
  return p_email || ' is now the admin.';
end $$;

-- ---------------------------------------------------------------------------
-- Site text and design settings (one JSON document per area)
-- ---------------------------------------------------------------------------
create table public.site_content (
  key        text primary key check (key ~ '^[a-z][a-z0-9_-]{0,40}$'),
  value      jsonb not null check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Images. Files live in the "images" bucket as {id}/{width}.webp
-- ---------------------------------------------------------------------------
create table public.media (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default '',
  width      int  not null check (width  between 1 and 20000),
  height     int  not null check (height between 1 and 20000),
  widths     int[] not null check (cardinality(widths) between 1 and 6),
  color      text not null default '#3a3a3a' check (color ~ '^#[0-9a-f]{6}$'),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Video files. Kept apart from the project so a file can be replaced while
-- the title, link, likes and comments stay with the project.
-- ---------------------------------------------------------------------------
create table public.video_files (
  id               uuid primary key default gen_random_uuid(),
  provider         text not null check (provider in ('bunny', 'youtube', 'vimeo')),
  provider_id      text not null,
  state            text not null default 'uploading'
                   check (state in ('uploading', 'processing', 'ready', 'failed')),
  progress         int  not null default 0 check (progress between 0 and 100),
  error            text,
  file_name        text,
  file_size        bigint check (file_size > 0),
  width            int check (width  between 1 and 20000),
  height           int check (height between 1 and 20000),
  -- Set only when the shape is corrected by hand.
  aspect_w         numeric check (aspect_w > 0),
  aspect_h         numeric check (aspect_h > 0),
  aspect           numeric generated always as (
                     round(coalesce(aspect_w / aspect_h, width::numeric / height), 5)
                   ) stored,
  duration_seconds numeric check (duration_seconds >= 0),
  poster_id        uuid references public.media (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (provider, provider_id, id),
  check ((aspect_w is null) = (aspect_h is null)),
  check (coalesce(aspect_w / aspect_h, 1) between 0.2 and 5)
);

create table public.videos (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title            text not null check (length(trim(title)) between 1 and 140),
  description      text not null default '' check (length(description) <= 5000),
  status           text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  featured         boolean not null default false,
  position         int not null default 0,
  file_id          uuid references public.video_files (id) on delete set null,
  pending_file_id  uuid references public.video_files (id) on delete set null,
  thumbnail_id     uuid references public.media (id) on delete set null,
  thumbnail_source text not null default 'auto' check (thumbnail_source in ('auto', 'frame', 'custom')),
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index videos_order_idx   on public.videos (status, featured desc, position);
create index videos_file_idx    on public.videos (file_id);
create index videos_pending_idx on public.videos (pending_file_id);
create index videos_thumb_idx   on public.videos (thumbnail_id);
create index video_files_poster_idx on public.video_files (poster_id);

create table public.categories (
  id       uuid primary key default gen_random_uuid(),
  name     text not null check (length(trim(name)) between 1 and 40),
  slug     text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position int not null default 0
);
create table public.tags (
  id   uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create table public.video_categories (
  video_id    uuid references public.videos (id) on delete cascade,
  category_id uuid references public.categories (id) on delete cascade,
  primary key (video_id, category_id)
);
create table public.video_tags (
  video_id uuid references public.videos (id) on delete cascade,
  tag_id   uuid references public.tags (id) on delete cascade,
  primary key (video_id, tag_id)
);
create index video_categories_cat_idx on public.video_categories (category_id);
create index video_tags_tag_idx on public.video_tags (tag_id);

insert into public.categories (name, slug, position) values
  ('Ads', 'ads', 1), ('VSL', 'vsl', 2), ('UGC', 'ugc', 3),
  ('AI Video', 'ai-video', 4), ('Shorts', 'shorts', 5), ('YouTube', 'youtube', 6);

-- ---------------------------------------------------------------------------
-- Rate limits (server only). Keys are hashed before they get here.
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  key          text primary key,
  hits         int not null,
  window_start timestamptz not null
);
create function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_hits int;
begin
  delete from public.rate_limits where window_start < now() - interval '1 day';
  insert into public.rate_limits as r (key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function public.touch_updated_at() returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.site_content for each row execute function public.touch_updated_at();
create trigger touch before update on public.video_files  for each row execute function public.touch_updated_at();
create trigger touch before update on public.videos       for each row execute function public.touch_updated_at();

create function public.stamp_published_at() returns trigger language plpgsql set search_path = ''
as $$ begin
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create trigger stamp_published before insert or update of status on public.videos
  for each row execute function public.stamp_published_at();

-- New order in one step, so a dropped connection cannot leave it half saved.
create function public.reorder_videos(p_ids uuid[]) returns void
language sql security invoker set search_path = ''
as $$
  update public.videos v set position = o.n
  from unnest(p_ids) with ordinality as o (id, n) where v.id = o.id
$$;
create function public.reorder_categories(p_ids uuid[]) returns void
language sql security invoker set search_path = ''
as $$
  update public.categories c set position = o.n
  from unnest(p_ids) with ordinality as o (id, n) where c.id = o.id
$$;

-- Used by the visitor rules below. "Security definer" stops the rules on
-- videos and video_files from calling each other in a circle.
create function public.file_is_ready(p_file uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.video_files f
        where f.id = p_file and f.state = 'ready' and f.aspect is not null) $$;
create function public.file_is_public(p_file uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.videos v
        where v.file_id = p_file and v.status = 'published') $$;
create function public.media_is_public(p_media uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.videos v
        join public.video_files f on f.id = v.file_id and f.state = 'ready'
        where v.status = 'published' and (v.thumbnail_id = p_media or f.poster_id = p_media)) $$;

-- ---------------------------------------------------------------------------
-- Access rules. Start from nothing, then open only what is needed.
-- ---------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['admins','site_content','media','video_files','videos','categories',
                           'tags','video_categories','video_tags','rate_limits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Visitors: read only, published only, and only the columns the site shows.
grant select on public.site_content, public.media, public.categories, public.tags,
                public.video_categories, public.video_tags to anon;
grant select (id, slug, title, description, status, featured, position, file_id,
              thumbnail_id, published_at, updated_at) on public.videos to anon;
grant select (id, provider, provider_id, state, width, height, aspect,
              duration_seconds, poster_id) on public.video_files to anon;

create policy "visitors read site text"     on public.site_content for select to anon using (true);
create policy "visitors read categories"    on public.categories   for select to anon using (true);
create policy "visitors read published"     on public.videos       for select to anon
  using (status = 'published' and public.file_is_ready(file_id));
create policy "visitors read public files"  on public.video_files  for select to anon
  using (state = 'ready' and public.file_is_public(id));
create policy "visitors read public images" on public.media        for select to anon
  using (public.media_is_public(id));
create policy "visitors read video categories" on public.video_categories for select to anon
  using (exists (select 1 from public.videos v where v.id = video_id));
create policy "visitors read video tags"    on public.video_tags   for select to anon
  using (exists (select 1 from public.videos v where v.id = video_id));
create policy "visitors read used tags"     on public.tags         for select to anon
  using (exists (select 1 from public.video_tags vt where vt.tag_id = id));

-- Admin: everything, but only if the signed-in account is in public.admins.
do $$ declare t text; begin
  foreach t in array array['site_content','media','video_files','videos','categories',
                           'tags','video_categories','video_tags'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "admin full access" on public.%I for all to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.file_is_ready(uuid), public.file_is_public(uuid),
                          public.media_is_public(uuid) to anon;
grant execute on function public.reorder_videos(uuid[]), public.reorder_categories(uuid[]) to authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;

-- ---------------------------------------------------------------------------
-- Image storage: anyone can open an image by its (random) address,
-- only the admin can list, add, change or delete.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/webp'])
on conflict (id) do nothing;
create policy "admin manages images" on storage.objects for all to authenticated
  using (bucket_id = 'images' and (select public.is_admin()))
  with check (bucket_id = 'images' and (select public.is_admin()));
