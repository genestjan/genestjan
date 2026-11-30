-- C1: one-time join codes. Each redeem attempt is its own top-level transaction, exactly like separate HTTP calls.
\set ON_ERROR_STOP 1
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.create_join_code('s_cash2')$$, '42501', 'a cashier cannot make join codes');
rollback;

begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect($$select public.create_join_code('s_owner2')$$, 'BK023', 'no join code for an owner row');
select _expect($$select public.create_join_code('s_cash')$$, 'BK023', 'no join code for someone already linked');
create temp table jc on commit drop as select public.create_join_code('s_cash2') as r;
select _check((select r->>'code' from jc) ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$', 'code is 6 letters and digits with no 0 O 1 I L');
select _check((select (r->>'expiresAt')::timestamptz from jc) between now() + interval '29 minutes' and now() + interval '31 minutes', 'code lasts 30 minutes');
select set_config('test.code', (select r->>'code' from jc), false);
reset role;
select _check((select count(*) from app.join_codes where staff_id = 's_cash2') = 1, 'only the hash is stored');
select _check(not exists (select 1 from app.join_codes where code_hash = current_setting('test.code')), 'the code itself is not stored');
commit;

-- Five wrong codes from the stranger, each its own transaction.
begin; select _as('00000000-0000-0000-0000-00000000000f'); select _check((public.redeem_join_code('AAAAAA')->>'ok')::boolean = false, 'wrong code 1 refused'); commit;
begin; select _as('00000000-0000-0000-0000-00000000000f'); select _check((public.redeem_join_code('AAAAAB')->>'ok')::boolean = false, 'wrong code 2 refused'); commit;
begin; select _as('00000000-0000-0000-0000-00000000000f'); select _check((public.redeem_join_code('AAAAAC')->>'ok')::boolean = false, 'wrong code 3 refused'); commit;
begin; select _as('00000000-0000-0000-0000-00000000000f'); select _check((public.redeem_join_code('AAAAAD')->>'ok')::boolean = false, 'wrong code 4 refused'); commit;
begin; select _as('00000000-0000-0000-0000-00000000000f'); select _check((public.redeem_join_code('AAAAAE')->>'locked')::boolean, 'wrong code 5 refused and locks this login'); commit;
begin; select _as('00000000-0000-0000-0000-00000000000f');
select _check((public.redeem_join_code(current_setting('test.code'))->>'locked')::boolean, 'after 5 wrong codes even the right code is refused for an hour');
commit;
select _check((select user_id from public.staff where id = 's_cash2') is null, 'the locked-out login was not linked');
select _check((select count(*) from app.join_failures where user_id = '00000000-0000-0000-0000-00000000000f') = 5, 'failures were counted (not rolled back)');

-- The real new hire types it (lower case, with a space): linked as cashier.
begin; select _as('00000000-0000-0000-0000-000000000011');
select _check((public.redeem_join_code(lower(substr(current_setting('test.code'), 1, 3) || ' ' || substr(current_setting('test.code'), 4)))->>'role') = 'cashier', 'right code links the login');
commit;
select _check((select user_id from public.staff where id = 's_cash2') = '00000000-0000-0000-0000-000000000011', 'staff row now has that login');
begin; select _as('00000000-0000-0000-0000-000000000012');
select _check((public.redeem_join_code(current_setting('test.code'))->>'ok')::boolean = false, 'a code works only once');
commit;
begin; select _as('00000000-0000-0000-0000-000000000011');
select _expect($$select public.redeem_join_code('ZZZZZZ')$$, 'BK023', 'a linked login cannot redeem again');
rollback;

-- Never for an owner row, even with a code made behind the RPC's back; expired and burned codes do not work.
insert into app.join_codes (code_hash, staff_id, expires_at) values (app.join_code_hash('OWNR22'), 's_owner2', now() + interval '10 minutes');
begin; select _as('00000000-0000-0000-0000-000000000012');
select _check((public.redeem_join_code('OWNR22')->>'ok')::boolean = false, 'a code can never link an owner row'); commit;
select _check((select user_id from public.staff where id = 's_owner2') is null, 'co-owner row still unlinked');
update public.staff set user_id = null where id = 's_cash2';
insert into app.join_codes (code_hash, staff_id, expires_at) values (app.join_code_hash('OLD222'), 's_cash2', now() - interval '1 minute');
begin; select _as('00000000-0000-0000-0000-000000000012');
select _check((public.redeem_join_code('OLD222')->>'ok')::boolean = false, 'an expired code is refused'); commit;
insert into app.join_codes (code_hash, staff_id, expires_at, attempts) values (app.join_code_hash('BRN222'), 's_cash2', now() + interval '10 minutes', 20);
begin; select _as('00000000-0000-0000-0000-000000000012');
select _check((public.redeem_join_code('BRN222')->>'ok')::boolean = false, 'a code that saw 20 wrong guesses is burned'); commit;
select _check((select count(*) from app.join_failures where user_id = '00000000-0000-0000-0000-000000000012') = 4, 'third login has 4 failures counted');

-- The audit's 10 000-PIN brute force, rerun against codes: 50 guesses, only 5 are even looked at.
do $$
declare i int;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', true);
  for i in 1..50 loop perform public.redeem_join_code(lpad(i::text, 6, 'A')); end loop;
  perform _check((select count(*) from app.join_failures where user_id = '00000000-0000-0000-0000-000000000013') = 5,
    'brute force: 50 guesses, only 5 were checked');
end $$;
