-- ==========================================================
-- GamerZone FF — Hardened Supabase PostgreSQL Schema & RLS
-- Run this once in Supabase -> SQL Editor -> New Query
-- ==========================================================

-- 0. Admin Allowlist Table (NEVER allow arbitrary signed-up users admin writes)
create table if not exists public.admin_users (
  email text primary key
);

alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

-- Seed official admin email(s). Add your Supabase Auth login email here if different:
insert into public.admin_users (email)
values ('alokbarman135577@gmail.com'), ('alokkumar130325@gmail.com')
on conflict do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.role() = 'authenticated'
    and exists (
      select 1
      from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
$$;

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
  whatsapp text not null default '919211914305',
  email text default 'alokbarman135577@gmail.com',
  instagram text default 'https://instagram.com/gamerzoneff',
  deal_count text default '480+',
  announcement text default '100% Verified Bind Accounts • Live Video Check Available Before Payment • Instant Handover',
  tagline text default 'Buy clean, full-access Free Fire accounts — Evo Max vaults, OG Sakura & Criminal bundles, and Grandmaster IDs. Every account passes a live bind & recovery check before delivery.'
);

alter table public.site_settings add column if not exists email text default 'alokbarman135577@gmail.com';
insert into public.site_settings (id) values (1) on conflict (id) do nothing;

-- ==========================================================
-- Storefront RLS: Public Read, Strictly Allowlisted Admin Write
-- ==========================================================
alter table public.ff_ids enable row level security;
alter table public.deal_proofs enable row level security;
alter table public.terms_rules enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "Public read ff_ids" on public.ff_ids;
create policy "Public read ff_ids" on public.ff_ids for select using (true);

drop policy if exists "Public read deal_proofs" on public.deal_proofs;
create policy "Public read deal_proofs" on public.deal_proofs for select using (true);

drop policy if exists "Public read terms_rules" on public.terms_rules;
create policy "Public read terms_rules" on public.terms_rules for select using (true);

drop policy if exists "Public read site_settings" on public.site_settings;
create policy "Public read site_settings" on public.site_settings for select using (true);

drop policy if exists "Admin write ff_ids" on public.ff_ids;
create policy "Admin write ff_ids" on public.ff_ids
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin write deal_proofs" on public.deal_proofs;
create policy "Admin write deal_proofs" on public.deal_proofs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin write terms_rules" on public.terms_rules;
create policy "Admin write terms_rules" on public.terms_rules
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin write site_settings" on public.site_settings;
create policy "Admin write site_settings" on public.site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ==========================================================
-- 5. Unique Visitor Devices (No Direct Public UPDATE Allowed)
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
  for select to authenticated using (public.is_admin());

drop policy if exists "Public upsert visitor_devices" on public.visitor_devices;
drop policy if exists "Public insert visitor_devices" on public.visitor_devices;
drop policy if exists "Public update visitor_devices" on public.visitor_devices;

drop policy if exists "Admin manage visitor_devices" on public.visitor_devices;
create policy "Admin manage visitor_devices" on public.visitor_devices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ==========================================================
-- 6. Live Visitor Actions Feed
-- ==========================================================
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

create index if not exists idx_visitor_devices_last_seen on public.visitor_devices (last_seen desc);
create index if not exists idx_live_events_created_at on public.live_events (created_at desc);

drop policy if exists "Admin read live_events" on public.live_events;
create policy "Admin read live_events" on public.live_events
  for select to authenticated using (public.is_admin());

drop policy if exists "Public insert live_events" on public.live_events;
create policy "Public insert live_events" on public.live_events
  for insert with check (
    char_length(id) between 4 and 80
    and char_length(trim(device_id)) between 6 and 64
    and char_length(coalesce(state, '')) <= 64
    and char_length(coalesce(city, '')) <= 64
    and char_length(action) between 1 and 120
    and char_length(coalesce(detail, '')) <= 240
  );

-- ==========================================================
-- 7. Customer Orders Table (Private PII, Server-Only Paid Writes, Unique UTR)
-- ==========================================================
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
  utr text,
  verified_by text default '',
  verified_at bigint default 0,
  note text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table public.customer_orders add column if not exists utr text;
alter table public.customer_orders add column if not exists verified_by text default '';
alter table public.customer_orders add column if not exists verified_at bigint default 0;

create unique index if not exists idx_customer_orders_order_code on public.customer_orders (order_code);
create unique index if not exists idx_customer_orders_utr_unique
  on public.customer_orders (utr)
  where utr is not null and utr <> '';

alter table public.customer_orders enable row level security;

-- Drop old permissive public SELECT / INSERT policies (all public pending orders go strictly through create_pending_order RPC)
drop policy if exists "Public read customer_orders" on public.customer_orders;
drop policy if exists "Public create customer_orders" on public.customer_orders;
drop policy if exists "Public create pending customer_orders" on public.customer_orders;
drop policy if exists "Admin manage customer_orders" on public.customer_orders;
revoke insert, update, delete on public.customer_orders from anon;

-- Only allowlisted Admin can read/manage all orders directly via REST
create policy "Admin manage customer_orders" on public.customer_orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ==========================================================
-- Hardened SECURITY DEFINER RPCs (search_path locked to public)
-- ==========================================================

-- Atomic visitor ping (replaces permissive direct public table UPDATE)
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
set search_path = public
as $$
declare
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if p_device_id is null or char_length(trim(p_device_id)) < 4 or char_length(p_device_id) > 64 then
    return;
  end if;
  insert into public.visitor_devices (device_id, state, city, country, current_action, visit_count, first_seen, last_seen)
  values (
    trim(p_device_id),
    left(coalesce(nullif(p_state, ''), 'Unknown'), 64),
    left(coalesce(p_city, ''), 64),
    left(coalesce(nullif(p_country, ''), 'India'), 64),
    left(coalesce(p_action, 'Browsing Store'), 160),
    1, v_now, v_now
  )
  on conflict (device_id) do update set
    state = case when coalesce(p_state, '') <> '' and p_state <> 'Unknown' then left(p_state, 64) else public.visitor_devices.state end,
    city = case when coalesce(p_city, '') <> '' then left(p_city, 64) else public.visitor_devices.city end,
    current_action = left(coalesce(p_action, public.visitor_devices.current_action), 160),
    visit_count = case when p_is_new_open then public.visitor_devices.visit_count + 1 else public.visitor_devices.visit_count end,
    last_seen = v_now;
end;
$$;

-- Bind first email to a device (never overwrites existing binding without Admin unbind)
create or replace function public.bind_device_account(p_device_id text, p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing text;
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if p_device_id is null or char_length(trim(p_device_id)) < 6 or char_length(trim(p_device_id)) > 64 then
    return '';
  end if;
  if p_email is null or char_length(trim(p_email)) > 160 or trim(p_email) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return '';
  end if;
  select bound_email into v_existing from public.visitor_devices where device_id = p_device_id;
  if v_existing is not null and v_existing <> '' and lower(v_existing) <> lower(p_email) then
    return '***@***';
  end if;
  insert into public.visitor_devices (device_id, bound_email, first_seen, last_seen)
  values (p_device_id, lower(trim(p_email)), v_now, v_now)
  on conflict (device_id) do update set
    bound_email = case when public.visitor_devices.bound_email = '' then lower(trim(p_email)) else public.visitor_devices.bound_email end,
    last_seen = v_now;
  return lower(trim(p_email));
end;
$$;

-- Masked device account check (prevents leaking full customer emails to anonymous callers)
create or replace function public.check_device_account(p_device_id text)
returns text
language sql
security definer
set search_path = public
as $$
  select case
    when coalesce(bound_email, '') = '' then ''
    else regexp_replace(bound_email, '(^.).*(@.*$)', '\1***\2')
  end
  from public.visitor_devices
  where device_id = p_device_id
  limit 1;
$$;

-- Admin-only unbind RPC
create or replace function public.admin_unbind_device_account(p_device_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;
  update public.visitor_devices set bound_email = '' where device_id = p_device_id;
end;
$$;

-- Authoritative Server-Side Order Creation (Always derives price from ff_ids, always starts 'pending')
create or replace function public.create_pending_order(
  p_order_id text,
  p_order_code text,
  p_item_id text,
  p_customer_email text default '',
  p_customer_name text default '',
  p_device_id text default '',
  p_note text default ''
)
returns table (
  id text,
  order_code text,
  item_id text,
  item_code text,
  item_title text,
  price integer,
  status text,
  created_at bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.ff_ids%rowtype;
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
  v_recent_pending integer := 0;
  v_clean_device text := left(trim(coalesce(p_device_id, '')), 64);
begin
  if char_length(v_clean_device) < 6 then
    raise exception 'Invalid device fingerprint.';
  end if;
  if coalesce(p_order_id, '') !~ '^ord-[A-Za-z0-9_-]{4,48}$' or coalesce(p_order_code, '') !~ '^ORD-[A-Z0-9-]{4,24}$' then
    raise exception 'Invalid order reference format.';
  end if;

  select count(*) into v_recent_pending
  from public.customer_orders co
  where co.device_id = v_clean_device
    and co.status = 'pending'
    and co.created_at >= (v_now - 600000);

  if v_recent_pending >= 5 then
    raise exception 'Too many pending QR orders from this device. Wait a few minutes.';
  end if;

  select * into v_item from public.ff_ids f where f.id = p_item_id for share;
  if not found or v_item.status <> 'available' or v_item.price <= 0 then
    raise exception 'Selected Free Fire ID is unavailable or invalid.';
  end if;

  insert into public.customer_orders (
    id, order_code, customer_email, customer_name, device_id,
    item_id, item_code, item_title, price, status, note, created_at
  )
  values (
    p_order_id,
    p_order_code,
    lower(trim(coalesce(p_customer_email, ''))),
    left(trim(coalesce(p_customer_name, '')), 80),
    left(trim(coalesce(p_device_id, '')), 64),
    v_item.id,
    v_item.code,
    v_item.title,
    v_item.price,
    'pending',
    left(coalesce(p_note, 'Awaiting Paytm UPI payment'), 240),
    v_now
  )
  on conflict (id) do update set
    customer_email = case when public.customer_orders.status = 'pending' and public.customer_orders.device_id = left(trim(coalesce(p_device_id, '')), 64) and excluded.customer_email <> '' then excluded.customer_email else public.customer_orders.customer_email end,
    customer_name = case when public.customer_orders.status = 'pending' and public.customer_orders.device_id = left(trim(coalesce(p_device_id, '')), 64) and excluded.customer_name <> '' then excluded.customer_name else public.customer_orders.customer_name end,
    note = case when public.customer_orders.status = 'pending' and public.customer_orders.device_id = left(trim(coalesce(p_device_id, '')), 64) then excluded.note else public.customer_orders.note end;

  return query
  select o.id, o.order_code, o.item_id, o.item_code, o.item_title, o.price, o.status, o.created_at
  from public.customer_orders o
  where o.id = p_order_id;
end;
$$;

-- Safe scoped order lookup for buyer's own device/email (no public dump of all customers)
create or replace function public.get_my_orders(
  p_email text default '',
  p_device_id text default ''
)
returns table (
  id text,
  order_code text,
  item_id text,
  item_code text,
  item_title text,
  price integer,
  status text,
  note text,
  created_at bigint,
  verified_at bigint
)
language sql
security definer
set search_path = public
as $$
  select o.id, o.order_code, o.item_id, o.item_code, o.item_title, o.price, o.status,
    case when coalesce(trim(p_device_id), '') <> '' and o.device_id = trim(p_device_id) then o.note else '' end as note,
    o.created_at, o.verified_at
  from public.customer_orders o
  where (
    (coalesce(trim(p_email), '') <> '' and lower(o.customer_email) = lower(trim(p_email)))
    or (coalesce(trim(p_device_id), '') <> '' and o.device_id = trim(p_device_id))
  )
  order by o.created_at desc
  limit 50;
$$;

-- Atomic Backend-Only Payment Confirmation + UTR Replay Protection + Inventory Reservation
create or replace function public.confirm_paytm_order_atomic(
  p_order_code text,
  p_utr text,
  p_expected_amount integer,
  p_verified_by text default 'paytm-gmail-verifier',
  p_note text default ''
)
returns table (
  ok boolean,
  reason text,
  order_code text,
  item_id text,
  item_code text,
  item_title text,
  price integer,
  status text,
  utr text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.customer_orders%rowtype;
  v_item public.ff_ids%rowtype;
  v_utr text := upper(trim(coalesce(p_utr, '')));
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
  v_utr_owner text;
begin
  -- Strictly allow only trusted backend service_role or allowlisted Admin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Unauthorized: server-side verification privilege required';
  end if;

  if v_utr = '' then
    return query select false, 'MISSING_UTR'::text, p_order_code, ''::text, ''::text, ''::text, 0, ''::text, ''::text;
    return;
  end if;

  select * into v_order from public.customer_orders o where o.order_code = p_order_code for update;
  if not found then
    return query select false, 'ORDER_NOT_FOUND'::text, p_order_code, ''::text, ''::text, ''::text, 0, ''::text, v_utr;
    return;
  end if;

  if v_order.status = 'cancelled' then
    return query select false, 'ORDER_CANCELLED'::text, v_order.order_code, v_order.item_id, v_order.item_code, v_order.item_title, v_order.price, v_order.status, coalesce(v_order.utr, '');
    return;
  end if;

  if v_order.status in ('paid', 'handover', 'delivered') then
    return query select true, 'ALREADY_PAID'::text, v_order.order_code, v_order.item_id, v_order.item_code, v_order.item_title, v_order.price, v_order.status, coalesce(v_order.utr, v_utr);
    return;
  end if;

  if p_expected_amount is null or v_order.price <> p_expected_amount then
    return query select false, 'AMOUNT_MISMATCH'::text, v_order.order_code, v_order.item_id, v_order.item_code, v_order.item_title, v_order.price, v_order.status, v_utr;
    return;
  end if;

  -- Check if this UTR / Paytm reference was already used by ANY other order
  select co.order_code into v_utr_owner
  from public.customer_orders co
  where co.utr = v_utr and co.order_code <> v_order.order_code
  limit 1;

  if v_utr_owner is not null then
    return query select false, 'UTR_REPLAY_DETECTED'::text, v_order.order_code, v_order.item_id, v_order.item_code, v_order.item_title, v_order.price, v_order.status, v_utr;
    return;
  end if;

  -- Atomically reserve inventory item if still available
  if coalesce(v_order.item_id, '') <> '' then
    select * into v_item from public.ff_ids f where f.id = v_order.item_id for update;
    if found then
      if v_item.status <> 'available' then
        return query select false, 'ITEM_NO_LONGER_AVAILABLE'::text, v_order.order_code, v_order.item_id, v_order.item_code, v_order.item_title, v_order.price, v_order.status, v_utr;
        return;
      end if;
      update public.ff_ids set status = 'reserved' where public.ff_ids.id = v_item.id;
    end if;
  end if;

  update public.customer_orders
  set
    status = 'paid',
    utr = v_utr,
    verified_by = left(coalesce(p_verified_by, 'paytm-gmail-verifier'), 64),
    verified_at = v_now,
    note = case when coalesce(p_note, '') <> '' then left(p_note, 240) else 'Verified via Paytm Business Gmail (Ref: ' || v_utr || ')' end
  where public.customer_orders.id = v_order.id;

  return query select true, 'CONFIRMED'::text, v_order.order_code, v_order.item_id, v_order.item_code, v_order.item_title, v_order.price, 'paid'::text, v_utr;
end;
$$;

notify pgrst, 'reload schema';
