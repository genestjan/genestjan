-- H3 error codes, LOW items, device codes.
\set ON_ERROR_STOP 1
begin; select _as('00000000-0000-0000-0000-00000000000f');
select _expect($$select public.transfer_stock(gen_random_uuid(), '[]')$$, 'BK020', 'unlinked login has its own error code');
rollback;
update public.staff set active = false where id = 's_wh';
begin; select _as('00000000-0000-0000-0000-00000000000e');
select _expect($$select public.transfer_stock(gen_random_uuid(), '[]')$$, 'BK020', 'switched-off staff login has the same code');
rollback;
update public.staff set active = true where id = 's_wh';
begin; select _as('00000000-0000-0000-0000-00000000000d');
select _expect($$select public.transfer_stock(gen_random_uuid(), '[]')$$, '42501', 'a role refusal stays 42501');
rollback;

-- Shifts: own shift only, owner any.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.close_shift(gen_random_uuid(), 'sh_other', 0)$$, 'BK006', 'cashier cannot close another person''s shift');
select _expect($$select public.open_shift(gen_random_uuid(), '{"id":"sh_fake","staffId":"s_owner","openingCash":0}')$$, 'BK006', 'cashier cannot open a shift for someone else');
select public.close_shift(gen_random_uuid(), 'sh_cash', 120000);
commit;
select _check((select counted_cash from public.shifts where id = 'sh_cash') = 120000, 'cashier closes her own shift');
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.close_shift(gen_random_uuid(), 'sh_other', 500000);
commit;
select _check((select closed_at from public.shifts where id = 'sh_other') is not null, 'owner closes anyone''s shift');

-- Purchase orders: no over-receiving.
begin; select _as('00000000-0000-0000-0000-00000000000e');
select public.create_po(gen_random_uuid(), '{"id":"po1","poNo":"PO-1","supplierId":"sup1","items":[{"productId":"p1","qty":2,"unitCost":20000}]}');
select _expect($$select public.receive_po(gen_random_uuid(), 'po1', '[{"id":"mvR1","productId":"p1","qty":50}]')$$, 'BK006', 'cannot receive more than ordered');
select public.receive_po(gen_random_uuid(), 'po1', '[{"id":"mvR2","productId":"p1","qty":2}]');
select _expect($$select public.receive_po(gen_random_uuid(), 'po1', '[{"id":"mvR3","productId":"p1","qty":1}]')$$, 'BK006', 'nothing more once all arrived');
commit;
select _check((select received_qty from public.purchase_order_items where po_id = 'po1') = 2, 'received exactly what was ordered');

-- Device codes: one login each.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _check((public.claim_device_code('ph1')->>'code') = 'PH1', 'cashier claims PH1');
select _check((public.claim_device_code('PH1')->>'ok')::boolean, 'claiming your own code again is fine');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000e');
select _expect($$select public.claim_device_code('PH1')$$, 'BK026', 'another login cannot take PH1');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000f');
select _expect($$select public.claim_device_code('PH9')$$, 'BK020', 'an unlinked login cannot claim a code');
rollback;

-- Every public RPC that changes data, apart from the online-only ones, starts with the idempotency check.
select _check(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname not in ('create_join_code','redeem_join_code','whoami','owner_staff_secrets','claim_device_code')
    and p.prosrc not like '%app.idem_begin%'), 'every outbox RPC is idempotent');
select _check(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')), 'anon can run no RPC');
