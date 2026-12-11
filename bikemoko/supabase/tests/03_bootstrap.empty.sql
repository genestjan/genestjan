-- H1 + M7: the first upload needs the owner's setup code; one idempotency key per wizard run is safe to resend.
\set ON_ERROR_STOP 1
\set data '{"staff":[{"id":"o1","name":"Owner","role":"owner","pin":"4821"},{"id":"t1","name":"Cathy","role":"cashier","pin":"5930"}],"products":[{"id":"p1","sku":"A","name":"A"}],"stock":[{"productId":"p1","location":"STORE","quantity":3}]}'

begin; select _as('00000000-0000-0000-0000-00000000000f');
select _expect($$select public.bootstrap_import(gen_random_uuid(), '{"staff":[{"id":"evil","name":"Totally Rogel","role":"owner"}]}', 'ANYTHING')$$,
  'BK022', 'no setup code made yet: a stranger cannot become the owner');
rollback;
select _check(not exists (select 1 from public.staff), 'cloud still empty');

select app.new_setup_token() as tok \gset
select _check(:'tok' ~ '^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$', 'setup code looks like XXXX-XXXX-XXXX-XXXX');

begin; select _as('00000000-0000-0000-0000-00000000000f');
select _expect($$select public.bootstrap_import(gen_random_uuid(), '{"staff":[{"id":"evil","name":"Totally Rogel","role":"owner"}]}', 'AAAA-BBBB-CCCC-DDDD')$$,
  'BK022', 'wrong setup code is refused');
rollback;

-- A wrong code under the wizard's key leaves that key free for the real attempt.
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect($$select public.bootstrap_import('11111111-1111-1111-1111-111111111111', '{}', 'WRONG')$$, 'BK022', 'owner typo refused');
commit;
-- Atomicity: one bad stock row and nothing is left behind, and the code is not used up.
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect(format($$select public.bootstrap_import(gen_random_uuid(), '{"staff":[{"id":"o1","name":"Owner","role":"owner"}],"stock":[{"productId":"nope","location":"STORE","quantity":3}]}', %L)$$, :'tok'),
  '23503', 'bad payload fails as a whole');
commit;
select _check(not exists (select 1 from public.staff) and not exists (select 1 from public.sync_log), 'nothing left after a failed upload');

begin; select _as('00000000-0000-0000-0000-00000000000a');
select _check((public.bootstrap_import('11111111-1111-1111-1111-111111111111', :'data', lower(:'tok'))->>'ownerStaffId') = 'o1', 'right code (any case): upload works');
commit;
select _check((select user_id from public.staff where id = 'o1') = '00000000-0000-0000-0000-00000000000a', 'the caller is the owner');
select _check((select setup_token_hash from app.app_config) is null, 'the setup code is used up');

-- Lost response: the wizard resends with the SAME key and gets the stored success.
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _check((public.bootstrap_import('11111111-1111-1111-1111-111111111111', :'data', :'tok')->>'ok')::boolean, 'same key replays the stored success');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000f');
select _expect($$select public.bootstrap_import('11111111-1111-1111-1111-111111111111', '{}', 'X')$$, 'BK025', 'another login cannot replay the owner''s key');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect(format($$select public.bootstrap_import(gen_random_uuid(), %L, %L)$$, :'data', :'tok'), 'BK022', 'a new key after success: the code is gone');
rollback;
