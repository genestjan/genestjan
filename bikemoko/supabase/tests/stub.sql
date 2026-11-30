-- Minimal stand-in for what Supabase provides before schema.sql runs: the API roles, auth.users, auth.uid(),
-- and the default grants Supabase gives the API roles on new objects in public. Test-only, never run on Supabase.
do $$ begin create role anon nologin noinherit; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin noinherit; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin noinherit bypassrls; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

insert into auth.users values
 ('00000000-0000-0000-0000-00000000000a','owner@x'),
 ('00000000-0000-0000-0000-00000000000b','cashier@x'),
 ('00000000-0000-0000-0000-00000000000c','advisor@x'),
 ('00000000-0000-0000-0000-00000000000d','mechanic@x'),
 ('00000000-0000-0000-0000-00000000000e','warehouse@x'),
 ('00000000-0000-0000-0000-00000000000f','stranger@x'),
 ('00000000-0000-0000-0000-000000000010','mechanic2@x'),
 ('00000000-0000-0000-0000-000000000011','second-login@x'),
 ('00000000-0000-0000-0000-000000000012','third-login@x'),
 ('00000000-0000-0000-0000-000000000013','fourth-login@x')
on conflict do nothing;

-- Act as a PostgREST request for the rest of this transaction: NULL = anon, otherwise that user's id.
create or replace function public._as(p_sub text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_sub, ''), true);
  if p_sub is null then execute 'set local role anon'; else execute 'set local role authenticated'; end if;
end $$;

-- Assertions. A failure raises, and the runner (ON_ERROR_STOP) stops with a non-zero exit.
create or replace function public._check(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok: %', p_what;
end $$;
-- Run p_sql and require that it fails with SQLSTATE p_code.
create or replace function public._expect(p_sql text, p_code text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate = p_code then raise notice 'ok: % (% %)', p_what, sqlstate, sqlerrm; return; end if;
    raise exception 'FAILED: % expected % but got %: %', p_what, p_code, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % expected error % but it succeeded', p_what, p_code;
end $$;
