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

-- ==========================================================
-- 5. Unique Visitor Devices (State + Live Activity + Anti-Multi-Account)
-- ==========================================================
create table if not exists public.visitor_devices (
  device_id text primary key,
  state text default 'Unknown',
  city text default '',
  country text default 'India',
  current_action text default 'Browsing Store',
  visit_count integer not null default 1,
  bound_email text default '',
  first_seen bigint not null default (extract(epoch from now()) * 1000)::bigint,
  last_seen bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table public.visitor_devices enable row level security;

drop policy if exists "Admin read visitor_devices" on public.visitor_devices;
create policy "Admin read visitor_devices" on public.visitor_devices
  for select to authenticated using (true);

drop policy if exists "Public upsert visitor_devices" on public.visitor_devices;
create policy "Public insert visitor_devices" on public.visitor_devices
  for insert with check (true);

drop policy if exists "Public update visitor_devices" on public.visitor_devices;
create policy "Public update visitor_devices" on public.visitor_devices
  for update using (true) with check (true);

-- 6. Live Visitor Actions Feed
create table if not exists public.live_events (
  id text primary key,
  device_id text not null,
  state text default 'Unknown',
  city text default '',
  action text not null,
  detail text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table public.live_events enable row level security;

drop policy if exists "Admin read live_events" on public.live_events;
create policy "Admin read live_events" on public.live_events
  for select to authenticated using (true);

drop policy if exists "Public insert live_events" on public.live_events;
create policy "Public insert live_events" on public.live_events
  for insert with check (true);

-- 7. Customer Orders Table
create table if not exists public.customer_orders (
  id text primary key,
  order_code text not null,
  customer_email text default '',
  customer_name text default '',
  device_id text default '',
  item_id text default '',
  item_code text default '',
  item_title text not null,
  price integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'paid', 'handover', 'delivered', 'cancelled')),
  note text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table public.customer_orders enable row level security;

drop policy if exists "Public read customer_orders" on public.customer_orders;
create policy "Public read customer_orders" on public.customer_orders
  for select using (true);

drop policy if exists "Public create customer_orders" on public.customer_orders;
create policy "Public create customer_orders" on public.customer_orders
  for insert with check (true);

drop policy if exists "Admin manage customer_orders" on public.customer_orders;
create policy "Admin manage customer_orders" on public.customer_orders
  for all to authenticated using (true) with check (true);

-- Helper RPCs for atomic visitor count & anti-multi-account check
create or replace function public.ping_visitor_device(
  p_device_id text,
  p_state text,
  p_city text,
  p_country text,
  p_action text,
  p_is_new_open boolean default false
)
returns void
language plpgsql
security definer
as $$
declare
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  insert into public.visitor_devices (device_id, state, city, country, current_action, visit_count, first_seen, last_seen)
  values (p_device_id, coalesce(nullif(p_state, ''), 'Unknown'), coalesce(p_city, ''), coalesce(nullif(p_country, ''), 'India'), coalesce(p_action, 'Browsing Store'), 1, v_now, v_now)
  on conflict (device_id) do update set
    state = case when coalesce(p_state, '') <> '' and p_state <> 'Unknown' then p_state else public.visitor_devices.state end,
    city = case when coalesce(p_city, '') <> '' then p_city else public.visitor_devices.city end,
    current_action = coalesce(p_action, public.visitor_devices.current_action),
    visit_count = case when p_is_new_open then public.visitor_devices.visit_count + 1 else public.visitor_devices.visit_count end,
    last_seen = v_now;
end;
$$;

create or replace function public.bind_device_account(p_device_id text, p_email text)
returns text
language plpgsql
security definer
as $$
declare
  v_existing text;
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select bound_email into v_existing from public.visitor_devices where device_id = p_device_id;
  if v_existing is not null and v_existing <> '' and lower(v_existing) <> lower(p_email) then
    return v_existing;
  end if;
  insert into public.visitor_devices (device_id, bound_email, first_seen, last_seen)
  values (p_device_id, lower(p_email), v_now, v_now)
  on conflict (device_id) do update set
    bound_email = case when public.visitor_devices.bound_email = '' then lower(p_email) else public.visitor_devices.bound_email end,
    last_seen = v_now;
  return lower(p_email);
end;
$$;

create or replace function public.check_device_account(p_device_id text)
returns text
language sql
security definer
as $$
  select coalesce(bound_email, '') from public.visitor_devices where device_id = p_device_id limit 1;
$$;
