-- Bikemoko cloud schema (Supabase / Postgres 15).
-- Mirrors src/domain/types.ts. Run the whole file once in the Supabase SQL editor.
-- It can be re-run safely: tables use IF NOT EXISTS, functions CREATE OR REPLACE, policies are dropped and recreated.
--
-- Design notes
--  * Money is bigint centavos. Ids are text because the app generates them on the device (uid()).
--  * Appointments are folded into work_orders (scheduled_start / scheduled_end / bay / mechanic_id).
--  * Staff, customer and document references to staff are "soft" (no foreign key) so rows can arrive in any order.
--  * stock_levels, stock_movements, sales, sale_items, payments, work_orders and work_order_items are written ONLY by the
--    SECURITY DEFINER functions below. Direct insert/update/delete is revoked, so the ledger cannot be bypassed.
--  * Every RPC takes p_idem (a client generated uuid). The first call stores its result in sync_log; replaying the same
--    key returns that stored result and changes nothing, so an offline outbox can be re-sent safely.
--  * Roles come from public.staff.user_id = auth.uid(). RLS and the RPCs both check them.
--  * Adjustments (physical counts) may leave quantity below reserved, because the shelf is the truth. Sales, transfers,
--    reservations and billing never take available (quantity - reserved) below zero.

create schema if not exists extensions;
create schema if not exists app;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- enums
do $$ begin create type public.staff_role as enum ('owner','cashier','advisor','mechanic','warehouse'); exception when duplicate_object then null; end $$;
do $$ begin create type public.location_code as enum ('STORE','WAREHOUSE'); exception when duplicate_object then null; end $$;
do $$ begin create type public.movement_reason as enum ('sale','po_receive','transfer','repair','adjustment','return','opening'); exception when duplicate_object then null; end $$;
do $$ begin create type public.po_status as enum ('draft','sent','partial','received','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type public.channel as enum ('sms','messenger','viber'); exception when duplicate_object then null; end $$;
do $$ begin create type public.line_kind as enum ('labor','part'); exception when duplicate_object then null; end $$;
do $$ begin create type public.estimate_status as enum ('draft','sent','approved','declined','converted'); exception when duplicate_object then null; end $$;
do $$ begin create type public.job_status as enum ('scheduled','checked_in','in_repair','waiting_parts','quality_check','ready','completed','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type public.pay_method as enum ('cash','gcash','maya','bank','card'); exception when duplicate_object then null; end $$;
do $$ begin create type public.notify_trigger as enum ('appointment_confirmed','estimate_ready','waiting_parts','ready_for_pickup','follow_up'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.staff (
  id text primary key,
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  role public.staff_role not null,
  pin text not null default '',            -- 4-digit quick-switch PIN on shared devices (not a login credential)
  skills text[] not null default '{}',
  daily_capacity_mins int not null default 0 check (daily_capacity_mins >= 0),
  color text not null default '#888888',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  sku text not null unique,
  barcode text not null default '',
  name text not null,
  category text not null default '',
  brand text not null default '',
  is_serialized boolean not null default false,
  is_bundle boolean not null default false,
  bundle_items jsonb not null default '[]',   -- [{productId, qty}]
  cost bigint not null default 0 check (cost >= 0),
  price bigint not null default 0 check (price >= 0),
  unit text not null default 'pc',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.products add column if not exists images jsonb not null default '[]';   -- JPEG data URLs, first is the main photo
create index if not exists products_barcode_idx on public.products (barcode) where barcode <> '';

create table if not exists public.stock_levels (
  product_id text not null references public.products (id),
  location public.location_code not null,
  quantity int not null default 0 check (quantity >= 0),   -- on hand
  reserved int not null default 0 check (reserved >= 0),   -- held for approved repair jobs
  reorder_point int not null default 0 check (reorder_point >= 0),
  bin text not null default '',
  updated_at timestamptz not null default now(),
  primary key (product_id, location)
);

create table if not exists public.stock_movements (   -- immutable ledger
  id text primary key,
  product_id text not null references public.products (id),
  from_location public.location_code,
  to_location public.location_code,
  qty int not null check (qty > 0),
  reason public.movement_reason not null,
  ref_id text,
  staff_id text,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_location is not null or to_location is not null)
);
create index if not exists stock_movements_product_idx on public.stock_movements (product_id, created_at);
create index if not exists stock_movements_ref_idx on public.stock_movements (ref_id);

create table if not exists public.suppliers (
  id text primary key,
  name text not null,
  contact text not null default '',
  phone text not null default '',
  avg_lead_days int not null default 0,
  reliability numeric(4,2) not null default 1 check (reliability between 0 and 1),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.supplier_products (
  id text primary key,
  supplier_id text not null references public.suppliers (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  supplier_sku text not null default '',
  unit_cost bigint not null default 0 check (unit_cost >= 0),
  lead_days int not null default 0,
  moq int not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_orders (
  id text primary key,
  po_no text not null,
  supplier_id text not null references public.suppliers (id),
  status public.po_status not null default 'draft',
  notes text not null default '',
  created_at timestamptz not null default now(),
  expected_date timestamptz,
  received_date timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists purchase_orders_supplier_idx on public.purchase_orders (supplier_id);

create table if not exists public.purchase_order_items (
  po_id text not null references public.purchase_orders (id) on delete cascade,
  line_no int not null,
  product_id text not null references public.products (id),
  qty int not null check (qty > 0),
  unit_cost bigint not null default 0 check (unit_cost >= 0),
  received_qty int not null default 0 check (received_qty >= 0),
  primary key (po_id, line_no)
);

create table if not exists public.customers (
  id text primary key,
  name text not null,
  phone text not null default '',
  messenger text not null default '',
  channel public.channel not null default 'sms',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_bikes (
  id text primary key,
  customer_id text not null references public.customers (id) on delete cascade,
  brand text not null default '',
  model text not null default '',
  serial text not null default '',
  color text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists customer_bikes_customer_idx on public.customer_bikes (customer_id);

create table if not exists public.services (
  id text primary key,
  name text not null,
  category text not null default '',
  labor_fee bigint not null default 0 check (labor_fee >= 0),
  duration_mins int not null default 30,
  checklist jsonb not null default '[]',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.work_estimates (
  id text primary key,
  est_no text not null,
  customer_id text not null references public.customers (id),
  bike_id text,
  status public.estimate_status not null default 'draft',
  complaint text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.work_estimate_items (
  id text primary key,
  estimate_id text not null references public.work_estimates (id) on delete cascade,
  line_no int not null,
  kind public.line_kind not null,
  ref_id text not null default '',
  name text not null default '',
  qty int not null check (qty > 0),
  unit_price bigint not null default 0 check (unit_price >= 0),
  duration_mins int not null default 0,
  short boolean not null default false
);
create index if not exists work_estimate_items_est_idx on public.work_estimate_items (estimate_id);

create table if not exists public.work_orders (
  id text primary key,
  job_no text not null,
  estimate_id text references public.work_estimates (id),
  customer_id text not null references public.customers (id),
  bike_id text,
  mechanic_id text,
  bay text not null default '',
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  actual_start timestamptz,
  actual_end timestamptz,
  timer_since timestamptz,
  worked_mins int not null default 0 check (worked_mins >= 0),
  status public.job_status not null default 'scheduled',
  checklist jsonb not null default '[]',
  complaint text not null default '',
  intake_notes text not null default '',
  photos jsonb not null default '[]',
  deposit bigint not null default 0 check (deposit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scheduled_end > scheduled_start),
  -- One mechanic cannot be in two open jobs at once, and one bay cannot hold two open jobs at once.
  constraint work_orders_mechanic_no_overlap exclude using gist (
    mechanic_id with =, tstzrange(scheduled_start, scheduled_end, '[)') with &&
  ) where (mechanic_id is not null and status in ('scheduled','checked_in','in_repair','waiting_parts','quality_check')),
  constraint work_orders_bay_no_overlap exclude using gist (
    bay with =, tstzrange(scheduled_start, scheduled_end, '[)') with &&
  ) where (bay <> '' and status in ('scheduled','checked_in','in_repair','waiting_parts','quality_check'))
);
create index if not exists work_orders_mechanic_idx on public.work_orders (mechanic_id, scheduled_start);
create index if not exists work_orders_customer_idx on public.work_orders (customer_id);

create table if not exists public.work_order_items (
  id text primary key,
  work_order_id text not null references public.work_orders (id) on delete cascade,
  line_no int not null,
  kind public.line_kind not null,
  ref_id text not null default '',
  name text not null default '',
  qty int not null check (qty > 0),
  unit_price bigint not null default 0 check (unit_price >= 0),
  duration_mins int not null default 0,
  short boolean not null default false     -- part was out of stock when booked: not reserved
);
create index if not exists work_order_items_wo_idx on public.work_order_items (work_order_id);

create table if not exists public.shifts (
  id text primary key,
  staff_id text not null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_cash bigint not null default 0 check (opening_cash >= 0),
  counted_cash bigint check (counted_cash is null or counted_cash >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales (
  id text primary key,
  receipt_no text not null,
  subtotal bigint not null default 0,
  discount bigint not null default 0 check (discount >= 0),
  total bigint not null default 0 check (total >= 0),
  change bigint not null default 0 check (change >= 0),
  work_order_id text references public.work_orders (id),
  customer_id text,
  staff_id text,
  shift_id text,
  voided boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_created_idx on public.sales (created_at);
create index if not exists sales_receipt_idx on public.sales (receipt_no);

create table if not exists public.sale_items (
  sale_id text not null references public.sales (id) on delete cascade,
  line_no int not null,
  product_id text references public.products (id),   -- null for labour lines
  name text not null default '',
  qty int not null check (qty > 0),
  unit_price bigint not null default 0 check (unit_price >= 0),
  serial text not null default '',
  kind public.line_kind not null default 'part',
  primary key (sale_id, line_no)
);

create table if not exists public.payments (
  sale_id text not null references public.sales (id) on delete cascade,
  line_no int not null,
  method public.pay_method not null,
  amount bigint not null check (amount >= 0),
  ref text not null default '',
  primary key (sale_id, line_no)
);

create table if not exists public.notification_logs (
  id text primary key,
  customer_id text not null,
  work_order_id text,
  channel public.channel not null,
  "trigger" public.notify_trigger not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.settings (
  id text primary key check (id = 'shop'),
  shop_name text not null default 'Bikemoko',
  address text not null default '',
  phone text not null default '',
  facebook_page text not null default '',
  receipt_footer text not null default '',
  warranty_days int not null default 30,
  dead_stock_days int not null default 90,
  follow_up_days int not null default 7,
  open_hour int not null default 8,
  close_hour int not null default 18,
  updated_at timestamptz not null default now()
);

-- Idempotency ledger: one row per RPC call the server has accepted.
create table if not exists public.sync_log (
  idem_key uuid primary key,
  rpc text not null,
  user_id uuid,
  result jsonb,
  created_at timestamptz not null default now()
);

-- updated_at is what devices pull by. Stamp it on every write.
create or replace function app.touch() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['staff','products','stock_levels','stock_movements','suppliers','supplier_products','purchase_orders',
    'customers','customer_bikes','services','work_estimates','work_orders','shifts','sales','notification_logs','settings'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function app.touch()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- role helpers (used by RLS and RPCs)
create or replace function app.my_role() returns public.staff_role
language sql stable security definer set search_path = public, pg_temp as $$
  select role from public.staff where user_id = auth.uid() and active limit 1 $$;

create or replace function app.my_staff_id() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select id from public.staff where user_id = auth.uid() and active limit 1 $$;

create or replace function app.require_role(p_roles text[]) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := app.my_role()::text;
begin
  if r is null or not (r = any (p_roles)) then
    raise exception 'Your role (%) cannot do this', coalesce(r, 'not signed in') using errcode = '42501';
  end if;
  return r;
end $$;

-- ---------------------------------------------------------------- internal helpers
create or replace function app.snake(j jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(lower(regexp_replace(k, '([A-Z])', '_\1', 'g')), v), '{}'::jsonb) from jsonb_each(j) as t(k, v) $$;

-- Idempotency: returns the stored result when this key was already used, otherwise claims the key and returns null.
create or replace function app.idem_begin(p_idem uuid, p_rpc text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p_idem is null then raise exception 'p_idem is required' using errcode = 'BK010'; end if;
  insert into public.sync_log (idem_key, rpc, user_id) values (p_idem, p_rpc, auth.uid()) on conflict do nothing;
  if found then return null; end if;
  select result into r from public.sync_log where idem_key = p_idem;
  return coalesce(r, jsonb_build_object('ok', true, 'replayed', true));
end $$;

create or replace function app.idem_end(p_idem uuid, p_result jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin update public.sync_log set result = p_result where idem_key = p_idem; return p_result; end $$;

-- Insert or merge one row from a JSON object (camelCase or snake_case keys). Only the keys given are written.
create or replace function app.upsert_json(p_table text, p_row jsonb) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_new jsonb := app.snake(p_row); v_cur jsonb; v_cols text; v_sets text; v_id text := app.snake(p_row)->>'id';
begin
  if v_id is null then raise exception 'Row has no id' using errcode = 'BK011'; end if;
  execute format('select to_jsonb(t) from public.%I t where id = $1', p_table) into v_cur using v_id;
  v_new := coalesce(v_cur, '{}'::jsonb) || v_new;
  select string_agg(quote_ident(attname), ', '),
         string_agg(format('%1$I = excluded.%1$I', attname), ', ') filter (where attname <> 'id')
    into v_cols, v_sets
  from pg_attribute
  where attrelid = ('public.' || quote_ident(p_table))::regclass and attnum > 0 and not attisdropped
    and attname in (select jsonb_object_keys(v_new));
  execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict (id) do update set %3$s',
                 p_table, v_cols, v_sets) using v_new;
  return v_id;
end $$;

create or replace function app.expand_bundle(p_product text, p_qty int, p_depth int default 0)
returns table (product_id text, qty int) language plpgsql stable strict security definer set search_path = public, pg_temp as $$
declare p public.products; b jsonb;
begin
  select * into p from public.products where id = p_product;
  if not found then raise exception 'Unknown product %', p_product using errcode = 'BK005'; end if;
  if p.is_bundle and jsonb_array_length(p.bundle_items) > 0 and p_depth < 4 then
    for b in select value from jsonb_array_elements(p.bundle_items) loop
      return query select * from app.expand_bundle(b->>'productId', (b->>'qty')::int * p_qty, p_depth + 1);
    end loop;
  else
    return query select p_product, p_qty;
  end if;
end $$;

-- The only place stock quantities change. Writes the ledger row and updates the level together.
create or replace function app.apply_move(
  p_id text, p_product text, p_from public.location_code, p_to public.location_code, p_qty int,
  p_reason public.movement_reason, p_ref text, p_staff text, p_note text, p_at timestamptz,
  p_from_reserved boolean default false, p_allow_negative boolean default false
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.stock_levels;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
  if p_from is null and p_to is null then raise exception 'A movement needs a from or a to location' using errcode = 'BK002'; end if;
  if p_from is not null and p_from = p_to then raise exception 'Pick two different locations' using errcode = 'BK002'; end if;
  if exists (select 1 from public.stock_movements where id = p_id) then return; end if;   -- already applied

  insert into public.stock_levels (product_id, location)
    select p_product, x from unnest(array[p_from, p_to]) x where x is not null on conflict do nothing;
  perform 1 from public.stock_levels where product_id = p_product and location in (p_from, p_to) order by location for update;

  if p_from is not null then
    select * into v from public.stock_levels where product_id = p_product and location = p_from;
    if p_from_reserved then
      if v.reserved < p_qty then raise exception 'Not enough reserved stock' using errcode = 'BK001'; end if;
      update public.stock_levels set quantity = quantity - p_qty, reserved = reserved - p_qty where product_id = p_product and location = p_from;
    else
      if not p_allow_negative and v.quantity - v.reserved < p_qty then
        raise exception 'Only % available in %', greatest(v.quantity - v.reserved, 0), lower(p_from::text) using errcode = 'BK001';
      end if;
      update public.stock_levels set quantity = quantity - p_qty where product_id = p_product and location = p_from;
    end if;
  end if;
  if p_to is not null then
    update public.stock_levels set quantity = quantity + p_qty where product_id = p_product and location = p_to;
  end if;
  insert into public.stock_movements (id, product_id, from_location, to_location, qty, reason, ref_id, staff_id, note, created_at)
    values (p_id, p_product, p_from, p_to, p_qty, p_reason, p_ref, p_staff, coalesce(p_note, ''), coalesce(p_at, now()))
    on conflict (id) do nothing;
end $$;

create or replace function app.reserve(p_product text, p_loc public.location_code, p_qty int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.stock_levels;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
  select * into v from public.stock_levels where product_id = p_product and location = p_loc for update;
  if not found or v.quantity - v.reserved < p_qty then
    raise exception 'Only % available to reserve', greatest(coalesce(v.quantity - v.reserved, 0), 0) using errcode = 'BK001';
  end if;
  update public.stock_levels set reserved = reserved + p_qty where product_id = p_product and location = p_loc;
end $$;

create or replace function app.release(p_product text, p_loc public.location_code, p_qty int) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.stock_levels set reserved = greatest(0, reserved - p_qty) where product_id = p_product and location = p_loc $$;

create or replace function app.job_can_move(f public.job_status, t public.job_status) returns boolean
language sql immutable as $$
  select case f
    when 'scheduled' then t in ('checked_in','cancelled')
    when 'checked_in' then t in ('in_repair','waiting_parts','cancelled')
    when 'in_repair' then t in ('waiting_parts','quality_check')
    when 'waiting_parts' then t in ('in_repair','cancelled')
    when 'quality_check' then t in ('in_repair','ready')
    when 'ready' then t = 'completed'
    else false end $$;

-- Owner, cashier and advisor may touch any job; a mechanic only the jobs assigned to them.
create or replace function app.job_access(p_mechanic text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := app.require_role(array['owner','cashier','advisor','mechanic']);
begin
  if r = 'mechanic' and p_mechanic is distinct from app.my_staff_id() then
    raise exception 'That job is assigned to another mechanic' using errcode = '42501';
  end if;
  return r;
end $$;

-- Money rule shared with the app: only cash may exceed the amount due.
create or replace function app.settle(p_due bigint, p_payments jsonb, out ok boolean, out change bigint)
language plpgsql immutable as $$
declare v_paid bigint; v_noncash bigint;
begin
  select coalesce(sum((p->>'amount')::bigint), 0), coalesce(sum((p->>'amount')::bigint) filter (where p->>'method' <> 'cash'), 0)
    into v_paid, v_noncash from jsonb_array_elements(coalesce(p_payments, '[]')) p;
  if v_noncash > p_due then ok := false; change := 0;
  else ok := v_paid >= p_due; change := greatest(0, v_paid - p_due); end if;
end $$;

-- Writes a work order and its lines, reserves Store parts. Parts that are short are flagged, not reserved,
-- unless p_allow_short is false (walk-in jobs), in which case the whole call fails.
create or replace function app.create_work_order(p_wo jsonb, p_allow_short boolean, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id text := p_wo->>'id'; r record; v_any_short boolean := false; v_short boolean; v_status public.job_status;
begin
  if exists (select 1 from public.work_orders where id = v_id) then return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true); end if;
  v_status := coalesce(nullif(p_wo->>'status', ''), 'scheduled')::public.job_status;
  begin
    insert into public.work_orders (id, job_no, estimate_id, customer_id, bike_id, mechanic_id, bay, scheduled_start, scheduled_end,
      actual_start, actual_end, timer_since, worked_mins, status, checklist, complaint, intake_notes, photos, deposit, created_at)
    values (v_id, p_wo->>'jobNo', nullif(p_wo->>'estimateId', ''), p_wo->>'customerId', nullif(p_wo->>'bikeId', ''),
      nullif(p_wo->>'mechanicId', ''), coalesce(p_wo->>'bay', ''), (p_wo->>'scheduledStart')::timestamptz, (p_wo->>'scheduledEnd')::timestamptz,
      (p_wo->>'actualStart')::timestamptz, (p_wo->>'actualEnd')::timestamptz, (p_wo->>'timerSince')::timestamptz,
      coalesce((p_wo->>'workedMins')::int, 0), v_status, coalesce(p_wo->'checklist', '[]'), coalesce(p_wo->>'complaint', ''),
      coalesce(p_wo->>'intakeNotes', ''), coalesce(p_wo->'photos', '[]'), coalesce((p_wo->>'deposit')::bigint, 0),
      coalesce((p_wo->>'createdAt')::timestamptz, p_at));
  exception when exclusion_violation then
    raise exception 'Time clash: that mechanic or bay is already booked for this time' using errcode = 'BK003';
  end;
  for r in select value as l, ord::int as n from jsonb_array_elements(coalesce(p_wo->'lines', '[]')) with ordinality as t(value, ord) order by ord loop
    v_short := false;
    if r.l->>'kind' = 'part' then
      begin
        perform app.reserve(r.l->>'refId', 'STORE', (r.l->>'qty')::int);
      exception when sqlstate 'BK001' then
        if not p_allow_short then raise; end if;
        v_short := true; v_any_short := true;
      end;
    end if;
    insert into public.work_order_items (id, work_order_id, line_no, kind, ref_id, name, qty, unit_price, duration_mins, short)
      values (coalesce(r.l->>'id', gen_random_uuid()::text), v_id, r.n, (r.l->>'kind')::public.line_kind, coalesce(r.l->>'refId', ''),
        coalesce(r.l->>'name', ''), (r.l->>'qty')::int, coalesce((r.l->>'unitPrice')::bigint, 0),
        coalesce((r.l->>'durationMins')::int, 0), v_short);
  end loop;
  if v_any_short then update public.work_orders set status = 'waiting_parts' where id = v_id and status = 'scheduled'; end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'short', v_any_short);
end $$;

-- ================================================================ RPCs (all take p_idem)

-- POS sale. Payload mirrors the app outbox: p_sale = Sale, p_movements = the ledger rows made on the device.
-- The server recomputes what leaves the shelf from the sale lines (bundles expand to parts); the device's movement ids are reused.
create or replace function public.record_sale(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]',
  p_location public.location_code default 'STORE', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'record_sale');
  v_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now()); v_staff text;
  r record; v_subtotal bigint := 0; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_settle record;
  v_prod public.products; v_res jsonb;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  for r in select value as l from jsonb_array_elements(coalesce(p_sale->'lines', '[]')) loop
    if (r.l->>'qty')::int <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
    v_subtotal := v_subtotal + (r.l->>'qty')::int * (r.l->>'unitPrice')::bigint;
    if r.l->>'productId' is not null then
      select * into v_prod from public.products where id = r.l->>'productId';
      if not found then raise exception 'Unknown product' using errcode = 'BK005'; end if;
      if v_prod.is_serialized and coalesce(r.l->>'serial', '') = '' then
        raise exception 'Enter the frame serial number for %', v_prod.name using errcode = 'BK006';
      end if;
    end if;
  end loop;
  if v_subtotal = 0 and jsonb_array_length(coalesce(p_sale->'lines', '[]')) = 0 then raise exception 'Sale has no lines' using errcode = 'BK006'; end if;
  v_total := greatest(0, v_subtotal - v_discount);
  select * into v_settle from app.settle(v_total, p_sale->'payments');
  if not v_settle.ok then raise exception 'Payment is short or non-cash is over the total' using errcode = 'BK007'; end if;

  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at)
    values (v_id, p_sale->>'receiptNo', v_subtotal, v_discount, v_total, v_settle.change, null, nullif(p_sale->>'customerId', ''),
      v_staff, nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at));
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind)
    select v_id, ord::int, l->>'productId', coalesce(l->>'name', ''), (l->>'qty')::int, (l->>'unitPrice')::bigint,
      coalesce(l->>'serial', ''), coalesce(l->>'kind', 'part')::public.line_kind
    from jsonb_array_elements(p_sale->'lines') with ordinality as t(l, ord);
  insert into public.payments (sale_id, line_no, method, amount, ref)
    select v_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', '')
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in
    select e.product_id, sum(e.qty)::int as qty,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = e.product_id limit 1) as mv_id
    from (select value as l from jsonb_array_elements(p_sale->'lines')) s
      cross join lateral app.expand_bundle(s.l->>'productId', (s.l->>'qty')::int) e
    where s.l->>'kind' = 'part' group by e.product_id order by e.product_id
  loop
    perform app.apply_move(coalesce(r.mv_id, gen_random_uuid()::text), r.product_id, p_location, null, r.qty, 'sale', v_id, v_staff, '', v_at);
  end loop;

  v_res := jsonb_build_object('ok', true, 'id', v_id, 'total', v_total, 'change', v_settle.change);
  return app.idem_end(p_idem, v_res);
end $$;

-- Move stock between Store and Warehouse. p_movements = the ledger rows from the app (reason 'transfer').
create or replace function public.transfer_stock(p_idem uuid, p_movements jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'transfer_stock'); m record; v_at timestamptz := coalesce(p_client_at, now()); v_n int := 0;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  for m in select value as j from jsonb_array_elements(p_movements) order by value->>'productId' loop
    if m.j->>'from' is null or m.j->>'to' is null then raise exception 'A transfer needs a from and a to location' using errcode = 'BK002'; end if;
    perform app.apply_move(coalesce(m.j->>'id', gen_random_uuid()::text), m.j->>'productId', (m.j->>'from')::public.location_code,
      (m.j->>'to')::public.location_code, (m.j->>'qty')::int, 'transfer', m.j->>'refId',
      coalesce(nullif(m.j->>'staffId', ''), app.my_staff_id()), coalesce(m.j->>'note', ''), coalesce((m.j->>'createdAt')::timestamptz, v_at));
    v_n := v_n + 1;
  end loop;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'moved', v_n));
end $$;

-- Physical count corrections. p_movements are reason 'adjustment' rows: either a "to" (found stock) or a "from" (missing stock).
create or replace function public.adjust_stock(p_idem uuid, p_movements jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'adjust_stock'); m record; v_at timestamptz := coalesce(p_client_at, now()); v_n int := 0;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  for m in select value as j from jsonb_array_elements(p_movements) order by value->>'productId' loop
    if (m.j->>'from' is null) = (m.j->>'to' is null) then raise exception 'An adjustment is either stock found or stock missing' using errcode = 'BK002'; end if;
    perform app.apply_move(coalesce(m.j->>'id', gen_random_uuid()::text), m.j->>'productId', (m.j->>'from')::public.location_code,
      (m.j->>'to')::public.location_code, (m.j->>'qty')::int, 'adjustment', m.j->>'refId',
      coalesce(nullif(m.j->>'staffId', ''), app.my_staff_id()), coalesce(m.j->>'note', ''), coalesce((m.j->>'createdAt')::timestamptz, v_at),
      false, true);
    v_n := v_n + 1;
  end loop;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'adjusted', v_n));
end $$;

-- Reorder point and bin only. Quantities never change here.
create or replace function public.update_level(p_idem uuid, p_level jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'update_level'); v_id text := p_level->>'id'; v_prod text; v_loc public.location_code;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  v_prod := substring(v_id from '^(.*):[A-Z]+$'); v_loc := substring(v_id from ':([A-Z]+)$')::public.location_code;
  insert into public.stock_levels (product_id, location, reorder_point, bin)
    values (v_prod, v_loc, coalesce((p_level->>'reorderPoint')::int, 0), coalesce(p_level->>'bin', ''))
  on conflict (product_id, location) do update set
    reorder_point = coalesce((p_level->>'reorderPoint')::int, public.stock_levels.reorder_point),
    bin = coalesce(p_level->>'bin', public.stock_levels.bin);
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- New products with opening stock (create_product and the CSV import).
create or replace function public.create_products(p_idem uuid, p_products jsonb, p_levels jsonb default '[]', p_movements jsonb default '[]',
  p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'create_products'); r record; v_at timestamptz := coalesce(p_client_at, now()); v_n int := 0;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  for r in select value as j from jsonb_array_elements(coalesce(p_products, '[]')) loop
    perform app.upsert_json('products', r.j); v_n := v_n + 1;
  end loop;
  for r in select value as j from jsonb_array_elements(coalesce(p_levels, '[]')) loop
    insert into public.stock_levels (product_id, location, reorder_point, bin)
      values (r.j->>'productId', (r.j->>'location')::public.location_code, coalesce((r.j->>'reorderPoint')::int, 0), coalesce(r.j->>'bin', ''))
    on conflict (product_id, location) do update set reorder_point = excluded.reorder_point, bin = excluded.bin;
  end loop;
  for r in select value as j from jsonb_array_elements(coalesce(p_movements, '[]')) loop
    perform app.apply_move(coalesce(r.j->>'id', gen_random_uuid()::text), r.j->>'productId', (r.j->>'from')::public.location_code,
      (r.j->>'to')::public.location_code, (r.j->>'qty')::int, coalesce(r.j->>'reason', 'opening')::public.movement_reason, r.j->>'refId',
      coalesce(nullif(r.j->>'staffId', ''), app.my_staff_id()), coalesce(r.j->>'note', ''), coalesce((r.j->>'createdAt')::timestamptz, v_at));
  end loop;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'products', v_n));
end $$;

create or replace function public.create_po(p_idem uuid, p_po jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'create_po'); v_id text := p_po->>'id';
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  insert into public.purchase_orders (id, po_no, supplier_id, status, notes, created_at, expected_date, received_date)
    values (v_id, p_po->>'poNo', p_po->>'supplierId', coalesce(p_po->>'status', 'draft')::public.po_status, coalesce(p_po->>'notes', ''),
      coalesce((p_po->>'createdAt')::timestamptz, now()), (p_po->>'expectedDate')::timestamptz, (p_po->>'receivedDate')::timestamptz)
    on conflict (id) do nothing;
  insert into public.purchase_order_items (po_id, line_no, product_id, qty, unit_cost, received_qty)
    select v_id, ord::int, i->>'productId', (i->>'qty')::int, coalesce((i->>'unitCost')::bigint, 0), coalesce((i->>'receivedQty')::int, 0)
    from jsonb_array_elements(coalesce(p_po->'items', '[]')) with ordinality as t(i, ord)
    on conflict do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

create or replace function public.set_po_status(p_idem uuid, p_id text, p_status public.po_status) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'set_po_status'); v_cur public.po_status;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  if p_status not in ('sent','cancelled') then raise exception 'A PO can only be sent or cancelled here' using errcode = 'BK006'; end if;
  select status into v_cur from public.purchase_orders where id = p_id for update;
  if not found then raise exception 'PO not found' using errcode = 'BK005'; end if;
  if v_cur in ('received','cancelled') then raise exception 'This PO is already %', v_cur using errcode = 'BK004'; end if;
  update public.purchase_orders set status = p_status where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Receive a delivery into the Warehouse. Partial deliveries are fine. p_movements = the app's 'po_receive' ledger rows.
create or replace function public.receive_po(p_idem uuid, p_po_id text, p_movements jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'receive_po'); v_at timestamptz := coalesce(p_client_at, now()); v_po public.purchase_orders;
  m record; v_line public.purchase_order_items; v_done boolean; v_on_time numeric; v_total numeric;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'PO not found' using errcode = 'BK005'; end if;
  if v_po.status in ('cancelled') then raise exception 'This PO was cancelled' using errcode = 'BK004'; end if;
  for m in select value as j from jsonb_array_elements(p_movements) order by value->>'productId' loop
    select * into v_line from public.purchase_order_items where po_id = p_po_id and product_id = m.j->>'productId' order by line_no limit 1 for update;
    if not found then raise exception 'Item not on this PO' using errcode = 'BK005'; end if;
    update public.purchase_order_items set received_qty = received_qty + (m.j->>'qty')::int where po_id = p_po_id and line_no = v_line.line_no;
    perform app.apply_move(coalesce(m.j->>'id', gen_random_uuid()::text), m.j->>'productId', null, 'WAREHOUSE', (m.j->>'qty')::int,
      'po_receive', p_po_id, coalesce(nullif(m.j->>'staffId', ''), app.my_staff_id()), coalesce(m.j->>'note', ''),
      coalesce((m.j->>'createdAt')::timestamptz, v_at));
    update public.products set cost = v_line.unit_cost where id = m.j->>'productId';   -- keep cost at the latest buy price
  end loop;
  select bool_and(received_qty >= qty) into v_done from public.purchase_order_items where po_id = p_po_id;
  update public.purchase_orders set status = case when coalesce(v_done, false) then 'received' else 'partial' end::public.po_status,
    received_date = case when coalesce(v_done, false) then v_at else received_date end where id = p_po_id;
  if coalesce(v_done, false) then   -- supplier reliability = share of received POs delivered on or before the expected date
    select count(*) filter (where received_date::date <= expected_date::date), count(*) into v_on_time, v_total
      from public.purchase_orders where supplier_id = v_po.supplier_id and status = 'received' and expected_date is not null and received_date is not null;
    if v_total > 0 then update public.suppliers set reliability = round(v_on_time / v_total, 2) where id = v_po.supplier_id; end if;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'complete', coalesce(v_done, false)));
end $$;

create or replace function public.save_estimate(p_idem uuid, p_est jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'save_estimate'); v_id text := p_est->>'id'; v_cur public.estimate_status;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  select status into v_cur from public.work_estimates where id = v_id for update;
  if v_cur = 'converted' and coalesce(p_est->>'status', 'converted') <> 'converted' then
    raise exception 'This estimate was already converted to a job' using errcode = 'BK004';
  end if;
  insert into public.work_estimates (id, est_no, customer_id, bike_id, status, complaint, created_at)
    values (v_id, p_est->>'estNo', p_est->>'customerId', nullif(p_est->>'bikeId', ''), coalesce(p_est->>'status', 'draft')::public.estimate_status,
      coalesce(p_est->>'complaint', ''), coalesce((p_est->>'createdAt')::timestamptz, now()))
  on conflict (id) do update set customer_id = excluded.customer_id, bike_id = excluded.bike_id, status = excluded.status, complaint = excluded.complaint;
  delete from public.work_estimate_items where estimate_id = v_id;
  insert into public.work_estimate_items (id, estimate_id, line_no, kind, ref_id, name, qty, unit_price, duration_mins, short)
    select coalesce(l->>'id', gen_random_uuid()::text), v_id, ord::int, (l->>'kind')::public.line_kind, coalesce(l->>'refId', ''), coalesce(l->>'name', ''),
      (l->>'qty')::int, coalesce((l->>'unitPrice')::bigint, 0), coalesce((l->>'durationMins')::int, 0), coalesce((l->>'short')::boolean, false)
    from jsonb_array_elements(coalesce(p_est->'lines', '[]')) with ordinality as t(l, ord);
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

-- Approve an estimate and book the calendar: overlap check (exclusion constraints), reserve Store parts, mark estimate converted.
-- p_wo is the WorkOrder built on the device; the server decides which parts are short and the starting status.
create or replace function public.approve_estimate_to_job(p_idem uuid, p_wo jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'approve_estimate_to_job'); v_est text := nullif(p_wo->>'estimateId', ''); v_status public.estimate_status; v_res jsonb;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  if v_est is not null then
    select status into v_status from public.work_estimates where id = v_est for update;
    if not found then raise exception 'Estimate not found' using errcode = 'BK005'; end if;
    if v_status = 'converted' then raise exception 'Already converted' using errcode = 'BK004'; end if;
  end if;
  v_res := app.create_work_order(p_wo, true, coalesce(p_client_at, now()));
  if v_est is not null then update public.work_estimates set status = 'converted' where id = v_est; end if;
  return app.idem_end(p_idem, v_res);
end $$;

-- Walk-in job without an estimate. Every part must be reservable.
create or replace function public.create_job(p_idem uuid, p_wo jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'create_job');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  return app.idem_end(p_idem, app.create_work_order(p_wo, false, coalesce(p_client_at, now())));
end $$;

create or replace function public.reschedule_job(p_idem uuid, p_id text, p_mechanic_id text, p_bay text, p_start timestamptz, p_end timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'reschedule_job');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  if not p_end > p_start then raise exception 'End time must be after start time' using errcode = 'BK006'; end if;
  begin
    update public.work_orders set mechanic_id = nullif(p_mechanic_id, ''), bay = coalesce(p_bay, ''), scheduled_start = p_start, scheduled_end = p_end where id = p_id;
  exception when exclusion_violation then
    raise exception 'Time clash: that mechanic or bay is already booked for this time' using errcode = 'BK003';
  end;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Status flow, timer settlement and reservation release on cancel. Times come from the device (p_client_at), not from when it synced.
create or replace function public.set_job_status(p_idem uuid, p_id text, p_to public.job_status, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'set_job_status'); w public.work_orders; v_at timestamptz := coalesce(p_client_at, now()); l record;
begin
  if v_prev is not null then return v_prev; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  perform app.job_access(w.mechanic_id);
  if not app.job_can_move(w.status, p_to) then raise exception 'Can''t move from % to %', w.status, p_to using errcode = 'BK004'; end if;
  update public.work_orders set
    status = p_to,
    actual_start = case when p_to = 'in_repair' and actual_start is null then v_at else actual_start end,
    worked_mins = case when p_to in ('ready','quality_check') and timer_since is not null
                       then worked_mins + greatest(0, floor(extract(epoch from (v_at - timer_since)) / 60)::int) else worked_mins end,
    timer_since = case when p_to in ('ready','quality_check') then null else timer_since end,
    actual_end = case when p_to = 'ready' then v_at else actual_end end
  where id = p_id;
  if p_to = 'cancelled' then
    for l in select ref_id, qty from public.work_order_items where work_order_id = p_id and kind = 'part' and not short order by ref_id loop
      perform app.release(l.ref_id, 'STORE', l.qty);
    end loop;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'status', p_to));
end $$;

create or replace function public.toggle_timer(p_idem uuid, p_id text, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'toggle_timer'); w public.work_orders; v_at timestamptz := coalesce(p_client_at, now());
begin
  if v_prev is not null then return v_prev; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then return app.idem_end(p_idem, jsonb_build_object('ok', true, 'missing', true)); end if;
  perform app.job_access(w.mechanic_id);
  if w.timer_since is not null then
    update public.work_orders set timer_since = null,
      worked_mins = worked_mins + greatest(0, floor(extract(epoch from (v_at - w.timer_since)) / 60)::int) where id = p_id;
  else
    update public.work_orders set timer_since = v_at,
      status = case when status in ('scheduled','checked_in') then 'in_repair' else status end,
      actual_start = case when status in ('scheduled','checked_in') then coalesce(actual_start, v_at) else actual_start end
    where id = p_id;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Mechanic adds a part mid-repair: reserved now. Fails if it is not available.
create or replace function public.add_job_part(p_idem uuid, p_id text, p_product_id text, p_qty int, p_item_id text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'add_job_part'); w public.work_orders; p public.products; v_line int;
begin
  if v_prev is not null then return v_prev; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  perform app.job_access(w.mechanic_id);
  select * into p from public.products where id = p_product_id;
  if not found then raise exception 'Product not found' using errcode = 'BK005'; end if;
  perform app.reserve(p_product_id, 'STORE', p_qty);
  select coalesce(max(line_no), 0) + 1 into v_line from public.work_order_items where work_order_id = p_id;
  insert into public.work_order_items (id, work_order_id, line_no, kind, ref_id, name, qty, unit_price, duration_mins, short)
    values (coalesce(p_item_id, gen_random_uuid()::text), p_id, v_line, 'part', p_product_id, p.name, p_qty, p.price, 0, false);
  update public.work_orders set updated_at = clock_timestamp() where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

create or replace function public.update_job(p_idem uuid, p_id text, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'update_job'); w public.work_orders; v_role text;
begin
  if v_prev is not null then return v_prev; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  v_role := app.job_access(w.mechanic_id);
  update public.work_orders set
    checklist = case when p_patch ? 'checklist' then p_patch->'checklist' else checklist end,
    intake_notes = case when p_patch ? 'intakeNotes' then p_patch->>'intakeNotes' else intake_notes end,
    photos = case when p_patch ? 'photos' then p_patch->'photos' else photos end,
    complaint = case when p_patch ? 'complaint' then p_patch->>'complaint' else complaint end,
    deposit = case when p_patch ? 'deposit' and v_role <> 'mechanic' then (p_patch->>'deposit')::bigint else deposit end
  where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Bill a finished job. Reserved parts leave the shelf for good (ledger 'repair'); short parts are taken from available stock.
-- p_sale / p_movements are the app's outbox payload; amounts are recomputed from the job lines.
create or replace function public.complete_repair_billing(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'complete_repair_billing'); v_sale_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now());
  w public.work_orders; r record; v_subtotal bigint; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_due bigint;
  v_pay jsonb := coalesce(p_sale->'payments', '[]'); v_staff text; v_settle record; v_n int;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  select * into w from public.work_orders where id = p_sale->>'workOrderId' for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  if w.status <> 'ready' then raise exception 'Only jobs marked Ready can be billed' using errcode = 'BK004'; end if;
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  select coalesce(sum(qty * unit_price), 0) into v_subtotal from public.work_order_items where work_order_id = w.id;
  v_total := greatest(0, v_subtotal - v_discount);
  v_due := greatest(0, v_total - w.deposit);
  -- The app prepends the deposit as a first payment line; settle only what is paid now.
  if w.deposit > 0 and v_pay->0->>'ref' = 'Deposit' then v_pay := v_pay - 0; end if;
  select * into v_settle from app.settle(v_due, v_pay);
  if not v_settle.ok then raise exception 'Payment is short or non-cash is over the balance' using errcode = 'BK007'; end if;

  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at)
    values (v_sale_id, p_sale->>'receiptNo', v_subtotal, v_discount, v_total, v_settle.change, w.id, w.customer_id, v_staff,
      nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at));
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind)
    select v_sale_id, line_no, case when kind = 'part' then ref_id end, name, qty, unit_price, '', kind from public.work_order_items where work_order_id = w.id;
  insert into public.payments (sale_id, line_no, method, amount, ref)
    select v_sale_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', '')
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in select i.ref_id, i.qty, i.short,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = i.ref_id and (m->>'qty')::int = i.qty limit 1) as mv_id
    from public.work_order_items i where i.work_order_id = w.id and i.kind = 'part' order by i.ref_id, i.line_no
  loop
    -- A movement id can only be used once, so a repeated product gets a fresh id after the first.
    perform app.apply_move(case when exists (select 1 from public.stock_movements where id = r.mv_id) then gen_random_uuid()::text else coalesce(r.mv_id, gen_random_uuid()::text) end,
      r.ref_id, 'STORE', null, r.qty, 'repair', v_sale_id, v_staff, w.job_no, v_at, not r.short, false);
  end loop;
  update public.work_orders set status = 'completed' where id = w.id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_sale_id, 'total', v_total, 'change', v_settle.change));
end $$;

create or replace function public.log_notification(p_idem uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'log_notification');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  insert into public.notification_logs (id, customer_id, work_order_id, channel, "trigger", body, created_at)
    values (p_row->>'id', p_row->>'customerId', nullif(p_row->>'workOrderId', ''), (p_row->>'channel')::public.channel,
      (p_row->>'trigger')::public.notify_trigger, coalesce(p_row->>'body', ''), coalesce((p_row->>'createdAt')::timestamptz, now()))
    on conflict (id) do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

create or replace function public.open_shift(p_idem uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'open_shift');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier']);
  insert into public.shifts (id, staff_id, opened_at, closed_at, opening_cash, counted_cash)
    values (p_row->>'id', p_row->>'staffId', coalesce((p_row->>'openedAt')::timestamptz, now()), null, coalesce((p_row->>'openingCash')::bigint, 0), null)
    on conflict (id) do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

create or replace function public.close_shift(p_idem uuid, p_id text, p_counted bigint, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'close_shift');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier']);
  update public.shifts set closed_at = coalesce(p_client_at, now()), counted_cash = p_counted where id = p_id;
  if not found then raise exception 'Shift not found' using errcode = 'BK005'; end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Catalogue edits (customers, bikes, services, suppliers, supplier prices, products, staff, settings). Partial rows are merged.
create or replace function public.upsert_row(p_idem uuid, p_table text, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'upsert_row'); v_roles text[];
begin
  if v_prev is not null then return v_prev; end if;
  v_roles := case
    when p_table in ('customers','customer_bikes') then array['owner','cashier','advisor']
    when p_table = 'services' then array['owner','advisor']
    when p_table in ('suppliers','supplier_products','products') then array['owner','warehouse']
    when p_table in ('staff','settings') then array['owner']
    else null end;
  if v_roles is null then raise exception 'Table % cannot be written this way', p_table using errcode = 'BK006'; end if;
  perform app.require_role(v_roles);
  perform app.upsert_json(p_table, p_row);
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

create or replace function public.delete_row(p_idem uuid, p_table text, p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'delete_row');
begin
  if v_prev is not null then return v_prev; end if;
  if p_table <> 'supplier_products' then raise exception 'Table % cannot be deleted from this way', p_table using errcode = 'BK006'; end if;
  perform app.require_role(array['owner','warehouse']);
  delete from public.supplier_products where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- First-time upload of a device's local catalogue and opening stock. Works only while the cloud has no staff rows at all:
-- the signed-in user who calls it becomes the owner (their auth user is linked to the device's owner staff row).
-- p_data keys: settings[], staff[], suppliers[], services[], customers[], bikes[], products[], supplierProducts[], stock[],
-- and optionally ownerStaffId (which staff row is the person calling; defaults to the first active owner in staff[]).
create or replace function public.bootstrap_import(p_idem uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'bootstrap_import'); r record; k record; v_n int := 0; v_owner text;
begin
  if v_prev is not null then return v_prev; end if;
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  -- Two first-time uploads at once must not both pass the empty check.
  perform pg_advisory_xact_lock(hashtext('bikemoko.bootstrap_import'));
  if exists (select 1 from public.staff) or exists (select 1 from public.products) then
    raise exception 'The cloud already has data, so nothing was imported' using errcode = 'BK004';
  end if;
  v_owner := coalesce(
    (select s->>'id' from jsonb_array_elements(coalesce(p_data->'staff', '[]')) s
      where s->>'id' = p_data->>'ownerStaffId' and s->>'role' = 'owner' and coalesce((s->>'active')::boolean, true) limit 1),
    (select s->>'id' from jsonb_array_elements(coalesce(p_data->'staff', '[]')) s
      where s->>'role' = 'owner' and coalesce((s->>'active')::boolean, true) limit 1));
  if v_owner is null then raise exception 'This device has no active owner staff member to upload' using errcode = 'BK004'; end if;
  for k in select * from (values ('settings','settings'),('staff','staff'),('suppliers','suppliers'),('services','services'),('customers','customers'),
      ('bikes','customer_bikes'),('products','products'),('supplierProducts','supplier_products')) as t(key, tbl) loop
    for r in select value as j from jsonb_array_elements(coalesce(p_data->k.key, '[]')) loop
      perform app.upsert_json(k.tbl, r.j); v_n := v_n + 1;
    end loop;
  end loop;
  update public.staff set user_id = auth.uid() where id = v_owner;
  insert into public.stock_levels (product_id, location, quantity, reserved, reorder_point, bin)
    select s->>'productId', (s->>'location')::public.location_code, coalesce((s->>'quantity')::int, 0), coalesce((s->>'reserved')::int, 0),
      coalesce((s->>'reorderPoint')::int, 0), coalesce(s->>'bin', '')
    from jsonb_array_elements(coalesce(p_data->'stock', '[]')) s
    on conflict (product_id, location) do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'rows', v_n, 'ownerStaffId', v_owner));
end $$;

-- Staff members nobody has linked a login to yet (id, name, role only). Lets a freshly signed-in device offer a list to pick from.
create or replace function public.unlinked_staff() returns table (id text, name text, role public.staff_role)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.id, s.name, s.role from public.staff s
  where auth.uid() is not null and s.user_id is null and s.active
    and not exists (select 1 from public.staff me where me.user_id = auth.uid())
  order by s.name $$;

-- Link the signed-in login to a staff member by choosing them and typing their PIN. Only unlinked, active staff; one login per person.
create or replace function public.link_my_login(p_staff_id text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.staff;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from public.staff where user_id = auth.uid()) then
    raise exception 'This login is already linked to a staff member' using errcode = 'BK004';
  end if;
  select * into s from public.staff where id = p_staff_id for update;
  if not found or not s.active then raise exception 'Staff member not found' using errcode = 'BK005'; end if;
  if s.user_id is not null then raise exception 'That staff member already has a login linked' using errcode = 'BK004'; end if;
  if s.pin = '' or s.pin is distinct from p_pin then raise exception 'That PIN is not right' using errcode = 'BK012'; end if;
  update public.staff set user_id = auth.uid() where id = p_staff_id;
  return jsonb_build_object('ok', true, 'role', s.role);
end $$;

-- ---------------------------------------------------------------- privileges
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Ledger, money and job tables are written only by the RPCs above.
revoke insert, update, delete, truncate on public.stock_levels, public.stock_movements, public.sales, public.sale_items,
  public.payments, public.work_orders, public.work_order_items from authenticated;
revoke insert, update, delete, truncate on public.sync_log from authenticated;
-- Mechanics (and everyone else) may only edit these job fields directly; status, schedule and parts go through RPCs.
grant update (checklist, intake_notes, photos, complaint) on public.work_orders to authenticated;

grant usage on schema app to authenticated;
revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.my_role(), app.my_staff_id() to authenticated;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------- row level security
do $$
declare t text;
begin
  foreach t in array array['staff','products','stock_levels','stock_movements','suppliers','supplier_products','purchase_orders','purchase_order_items',
    'customers','customer_bikes','services','work_estimates','work_estimate_items','work_orders','work_order_items','sales','sale_items','payments',
    'shifts','notification_logs','settings','sync_log'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create or replace procedure app.pol(p_table text, p_name text, p_cmd text, p_roles text[], p_expr text default 'true')
language plpgsql as $$
declare v_cond text := format('app.my_role()::text = any (%L::text[]) and (%s)', p_roles, p_expr);
begin
  execute format('drop policy if exists %I on public.%I', p_name, p_table);
  if p_cmd = 'insert' then
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', p_name, p_table, v_cond);
  elsif p_cmd in ('update', 'all') then
    execute format('create policy %I on public.%I for %s to authenticated using (%s) with check (%s)', p_name, p_table, p_cmd, v_cond, v_cond);
  else
    execute format('create policy %I on public.%I for %s to authenticated using (%s)', p_name, p_table, p_cmd, v_cond);
  end if;
end $$;

do $$
declare t text;
begin
  -- Owner: everything (ledger tables are still RPC-only because their write privileges are revoked).
  foreach t in array array['staff','products','stock_levels','stock_movements','suppliers','supplier_products','purchase_orders','purchase_order_items',
    'customers','customer_bikes','services','work_estimates','work_estimate_items','work_orders','work_order_items','sales','sale_items','payments',
    'shifts','notification_logs','settings','sync_log'] loop
    call app.pol(t, 'owner_all', 'all', array['owner']);
  end loop;
end $$;

-- Reference data everyone signed in can read.
call app.pol('staff', 'staff_read', 'select', array['cashier','advisor','mechanic','warehouse']);
call app.pol('settings', 'settings_read', 'select', array['cashier','advisor','mechanic','warehouse']);
call app.pol('services', 'services_read', 'select', array['cashier','advisor','mechanic','warehouse']);
call app.pol('products', 'products_read', 'select', array['cashier','advisor','mechanic','warehouse']);
call app.pol('stock_levels', 'stock_levels_read', 'select', array['cashier','advisor','mechanic','warehouse']);
call app.pol('stock_movements', 'stock_movements_read', 'select', array['cashier','advisor','warehouse']);
-- Warehouse: catalogue of parts, suppliers and purchase orders.
call app.pol('products', 'products_warehouse_write', 'insert', array['warehouse']);
call app.pol('products', 'products_warehouse_update', 'update', array['warehouse']);
call app.pol('suppliers', 'suppliers_warehouse', 'all', array['warehouse']);
call app.pol('supplier_products', 'supplier_products_warehouse', 'all', array['warehouse']);
call app.pol('purchase_orders', 'purchase_orders_warehouse', 'all', array['warehouse']);
call app.pol('purchase_order_items', 'purchase_order_items_warehouse', 'all', array['warehouse']);

-- Cashier and advisor: customers, bikes, estimates, jobs, sales, notifications.
call app.pol('customers', 'customers_front_read', 'select', array['cashier','advisor']);
call app.pol('customers', 'customers_front_insert', 'insert', array['cashier','advisor']);
call app.pol('customers', 'customers_front_update', 'update', array['cashier','advisor']);
call app.pol('customer_bikes', 'bikes_front_read', 'select', array['cashier','advisor']);
call app.pol('customer_bikes', 'bikes_front_insert', 'insert', array['cashier','advisor']);
call app.pol('customer_bikes', 'bikes_front_update', 'update', array['cashier','advisor']);
call app.pol('work_estimates', 'estimates_front_read', 'select', array['cashier','advisor']);
call app.pol('work_estimates', 'estimates_front_insert', 'insert', array['cashier','advisor']);
call app.pol('work_estimates', 'estimates_front_update', 'update', array['cashier','advisor']);
call app.pol('work_estimate_items', 'estimate_items_front_all', 'all', array['cashier','advisor']);
call app.pol('work_orders', 'jobs_front_read', 'select', array['cashier','advisor']);
call app.pol('work_orders', 'jobs_front_update', 'update', array['cashier','advisor']);
call app.pol('work_order_items', 'job_items_front_read', 'select', array['cashier','advisor']);
call app.pol('sales', 'sales_front_read', 'select', array['cashier','advisor']);
call app.pol('sale_items', 'sale_items_front_read', 'select', array['cashier','advisor']);
call app.pol('payments', 'payments_front_read', 'select', array['cashier','advisor']);
call app.pol('shifts', 'shifts_cashier_read', 'select', array['cashier','advisor'], 'staff_id = app.my_staff_id()');
call app.pol('shifts', 'shifts_cashier_insert', 'insert', array['cashier'], 'staff_id = app.my_staff_id()');
call app.pol('shifts', 'shifts_cashier_update', 'update', array['cashier'], 'staff_id = app.my_staff_id()');
call app.pol('notification_logs', 'notifications_front_read', 'select', array['cashier','advisor']);
call app.pol('notification_logs', 'notifications_front_insert', 'insert', array['cashier','advisor']);

-- Mechanic: reads and updates only jobs assigned to them, plus the customer and bike on those jobs.
call app.pol('work_orders', 'jobs_mechanic_read', 'select', array['mechanic'], 'mechanic_id = app.my_staff_id()');
call app.pol('work_orders', 'jobs_mechanic_update', 'update', array['mechanic'], 'mechanic_id = app.my_staff_id()');
call app.pol('work_order_items', 'job_items_mechanic_read', 'select', array['mechanic'],
  'exists (select 1 from public.work_orders w where w.id = work_order_items.work_order_id and w.mechanic_id = app.my_staff_id())');
call app.pol('customers', 'customers_mechanic_read', 'select', array['mechanic'],
  'exists (select 1 from public.work_orders w where w.customer_id = customers.id and w.mechanic_id = app.my_staff_id())');
call app.pol('customer_bikes', 'bikes_mechanic_read', 'select', array['mechanic'],
  'exists (select 1 from public.work_orders w where w.customer_id = customer_bikes.customer_id and w.mechanic_id = app.my_staff_id())');

-- ---------------------------------------------------------------- realtime
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  begin alter publication supabase_realtime add table public.stock_levels; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.work_orders; exception when duplicate_object then null; end;
end $$;


-- =====================================================================================================================
-- v2: cash flow, supplier terms, mechanic labour split.
-- Safe on a brand new database (runs straight after everything above) AND on a database where v1 was already run:
-- ADD COLUMN / CREATE TABLE use IF NOT EXISTS, functions are CREATE OR REPLACE (a changed signature drops the old one first),
-- policies are dropped and recreated. Re-running this whole file any number of times is fine.
-- The v1 definitions of create_po, set_po_status, receive_po, approve_estimate_to_job, complete_repair_billing and
-- app.create_work_order higher up are superseded by the versions below.
--
-- Money rules: bills, cash_entries, accounts and planned_expenses are OWNER-ONLY to read (RLS), and written only by the RPCs.
-- Known limit: staff.labor_share_pct, work_orders.labor_share_pct and sales.labor sit on tables other roles can already read,
-- so a cashier's device can receive them. Hiding them would need separate tables.
-- =====================================================================================================================

-- ---------------------------------------------------------------- v2 columns
alter table public.staff add column if not exists labor_share_pct int not null default 65 check (labor_share_pct between 0 and 100);
alter table public.suppliers add column if not exists terms text not null default 'cash_on_delivery'
  check (terms in ('cash_on_order','cash_on_delivery','net30','net60'));
alter table public.purchase_orders add column if not exists terms text not null default 'cash_on_delivery'
  check (terms in ('cash_on_order','cash_on_delivery','net30','net60'));
alter table public.work_orders add column if not exists labor_share_pct int check (labor_share_pct between 0 and 100);   -- null = use the mechanic's default
alter table public.sales add column if not exists labor jsonb;   -- {mechanicId, pct, net, mechanic, shop}, set at billing, never recalculated

-- ---------------------------------------------------------------- v2 tables (owner only)
create table if not exists public.accounts (
  id text primary key check (id in ('cash','gcash','maya','bank')),
  name text not null default '',
  opening_balance bigint not null default 0,
  opening_date timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bills (   -- money owed to a supplier
  id text primary key,
  supplier_id text not null,
  po_id text,
  amount bigint not null check (amount > 0),
  paid bigint not null default 0 check (paid >= 0),
  due_date timestamptz not null,
  status text not null default 'open' check (status in ('open','partial','paid')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bills_po_idx on public.bills (po_id);
create index if not exists bills_due_idx on public.bills (status, due_date);

create table if not exists public.planned_expenses (
  id text primary key,
  name text not null default '',
  category text not null default 'other' check (category in
    ('supplier','utilities','rent','payroll','commission','tax','incentives','marketing','transfer','other')),
  amount bigint not null default 0 check (amount >= 0),
  frequency text not null default 'monthly' check (frequency in ('once','weekly','monthly')),
  next_due timestamptz not null default now(),
  account_id text not null default 'cash' check (account_id in ('cash','gcash','maya','bank')),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.cash_entries (   -- every peso in or out that is not a sale
  id text primary key,
  date timestamptz not null default now(),
  direction text not null check (direction in ('in','out')),
  account_id text not null check (account_id in ('cash','gcash','maya','bank')),
  amount bigint not null check (amount > 0),
  category text not null default 'other' check (category in
    ('supplier','utilities','rent','payroll','commission','tax','incentives','marketing','transfer','other','deposit','other_income','adjustment')),
  ref_type text not null default 'manual' check (ref_type in ('bill','expense','payout','deposit','transfer','manual')),
  ref_id text,
  note text not null default '',
  staff_id text,
  updated_at timestamptz not null default now()
);
create index if not exists cash_entries_date_idx on public.cash_entries (date);
create index if not exists cash_entries_ref_idx on public.cash_entries (ref_type, ref_id);
-- One deposit per job, whichever of add_cash_entry / approve_estimate_to_job gets there first.
create unique index if not exists cash_entries_one_deposit_idx on public.cash_entries (ref_id) where ref_type = 'deposit';

-- updated_at stamps (devices pull by it)
do $$
declare t text;
begin
  foreach t in array array['accounts','bills','planned_expenses','cash_entries'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function app.touch()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- v2 helpers
-- When a supplier bill falls due. Same rules as billDueDate() in src/domain/cashflow.ts.
create or replace function app.bill_due_date(p_terms text, p_ordered timestamptz, p_received timestamptz) returns timestamptz
language sql immutable as $$
  select case p_terms
    when 'cash_on_order' then p_ordered
    when 'cash_on_delivery' then p_received
    when 'net30' then p_received + 30 * interval '1 day'
    when 'net60' then p_received + 60 * interval '1 day'
    else p_received end $$;

-- Labour split for one job. Same maths as laborShare() in src/domain/labor.ts: the bill discount is spread over parts and
-- labour in proportion, pct = job override, else the mechanic's default, else 65. Null when there is no mechanic or no labour.
create or replace function app.labor_split(p_wo text, p_discount bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare w public.work_orders; v_labor bigint; v_total bigint; v_ld bigint; v_net bigint; v_pct int; v_mech bigint;
begin
  select * into w from public.work_orders where id = p_wo;
  if not found or w.mechanic_id is null then return null; end if;
  select coalesce(sum(qty * unit_price) filter (where kind = 'labor'), 0), coalesce(sum(qty * unit_price), 0)
    into v_labor, v_total from public.work_order_items where work_order_id = w.id;
  if v_labor <= 0 then return null; end if;
  v_ld := case when v_total > 0 then round(least(greatest(coalesce(p_discount, 0), 0), v_total)::numeric * v_labor / v_total)::bigint else 0 end;
  v_net := greatest(0, v_labor - v_ld);
  v_pct := least(100, greatest(0, coalesce(w.labor_share_pct, (select s.labor_share_pct from public.staff s where s.id = w.mechanic_id), 65)));
  v_mech := round(v_net::numeric * v_pct / 100)::bigint;
  return jsonb_build_object('mechanicId', w.mechanic_id, 'pct', v_pct, 'net', v_net, 'mechanic', v_mech, 'shop', v_net - v_mech);
end $$;

-- Writes a work order and its lines, reserves Store parts (v2: also stores the per-job labour share).
create or replace function app.create_work_order(p_wo jsonb, p_allow_short boolean, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id text := p_wo->>'id'; r record; v_any_short boolean := false; v_short boolean; v_status public.job_status;
begin
  if exists (select 1 from public.work_orders where id = v_id) then return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true); end if;
  v_status := coalesce(nullif(p_wo->>'status', ''), 'scheduled')::public.job_status;
  begin
    insert into public.work_orders (id, job_no, estimate_id, customer_id, bike_id, mechanic_id, bay, scheduled_start, scheduled_end,
      actual_start, actual_end, timer_since, worked_mins, status, checklist, complaint, intake_notes, photos, deposit, labor_share_pct, created_at)
    values (v_id, p_wo->>'jobNo', nullif(p_wo->>'estimateId', ''), p_wo->>'customerId', nullif(p_wo->>'bikeId', ''),
      nullif(p_wo->>'mechanicId', ''), coalesce(p_wo->>'bay', ''), (p_wo->>'scheduledStart')::timestamptz, (p_wo->>'scheduledEnd')::timestamptz,
      (p_wo->>'actualStart')::timestamptz, (p_wo->>'actualEnd')::timestamptz, (p_wo->>'timerSince')::timestamptz,
      coalesce((p_wo->>'workedMins')::int, 0), v_status, coalesce(p_wo->'checklist', '[]'), coalesce(p_wo->>'complaint', ''),
      coalesce(p_wo->>'intakeNotes', ''), coalesce(p_wo->'photos', '[]'), coalesce((p_wo->>'deposit')::bigint, 0),
      nullif(p_wo->>'laborSharePct', '')::int, coalesce((p_wo->>'createdAt')::timestamptz, p_at));
  exception when exclusion_violation then
    raise exception 'Time clash: that mechanic or bay is already booked for this time' using errcode = 'BK003';
  end;
  for r in select value as l, ord::int as n from jsonb_array_elements(coalesce(p_wo->'lines', '[]')) with ordinality as t(value, ord) order by ord loop
    v_short := false;
    if r.l->>'kind' = 'part' then
      begin
        perform app.reserve(r.l->>'refId', 'STORE', (r.l->>'qty')::int);
      exception when sqlstate 'BK001' then
        if not p_allow_short then raise; end if;
        v_short := true; v_any_short := true;
      end;
    end if;
    insert into public.work_order_items (id, work_order_id, line_no, kind, ref_id, name, qty, unit_price, duration_mins, short)
      values (coalesce(r.l->>'id', gen_random_uuid()::text), v_id, r.n, (r.l->>'kind')::public.line_kind, coalesce(r.l->>'refId', ''),
        coalesce(r.l->>'name', ''), (r.l->>'qty')::int, coalesce((r.l->>'unitPrice')::bigint, 0),
        coalesce((r.l->>'durationMins')::int, 0), v_short);
  end loop;
  if v_any_short then update public.work_orders set status = 'waiting_parts' where id = v_id and status = 'scheduled'; end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'short', v_any_short);
end $$;

-- Bills the job, reserved parts leave the shelf. v2: stores the labour split, computed here.
create or replace function public.complete_repair_billing(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'complete_repair_billing'); v_sale_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now());
  w public.work_orders; r record; v_subtotal bigint; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_due bigint;
  v_pay jsonb := coalesce(p_sale->'payments', '[]'); v_staff text; v_settle record; v_n int; v_labor jsonb;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  select * into w from public.work_orders where id = p_sale->>'workOrderId' for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  if w.status <> 'ready' then raise exception 'Only jobs marked Ready can be billed' using errcode = 'BK004'; end if;
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  select coalesce(sum(qty * unit_price), 0) into v_subtotal from public.work_order_items where work_order_id = w.id;
  v_total := greatest(0, v_subtotal - v_discount);
  v_due := greatest(0, v_total - w.deposit);
  -- The app prepends the deposit as a first payment line; settle only what is paid now.
  if w.deposit > 0 and v_pay->0->>'ref' = 'Deposit' then v_pay := v_pay - 0; end if;
  select * into v_settle from app.settle(v_due, v_pay);
  if not v_settle.ok then raise exception 'Payment is short or non-cash is over the balance' using errcode = 'BK007'; end if;

  -- Labour split is computed here, never trusted from the device (same maths as src/domain/labor.ts).
  v_labor := app.labor_split(w.id, v_discount);
  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at, labor)
    values (v_sale_id, p_sale->>'receiptNo', v_subtotal, v_discount, v_total, v_settle.change, w.id, w.customer_id, v_staff,
      nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at), v_labor);
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind)
    select v_sale_id, line_no, case when kind = 'part' then ref_id end, name, qty, unit_price, '', kind from public.work_order_items where work_order_id = w.id;
  insert into public.payments (sale_id, line_no, method, amount, ref)
    select v_sale_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', '')
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in select i.ref_id, i.qty, i.short,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = i.ref_id and (m->>'qty')::int = i.qty limit 1) as mv_id
    from public.work_order_items i where i.work_order_id = w.id and i.kind = 'part' order by i.ref_id, i.line_no
  loop
    -- A movement id can only be used once, so a repeated product gets a fresh id after the first.
    perform app.apply_move(case when exists (select 1 from public.stock_movements where id = r.mv_id) then gen_random_uuid()::text else coalesce(r.mv_id, gen_random_uuid()::text) end,
      r.ref_id, 'STORE', null, r.qty, 'repair', v_sale_id, v_staff, w.job_no, v_at, not r.short, false);
  end loop;
  update public.work_orders set status = 'completed' where id = w.id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_sale_id, 'total', v_total, 'change', v_settle.change, 'labor', v_labor));
end $$;

-- Receive a delivery. v2: bills what arrived and is not yet billed, due per the PO's terms.
create or replace function public.receive_po(p_idem uuid, p_po_id text, p_movements jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'receive_po'); v_at timestamptz := coalesce(p_client_at, now()); v_po public.purchase_orders;
  m record; v_line public.purchase_order_items; v_done boolean; v_on_time numeric; v_total numeric;
  v_value bigint; v_billed bigint;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'PO not found' using errcode = 'BK005'; end if;
  if v_po.status in ('cancelled') then raise exception 'This PO was cancelled' using errcode = 'BK004'; end if;
  for m in select value as j from jsonb_array_elements(p_movements) order by value->>'productId' loop
    select * into v_line from public.purchase_order_items where po_id = p_po_id and product_id = m.j->>'productId' order by line_no limit 1 for update;
    if not found then raise exception 'Item not on this PO' using errcode = 'BK005'; end if;
    update public.purchase_order_items set received_qty = received_qty + (m.j->>'qty')::int where po_id = p_po_id and line_no = v_line.line_no;
    perform app.apply_move(coalesce(m.j->>'id', gen_random_uuid()::text), m.j->>'productId', null, 'WAREHOUSE', (m.j->>'qty')::int,
      'po_receive', p_po_id, coalesce(nullif(m.j->>'staffId', ''), app.my_staff_id()), coalesce(m.j->>'note', ''),
      coalesce((m.j->>'createdAt')::timestamptz, v_at));
    update public.products set cost = v_line.unit_cost where id = m.j->>'productId';   -- keep cost at the latest buy price
  end loop;
  select bool_and(received_qty >= qty) into v_done from public.purchase_order_items where po_id = p_po_id;
  update public.purchase_orders set status = case when coalesce(v_done, false) then 'received' else 'partial' end::public.po_status,
    received_date = case when coalesce(v_done, false) then v_at else received_date end where id = p_po_id;
  -- Bill what has arrived but is not billed yet. A current app sends add_bill first, so the gap is 0 and nothing is added here;
  -- this only fills in for an older client or an add_bill that was rejected. Cash-on-order POs were billed when sent.
  if v_po.terms <> 'cash_on_order' then
    select coalesce(sum(received_qty * unit_cost), 0) into v_value from public.purchase_order_items where po_id = p_po_id;
    select coalesce(sum(amount), 0) into v_billed from public.bills where po_id = p_po_id;
    if v_value > v_billed then
      insert into public.bills (id, supplier_id, po_id, amount, paid, due_date, status, notes, created_at)
        values (gen_random_uuid()::text, v_po.supplier_id, p_po_id, v_value - v_billed, 0,
          app.bill_due_date(v_po.terms, v_po.created_at, v_at), 'open', v_po.po_no, v_at);
    end if;
  end if;
  if coalesce(v_done, false) then   -- supplier reliability = share of received POs delivered on or before the expected date
    select count(*) filter (where received_date::date <= expected_date::date), count(*) into v_on_time, v_total
      from public.purchase_orders where supplier_id = v_po.supplier_id and status = 'received' and expected_date is not null and received_date is not null;
    if v_total > 0 then update public.suppliers set reliability = round(v_on_time / v_total, 2) where id = v_po.supplier_id; end if;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'complete', coalesce(v_done, false)));
end $$;

-- ---------------------------------------------------------------- v2 RPCs
-- Purchase orders now carry payment terms (the PO's own terms, else the supplier's, else cash on delivery).
create or replace function public.create_po(p_idem uuid, p_po jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'create_po'); v_id text := p_po->>'id'; v_terms text;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  v_terms := coalesce(nullif(p_po->>'terms', ''), (select s.terms from public.suppliers s where s.id = p_po->>'supplierId'), 'cash_on_delivery');
  insert into public.purchase_orders (id, po_no, supplier_id, status, notes, created_at, expected_date, received_date, terms)
    values (v_id, p_po->>'poNo', p_po->>'supplierId', coalesce(p_po->>'status', 'draft')::public.po_status, coalesce(p_po->>'notes', ''),
      coalesce((p_po->>'createdAt')::timestamptz, now()), (p_po->>'expectedDate')::timestamptz, (p_po->>'receivedDate')::timestamptz, v_terms)
    on conflict (id) do nothing;
  insert into public.purchase_order_items (po_id, line_no, product_id, qty, unit_cost, received_qty)
    select v_id, ord::int, i->>'productId', (i->>'qty')::int, coalesce((i->>'unitCost')::bigint, 0), coalesce((i->>'receivedQty')::int, 0)
    from jsonb_array_elements(coalesce(p_po->'items', '[]')) with ordinality as t(i, ord)
    on conflict do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

-- Sending a cash-on-order PO starts its bill (only if the app has not already sent one); cancelling removes bills nobody has paid.
create or replace function public.set_po_status(p_idem uuid, p_id text, p_status public.po_status) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'set_po_status'); v_po public.purchase_orders; v_amount bigint;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  if p_status not in ('sent','cancelled') then raise exception 'A PO can only be sent or cancelled here' using errcode = 'BK006'; end if;
  select * into v_po from public.purchase_orders where id = p_id for update;
  if not found then raise exception 'PO not found' using errcode = 'BK005'; end if;
  if v_po.status in ('received','cancelled') then raise exception 'This PO is already %', v_po.status using errcode = 'BK004'; end if;
  update public.purchase_orders set status = p_status where id = p_id;
  if p_status = 'sent' and v_po.terms = 'cash_on_order' and not exists (select 1 from public.bills where po_id = p_id) then
    select coalesce(sum(qty * unit_cost), 0) into v_amount from public.purchase_order_items where po_id = p_id;
    if v_amount > 0 then
      insert into public.bills (id, supplier_id, po_id, amount, paid, due_date, status, notes)
        values (gen_random_uuid()::text, v_po.supplier_id, p_id, v_amount, 0, now(), 'open', v_po.po_no);
    end if;
  end if;
  if p_status = 'cancelled' then delete from public.bills where po_id = p_id and paid = 0; end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Approve an estimate and book the calendar. v2: a deposit also lands in the cash book (account = p_deposit_account), unless the
-- app already sent that deposit as its own add_cash_entry. The signature changed, so the old one is dropped to avoid an overload clash.
drop function if exists public.approve_estimate_to_job(uuid, jsonb, timestamptz);
create or replace function public.approve_estimate_to_job(p_idem uuid, p_wo jsonb, p_client_at timestamptz default null,
  p_deposit_account text default 'cash') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'approve_estimate_to_job'); v_est text := nullif(p_wo->>'estimateId', ''); v_status public.estimate_status;
  v_res jsonb; v_at timestamptz := coalesce(p_client_at, now()); v_dep bigint := coalesce((p_wo->>'deposit')::bigint, 0);
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  if v_est is not null then
    select status into v_status from public.work_estimates where id = v_est for update;
    if not found then raise exception 'Estimate not found' using errcode = 'BK005'; end if;
    if v_status = 'converted' then raise exception 'Already converted' using errcode = 'BK004'; end if;
  end if;
  v_res := app.create_work_order(p_wo, true, v_at);
  if v_est is not null then update public.work_estimates set status = 'converted' where id = v_est; end if;
  if v_dep > 0 and not coalesce((v_res->>'duplicate')::boolean, false) then
    insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
      values (gen_random_uuid()::text, v_at, 'in', coalesce(nullif(p_deposit_account, ''), 'cash'), v_dep, 'deposit', 'deposit', p_wo->>'id',
        'Deposit ' || coalesce(p_wo->>'jobNo', ''), app.my_staff_id())
      on conflict do nothing;   -- already there when the app's own deposit entry arrived first
  end if;
  return app.idem_end(p_idem, v_res);
end $$;

-- Owner: change the mechanic's share on one job (0..100), or null to use the mechanic's default. Bills already issued keep their snapshot.
create or replace function public.set_job_labor_share(p_idem uuid, p_id text, p_pct int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'set_job_labor_share');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  if p_pct is not null and (p_pct < 0 or p_pct > 100) then raise exception 'Share must be between 0 and 100' using errcode = 'BK006'; end if;
  update public.work_orders set labor_share_pct = p_pct where id = p_id;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- A supplier bill. p_bill = the app's Bill row. Replays and duplicates change nothing.
create or replace function public.add_bill(p_idem uuid, p_bill jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'add_bill'); v_amount bigint := (p_bill->>'amount')::bigint; v_paid bigint := coalesce((p_bill->>'paid')::bigint, 0);
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  if v_amount is null or v_amount <= 0 then raise exception 'Amount must be more than zero' using errcode = 'BK002'; end if;
  insert into public.bills (id, supplier_id, po_id, amount, paid, due_date, status, notes, created_at)
    values (p_bill->>'id', p_bill->>'supplierId', nullif(p_bill->>'poId', ''), v_amount, v_paid,
      coalesce((p_bill->>'dueDate')::timestamptz, now()),
      case when v_paid >= v_amount then 'paid' when v_paid > 0 then 'partial' else 'open' end,
      coalesce(p_bill->>'notes', ''), coalesce((p_bill->>'createdAt')::timestamptz, now()))
    on conflict (id) do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', p_bill->>'id'));
end $$;

-- Money in or out. p_entry = the app's CashEntry row. Owner only, except that a deposit taken at the front desk may be sent by
-- cashier or advisor (they cannot read the cash book back). A bill payment raises the bill's paid / status, an expense payment rolls
-- the expense to its next due date (or switches a one-off off). Applied once per entry id, whatever idempotency key it arrives under.
create or replace function public.add_cash_entry(p_idem uuid, p_entry jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'add_cash_entry'); v_id text := p_entry->>'id'; v_amount bigint := (p_entry->>'amount')::bigint;
  v_ref_type text := coalesce(p_entry->>'refType', 'manual'); v_ref text := nullif(p_entry->>'refId', ''); v_dir text := p_entry->>'direction';
  v_n int; e public.planned_expenses;
begin
  if v_prev is not null then return v_prev; end if;
  if v_ref_type = 'deposit' and v_dir = 'in' then perform app.require_role(array['owner','cashier','advisor']);
  else perform app.require_role(array['owner']); end if;
  if v_id is null then raise exception 'Row has no id' using errcode = 'BK011'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Amount must be more than zero' using errcode = 'BK002'; end if;
  insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
    values (v_id, coalesce((p_entry->>'date')::timestamptz, now()), v_dir, p_entry->>'accountId', v_amount, coalesce(p_entry->>'category', 'other'),
      v_ref_type, v_ref, coalesce(p_entry->>'note', ''), coalesce(nullif(p_entry->>'staffId', ''), app.my_staff_id()))
    on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return app.idem_end(p_idem, jsonb_build_object('ok', true, 'duplicate', true)); end if;
  if v_ref_type = 'bill' and v_ref is not null then
    update public.bills set paid = paid + v_amount, status = case when paid + v_amount >= amount then 'paid' else 'partial' end where id = v_ref;
  elsif v_ref_type = 'expense' and v_ref is not null then
    select * into e from public.planned_expenses where id = v_ref for update;
    if found then
      if e.frequency = 'once' then update public.planned_expenses set active = false where id = v_ref;
      else update public.planned_expenses set next_due = e.next_due + case e.frequency when 'weekly' then interval '7 days' else interval '1 month' end where id = v_ref; end if;
    end if;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

-- Opening balance of one account (cash drawer, GCash, Maya, bank).
create or replace function public.save_account(p_idem uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'save_account'); v_id text := p_row->>'id';
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  insert into public.accounts (id, name, opening_balance, opening_date)
    values (v_id, coalesce(nullif(p_row->>'name', ''), case v_id when 'cash' then 'Cash drawer' when 'gcash' then 'GCash' when 'maya' then 'Maya' when 'bank' then 'Bank' else v_id end),
      coalesce((p_row->>'openingBalance')::bigint, 0), coalesce((p_row->>'openingDate')::timestamptz, now()))
  on conflict (id) do update set name = excluded.name, opening_balance = excluded.opening_balance, opening_date = excluded.opening_date;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- A planned or recurring expense (utilities, payroll, tax ...). Paying it goes through add_cash_entry.
create or replace function public.save_expense(p_idem uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'save_expense'); v_id text := p_row->>'id';
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  if v_id is null then raise exception 'Row has no id' using errcode = 'BK011'; end if;
  insert into public.planned_expenses (id, name, category, amount, frequency, next_due, account_id, active)
    values (v_id, coalesce(p_row->>'name', ''), coalesce(p_row->>'category', 'other'), coalesce((p_row->>'amount')::bigint, 0),
      coalesce(p_row->>'frequency', 'monthly'), coalesce((p_row->>'nextDue')::timestamptz, now()), coalesce(p_row->>'accountId', 'cash'),
      coalesce((p_row->>'active')::boolean, true))
  on conflict (id) do update set name = excluded.name, category = excluded.category, amount = excluded.amount, frequency = excluded.frequency,
    next_due = excluded.next_due, account_id = excluded.account_id, active = excluded.active;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

-- ---------------------------------------------------------------- v2 privileges
-- The grant block in v1 ran before these tables existed: give signed-in users read access (RLS then limits it to the owner),
-- and keep every write behind the RPCs.
revoke all on public.accounts, public.bills, public.planned_expenses, public.cash_entries from anon, authenticated;
grant select on public.accounts, public.bills, public.planned_expenses, public.cash_entries to authenticated;

revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.my_role(), app.my_staff_id() to authenticated;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------- v2 row level security: owner only, read and write
do $$
declare t text;
begin
  foreach t in array array['accounts','bills','planned_expenses','cash_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    call app.pol(t, 'owner_all', 'all', array['owner']);
  end loop;
end $$;

notify pgrst, 'reload schema';


-- =====================================================================================================================
-- v3: audit fixes. Safe to run any number of times (ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE). Runs after v2 above.
--   * planned_expenses.anchor_day: a monthly expense keeps its day (31 Jan -> 28 Feb -> 31 Mar) instead of drifting.
--   * sale_items.unit_cost: what a unit cost when it was sold (bundles: their parts), so margins never move afterwards.
--   * payments.is_deposit: the deposit carried over from a repair job is flagged, not guessed from the reference text.
--   * serial numbers: one unit per line, never reused on a sale that is not voided, never inside a bundle.
--   * a cash-on-order PO has one bill; cancelling closes it at what was paid; a deposit bigger than the bill is returned.
--   * a physical count below the reserved quantity frees the reservation (newest job lines flagged short).
-- =====================================================================================================================
alter table public.planned_expenses add column if not exists anchor_day int check (anchor_day between 1 and 31);
alter table public.sale_items add column if not exists unit_cost bigint check (unit_cost >= 0);
alter table public.payments add column if not exists is_deposit boolean;

-- One month later in Manila time, same time of day, clamped to the month end. No anchor: a date on its month's last day means "month end".
create or replace function app.next_month_due(p_due timestamptz, p_anchor int) returns timestamptz
language sql immutable as $$
  with t as (select (p_due at time zone 'Asia/Manila') as l)
  select ((date_trunc('month', t.l) + interval '1 month'
      + (least(
          case when p_anchor is not null then p_anchor
               when extract(day from t.l)::int = extract(day from date_trunc('month', t.l) + (interval '1 month' - interval '1 day'))::int then 31
               else extract(day from t.l)::int end,
          extract(day from date_trunc('month', t.l) + (interval '2 month' - interval '1 day'))::int) - 1) * interval '1 day'
      + t.l::time) at time zone 'Asia/Manila')
  from t $$;

-- A count below what is reserved for jobs: free the reservation, flagging the newest job lines short until it fits.
create or replace function app.clamp_reserved(p_product text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.stock_levels; r record; v_lost int; v_freed int := 0;
begin
  select * into v from public.stock_levels where product_id = p_product and location = 'STORE' for update;
  if not found or v.reserved <= greatest(v.quantity, 0) then return; end if;
  v_lost := v.reserved - greatest(v.quantity, 0);
  for r in select i.id, i.qty, i.work_order_id from public.work_order_items i join public.work_orders w on w.id = i.work_order_id
           where i.kind = 'part' and i.ref_id = p_product and not coalesce(i.short, false) and w.status not in ('completed', 'cancelled')
           order by w.created_at desc, i.line_no desc loop
    exit when v_freed >= v_lost;
    update public.work_order_items set short = true where id = r.id;
    update public.work_orders set updated_at = clock_timestamp() where id = r.work_order_id;
    v_freed := v_freed + r.qty;
  end loop;
  update public.stock_levels set reserved = greatest(0, least(reserved - v_freed, greatest(quantity, 0))) where product_id = p_product and location = 'STORE';
end $$;

-- A reserved part leaves the shelf only if it is on the shelf: never drive the quantity below zero.
create or replace function app.apply_move(
  p_id text, p_product text, p_from public.location_code, p_to public.location_code, p_qty int,
  p_reason public.movement_reason, p_ref text, p_staff text, p_note text, p_at timestamptz,
  p_from_reserved boolean default false, p_allow_negative boolean default false
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.stock_levels;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
  if p_from is null and p_to is null then raise exception 'A movement needs a from or a to location' using errcode = 'BK002'; end if;
  if p_from is not null and p_from = p_to then raise exception 'Pick two different locations' using errcode = 'BK002'; end if;
  if exists (select 1 from public.stock_movements where id = p_id) then return; end if;   -- already applied

  insert into public.stock_levels (product_id, location)
    select p_product, x from unnest(array[p_from, p_to]) x where x is not null on conflict do nothing;
  perform 1 from public.stock_levels where product_id = p_product and location in (p_from, p_to) order by location for update;

  if p_from is not null then
    select * into v from public.stock_levels where product_id = p_product and location = p_from;
    if p_from_reserved then
      if v.reserved < p_qty then raise exception 'Not enough reserved stock' using errcode = 'BK001'; end if;
      if v.quantity < p_qty then raise exception 'Only % on the shelf in %', greatest(v.quantity, 0), lower(p_from::text) using errcode = 'BK001'; end if;
      update public.stock_levels set quantity = quantity - p_qty, reserved = reserved - p_qty where product_id = p_product and location = p_from;
    else
      if not p_allow_negative and v.quantity - v.reserved < p_qty then
        raise exception 'Only % available in %', greatest(v.quantity - v.reserved, 0), lower(p_from::text) using errcode = 'BK001';
      end if;
      update public.stock_levels set quantity = quantity - p_qty where product_id = p_product and location = p_from;
    end if;
  end if;
  if p_to is not null then
    update public.stock_levels set quantity = quantity + p_qty where product_id = p_product and location = p_to;
  end if;
  insert into public.stock_movements (id, product_id, from_location, to_location, qty, reason, ref_id, staff_id, note, created_at)
    values (p_id, p_product, p_from, p_to, p_qty, p_reason, p_ref, p_staff, coalesce(p_note, ''), coalesce(p_at, now()))
    on conflict (id) do nothing;
end $$;

create or replace function public.adjust_stock(p_idem uuid, p_movements jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'adjust_stock'); m record; v_at timestamptz := coalesce(p_client_at, now()); v_n int := 0;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  for m in select value as j from jsonb_array_elements(p_movements) order by value->>'productId' loop
    if (m.j->>'from' is null) = (m.j->>'to' is null) then raise exception 'An adjustment is either stock found or stock missing' using errcode = 'BK002'; end if;
    perform app.apply_move(coalesce(m.j->>'id', gen_random_uuid()::text), m.j->>'productId', (m.j->>'from')::public.location_code,
      (m.j->>'to')::public.location_code, (m.j->>'qty')::int, 'adjustment', m.j->>'refId',
      coalesce(nullif(m.j->>'staffId', ''), app.my_staff_id()), coalesce(m.j->>'note', ''), coalesce((m.j->>'createdAt')::timestamptz, v_at),
      false, true);
    v_n := v_n + 1;
    perform app.clamp_reserved(m.j->>'productId');
  end loop;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'adjusted', v_n));
end $$;

create or replace function public.record_sale(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]',
  p_location public.location_code default 'STORE', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'record_sale');
  v_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now()); v_staff text;
  r record; v_subtotal bigint := 0; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_settle record;
  v_prod public.products; v_res jsonb;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  for r in select value as l from jsonb_array_elements(coalesce(p_sale->'lines', '[]')) loop
    if (r.l->>'qty')::int <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
    if (r.l->>'unitPrice')::bigint < 0 then raise exception 'The price cannot be negative' using errcode = 'BK002'; end if;
    v_subtotal := v_subtotal + (r.l->>'qty')::int * (r.l->>'unitPrice')::bigint;
    if r.l->>'productId' is not null then
      select * into v_prod from public.products where id = r.l->>'productId';
      if not found then raise exception 'Unknown product' using errcode = 'BK005'; end if;
      if v_prod.is_serialized and btrim(coalesce(r.l->>'serial', '')) = '' then
        raise exception 'Enter the frame serial number for %', v_prod.name using errcode = 'BK006';
      end if;
      if v_prod.is_serialized then
        if (r.l->>'qty')::int <> 1 then raise exception '% is serialised: sell one at a time', v_prod.name using errcode = 'BK006'; end if;
        if (select count(*) from jsonb_array_elements(p_sale->'lines') x where lower(btrim(coalesce(x->>'serial', ''))) = lower(btrim(r.l->>'serial'))) > 1 then
          raise exception 'Serial number % is on this sale twice', btrim(r.l->>'serial') using errcode = 'BK006';
        end if;
        if exists (select 1 from public.sale_items si join public.sales sa on sa.id = si.sale_id
                   where not sa.voided and sa.id <> v_id and lower(btrim(si.serial)) = lower(btrim(r.l->>'serial'))) then
          raise exception 'Serial number % was already sold', btrim(r.l->>'serial') using errcode = 'BK006';
        end if;
      end if;
      if v_prod.is_bundle and exists (select 1 from app.expand_bundle(v_prod.id, 1) e join public.products pp on pp.id = e.product_id where pp.is_serialized) then
        raise exception '% contains a serialised item, so it cannot be sold as a bundle', v_prod.name using errcode = 'BK006';
      end if;
    end if;
  end loop;
  if v_subtotal = 0 and jsonb_array_length(coalesce(p_sale->'lines', '[]')) = 0 then raise exception 'Sale has no lines' using errcode = 'BK006'; end if;
  if v_discount < 0 then raise exception 'The discount cannot be negative' using errcode = 'BK002'; end if;
  v_discount := least(v_discount, v_subtotal);
  v_total := greatest(0, v_subtotal - v_discount);
  if exists (select 1 from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) q where (q->>'amount')::bigint < 0) then
    raise exception 'A payment cannot be negative' using errcode = 'BK002';
  end if;
  select * into v_settle from app.settle(v_total, p_sale->'payments');
  if not v_settle.ok then raise exception 'Payment is short or non-cash is over the total' using errcode = 'BK007'; end if;

  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at)
    values (v_id, p_sale->>'receiptNo', v_subtotal, v_discount, v_total, v_settle.change, null, nullif(p_sale->>'customerId', ''),
      v_staff, nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at));
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind, unit_cost)
    select v_id, ord::int, l->>'productId', coalesce(l->>'name', ''), (l->>'qty')::int, (l->>'unitPrice')::bigint,
      btrim(coalesce(l->>'serial', '')), coalesce(l->>'kind', 'part')::public.line_kind,
      -- what one unit cost now (a bundle: its parts), kept so later buy prices never rewrite this sale's margin
      case when l->>'productId' is not null then (select coalesce(sum(e.qty * pr.cost), 0) from app.expand_bundle(l->>'productId', 1) e join public.products pr on pr.id = e.product_id) end
    from jsonb_array_elements(p_sale->'lines') with ordinality as t(l, ord);
  insert into public.payments (sale_id, line_no, method, amount, ref, is_deposit)
    select v_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', ''), false
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in
    select e.product_id, sum(e.qty)::int as qty,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = e.product_id limit 1) as mv_id
    from (select value as l from jsonb_array_elements(p_sale->'lines')) s
      cross join lateral app.expand_bundle(s.l->>'productId', (s.l->>'qty')::int) e
    where s.l->>'kind' = 'part' group by e.product_id order by e.product_id
  loop
    perform app.apply_move(coalesce(r.mv_id, gen_random_uuid()::text), r.product_id, p_location, null, r.qty, 'sale', v_id, v_staff, '', v_at);
  end loop;

  v_res := jsonb_build_object('ok', true, 'id', v_id, 'total', v_total, 'change', v_settle.change);
  return app.idem_end(p_idem, v_res);
end $$;

create or replace function public.complete_repair_billing(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'complete_repair_billing'); v_sale_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now());
  w public.work_orders; r record; v_subtotal bigint; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_due bigint;
  v_pay jsonb := coalesce(p_sale->'payments', '[]'); v_staff text; v_settle record; v_n int; v_labor jsonb;
  v_dep_first boolean := false; v_excess bigint := 0;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  select * into w from public.work_orders where id = p_sale->>'workOrderId' for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  if w.status <> 'ready' then raise exception 'Only jobs marked Ready can be billed' using errcode = 'BK004'; end if;
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  select coalesce(sum(qty * unit_price), 0) into v_subtotal from public.work_order_items where work_order_id = w.id;
  if v_discount < 0 then raise exception 'The discount cannot be negative' using errcode = 'BK002'; end if;
  v_discount := least(v_discount, v_subtotal);   -- the labour split below sees the clamped discount too
  v_total := greatest(0, v_subtotal - v_discount);
  v_due := greatest(0, v_total - w.deposit);
  -- The app prepends the deposit as a first payment line; settle only what is paid now.
  v_dep_first := w.deposit > 0 and (coalesce((v_pay->0->>'isDeposit')::boolean, false) or v_pay->0->>'ref' = 'Deposit');
  if v_dep_first then v_pay := v_pay - 0; end if;
  if exists (select 1 from jsonb_array_elements(v_pay) q where (q->>'amount')::bigint < 0) then raise exception 'A payment cannot be negative' using errcode = 'BK002'; end if;
  -- A deposit bigger than the final bill: the extra goes back to the customer (the app sends the matching cash entry).
  v_excess := greatest(0, w.deposit - v_total);
  if v_excess > 0 and exists (select 1 from jsonb_array_elements(v_pay) q where (q->>'amount')::bigint > 0) then
    raise exception 'The deposit already covers this bill' using errcode = 'BK007';
  end if;
  select * into v_settle from app.settle(v_due, v_pay);
  if not v_settle.ok then raise exception 'Payment is short or non-cash is over the balance' using errcode = 'BK007'; end if;

  -- Labour split is computed here, never trusted from the device (same maths as src/domain/labor.ts).
  v_labor := app.labor_split(w.id, v_discount);
  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at, labor)
    values (v_sale_id, p_sale->>'receiptNo', v_subtotal, v_discount, v_total, v_settle.change + v_excess, w.id, w.customer_id, v_staff,
      nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at), v_labor);
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind, unit_cost)
    select v_sale_id, line_no, case when kind = 'part' then ref_id end, name, qty, unit_price, '', kind,
      case when kind = 'part' then (select coalesce(sum(e.qty * pr.cost), 0) from app.expand_bundle(ref_id, 1) e join public.products pr on pr.id = e.product_id) end
    from public.work_order_items where work_order_id = w.id;
  insert into public.payments (sale_id, line_no, method, amount, ref, is_deposit)
    select v_sale_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', ''), (ord = 1 and v_dep_first)
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in select i.ref_id, i.qty, i.short,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = i.ref_id and (m->>'qty')::int = i.qty limit 1) as mv_id
    from public.work_order_items i where i.work_order_id = w.id and i.kind = 'part' order by i.ref_id, i.line_no
  loop
    -- A movement id can only be used once, so a repeated product gets a fresh id after the first.
    perform app.apply_move(case when exists (select 1 from public.stock_movements where id = r.mv_id) then gen_random_uuid()::text else coalesce(r.mv_id, gen_random_uuid()::text) end,
      r.ref_id, 'STORE', null, r.qty, 'repair', v_sale_id, v_staff, w.job_no, v_at, not r.short, false);
  end loop;
  update public.work_orders set status = 'completed' where id = w.id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_sale_id, 'total', v_total, 'change', v_settle.change + v_excess, 'labor', v_labor));
end $$;

create or replace function public.add_cash_entry(p_idem uuid, p_entry jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'add_cash_entry'); v_id text := p_entry->>'id'; v_amount bigint := (p_entry->>'amount')::bigint;
  v_ref_type text := coalesce(p_entry->>'refType', 'manual'); v_ref text := nullif(p_entry->>'refId', ''); v_dir text := p_entry->>'direction';
  v_n int; e public.planned_expenses;
begin
  if v_prev is not null then return v_prev; end if;
  if v_ref_type = 'deposit' then perform app.require_role(array['owner','cashier','advisor']);
  else perform app.require_role(array['owner']); end if;
  if v_id is null then raise exception 'Row has no id' using errcode = 'BK011'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Amount must be more than zero' using errcode = 'BK002'; end if;
  insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
    values (v_id, coalesce((p_entry->>'date')::timestamptz, now()), v_dir, p_entry->>'accountId', v_amount, coalesce(p_entry->>'category', 'other'),
      v_ref_type, v_ref, coalesce(p_entry->>'note', ''), coalesce(nullif(p_entry->>'staffId', ''), app.my_staff_id()))
    on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return app.idem_end(p_idem, jsonb_build_object('ok', true, 'duplicate', true)); end if;
  if v_ref_type = 'bill' and v_ref is not null then
    update public.bills set paid = paid + v_amount, status = case when paid + v_amount >= amount then 'paid' else 'partial' end where id = v_ref;
  elsif v_ref_type = 'expense' and v_ref is not null then
    select * into e from public.planned_expenses where id = v_ref for update;
    if found then
      if e.frequency = 'once' then update public.planned_expenses set active = false where id = v_ref;
      elsif e.frequency = 'weekly' then update public.planned_expenses set next_due = e.next_due + interval '7 days' where id = v_ref;
      else update public.planned_expenses set next_due = app.next_month_due(e.next_due, e.anchor_day) where id = v_ref; end if;
    end if;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

create or replace function public.add_bill(p_idem uuid, p_bill jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'add_bill'); v_amount bigint := (p_bill->>'amount')::bigint; v_paid bigint := coalesce((p_bill->>'paid')::bigint, 0);
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  if v_amount is null or v_amount <= 0 then raise exception 'Amount must be more than zero' using errcode = 'BK002'; end if;
  -- A cash-on-order PO has exactly one bill: a second one for the same PO (double tap, replay under a new key) is dropped.
  if nullif(p_bill->>'poId', '') is not null
     and exists (select 1 from public.purchase_orders po where po.id = p_bill->>'poId' and po.terms = 'cash_on_order')
     and exists (select 1 from public.bills b where b.po_id = p_bill->>'poId' and b.id <> p_bill->>'id') then
    return app.idem_end(p_idem, jsonb_build_object('ok', true, 'duplicate', true));
  end if;
  insert into public.bills (id, supplier_id, po_id, amount, paid, due_date, status, notes, created_at)
    values (p_bill->>'id', p_bill->>'supplierId', nullif(p_bill->>'poId', ''), v_amount, v_paid,
      coalesce((p_bill->>'dueDate')::timestamptz, now()),
      case when v_paid >= v_amount then 'paid' when v_paid > 0 then 'partial' else 'open' end,
      coalesce(p_bill->>'notes', ''), coalesce((p_bill->>'createdAt')::timestamptz, now()))
    on conflict (id) do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', p_bill->>'id'));
end $$;

create or replace function public.set_po_status(p_idem uuid, p_id text, p_status public.po_status) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'set_po_status'); v_po public.purchase_orders; v_amount bigint;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  if p_status not in ('sent','cancelled') then raise exception 'A PO can only be sent or cancelled here' using errcode = 'BK006'; end if;
  select * into v_po from public.purchase_orders where id = p_id for update;
  if not found then raise exception 'PO not found' using errcode = 'BK005'; end if;
  if v_po.status = p_status then return app.idem_end(p_idem, jsonb_build_object('ok', true, 'duplicate', true)); end if;   -- a double tap changes nothing
  if v_po.status in ('received','cancelled') then raise exception 'This PO is already %', v_po.status using errcode = 'BK004'; end if;
  if p_status = 'sent' and v_po.status <> 'draft' then raise exception 'Only a draft order can be marked as sent' using errcode = 'BK004'; end if;
  update public.purchase_orders set status = p_status where id = p_id;
  if p_status = 'sent' and v_po.terms = 'cash_on_order' and not exists (select 1 from public.bills where po_id = p_id) then
    select coalesce(sum(qty * unit_cost), 0) into v_amount from public.purchase_order_items where po_id = p_id;
    if v_amount > 0 then
      insert into public.bills (id, supplier_id, po_id, amount, paid, due_date, status, notes)
        values (gen_random_uuid()::text, v_po.supplier_id, p_id, v_amount, 0, now(), 'open', v_po.po_no);
    end if;
  end if;
  -- Bills raised when goods arrived are for stock on the shelf and stay. A cash-on-order bill covered the whole order, so it shrinks
  -- to what was paid or to the goods received so far (and is removed when that is nothing).
  if p_status = 'cancelled' and v_po.terms = 'cash_on_order' then
    select coalesce(sum(received_qty * unit_cost), 0) into v_amount from public.purchase_order_items where po_id = p_id;
    delete from public.bills where po_id = p_id and paid = 0 and v_amount = 0;
    update public.bills set amount = greatest(paid, v_amount), status = case when paid >= greatest(paid, v_amount) then 'paid' when paid > 0 then 'partial' else 'open' end
      where po_id = p_id and amount > greatest(paid, v_amount);
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

create or replace function public.save_expense(p_idem uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'save_expense'); v_id text := p_row->>'id';
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  if v_id is null then raise exception 'Row has no id' using errcode = 'BK011'; end if;
  insert into public.planned_expenses (id, name, category, amount, frequency, next_due, account_id, active, anchor_day)
    values (v_id, coalesce(p_row->>'name', ''), coalesce(p_row->>'category', 'other'), coalesce((p_row->>'amount')::bigint, 0),
      coalesce(p_row->>'frequency', 'monthly'), coalesce((p_row->>'nextDue')::timestamptz, now()), coalesce(p_row->>'accountId', 'cash'),
      coalesce((p_row->>'active')::boolean, true), nullif(p_row->>'anchorDay', '')::int)
  on conflict (id) do update set name = excluded.name, category = excluded.category, amount = excluded.amount, frequency = excluded.frequency,
    next_due = excluded.next_due, account_id = excluded.account_id, active = excluded.active, anchor_day = excluded.anchor_day;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

-- New functions get the same grants as every other one.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.my_role(), app.my_staff_id() to authenticated;

-- =====================================================================================================================
-- v4: security fixes. Safe to run any number of times, on a new database and on one that already has v1, v2 and v3.
--   * Joining a device: the owner makes a one-time 6-character code (Settings > Staff > Link a phone). PINs never link a login.
--   * Only the owner can read staff PINs and which login belongs to whom (column grants + an owner-only RPC).
--   * The first upload (bootstrap_import) needs a setup code the owner makes in the SQL editor:  select app.new_setup_token();
--   * Sales and repair bills are never refused for stock: they are kept and flagged for review (sales.review_stock).
--   * Prices come from the catalogue unless the owner sells. Deposits only come from cash entries.
--   * Receipt and job numbers are unique; device codes are claimed once (claim_device_code).
--   * An idempotency key belongs to the login that used it first.
-- Error codes the app reads (src/data/sync.ts):
--   BK020 this login is not linked to an active staff member (the app stops and waits, nothing is lost)
--   BK021 the job belongs to another mechanic          BK022 setup code missing or wrong
--   BK023 join code problem                            BK025 that request id belongs to another login
--   BK026 device code taken                            42501 your role cannot do this
--   BK001 stock  BK002 bad number  BK003 time clash  BK004 wrong state  BK005 not found  BK006 not allowed  BK007 payment
-- New private tables live in the "app" schema, which the API does not expose and which the v1 grant block never touches.
-- =====================================================================================================================

-- ---------------------------------------------------------------- v4 private tables
create table if not exists app.app_config (
  id int primary key default 1 check (id = 1),
  setup_token_hash text,                       -- sha256 of the one-time setup code; null = first upload refused
  updated_at timestamptz not null default now()
);
create table if not exists app.join_codes (
  code_hash text primary key,                  -- sha256 of the 6-character code, never the code itself
  staff_id text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts int not null default 0,             -- wrong guesses made by anyone while this code was live; 20 burns it
  used_at timestamptz,
  used_by uuid
);
create index if not exists join_codes_staff_idx on app.join_codes (staff_id);
create table if not exists app.join_failures (  -- one row per wrong code, per login
  id bigserial primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists join_failures_user_idx on app.join_failures (user_id, at);
create table if not exists app.device_codes (
  code text primary key,
  user_id uuid not null,
  claimed_at timestamptz not null default now()
);
revoke all on app.app_config, app.join_codes, app.join_failures, app.device_codes from public, anon, authenticated;
do $$ begin execute 'revoke all on sequence app.join_failures_id_seq from public, anon, authenticated'; exception when others then null; end $$;
alter table app.app_config enable row level security;
alter table app.join_codes enable row level security;
alter table app.join_failures enable row level security;
alter table app.device_codes enable row level security;

-- ---------------------------------------------------------------- v4 columns
alter table public.sales add column if not exists review_stock boolean not null default false;   -- the owner should look at this sale
alter table public.sales add column if not exists review_note text not null default '';
-- An offline sale may take the shelf below zero; the count is fixed later with a stock adjustment.
alter table public.stock_levels drop constraint if exists stock_levels_quantity_check;

-- ---------------------------------------------------------------- v4 unique document numbers
-- Live data may already hold duplicates (two devices without a device code). Later copies get a suffix, then the index is made.
do $$
declare t record; d record; n int; free boolean;
begin
  for t in select * from (values ('sales','receipt_no'),('work_orders','job_no'),('purchase_orders','po_no'),('work_estimates','est_no')) as x(tbl, col) loop
    for d in execute format(
      'select id, %1$I as no, row_number() over (partition by %1$I order by created_at, id) as rn from public.%2$I
        where %1$I in (select %1$I from public.%2$I group by %1$I having count(*) > 1)', t.col, t.tbl) loop
      if d.rn > 1 then
        n := d.rn;
        loop   -- the first free "<number>-2", "<number>-3" ...
          execute format('select not exists (select 1 from public.%1$I where %2$I = $1)', t.tbl, t.col) into free using d.no || '-' || n;
          exit when free;
          n := n + 1;
        end loop;
        execute format('update public.%1$I set %2$I = %3$L where id = %4$L', t.tbl, t.col, d.no || '-' || n, d.id);
        raise notice 'Duplicate % % renamed to %', t.col, d.no, d.no || '-' || n;
      end if;
    end loop;
    execute format('create unique index if not exists %1$s_%2$s_key on public.%1$I (%2$I)', t.tbl, t.col);
  end loop;
end $$;

-- ---------------------------------------------------------------- v4 helpers
-- Distinct error for "no linked, active staff member" so the app can wait instead of giving up on queued work.
create or replace function app.require_role(p_roles text[]) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := app.my_role()::text;
begin
  if r is null then
    raise exception 'This login is not linked to an active staff member' using errcode = 'BK020';
  end if;
  if not (r = any (p_roles)) then
    raise exception 'Your role (%) cannot do this', r using errcode = '42501';
  end if;
  return r;
end $$;

create or replace function app.job_access(p_mechanic text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := app.require_role(array['owner','cashier','advisor','mechanic']);
begin
  if r = 'mechanic' and p_mechanic is distinct from app.my_staff_id() then
    raise exception 'That job is assigned to another mechanic' using errcode = 'BK021';
  end if;
  return r;
end $$;

-- A stored result is only handed back to the login that made the call.
create or replace function app.idem_begin(p_idem uuid, p_rpc text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; v_user uuid;
begin
  if p_idem is null then raise exception 'p_idem is required' using errcode = 'BK010'; end if;
  insert into public.sync_log (idem_key, rpc, user_id) values (p_idem, p_rpc, auth.uid()) on conflict do nothing;
  if found then return null; end if;
  select result, user_id into r, v_user from public.sync_log where idem_key = p_idem;
  if v_user is distinct from auth.uid() then
    raise exception 'That request id belongs to another login' using errcode = 'BK025';
  end if;
  return coalesce(r, jsonb_build_object('ok', true, 'replayed', true));
end $$;

-- Billing is the only way to complete a job.
create or replace function app.job_can_move(f public.job_status, t public.job_status) returns boolean
language sql immutable as $$
  select case f
    when 'scheduled' then t in ('checked_in','cancelled')
    when 'checked_in' then t in ('in_repair','waiting_parts','cancelled')
    when 'in_repair' then t in ('waiting_parts','quality_check')
    when 'waiting_parts' then t in ('in_repair','cancelled')
    when 'quality_check' then t in ('in_repair','ready')
    else false end $$;

-- A document number nobody else has: the number itself, else the number with a short suffix from the row id.
create or replace function app.free_no(p_table text, p_col text, p_no text, p_id text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_taken boolean; v_try text := coalesce(nullif(p_no, ''), 'X'); i int := 0;
begin
  loop
    execute format('select exists (select 1 from public.%I where %I = $1 and id <> $2)', p_table, p_col) into v_taken using v_try, p_id;
    if not v_taken then return v_try; end if;
    i := i + 1;
    v_try := coalesce(nullif(p_no, ''), 'X') || '-' || upper(substr(md5(p_id || i::text), 1, 4));
  end loop;
end $$;

-- Take stock off the shelf for a sale or a repair bill. Never refuses: when the shelf is short the quantity may go below zero.
-- Returns true when it was short (the sale is then flagged for review).
create or replace function app.take_stock(p_id text, p_product text, p_loc public.location_code, p_qty int, p_reason public.movement_reason,
  p_ref text, p_staff text, p_note text, p_at timestamptz, p_reserved boolean) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.stock_levels; v_short boolean;
begin
  if exists (select 1 from public.stock_movements where id = p_id) then return false; end if;
  insert into public.stock_levels (product_id, location) values (p_product, p_loc) on conflict do nothing;
  select * into v from public.stock_levels where product_id = p_product and location = p_loc for update;
  if p_reserved then
    if v.reserved >= p_qty and v.quantity >= p_qty then
      perform app.apply_move(p_id, p_product, p_loc, null, p_qty, p_reason, p_ref, p_staff, p_note, p_at, true, false);
      return false;
    end if;
    update public.stock_levels set reserved = greatest(0, reserved - p_qty) where product_id = p_product and location = p_loc
      returning * into v;
  end if;
  v_short := v.quantity - v.reserved < p_qty;
  perform app.apply_move(p_id, p_product, p_loc, null, p_qty, p_reason, p_ref, p_staff, p_note, p_at, false, true);
  return v_short;
end $$;

-- work_orders.deposit is the sum of the deposits received in the cash book for that job, never a typed number.
create or replace function app.sync_deposit(p_wo text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.work_orders w set deposit = coalesce((select sum(amount) from public.cash_entries c
    where c.ref_type = 'deposit' and c.direction = 'in' and c.ref_id = w.id), 0)
  where w.id = p_wo and w.deposit is distinct from coalesce((select sum(amount) from public.cash_entries c
    where c.ref_type = 'deposit' and c.direction = 'in' and c.ref_id = w.id), 0) $$;

-- One deposit IN per job. A refund of the extra (direction out) for the same job is a second, separate entry.
do $$
begin
  if not exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'cash_entries_one_deposit_idx' and indexdef like '%direction%') then
    drop index if exists public.cash_entries_one_deposit_idx;
    create unique index cash_entries_one_deposit_idx on public.cash_entries (ref_id) where ref_type = 'deposit' and direction = 'in';
  end if;
end $$;

-- ---------------------------------------------------------------- v4 setup code (H1)
-- The owner runs this ONE line in the Supabase SQL editor and types the code it shows into the app's setup wizard:
--   select app.new_setup_token();
-- The code works once. Running the line again makes a new code and the old one stops working.
create or replace function app.new_setup_token() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_code text := ''; b bytea := extensions.gen_random_bytes(32); i int := 0; x int;
begin
  while length(v_code) < 16 loop
    if i >= 32 then b := extensions.gen_random_bytes(32); i := 0; end if;
    x := get_byte(b, i); i := i + 1;
    if x < 248 then v_code := v_code || substr(v_alpha, x % 31 + 1, 1); end if;
  end loop;
  insert into app.app_config (id, setup_token_hash, updated_at) values (1, encode(extensions.digest(v_code, 'sha256'), 'hex'), now())
    on conflict (id) do update set setup_token_hash = excluded.setup_token_hash, updated_at = now();
  return substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4) || '-' || substr(v_code, 13, 4);
end $$;

create or replace function app.norm_code(p text) returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- First-time upload. v4: needs the setup code, which is then used up.
drop function if exists public.bootstrap_import(uuid, jsonb);
create or replace function public.bootstrap_import(p_idem uuid, p_data jsonb, p_setup_token text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'bootstrap_import'); r record; k record; v_n int := 0; v_owner text; v_hash text;
begin
  if v_prev is not null then return v_prev; end if;
  if auth.uid() is null then raise exception 'Sign in first' using errcode = 'BK020'; end if;
  perform pg_advisory_xact_lock(hashtext('bikemoko.bootstrap_import'));
  select setup_token_hash into v_hash from app.app_config where id = 1 for update;
  if v_hash is null then
    raise exception 'The cloud is locked. Make a setup code in the Supabase SQL editor first' using errcode = 'BK022';
  end if;
  if encode(extensions.digest(app.norm_code(p_setup_token), 'sha256'), 'hex') is distinct from v_hash then
    raise exception 'That setup code is not right' using errcode = 'BK022';
  end if;
  if exists (select 1 from public.staff) or exists (select 1 from public.products) then
    raise exception 'The cloud already has data, so nothing was imported' using errcode = 'BK004';
  end if;
  v_owner := coalesce(
    (select s->>'id' from jsonb_array_elements(coalesce(p_data->'staff', '[]')) s
      where s->>'id' = p_data->>'ownerStaffId' and s->>'role' = 'owner' and coalesce((s->>'active')::boolean, true) limit 1),
    (select s->>'id' from jsonb_array_elements(coalesce(p_data->'staff', '[]')) s
      where s->>'role' = 'owner' and coalesce((s->>'active')::boolean, true) limit 1));
  if v_owner is null then raise exception 'This device has no active owner staff member to upload' using errcode = 'BK004'; end if;
  for k in select * from (values ('settings','settings'),('staff','staff'),('suppliers','suppliers'),('services','services'),('customers','customers'),
      ('bikes','customer_bikes'),('products','products'),('supplierProducts','supplier_products')) as t(key, tbl) loop
    for r in select value as j from jsonb_array_elements(coalesce(p_data->k.key, '[]')) loop
      perform app.upsert_json(k.tbl, r.j - 'userId' - 'user_id'); v_n := v_n + 1;
    end loop;
  end loop;
  update public.staff set user_id = auth.uid() where id = v_owner;
  insert into public.stock_levels (product_id, location, quantity, reserved, reorder_point, bin)
    select s->>'productId', (s->>'location')::public.location_code, coalesce((s->>'quantity')::int, 0), coalesce((s->>'reserved')::int, 0),
      coalesce((s->>'reorderPoint')::int, 0), coalesce(s->>'bin', '')
    from jsonb_array_elements(coalesce(p_data->'stock', '[]')) s
    on conflict (product_id, location) do nothing;
  update app.app_config set setup_token_hash = null, updated_at = now() where id = 1;   -- used up
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'rows', v_n, 'ownerStaffId', v_owner));
end $$;

-- ---------------------------------------------------------------- v4 join codes (C1/C2)
drop function if exists public.link_my_login(text, text);
drop function if exists public.unlinked_staff();

create or replace function app.join_code_hash(p text) returns text language sql immutable set search_path = public, pg_temp as $$
  select encode(extensions.digest(app.norm_code(p), 'sha256'), 'hex') $$;

-- Owner only: a 6-character code (no 0, O, 1, I or L) that links one phone's login to one staff member. Lasts 30 minutes, works once.
create or replace function public.create_join_code(p_staff_id text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare s public.staff; v_alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_code text; b bytea; i int; x int; v_exp timestamptz := now() + interval '30 minutes';
begin
  perform app.require_role(array['owner']);
  select * into s from public.staff where id = p_staff_id;
  if not found or not s.active then raise exception 'Staff member not found' using errcode = 'BK005'; end if;
  if s.role = 'owner' then raise exception 'An owner cannot join with a code' using errcode = 'BK023'; end if;
  if s.user_id is not null then raise exception 'That person already has a phone linked' using errcode = 'BK023'; end if;
  delete from app.join_codes where staff_id = p_staff_id and used_at is null;   -- only the newest code works
  loop
    v_code := ''; b := extensions.gen_random_bytes(32); i := 0;
    while length(v_code) < 6 loop
      if i >= 32 then b := extensions.gen_random_bytes(32); i := 0; end if;
      x := get_byte(b, i); i := i + 1;
      if x < 248 then v_code := v_code || substr(v_alpha, x % 31 + 1, 1); end if;
    end loop;
    exit when not exists (select 1 from app.join_codes where code_hash = app.join_code_hash(v_code));
  end loop;
  insert into app.join_codes (code_hash, staff_id, created_by, expires_at) values (app.join_code_hash(v_code), p_staff_id, auth.uid(), v_exp);
  return jsonb_build_object('ok', true, 'code', v_code, 'expiresAt', v_exp, 'staffId', p_staff_id);
end $$;

-- A signed-in login that is not linked yet types the code. Five wrong codes per login per hour, then it waits.
-- Wrong codes RETURN {ok:false} instead of raising, so the failure is counted (a raise would roll the count back).
create or replace function public.redeem_join_code(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_fail int; j app.join_codes; s public.staff; v_ok boolean := false;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = 'BK020'; end if;
  perform pg_advisory_xact_lock(hashtext('bikemoko.join:' || v_uid::text));
  if exists (select 1 from public.staff where user_id = v_uid) then
    raise exception 'This login is already linked to a staff member' using errcode = 'BK023';
  end if;
  select count(*) into v_fail from app.join_failures where user_id = v_uid and at > now() - interval '1 hour';
  if v_fail >= 5 then
    return jsonb_build_object('ok', false, 'locked', true, 'triesLeft', 0,
      'error', 'Too many wrong codes. Wait one hour, then ask the owner for a new code.');
  end if;
  select * into j from app.join_codes where code_hash = app.join_code_hash(p_code) and used_at is null and expires_at > now() and attempts < 20 for update;
  if found then
    select * into s from public.staff where id = j.staff_id for update;
    v_ok := found and s.active and s.user_id is null and s.role <> 'owner';
  end if;
  if not v_ok then
    insert into app.join_failures (user_id) values (v_uid);
    update app.join_codes set attempts = attempts + 1 where used_at is null and expires_at > now();
    delete from app.join_failures where at < now() - interval '1 day';
    return jsonb_build_object('ok', false, 'locked', v_fail + 1 >= 5, 'triesLeft', greatest(0, 4 - v_fail),
      'error', 'That code is not right, or it has run out. Check it, or ask the owner for a new one.');
  end if;
  update public.staff set user_id = v_uid where id = s.id;
  update app.join_codes set used_at = now(), used_by = v_uid where code_hash = j.code_hash;
  return jsonb_build_object('ok', true, 'staffId', s.id, 'role', s.role, 'name', s.name);
end $$;

-- Who this login is (null staffId when it is not linked to an active staff member).
create or replace function public.whoami() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('userId', auth.uid(), 'staffId', s.id, 'role', s.role, 'name', s.name)
  from (select 1) one left join public.staff s on s.user_id = auth.uid() and s.active and auth.uid() is not null $$;

-- Owner only: the quick-switch PINs and whether each person has a login linked. Nobody else can read these columns.
create or replace function public.owner_staff_secrets() returns table (id text, pin text, linked boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_role(array['owner']);
  return query select s.id, s.pin, s.user_id is not null from public.staff s order by s.id;
end $$;

-- Device codes (PH1, PC2 ...) go on receipt and job numbers. Each code belongs to one login.
create or replace function public.claim_device_code(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_code text := app.norm_code(p_code); v_owner uuid;
begin
  perform app.require_role(array['owner','cashier','advisor','mechanic','warehouse']);
  if v_code !~ '^[A-Z0-9]{1,6}$' then raise exception 'A device code is 1 to 6 letters or numbers' using errcode = 'BK002'; end if;
  insert into app.device_codes (code, user_id) values (v_code, auth.uid()) on conflict (code) do nothing;
  select user_id into v_owner from app.device_codes where code = v_code;
  if v_owner is distinct from auth.uid() then raise exception 'Device code % is already used by another device', v_code using errcode = 'BK026'; end if;
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;

-- ---------------------------------------------------------------- v4 RPC changes
-- Catalogue edits can never set which login a staff member has.
create or replace function public.upsert_row(p_idem uuid, p_table text, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'upsert_row'); v_roles text[];
begin
  if v_prev is not null then return v_prev; end if;
  v_roles := case
    when p_table in ('customers','customer_bikes') then array['owner','cashier','advisor']
    when p_table = 'services' then array['owner','advisor']
    when p_table in ('suppliers','supplier_products','products') then array['owner','warehouse']
    when p_table in ('staff','settings') then array['owner']
    else null end;
  if v_roles is null then raise exception 'Table % cannot be written this way', p_table using errcode = 'BK006'; end if;
  perform app.require_role(v_roles);
  perform app.upsert_json(p_table, p_row - 'userId' - 'user_id');
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- A press for a job the cloud does not have is an error (the row is parked and can be retried), never a silent "ok".
create or replace function public.toggle_timer(p_idem uuid, p_id text, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'toggle_timer'); w public.work_orders; v_at timestamptz := coalesce(p_client_at, now());
begin
  if v_prev is not null then return v_prev; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  perform app.job_access(w.mechanic_id);
  if w.timer_since is not null then
    update public.work_orders set timer_since = null,
      worked_mins = worked_mins + greatest(0, floor(extract(epoch from (v_at - w.timer_since)) / 60)::int) where id = p_id;
  else
    update public.work_orders set timer_since = v_at,
      status = case when status in ('scheduled','checked_in') then 'in_repair' else status end,
      actual_start = case when status in ('scheduled','checked_in') then coalesce(actual_start, v_at) else actual_start end
    where id = p_id;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- The deposit can no longer be typed in: it comes from the cash book (add_cash_entry / approve_estimate_to_job).
create or replace function public.update_job(p_idem uuid, p_id text, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'update_job'); w public.work_orders;
begin
  if v_prev is not null then return v_prev; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  perform app.job_access(w.mechanic_id);
  update public.work_orders set
    checklist = case when p_patch ? 'checklist' then p_patch->'checklist' else checklist end,
    intake_notes = case when p_patch ? 'intakeNotes' then p_patch->>'intakeNotes' else intake_notes end,
    photos = case when p_patch ? 'photos' then p_patch->'photos' else photos end,
    complaint = case when p_patch ? 'complaint' then p_patch->>'complaint' else complaint end
  where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Writes a work order and its lines. v4: part prices come from the catalogue (the owner may set their own), a labour line
-- may not carry a product, the deposit comes from the cash book, and a clashing job number gets a suffix.
create or replace function app.create_work_order(p_wo jsonb, p_allow_short boolean, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id text := p_wo->>'id'; r record; v_any_short boolean := false; v_short boolean; v_status public.job_status;
  v_owner boolean := app.my_role() = 'owner'; v_price bigint; p public.products;
begin
  if exists (select 1 from public.work_orders where id = v_id) then return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true); end if;
  v_status := coalesce(nullif(p_wo->>'status', ''), 'scheduled')::public.job_status;
  if v_status in ('completed', 'ready') then v_status := 'scheduled'; end if;
  begin
    insert into public.work_orders (id, job_no, estimate_id, customer_id, bike_id, mechanic_id, bay, scheduled_start, scheduled_end,
      actual_start, actual_end, timer_since, worked_mins, status, checklist, complaint, intake_notes, photos, deposit, labor_share_pct, created_at)
    values (v_id, app.free_no('work_orders', 'job_no', p_wo->>'jobNo', v_id), nullif(p_wo->>'estimateId', ''), p_wo->>'customerId', nullif(p_wo->>'bikeId', ''),
      nullif(p_wo->>'mechanicId', ''), coalesce(p_wo->>'bay', ''), (p_wo->>'scheduledStart')::timestamptz, (p_wo->>'scheduledEnd')::timestamptz,
      (p_wo->>'actualStart')::timestamptz, (p_wo->>'actualEnd')::timestamptz, (p_wo->>'timerSince')::timestamptz,
      coalesce((p_wo->>'workedMins')::int, 0), v_status, coalesce(p_wo->'checklist', '[]'), coalesce(p_wo->>'complaint', ''),
      coalesce(p_wo->>'intakeNotes', ''), coalesce(p_wo->'photos', '[]'), 0,
      case when v_owner then nullif(p_wo->>'laborSharePct', '')::int end, coalesce((p_wo->>'createdAt')::timestamptz, p_at));
  exception when exclusion_violation then
    raise exception 'Time clash: that mechanic or bay is already booked for this time' using errcode = 'BK003';
  end;
  for r in select value as l, ord::int as n from jsonb_array_elements(coalesce(p_wo->'lines', '[]')) with ordinality as t(value, ord) order by ord loop
    v_short := false;
    v_price := coalesce((r.l->>'unitPrice')::bigint, 0);
    if coalesce((r.l->>'qty')::int, 0) <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
    if v_price < 0 then raise exception 'The price cannot be negative' using errcode = 'BK002'; end if;
    if r.l->>'kind' = 'part' then
      select * into p from public.products where id = r.l->>'refId';
      if not found then raise exception 'Unknown product' using errcode = 'BK005'; end if;
      if not v_owner then v_price := p.price; end if;
      begin
        perform app.reserve(r.l->>'refId', 'STORE', (r.l->>'qty')::int);
      exception when sqlstate 'BK001' then
        if not p_allow_short then raise; end if;
        v_short := true; v_any_short := true;
      end;
    elsif exists (select 1 from public.products where id = r.l->>'refId') then
      raise exception 'A product cannot be billed as labour' using errcode = 'BK006';
    end if;
    insert into public.work_order_items (id, work_order_id, line_no, kind, ref_id, name, qty, unit_price, duration_mins, short)
      values (coalesce(r.l->>'id', gen_random_uuid()::text), v_id, r.n, (r.l->>'kind')::public.line_kind, coalesce(r.l->>'refId', ''),
        coalesce(r.l->>'name', ''), (r.l->>'qty')::int, v_price, coalesce((r.l->>'durationMins')::int, 0), v_short);
  end loop;
  if v_any_short then update public.work_orders set status = 'waiting_parts' where id = v_id and status = 'scheduled'; end if;
  perform app.sync_deposit(v_id);   -- a deposit entry that arrived before the job
  return jsonb_build_object('ok', true, 'id', v_id, 'short', v_any_short);
end $$;

-- Approve an estimate. v4: the deposit is capped at the job total and goes through the cash book only.
create or replace function public.approve_estimate_to_job(p_idem uuid, p_wo jsonb, p_client_at timestamptz default null,
  p_deposit_account text default 'cash') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'approve_estimate_to_job'); v_est text := nullif(p_wo->>'estimateId', ''); v_status public.estimate_status;
  v_res jsonb; v_at timestamptz := coalesce(p_client_at, now()); v_dep bigint := greatest(0, coalesce((p_wo->>'deposit')::bigint, 0)); v_total bigint;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  if v_est is not null then
    select status into v_status from public.work_estimates where id = v_est for update;
    if not found then raise exception 'Estimate not found' using errcode = 'BK005'; end if;
    if v_status = 'converted' then raise exception 'Already converted' using errcode = 'BK004'; end if;
  end if;
  v_res := app.create_work_order(p_wo, true, v_at);
  if v_est is not null then update public.work_estimates set status = 'converted' where id = v_est; end if;
  if v_dep > 0 and not coalesce((v_res->>'duplicate')::boolean, false) then
    select coalesce(sum(qty * unit_price), 0) into v_total from public.work_order_items where work_order_id = p_wo->>'id';
    v_dep := least(v_dep, v_total);
    if v_dep > 0 then
      insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
        values (gen_random_uuid()::text, v_at, 'in', coalesce(nullif(p_deposit_account, ''), 'cash'), v_dep, 'deposit', 'deposit', p_wo->>'id',
          'Deposit ' || coalesce(p_wo->>'jobNo', ''), app.my_staff_id())
        on conflict do nothing;
    end if;
    perform app.sync_deposit(p_wo->>'id');
  end if;
  return app.idem_end(p_idem, v_res);
end $$;

-- Money in or out. v4: a deposit IN raises the job's deposit; a deposit OUT from the front desk may only hand back what the deposit
-- was over the bill.
create or replace function public.add_cash_entry(p_idem uuid, p_entry jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'add_cash_entry'); v_id text := p_entry->>'id'; v_amount bigint := (p_entry->>'amount')::bigint;
  v_ref_type text := coalesce(p_entry->>'refType', 'manual'); v_ref text := nullif(p_entry->>'refId', ''); v_dir text := p_entry->>'direction';
  v_n int; e public.planned_expenses; v_role text; v_room bigint;
begin
  if v_prev is not null then return v_prev; end if;
  if v_ref_type = 'deposit' then v_role := app.require_role(array['owner','cashier','advisor']);
  else v_role := app.require_role(array['owner']); end if;
  if v_id is null then raise exception 'Row has no id' using errcode = 'BK011'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Amount must be more than zero' using errcode = 'BK002'; end if;
  if v_ref_type = 'deposit' and v_role <> 'owner' then
    if v_ref is null then raise exception 'A deposit needs its job' using errcode = 'BK011'; end if;
    -- A deposit IN may arrive before its job (the job's own call was delayed): it is kept and counted when the job arrives.
    if v_dir = 'out' then
      if not exists (select 1 from public.sales where work_order_id = v_ref and not voided) then
        raise exception 'A deposit is handed back only after the job is billed' using errcode = 'BK006';
      end if;
      select coalesce(sum(amount) filter (where direction = 'in'), 0) - coalesce(sum(amount) filter (where direction = 'out'), 0)
        - coalesce((select sum(total) from public.sales where work_order_id = v_ref and not voided), 0)
        into v_room from public.cash_entries where ref_type = 'deposit' and ref_id = v_ref;
      if v_amount > v_room then raise exception 'Only % of this deposit can be handed back', greatest(v_room, 0) using errcode = 'BK006'; end if;
    end if;
  end if;
  insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
    values (v_id, coalesce((p_entry->>'date')::timestamptz, now()), v_dir, p_entry->>'accountId', v_amount, coalesce(p_entry->>'category', 'other'),
      v_ref_type, v_ref, coalesce(p_entry->>'note', ''), coalesce(nullif(p_entry->>'staffId', ''), app.my_staff_id()))
    on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return app.idem_end(p_idem, jsonb_build_object('ok', true, 'duplicate', true)); end if;
  if v_ref_type = 'deposit' and v_ref is not null then
    perform app.sync_deposit(v_ref);
  elsif v_ref_type = 'bill' and v_ref is not null then
    update public.bills set paid = paid + v_amount, status = case when paid + v_amount >= amount then 'paid' else 'partial' end where id = v_ref;
  elsif v_ref_type = 'expense' and v_ref is not null then
    select * into e from public.planned_expenses where id = v_ref for update;
    if found then
      if e.frequency = 'once' then update public.planned_expenses set active = false where id = v_ref;
      elsif e.frequency = 'weekly' then update public.planned_expenses set next_due = e.next_due + interval '7 days' where id = v_ref;
      else update public.planned_expenses set next_due = app.next_month_due(e.next_due, e.anchor_day) where id = v_ref; end if;
    end if;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id));
end $$;

-- POS sale. v4: never refused for stock (the shelf may go below zero, the sale is flagged), prices come from the catalogue unless
-- the owner sells, a product may not be sold as labour, and a clashing receipt number gets a suffix (flagged too).
-- Only a malformed sale is refused; a sale that was really made is always kept.
create or replace function public.record_sale(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]',
  p_location public.location_code default 'STORE', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'record_sale');
  v_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now()); v_staff text; v_role text;
  r record; v_subtotal bigint := 0; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_settle record;
  v_prod public.products; v_lines jsonb := '[]'; v_price bigint; v_review text[] := '{}'; v_no text; v_short boolean;
begin
  if v_prev is not null then return v_prev; end if;
  v_role := app.require_role(array['owner','cashier','advisor']);
  if v_id is null then raise exception 'Sale has no id' using errcode = 'BK011'; end if;
  if exists (select 1 from public.sales where id = v_id) then
    return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true));
  end if;
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  for r in select value as l from jsonb_array_elements(coalesce(p_sale->'lines', '[]')) loop
    if coalesce((r.l->>'qty')::int, 0) <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
    v_price := coalesce((r.l->>'unitPrice')::bigint, 0);
    if v_price < 0 then raise exception 'The price cannot be negative' using errcode = 'BK002'; end if;
    if coalesce(r.l->>'kind', 'part') = 'labor' and nullif(r.l->>'productId', '') is not null then
      raise exception 'A product cannot be sold as labour' using errcode = 'BK006';
    end if;
    if nullif(r.l->>'productId', '') is not null then
      select * into v_prod from public.products where id = r.l->>'productId';
      if not found then raise exception 'Unknown product' using errcode = 'BK005'; end if;
      if v_role <> 'owner' and v_price <> v_prod.price then
        v_review := v_review || format('%s sold at %s, catalogue price %s used', v_prod.name, v_price, v_prod.price);
        v_price := v_prod.price;
      end if;
      if v_prod.is_serialized and btrim(coalesce(r.l->>'serial', '')) = '' then
        raise exception 'Enter the frame serial number for %', v_prod.name using errcode = 'BK006';
      end if;
      if v_prod.is_serialized then
        if (r.l->>'qty')::int <> 1 then raise exception '% is serialised: sell one at a time', v_prod.name using errcode = 'BK006'; end if;
        if (select count(*) from jsonb_array_elements(p_sale->'lines') x where lower(btrim(coalesce(x->>'serial', ''))) = lower(btrim(r.l->>'serial'))) > 1 then
          raise exception 'Serial number % is on this sale twice', btrim(r.l->>'serial') using errcode = 'BK006';
        end if;
        if exists (select 1 from public.sale_items si join public.sales sa on sa.id = si.sale_id
                   where not sa.voided and sa.id <> v_id and lower(btrim(si.serial)) = lower(btrim(r.l->>'serial'))) then
          v_review := v_review || format('serial %s was already sold on another receipt', btrim(r.l->>'serial'));
        end if;
      end if;
      if v_prod.is_bundle and exists (select 1 from app.expand_bundle(v_prod.id, 1) e join public.products pp on pp.id = e.product_id where pp.is_serialized) then
        raise exception '% contains a serialised item, so it cannot be sold as a bundle', v_prod.name using errcode = 'BK006';
      end if;
    end if;
    v_subtotal := v_subtotal + (r.l->>'qty')::int * v_price;
    v_lines := v_lines || jsonb_build_array(r.l || jsonb_build_object('unitPrice', v_price));
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'Sale has no lines' using errcode = 'BK006'; end if;
  if v_discount < 0 then raise exception 'The discount cannot be negative' using errcode = 'BK002'; end if;
  v_discount := least(v_discount, v_subtotal);
  v_total := greatest(0, v_subtotal - v_discount);
  if exists (select 1 from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) q where (q->>'amount')::bigint < 0) then
    raise exception 'A payment cannot be negative' using errcode = 'BK002';
  end if;
  select * into v_settle from app.settle(v_total, p_sale->'payments');
  if not v_settle.ok then v_review := v_review || 'payments do not match the total'::text; end if;
  v_no := app.free_no('sales', 'receipt_no', p_sale->>'receiptNo', v_id);
  if v_no is distinct from p_sale->>'receiptNo' then v_review := v_review || format('receipt number %s was taken, saved as %s', p_sale->>'receiptNo', v_no); end if;

  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at)
    values (v_id, v_no, v_subtotal, v_discount, v_total, coalesce(v_settle.change, 0), null, nullif(p_sale->>'customerId', ''),
      v_staff, nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at));
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind, unit_cost)
    select v_id, ord::int, nullif(l->>'productId', ''), coalesce(l->>'name', ''), (l->>'qty')::int, (l->>'unitPrice')::bigint,
      btrim(coalesce(l->>'serial', '')), coalesce(l->>'kind', 'part')::public.line_kind,
      case when nullif(l->>'productId', '') is not null then (select coalesce(sum(e.qty * pr.cost), 0) from app.expand_bundle(l->>'productId', 1) e join public.products pr on pr.id = e.product_id) end
    from jsonb_array_elements(v_lines) with ordinality as t(l, ord);
  insert into public.payments (sale_id, line_no, method, amount, ref, is_deposit)
    select v_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', ''), false
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in
    select e.product_id, sum(e.qty)::int as qty,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = e.product_id limit 1) as mv_id
    from (select value as l from jsonb_array_elements(v_lines)) s
      cross join lateral app.expand_bundle(s.l->>'productId', (s.l->>'qty')::int) e
    where coalesce(s.l->>'kind', 'part') = 'part' and nullif(s.l->>'productId', '') is not null group by e.product_id order by e.product_id
  loop
    v_short := app.take_stock(coalesce(r.mv_id, gen_random_uuid()::text), r.product_id, p_location, r.qty, 'sale', v_id, v_staff, '', v_at, false);
    if v_short then v_review := v_review || format('stock of %s went below zero', (select name from public.products where id = r.product_id)); end if;
  end loop;

  if cardinality(v_review) > 0 then
    update public.sales set review_stock = true, review_note = array_to_string(v_review, '; ') where id = v_id;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'receiptNo', v_no, 'total', v_total,
    'change', coalesce(v_settle.change, 0), 'review', cardinality(v_review) > 0));
end $$;

-- Bill a repair job. v4: never refused for stock, job state or payment mismatch: the bill is kept and flagged for review.
create or replace function public.complete_repair_billing(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'complete_repair_billing'); v_sale_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now());
  w public.work_orders; r record; v_subtotal bigint; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_due bigint;
  v_pay jsonb := coalesce(p_sale->'payments', '[]'); v_staff text; v_settle record; v_labor jsonb;
  v_dep_first boolean := false; v_excess bigint := 0; v_review text[] := '{}'; v_no text; v_take boolean := true; v_reserved boolean; v_short boolean;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','cashier','advisor']);
  if v_sale_id is null then raise exception 'Sale has no id' using errcode = 'BK011'; end if;
  if exists (select 1 from public.sales where id = v_sale_id) then
    return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_sale_id, 'duplicate', true));
  end if;
  select * into w from public.work_orders where id = p_sale->>'workOrderId' for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  if w.status = 'completed' then
    v_review := v_review || 'this job was already billed on another receipt'::text; v_take := false;
  elsif w.status = 'cancelled' then
    v_review := v_review || 'this job was cancelled in the cloud'::text;
  elsif w.status <> 'ready' then
    v_review := v_review || format('the job was %s, not ready, in the cloud', w.status);
  end if;
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  select coalesce(sum(qty * unit_price), 0) into v_subtotal from public.work_order_items where work_order_id = w.id;
  if v_discount < 0 then raise exception 'The discount cannot be negative' using errcode = 'BK002'; end if;
  v_discount := least(v_discount, v_subtotal);
  v_total := greatest(0, v_subtotal - v_discount);
  v_due := greatest(0, v_total - w.deposit);
  v_dep_first := coalesce((v_pay->0->>'isDeposit')::boolean, false) or v_pay->0->>'ref' = 'Deposit';
  if v_dep_first then
    if coalesce((v_pay->0->>'amount')::bigint, 0) <> w.deposit then v_review := v_review || 'the deposit on the device differs from the cash book'::text; end if;
    v_pay := v_pay - 0;
  end if;
  if exists (select 1 from jsonb_array_elements(v_pay) q where (q->>'amount')::bigint < 0) then raise exception 'A payment cannot be negative' using errcode = 'BK002'; end if;
  v_excess := greatest(0, w.deposit - v_total);
  select * into v_settle from app.settle(v_due, v_pay);
  if not v_settle.ok or (v_excess > 0 and exists (select 1 from jsonb_array_elements(v_pay) q where (q->>'amount')::bigint > 0)) then
    v_review := v_review || 'payments do not match the bill'::text;
  end if;

  v_labor := app.labor_split(w.id, v_discount);
  v_no := app.free_no('sales', 'receipt_no', p_sale->>'receiptNo', v_sale_id);
  if v_no is distinct from p_sale->>'receiptNo' then v_review := v_review || format('receipt number %s was taken, saved as %s', p_sale->>'receiptNo', v_no); end if;
  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at, labor)
    values (v_sale_id, v_no, v_subtotal, v_discount, v_total, coalesce(v_settle.change, 0) + v_excess, w.id, w.customer_id, v_staff,
      nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at), v_labor);
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind, unit_cost)
    select v_sale_id, line_no, case when kind = 'part' then ref_id end, name, qty, unit_price, '', kind,
      case when kind = 'part' then (select coalesce(sum(e.qty * pr.cost), 0) from app.expand_bundle(ref_id, 1) e join public.products pr on pr.id = e.product_id) end
    from public.work_order_items where work_order_id = w.id;
  insert into public.payments (sale_id, line_no, method, amount, ref, is_deposit)
    select v_sale_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', ''), (ord = 1 and v_dep_first)
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  if v_take then
    for r in select i.ref_id, i.qty, i.short,
        (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = i.ref_id and (m->>'qty')::int = i.qty limit 1) as mv_id
      from public.work_order_items i where i.work_order_id = w.id and i.kind = 'part' order by i.ref_id, i.line_no
    loop
      v_reserved := not r.short and w.status <> 'cancelled';
      v_short := app.take_stock(case when exists (select 1 from public.stock_movements where id = r.mv_id) then gen_random_uuid()::text else coalesce(r.mv_id, gen_random_uuid()::text) end,
        r.ref_id, 'STORE', r.qty, 'repair', v_sale_id, v_staff, w.job_no, v_at, v_reserved);
      if v_short then v_review := v_review || format('stock of %s went below zero', (select name from public.products where id = r.ref_id)); end if;
    end loop;
  end if;
  update public.work_orders set status = 'completed', timer_since = null where id = w.id;
  if cardinality(v_review) > 0 then
    update public.sales set review_stock = true, review_note = array_to_string(v_review, '; ') where id = v_sale_id;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_sale_id, 'receiptNo', v_no, 'total', v_total,
    'change', coalesce(v_settle.change, 0) + v_excess, 'labor', v_labor, 'review', cardinality(v_review) > 0));
end $$;

-- Shifts: a cashier opens and closes only their own shift; the owner may close anyone's.
create or replace function public.open_shift(p_idem uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'open_shift'); v_role text;
begin
  if v_prev is not null then return v_prev; end if;
  v_role := app.require_role(array['owner','cashier']);
  if v_role <> 'owner' and (p_row->>'staffId') is distinct from app.my_staff_id() then
    raise exception 'You can only open your own shift' using errcode = 'BK006';
  end if;
  insert into public.shifts (id, staff_id, opened_at, closed_at, opening_cash, counted_cash)
    values (p_row->>'id', p_row->>'staffId', coalesce((p_row->>'openedAt')::timestamptz, now()), null, coalesce((p_row->>'openingCash')::bigint, 0), null)
    on conflict (id) do nothing;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

create or replace function public.close_shift(p_idem uuid, p_id text, p_counted bigint, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'close_shift'); v_role text; s public.shifts;
begin
  if v_prev is not null then return v_prev; end if;
  v_role := app.require_role(array['owner','cashier']);
  select * into s from public.shifts where id = p_id for update;
  if not found then raise exception 'Shift not found' using errcode = 'BK005'; end if;
  if v_role <> 'owner' and s.staff_id is distinct from app.my_staff_id() then
    raise exception 'You can only close your own shift' using errcode = 'BK006';
  end if;
  if p_counted is null or p_counted < 0 then raise exception 'Counted cash cannot be below zero' using errcode = 'BK002'; end if;
  update public.shifts set closed_at = coalesce(p_client_at, now()), counted_cash = p_counted where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- Receive a delivery. v4: never more than was ordered.
create or replace function public.receive_po(p_idem uuid, p_po_id text, p_movements jsonb, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'receive_po'); v_at timestamptz := coalesce(p_client_at, now()); v_po public.purchase_orders;
  m record; v_line public.purchase_order_items; v_done boolean; v_on_time numeric; v_total numeric;
  v_value bigint; v_billed bigint; v_left int;
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner','warehouse']);
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'PO not found' using errcode = 'BK005'; end if;
  if v_po.status in ('cancelled') then raise exception 'This PO was cancelled' using errcode = 'BK004'; end if;
  for m in select value as j from jsonb_array_elements(p_movements) order by value->>'productId' loop
    if exists (select 1 from public.stock_movements where id = m.j->>'id') then continue; end if;   -- already received
    select coalesce(sum(qty - received_qty), 0) into v_left from public.purchase_order_items where po_id = p_po_id and product_id = m.j->>'productId';
    if (m.j->>'qty')::int > v_left then
      raise exception 'Only % more of this item were ordered', greatest(v_left, 0) using errcode = 'BK006';
    end if;
    select * into v_line from public.purchase_order_items where po_id = p_po_id and product_id = m.j->>'productId' and received_qty < qty
      order by line_no limit 1 for update;
    if not found then raise exception 'Item not on this PO' using errcode = 'BK005'; end if;
    update public.purchase_order_items set received_qty = received_qty + (m.j->>'qty')::int where po_id = p_po_id and line_no = v_line.line_no;
    perform app.apply_move(coalesce(m.j->>'id', gen_random_uuid()::text), m.j->>'productId', null, 'WAREHOUSE', (m.j->>'qty')::int,
      'po_receive', p_po_id, coalesce(nullif(m.j->>'staffId', ''), app.my_staff_id()), coalesce(m.j->>'note', ''),
      coalesce((m.j->>'createdAt')::timestamptz, v_at));
    update public.products set cost = v_line.unit_cost where id = m.j->>'productId';
  end loop;
  select bool_and(received_qty >= qty) into v_done from public.purchase_order_items where po_id = p_po_id;
  update public.purchase_orders set status = case when coalesce(v_done, false) then 'received' else 'partial' end::public.po_status,
    received_date = case when coalesce(v_done, false) then v_at else received_date end where id = p_po_id;
  if v_po.terms <> 'cash_on_order' then
    select coalesce(sum(received_qty * unit_cost), 0) into v_value from public.purchase_order_items where po_id = p_po_id;
    select coalesce(sum(amount), 0) into v_billed from public.bills where po_id = p_po_id;
    if v_value > v_billed then
      insert into public.bills (id, supplier_id, po_id, amount, paid, due_date, status, notes, created_at)
        values (gen_random_uuid()::text, v_po.supplier_id, p_po_id, v_value - v_billed, 0,
          app.bill_due_date(v_po.terms, v_po.created_at, v_at), 'open', v_po.po_no, v_at);
    end if;
  end if;
  if coalesce(v_done, false) then
    select count(*) filter (where received_date::date <= expected_date::date), count(*) into v_on_time, v_total
      from public.purchase_orders where supplier_id = v_po.supplier_id and status = 'received' and expected_date is not null and received_date is not null;
    if v_total > 0 then update public.suppliers set reliability = round(v_on_time / v_total, 2) where id = v_po.supplier_id; end if;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'complete', coalesce(v_done, false)));
end $$;

-- Add a labour (service) line to an open job. Price, name and time come from the services list; adding the same service
-- again raises its quantity. The service's checklist items are added to the job once. Mechanics only on their own jobs.
create or replace function public.add_job_labor(p_idem uuid, p_id text, p_service_id text, p_qty int default 1) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'add_job_labor'); w public.work_orders; sv public.services; v_line int; v_known text[];
begin
  if v_prev is not null then return v_prev; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
  select * into w from public.work_orders where id = p_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  perform app.job_access(w.mechanic_id);
  if w.status in ('completed', 'cancelled') then raise exception 'Labour can only be added to open jobs' using errcode = 'BK004'; end if;
  select * into sv from public.services where id = p_service_id;
  if not found then raise exception 'Service not found' using errcode = 'BK005'; end if;
  update public.work_order_items set qty = qty + p_qty where work_order_id = p_id and kind = 'labor' and ref_id = p_service_id;
  if not found then
    select coalesce(max(line_no), 0) + 1 into v_line from public.work_order_items where work_order_id = p_id;
    insert into public.work_order_items (id, work_order_id, line_no, kind, ref_id, name, qty, unit_price, duration_mins, short)
      values (gen_random_uuid()::text, p_id, v_line, 'labor', sv.id, sv.name, p_qty, sv.labor_fee, sv.duration_mins, false);
  end if;
  select coalesce(array_agg(c->>'label'), '{}') into v_known from jsonb_array_elements(coalesce(w.checklist, '[]')) c;
  update public.work_orders set checklist = coalesce(checklist, '[]') || coalesce((
      select jsonb_agg(jsonb_build_object('label', x, 'done', false))
      from jsonb_array_elements_text(coalesce(sv.checklist, '[]')) x where not (x = any (v_known))), '[]'),
    updated_at = clock_timestamp()
  where id = p_id;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- ---------------------------------------------------------------- v4 privileges (must stay LAST: the v1 block re-grants on every run)
-- Staff: everyone signed in reads names, roles and colours; only the owner_staff_secrets() RPC returns PINs and login links.
revoke all on public.staff from anon, authenticated;
grant select (id, name, role, skills, daily_capacity_mins, color, active, labor_share_pct, updated_at) on public.staff to authenticated;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.my_role(), app.my_staff_id() to authenticated;

notify pgrst, 'reload schema';

-- =====================================================================================================================
-- v5: voids, refunds and the Needs review list. Safe to run any number of times, on a new database and on one that
-- already has v1 to v4. Only adds columns, a table, a check value and functions; nothing existing is dropped.
--   * void_sale: a same-day mistake. Every item goes back to where it left, the money taken goes back out of each account
--     it came into (cash book rows, ref_type 'void'), a repair job goes back to Ready (its parts held again) or is cancelled.
--     The owner may void any sale. A cashier only a sale of the shift that is open (or of that Manila day, for a sale with no
--     shift), and only with the owner's PIN typed on the device.
--   * refund_sale: after the fact, part or all. A refund document (RF-...), goods back to the Store when asked, money out
--     (ref_type 'refund'), serial numbers free for resale, and refunded labour cuts the mechanic's share with a negative
--     adjustment kept on the refund (the billing snapshot on the sale is never edited). Owner only.
--   * refund_deposit: the whole deposit of a cancelled job that was never billed. Owner only.
--   * mark_sale_reviewed: the owner looked at a sale flagged for review.
-- Amounts are worked out here with the same formulas as the app (src/domain/refunds.ts, src/domain/cashflow.ts), and the
-- rows are written with the ids the app sent, so a pull brings back the app's own rows, never copies.
-- New error codes: BK012 owner PIN missing or not right, BK030 a cashier may only void a sale of the open shift.
-- An app newer than this cloud gets "function not found" for these four and holds the change until this is run (sync.ts).
-- =====================================================================================================================

-- ---------------------------------------------------------------- v5 columns and table
alter table public.sales add column if not exists voided_at timestamptz;
alter table public.sales add column if not exists voided_by text;
alter table public.sales add column if not exists void_reason text not null default '';
alter table public.sales add column if not exists reviewed_at timestamptz;
alter table public.sales add column if not exists reviewed_by text;
alter table public.sale_items add column if not exists refunded_qty int not null default 0;
do $$ begin
  alter table public.sale_items add constraint sale_items_refunded_qty_check check (refunded_qty between 0 and qty);
exception when duplicate_object then null; end $$;

alter table public.cash_entries drop constraint if exists cash_entries_ref_type_check;
alter table public.cash_entries add constraint cash_entries_ref_type_check
  check (ref_type in ('bill','expense','payout','deposit','transfer','manual','void','refund'));

create table if not exists public.refunds (
  id text primary key,
  refund_no text not null,
  sale_id text not null references public.sales (id),
  receipt_no text not null default '',
  lines jsonb not null default '[]',          -- [{lineIndex, productId, name, qty, unitPrice, kind, serial, unitCost}]
  amount bigint not null default 0 check (amount >= 0),
  account_id text not null default 'cash' check (account_id in ('cash','gcash','maya','bank')),
  reason text not null default '',
  restock boolean not null default true,
  labor jsonb,                                -- negative adjustment {mechanicId, pct, net, mechanic, shop}, null without labour
  customer_id text,
  staff_id text,
  shift_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists refunds_refund_no_key on public.refunds (refund_no);
create index if not exists refunds_sale_idx on public.refunds (sale_id);
create index if not exists refunds_created_idx on public.refunds (created_at);
drop trigger if exists touch on public.refunds;
create trigger touch before insert or update on public.refunds for each row execute function app.touch();
alter table public.refunds enable row level security;
call app.pol('refunds', 'owner_all', 'all', array['owner']);
call app.pol('refunds', 'refunds_front_read', 'select', array['cashier','advisor']);

-- ---------------------------------------------------------------- v5 helpers
-- The deposit a job still holds. Once a bill stands, a deposit OUT is change handed back on that bill and the bill used the
-- whole deposit; with no standing bill (never billed, or the bill was voided) every deposit OUT is money already given back.
create or replace function app.sync_deposit(p_wo text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.work_orders w set deposit = greatest(0, x.held)
  from (select coalesce(sum(c.amount) filter (where c.direction = 'in'), 0)
          - case when exists (select 1 from public.sales s where s.work_order_id = p_wo and not s.voided) then 0
                 else coalesce(sum(c.amount) filter (where c.direction = 'out'), 0) end as held
        from public.cash_entries c where c.ref_type = 'deposit' and c.ref_id = p_wo) x
  where w.id = p_wo and w.deposit is distinct from greatest(0, x.held) $$;

-- The owner's PIN typed on a cashier's device. An empty or short PIN never matches (staff rows without a PIN have '').
create or replace function app.require_approval(p_role text, p_pin text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_role = 'owner' then return; end if;
  if coalesce(btrim(p_pin), '') !~ '^[0-9]{4,6}$'
     or not exists (select 1 from public.staff where role = 'owner' and active and pin <> '' and pin = btrim(p_pin)) then
    raise exception 'The owner PIN is missing or not right' using errcode = 'BK012';
  end if;
end $$;

-- Money one sale brought in, by account: the payments less the change, leaving out the job deposit (it was counted when
-- it was taken). Same as saleInflowsOf() in src/domain/cashflow.ts; a void pays exactly this back out.
create or replace function app.sale_inflows(p_sale text) returns table (account_id text, amount bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.sales; p record; v_dep bigint; v_left bigint; v_amt bigint; v_acc text;
  v_sum jsonb := '{}'; v_order text[] := '{}';
begin
  select * into s from public.sales where id = p_sale;
  if not found then return; end if;
  select coalesce(sum(q.amount), 0) into v_dep from public.payments q
    where q.sale_id = s.id and coalesce(q.is_deposit, s.work_order_id is not null and q.line_no = 1 and q.method = 'cash' and q.ref = 'Deposit');
  v_left := s.change - least(s.change, greatest(0, v_dep - s.total));
  for p in select q.* from public.payments q where q.sale_id = s.id
             and not coalesce(q.is_deposit, s.work_order_id is not null and q.line_no = 1 and q.method = 'cash' and q.ref = 'Deposit')
           order by q.line_no loop
    v_amt := p.amount;
    if p.method = 'cash' and v_left > 0 then
      v_amt := v_amt - least(v_left, v_amt);
      v_left := v_left - least(v_left, p.amount);
    end if;
    if v_amt > 0 then
      v_acc := case p.method when 'cash' then 'cash' when 'gcash' then 'gcash' when 'maya' then 'maya' else 'bank' end;
      if not (v_acc = any (v_order)) then v_order := v_order || v_acc; end if;
      v_sum := v_sum || jsonb_build_object(v_acc, coalesce((v_sum->>v_acc)::bigint, 0) + v_amt);
    end if;
  end loop;
  return query select a, (v_sum->>a)::bigint from unnest(v_order) a;
end $$;

-- ---------------------------------------------------------------- v5 RPCs
create or replace function public.void_sale(p_idem uuid, p_sale_id text, p_reason text, p_job_status text default null,
  p_movements jsonb default '[]', p_entries jsonb default '[]', p_owner_pin text default null, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'void_sale'); v_role text; s public.sales; w public.work_orders; m record; r record;
  v_at timestamptz := least(coalesce(p_client_at, now()), now()); v_staff text := app.my_staff_id(); v_reason text := btrim(coalesce(p_reason, ''));
  v_note text; v_id text; v_used text[] := '{}'; v_short boolean; v_status public.job_status;
begin
  if v_prev is not null then return v_prev; end if;
  v_role := app.require_role(array['owner','cashier']);
  if v_reason = '' then raise exception 'Type the reason for the void' using errcode = 'BK006'; end if;
  select * into s from public.sales where id = p_sale_id for update;
  if not found then raise exception 'Sale not found' using errcode = 'BK005'; end if;
  if s.voided then return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', s.id, 'duplicate', true)); end if;
  if v_role <> 'owner' then
    -- Checked at the moment of the void on the device, so a void made just before the shift closed still counts.
    if not (case when s.shift_id is not null
                 then exists (select 1 from public.shifts sh where sh.id = s.shift_id and sh.opened_at <= v_at and (sh.closed_at is null or sh.closed_at >= v_at))
                 else (s.created_at at time zone 'Asia/Manila')::date = (v_at at time zone 'Asia/Manila')::date end) then
      raise exception 'A cashier can only void a sale from the shift that is open. Ask the owner.' using errcode = 'BK030';
    end if;
    perform app.require_approval(v_role, p_owner_pin);
  end if;
  if exists (select 1 from public.refunds where sale_id = s.id) then
    raise exception '% has a refund, so it cannot be voided. Refund the rest instead.', s.receipt_no using errcode = 'BK004';
  end if;
  v_note := 'Void ' || s.receipt_no;

  -- Stock goes back exactly as it left (the sale's own movements: right place, bundles already opened up).
  for m in select * from public.stock_movements where ref_id = s.id and reason in ('sale', 'repair') and from_location is not null order by product_id, id loop
    v_id := (select x->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) x
             where x->>'productId' = m.product_id and (x->>'qty')::int = m.qty and not (coalesce(x->>'id', '') = any (v_used)) limit 1);
    if v_id is null or exists (select 1 from public.stock_movements where id = v_id) then v_id := gen_random_uuid()::text; end if;
    v_used := v_used || v_id;
    perform app.apply_move(v_id, m.product_id, null, m.from_location, m.qty, 'return', s.id, v_staff, v_note, v_at);
  end loop;

  update public.sales set voided = true, voided_at = v_at, voided_by = v_staff, void_reason = v_reason where id = s.id;

  -- A repair job goes back to Ready with its parts held again (a part someone took meanwhile is flagged short), or is cancelled.
  if s.work_order_id is not null then
    select * into w from public.work_orders where id = s.work_order_id for update;
    if found then
      v_status := case when p_job_status = 'cancelled' then 'cancelled' else 'ready' end;
      if v_status = 'ready' then
        for r in select i.id, i.ref_id, i.qty from public.work_order_items i where i.work_order_id = w.id and i.kind = 'part' order by i.line_no loop
          v_short := false;
          begin
            perform app.reserve(r.ref_id, 'STORE', r.qty);
          exception when sqlstate 'BK001' then v_short := true;
          end;
          update public.work_order_items set short = v_short where id = r.id;
        end loop;
      end if;
      update public.work_orders set status = v_status, timer_since = null where id = w.id;
      perform app.sync_deposit(w.id);
    end if;
  end if;

  -- The money taken goes back out of each account it came into.
  for r in select * from app.sale_inflows(s.id) loop
    v_id := (select x->>'id' from jsonb_array_elements(coalesce(p_entries, '[]')) x where x->>'accountId' = r.account_id limit 1);
    insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
      values (coalesce(v_id, gen_random_uuid()::text), v_at, 'out', r.account_id, r.amount, 'adjustment', 'void', s.id, v_note || ': ' || v_reason, v_staff)
      on conflict (id) do nothing;
  end loop;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', s.id));
end $$;

create or replace function public.refund_sale(p_idem uuid, p_refund jsonb, p_movements jsonb default '[]', p_entry_id text default null,
  p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'refund_sale'); v_id text := p_refund->>'id'; s public.sales; si public.sale_items;
  v_at timestamptz := least(coalesce(p_client_at, now()), now()); v_staff text; r record; e record; v_lines jsonb := '[]';
  v_before bigint; v_after bigint; v_lab_total bigint; v_lab_before bigint; v_lab_after bigint; v_amount bigint; v_labor jsonb;
  v_net bigint; v_mech bigint; v_no text; v_qty int; v_mid text; v_used text[] := '{}'; v_note text;
  v_restock boolean := coalesce((p_refund->>'restock')::boolean, true); v_account text := coalesce(nullif(p_refund->>'accountId', ''), 'cash');
  v_reason text := btrim(coalesce(p_refund->>'reason', ''));
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  if v_id is null then raise exception 'Refund has no id' using errcode = 'BK011'; end if;
  if exists (select 1 from public.refunds where id = v_id) then
    return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true));
  end if;
  if v_reason = '' then raise exception 'Type the reason for the refund' using errcode = 'BK006'; end if;
  if v_account not in ('cash','gcash','maya','bank') then raise exception 'Pick where the money comes from' using errcode = 'BK006'; end if;
  if jsonb_array_length(coalesce(p_refund->'lines', '[]')) = 0 then raise exception 'Pick at least one item to refund' using errcode = 'BK006'; end if;
  select * into s from public.sales where id = p_refund->>'saleId' for update;
  if not found then raise exception 'Sale not found' using errcode = 'BK005'; end if;
  if s.voided then raise exception '% is voided, so there is nothing to refund', s.receipt_no using errcode = 'BK004'; end if;
  v_staff := coalesce(nullif(p_refund->>'staffId', ''), app.my_staff_id());

  -- Everything refunded so far on this sale, as gross (before discount) value, all lines and labour only.
  select coalesce(sum(refunded_qty * unit_price), 0), coalesce(sum(refunded_qty * unit_price) filter (where kind = 'labor'), 0),
         coalesce(sum(qty * unit_price) filter (where kind = 'labor'), 0)
    into v_before, v_lab_before, v_lab_total from public.sale_items where sale_id = s.id;
  v_after := v_before; v_lab_after := v_lab_before;
  for r in select value as l from jsonb_array_elements(p_refund->'lines') loop
    v_qty := coalesce((r.l->>'qty')::int, 0);
    if v_qty <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
    -- lineIndex is the line's place on the sale (line_no order), checked against the product and kind the app saw.
    select * into si from public.sale_items where sale_id = s.id order by line_no offset greatest(coalesce((r.l->>'lineIndex')::int, -1), 0) limit 1 for update;
    if not found or coalesce((r.l->>'lineIndex')::int, -1) < 0 or si.product_id is distinct from nullif(r.l->>'productId', '')
       or si.kind::text is distinct from coalesce(r.l->>'kind', si.kind::text) then
      raise exception 'That item is not on this sale' using errcode = 'BK005';
    end if;
    if v_qty > si.qty - si.refunded_qty then
      raise exception 'Only % of % can still be refunded', si.qty - si.refunded_qty, si.name using errcode = 'BK006';
    end if;
    update public.sale_items set refunded_qty = refunded_qty + v_qty where sale_id = s.id and line_no = si.line_no;
    v_after := v_after + v_qty * si.unit_price;
    if si.kind = 'labor' then v_lab_after := v_lab_after + v_qty * si.unit_price; end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('lineIndex', (r.l->>'lineIndex')::int, 'productId', si.product_id, 'name', si.name,
      'qty', v_qty, 'unitPrice', si.unit_price, 'kind', si.kind, 'serial', si.serial)
      || case when si.unit_cost is not null then jsonb_build_object('unitCost', si.unit_cost) else '{}'::jsonb end);
  end loop;

  -- Worked out on everything refunded so far, so partial refunds add up to exactly the sale total.
  v_amount := case when s.subtotal > 0 then round(v_after::numeric * s.total / s.subtotal)::bigint - round(v_before::numeric * s.total / s.subtotal)::bigint else 0 end;
  if s.labor is not null and v_lab_total > 0 and v_lab_after <> v_lab_before then
    v_net := round((s.labor->>'net')::numeric * v_lab_after / v_lab_total)::bigint - round((s.labor->>'net')::numeric * v_lab_before / v_lab_total)::bigint;
    v_mech := round((s.labor->>'mechanic')::numeric * v_lab_after / v_lab_total)::bigint - round((s.labor->>'mechanic')::numeric * v_lab_before / v_lab_total)::bigint;
    v_labor := jsonb_build_object('mechanicId', s.labor->>'mechanicId', 'pct', (s.labor->>'pct')::int, 'net', -v_net, 'mechanic', -v_mech, 'shop', -(v_net - v_mech));
  end if;

  v_no := app.free_no('refunds', 'refund_no', p_refund->>'refundNo', v_id);
  v_note := 'Refund ' || v_no || ' of ' || s.receipt_no;
  insert into public.refunds (id, refund_no, sale_id, receipt_no, lines, amount, account_id, reason, restock, labor, customer_id, staff_id, shift_id, created_at)
    values (v_id, v_no, s.id, s.receipt_no, v_lines, v_amount, v_account, v_reason, v_restock, v_labor, s.customer_id, v_staff,
      nullif(p_refund->>'shiftId', ''), coalesce((p_refund->>'createdAt')::timestamptz, v_at));
  if v_restock then
    for e in select x.product_id, sum(x.qty)::int as qty
             from jsonb_array_elements(v_lines) l cross join lateral app.expand_bundle(l->>'productId', (l->>'qty')::int) x
             where l->>'kind' = 'part' and nullif(l->>'productId', '') is not null group by x.product_id order by x.product_id loop
      v_mid := (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m
                where m->>'productId' = e.product_id and not (coalesce(m->>'id', '') = any (v_used)) limit 1);
      if v_mid is null or exists (select 1 from public.stock_movements where id = v_mid) then v_mid := gen_random_uuid()::text; end if;
      v_used := v_used || v_mid;
      perform app.apply_move(v_mid, e.product_id, null, 'STORE', e.qty, 'return', v_id, v_staff, v_note, v_at);
    end loop;
  end if;
  if v_amount > 0 then
    insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
      values (coalesce(nullif(p_entry_id, ''), gen_random_uuid()::text), v_at, 'out', v_account, v_amount, 'adjustment', 'refund', v_id,
        v_note || ': ' || v_reason, v_staff)
      on conflict (id) do nothing;
  end if;
  update public.sales set updated_at = clock_timestamp() where id = s.id;   -- devices pull the sale again (refunded lines changed)
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'refundNo', v_no, 'amount', v_amount, 'labor', v_labor));
end $$;

create or replace function public.refund_deposit(p_idem uuid, p_job_id text, p_entry jsonb default '{}', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'refund_deposit'); w public.work_orders; v_held bigint; v_acc text; v_id text := nullif(p_entry->>'id', '');
  v_at timestamptz := least(coalesce(p_client_at, now()), now());
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  select * into w from public.work_orders where id = p_job_id for update;
  if not found then raise exception 'Job not found' using errcode = 'BK005'; end if;
  if v_id is not null and exists (select 1 from public.cash_entries where id = v_id) then
    return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true));
  end if;
  if w.status <> 'cancelled' then raise exception 'Cancel the job first, then hand the deposit back' using errcode = 'BK004'; end if;
  if exists (select 1 from public.sales where work_order_id = w.id and not voided) then
    raise exception '% was billed. Refund the bill instead.', w.job_no using errcode = 'BK004';
  end if;
  select coalesce(sum(amount) filter (where direction = 'in'), 0) - coalesce(sum(amount) filter (where direction = 'out'), 0)
    into v_held from public.cash_entries where ref_type = 'deposit' and ref_id = w.id;
  if v_held <= 0 then raise exception 'There is no deposit left to hand back' using errcode = 'BK004'; end if;
  v_acc := coalesce(nullif(p_entry->>'accountId', ''),
    (select account_id from public.cash_entries where ref_type = 'deposit' and ref_id = w.id and direction = 'in' limit 1), 'cash');
  insert into public.cash_entries (id, date, direction, account_id, amount, category, ref_type, ref_id, note, staff_id)
    values (coalesce(v_id, gen_random_uuid()::text), v_at, 'out', v_acc, v_held, 'deposit', 'deposit', w.id, 'Deposit returned ' || w.job_no,
      coalesce(nullif(p_entry->>'staffId', ''), app.my_staff_id()));
  perform app.sync_deposit(w.id);
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'amount', v_held));
end $$;

create or replace function public.mark_sale_reviewed(p_idem uuid, p_sale_id text, p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb := app.idem_begin(p_idem, 'mark_sale_reviewed');
begin
  if v_prev is not null then return v_prev; end if;
  perform app.require_role(array['owner']);
  update public.sales set reviewed_at = coalesce(reviewed_at, least(coalesce(p_client_at, now()), now())), reviewed_by = coalesce(reviewed_by, app.my_staff_id())
    where id = p_sale_id;
  if not found then raise exception 'Sale not found' using errcode = 'BK005'; end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true));
end $$;

-- A refunded frame is back in the shop: selling its serial number again is not flagged. Otherwise the same as v4.
create or replace function public.record_sale(p_idem uuid, p_sale jsonb, p_movements jsonb default '[]',
  p_location public.location_code default 'STORE', p_client_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb := app.idem_begin(p_idem, 'record_sale');
  v_id text := p_sale->>'id'; v_at timestamptz := coalesce(p_client_at, now()); v_staff text; v_role text;
  r record; v_subtotal bigint := 0; v_discount bigint := coalesce((p_sale->>'discount')::bigint, 0); v_total bigint; v_settle record;
  v_prod public.products; v_lines jsonb := '[]'; v_price bigint; v_review text[] := '{}'; v_no text; v_short boolean;
begin
  if v_prev is not null then return v_prev; end if;
  v_role := app.require_role(array['owner','cashier','advisor']);
  if v_id is null then raise exception 'Sale has no id' using errcode = 'BK011'; end if;
  if exists (select 1 from public.sales where id = v_id) then
    return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true));
  end if;
  v_staff := coalesce(nullif(p_sale->>'staffId', ''), app.my_staff_id());

  for r in select value as l from jsonb_array_elements(coalesce(p_sale->'lines', '[]')) loop
    if coalesce((r.l->>'qty')::int, 0) <= 0 then raise exception 'Quantity must be a whole number above 0' using errcode = 'BK002'; end if;
    v_price := coalesce((r.l->>'unitPrice')::bigint, 0);
    if v_price < 0 then raise exception 'The price cannot be negative' using errcode = 'BK002'; end if;
    if coalesce(r.l->>'kind', 'part') = 'labor' and nullif(r.l->>'productId', '') is not null then
      raise exception 'A product cannot be sold as labour' using errcode = 'BK006';
    end if;
    if nullif(r.l->>'productId', '') is not null then
      select * into v_prod from public.products where id = r.l->>'productId';
      if not found then raise exception 'Unknown product' using errcode = 'BK005'; end if;
      if v_role <> 'owner' and v_price <> v_prod.price then
        v_review := v_review || format('%s sold at %s, catalogue price %s used', v_prod.name, v_price, v_prod.price);
        v_price := v_prod.price;
      end if;
      if v_prod.is_serialized and btrim(coalesce(r.l->>'serial', '')) = '' then
        raise exception 'Enter the frame serial number for %', v_prod.name using errcode = 'BK006';
      end if;
      if v_prod.is_serialized then
        if (r.l->>'qty')::int <> 1 then raise exception '% is serialised: sell one at a time', v_prod.name using errcode = 'BK006'; end if;
        if (select count(*) from jsonb_array_elements(p_sale->'lines') x where lower(btrim(coalesce(x->>'serial', ''))) = lower(btrim(r.l->>'serial'))) > 1 then
          raise exception 'Serial number % is on this sale twice', btrim(r.l->>'serial') using errcode = 'BK006';
        end if;
        if exists (select 1 from public.sale_items si join public.sales sa on sa.id = si.sale_id
                   where not sa.voided and sa.id <> v_id and si.refunded_qty < si.qty and lower(btrim(si.serial)) = lower(btrim(r.l->>'serial'))) then
          v_review := v_review || format('serial %s was already sold on another receipt', btrim(r.l->>'serial'));
        end if;
      end if;
      if v_prod.is_bundle and exists (select 1 from app.expand_bundle(v_prod.id, 1) e join public.products pp on pp.id = e.product_id where pp.is_serialized) then
        raise exception '% contains a serialised item, so it cannot be sold as a bundle', v_prod.name using errcode = 'BK006';
      end if;
    end if;
    v_subtotal := v_subtotal + (r.l->>'qty')::int * v_price;
    v_lines := v_lines || jsonb_build_array(r.l || jsonb_build_object('unitPrice', v_price));
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'Sale has no lines' using errcode = 'BK006'; end if;
  if v_discount < 0 then raise exception 'The discount cannot be negative' using errcode = 'BK002'; end if;
  v_discount := least(v_discount, v_subtotal);
  v_total := greatest(0, v_subtotal - v_discount);
  if exists (select 1 from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) q where (q->>'amount')::bigint < 0) then
    raise exception 'A payment cannot be negative' using errcode = 'BK002';
  end if;
  select * into v_settle from app.settle(v_total, p_sale->'payments');
  if not v_settle.ok then v_review := v_review || 'payments do not match the total'::text; end if;
  v_no := app.free_no('sales', 'receipt_no', p_sale->>'receiptNo', v_id);
  if v_no is distinct from p_sale->>'receiptNo' then v_review := v_review || format('receipt number %s was taken, saved as %s', p_sale->>'receiptNo', v_no); end if;

  insert into public.sales (id, receipt_no, subtotal, discount, total, change, work_order_id, customer_id, staff_id, shift_id, voided, created_at)
    values (v_id, v_no, v_subtotal, v_discount, v_total, coalesce(v_settle.change, 0), null, nullif(p_sale->>'customerId', ''),
      v_staff, nullif(p_sale->>'shiftId', ''), false, coalesce((p_sale->>'createdAt')::timestamptz, v_at));
  insert into public.sale_items (sale_id, line_no, product_id, name, qty, unit_price, serial, kind, unit_cost)
    select v_id, ord::int, nullif(l->>'productId', ''), coalesce(l->>'name', ''), (l->>'qty')::int, (l->>'unitPrice')::bigint,
      btrim(coalesce(l->>'serial', '')), coalesce(l->>'kind', 'part')::public.line_kind,
      case when nullif(l->>'productId', '') is not null then (select coalesce(sum(e.qty * pr.cost), 0) from app.expand_bundle(l->>'productId', 1) e join public.products pr on pr.id = e.product_id) end
    from jsonb_array_elements(v_lines) with ordinality as t(l, ord);
  insert into public.payments (sale_id, line_no, method, amount, ref, is_deposit)
    select v_id, ord::int, (p->>'method')::public.pay_method, (p->>'amount')::bigint, coalesce(p->>'ref', ''), false
    from jsonb_array_elements(coalesce(p_sale->'payments', '[]')) with ordinality as t(p, ord);

  for r in
    select e.product_id, sum(e.qty)::int as qty,
      (select m->>'id' from jsonb_array_elements(coalesce(p_movements, '[]')) m where m->>'productId' = e.product_id limit 1) as mv_id
    from (select value as l from jsonb_array_elements(v_lines)) s
      cross join lateral app.expand_bundle(s.l->>'productId', (s.l->>'qty')::int) e
    where coalesce(s.l->>'kind', 'part') = 'part' and nullif(s.l->>'productId', '') is not null group by e.product_id order by e.product_id
  loop
    v_short := app.take_stock(coalesce(r.mv_id, gen_random_uuid()::text), r.product_id, p_location, r.qty, 'sale', v_id, v_staff, '', v_at, false);
    if v_short then v_review := v_review || format('stock of %s went below zero', (select name from public.products where id = r.product_id)); end if;
  end loop;

  if cardinality(v_review) > 0 then
    update public.sales set review_stock = true, review_note = array_to_string(v_review, '; ') where id = v_id;
  end if;
  return app.idem_end(p_idem, jsonb_build_object('ok', true, 'id', v_id, 'receiptNo', v_no, 'total', v_total,
    'change', coalesce(v_settle.change, 0), 'review', cardinality(v_review) > 0));
end $$;

-- ---------------------------------------------------------------- v5 privileges (LAST again: the v1 block re-grants on every run)
revoke all on public.refunds from anon;
revoke insert, update, delete, truncate on public.refunds from authenticated;
grant select on public.refunds to authenticated;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.my_role(), app.my_staff_id() to authenticated;

notify pgrst, 'reload schema';
