-- ============================================================================
-- MSK STUDIO - Supabase Database & Storage Setup
-- Run this SQL once in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

create table if not exists public.portfolio_items (
    id bigint primary key,
    title text not null,
    category text not null,
    tag text default '',
    badge text default '',
    subtitle text default '',
    media_type text default 'image',
    video_url text default '',
    image text not null,
    cloud_url text default '',
    ratio text default 'auto',
    dimensions jsonb,
    created_at bigint not null,
    updated_at bigint not null
);

create table if not exists public.studio_settings (
    key text primary key,
    value jsonb,
    updated_at bigint not null
);

-- Enable Row Level Security (writes happen only through Vercel API using service_role key)
alter table public.portfolio_items enable row level security;
alter table public.studio_settings enable row level security;

grant usage on schema public to service_role;
grant all on table public.portfolio_items to service_role;
grant all on table public.studio_settings to service_role;

drop policy if exists "Public read portfolio_items" on public.portfolio_items;
create policy "Public read portfolio_items"
    on public.portfolio_items for select
    using (true);

-- Create public storage bucket for portfolio images, offer posters, slider photos & logo
insert into storage.buckets (id, name, public)
values ('msk-media', 'msk-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read msk-media" on storage.objects;
create policy "Public read msk-media"
    on storage.objects for select
    using (bucket_id = 'msk-media');
