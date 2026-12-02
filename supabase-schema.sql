-- ==========================================================
-- GamerZone FF — Supabase PostgreSQL Schema & Security Rules
-- Free Tier: 500MB DB, Unlimited API Requests, 50,000 MAU
-- Run this once in Supabase -> SQL Editor -> New Query
-- ==========================================================

-- 1. Free Fire IDs Table
create table if not exists public.ff_ids (
  id text primary key,
  code text not null,
  title text not null,
  price integer not null default 0,
  original_price integer not null default 0,
  status text not null default 'available' check (status in ('available', 'reserved', 'sold')),
  bind text not null default 'Facebook',
  level integer not null default 60,
  likes text default '10K',
  rank text default 'Heroic',
  uid text default 'Protected',
  category text default 'pro',
  featured boolean not null default false,
  evo_guns jsonb not null default '[]'::jsonb,
  bundles jsonb not null default '[]'::jsonb,
  notes text default '',
  images jsonb not null default '[]'::jsonb,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- 2. Deal Proofs Table
create table if not exists public.deal_proofs (
  id text primary key,
  title text not null,
  type text not null default 'payment' check (type in ('payment', 'handover', 'review')),
  amount integer default 0,
  buyer text not null,
  date text default '',
  note text default '',
  image text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- 3. Terms & Conditions Table
create table if not exists public.terms_rules (
  id text primary key,
  title text not null,
  body text not null,
  sort_order integer not null default 0
);

-- 4. Site Settings Singleton Table
create table if not exists public.site_settings (
  id integer primary key default 1 check (id = 1),
  whatsapp text not null default '919876543210',
  telegram text default 'https://t.me/gamerzoneff',
  instagram text default 'https://instagram.com/gamerzoneff',
  deal_count text default '480+',
  announcement text default '100% Verified Bind Accounts • Live Video Check Available Before Payment • Instant Handover',
  tagline text default 'Buy clean, full-access Free Fire accounts — Evo Max vaults, OG Sakura & Criminal bundles, and Grandmaster IDs. Every account passes a live bind & recovery check before delivery.'
);

insert into public.site_settings (id) values (1) on conflict (id) do nothing;

-- ==========================================================
-- Row Level Security (RLS)
-- Public visitors can READ everything.
-- Only authenticated Admin user (created in Supabase Auth) can WRITE.
-- ==========================================================

alter table public.ff_ids enable row level security;
alter table public.deal_proofs enable row level security;
alter table public.terms_rules enable row level security;
alter table public.site_settings enable row level security;

-- Public Read Policies
drop policy if exists "Public read ff_ids" on public.ff_ids;
create policy "Public read ff_ids" on public.ff_ids for select using (true);

drop policy if exists "Public read deal_proofs" on public.deal_proofs;
create policy "Public read deal_proofs" on public.deal_proofs for select using (true);

drop policy if exists "Public read terms_rules" on public.terms_rules;
create policy "Public read terms_rules" on public.terms_rules for select using (true);

drop policy if exists "Public read site_settings" on public.site_settings;
create policy "Public read site_settings" on public.site_settings for select using (true);

-- Authenticated Admin Write Policies
drop policy if exists "Admin write ff_ids" on public.ff_ids;
create policy "Admin write ff_ids" on public.ff_ids
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin write deal_proofs" on public.deal_proofs;
create policy "Admin write deal_proofs" on public.deal_proofs
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin write terms_rules" on public.terms_rules;
create policy "Admin write terms_rules" on public.terms_rules
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin write site_settings" on public.site_settings;
create policy "Admin write site_settings" on public.site_settings
  for all to authenticated using (true) with check (true);
