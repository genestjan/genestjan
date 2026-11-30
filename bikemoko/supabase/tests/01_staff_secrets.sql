-- C2: only the owner can read staff PINs and login links. The old PIN linking functions are gone.
\set ON_ERROR_STOP 1
begin; select _as('00000000-0000-0000-0000-00000000000d');   -- mechanic
select _expect('select pin from public.staff', '42501', 'mechanic cannot read staff.pin');
select _expect('select user_id from public.staff', '42501', 'mechanic cannot read staff.user_id');
select _expect('select * from public.staff', '42501', 'select * on staff is refused (pin is in it)');
select _check((select count(*) from (select id, name, role, color, active, labor_share_pct, updated_at from public.staff) s) = 8, 'mechanic reads the public staff columns');
select _expect('select * from public.owner_staff_secrets()', '42501', 'mechanic cannot call owner_staff_secrets');
rollback;

begin; select _as('00000000-0000-0000-0000-00000000000b');   -- cashier
select _expect('select pin from public.staff', '42501', 'cashier cannot read staff.pin');
select _expect($$select public.upsert_row(gen_random_uuid(), 'staff', '{"id":"s_cash","role":"owner"}')$$, '42501', 'cashier cannot promote herself');
select _expect($$update public.staff set role = 'owner' where id = 's_cash'$$, '42501', 'cashier cannot write staff directly');
rollback;

begin; select _as('00000000-0000-0000-0000-00000000000a');   -- owner
select _check((select pin from public.owner_staff_secrets() where id = 's_cash') = '5930', 'owner reads PINs through owner_staff_secrets');
select _check((select linked from public.owner_staff_secrets() where id = 's_cash2') = false, 'owner sees who has no login yet');
select public.upsert_row(gen_random_uuid(), 'staff', '{"id":"s_cash2","userId":"00000000-0000-0000-0000-00000000000f","name":"New hire"}');
rollback;
select _check((select user_id from public.staff where id = 's_cash2') is null, 'upsert_row never sets which login a staff member has');

select _check(to_regprocedure('public.link_my_login(text,text)') is null, 'link_my_login (PIN linking) is gone');
select _check(to_regprocedure('public.unlinked_staff()') is null, 'unlinked_staff (list of people to grab) is gone');

begin; select _as(null);   -- anon
select _expect('select id from public.staff', '42501', 'anon reads nothing');
select _expect($$select public.redeem_join_code('ABCDEF')$$, '42501', 'anon cannot call redeem_join_code');
rollback;

begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect('select * from app.join_codes', '42501', 'join codes table is private');
select _expect('select * from app.app_config', '42501', 'setup code table is private');
rollback;

begin; select _as('00000000-0000-0000-0000-00000000000d');
select _check((public.whoami()->>'role') = 'mechanic' and (public.whoami()->>'staffId') = 's_mech', 'whoami tells a device who its login is');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000f');
select _check((public.whoami()->>'staffId') is null, 'whoami: an unlinked login is nobody');
rollback;
