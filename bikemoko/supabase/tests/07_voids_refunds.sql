-- v5: voids, refunds, deposit refunds, Needs review. Owner PIN in seed.sql is 4821. Refunds are owner only.
\set ON_ERROR_STOP 1
insert into public.products (id, sku, name, cost, price, is_serialized) values ('pB', 'BK-1', 'Bike', 1000000, 1500000, true);
insert into public.stock_levels (product_id, location, quantity) values ('pB', 'STORE', 2);
update public.shifts set opened_at = now() - interval '1 hour' where id = 'sh_cash';

-- ---------------------------------------------------------------- void by a cashier, in her open shift, with the owner PIN
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.record_sale(gen_random_uuid(), '{"id":"sV","receiptNo":"R-V","shiftId":"sh_cash","lines":[{"productId":"p2","qty":2,"unitPrice":90000,"kind":"part"}],
  "payments":[{"method":"gcash","amount":50000},{"method":"cash","amount":200000}]}', '[{"id":"mvS1","productId":"p2","qty":2}]');
commit;
select _check((select quantity from public.stock_levels where product_id = 'p2' and location = 'STORE') = 8, 'sale took two tyres');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.void_sale(gen_random_uuid(), 'sV', 'Rang up twice')$$, 'BK012', 'a cashier needs the owner PIN');
select _expect($$select public.void_sale(gen_random_uuid(), 'sV', 'Rang up twice', null, '[]', '[]', '9999')$$, 'BK012', 'a wrong owner PIN is refused');
select _expect($$select public.void_sale(gen_random_uuid(), 'sV', 'Rang up twice', null, '[]', '[]', '')$$, 'BK012', 'an empty PIN never matches');
select _expect($$select public.void_sale(gen_random_uuid(), 'sV', '  ', null, '[]', '[]', '4821')$$, 'BK006', 'a reason is required');
rollback;
update public.staff set pin = '' where id = 's_owner2';   -- a second owner without a PIN must not let an empty PIN through
begin; select _as('00000000-0000-0000-0000-00000000000d');
select _expect($$select public.void_sale(gen_random_uuid(), 'sV', 'x', null, '[]', '[]', '4821')$$, '42501', 'a mechanic cannot void');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.void_sale('bbbbbbbb-0000-0000-0000-000000000001', 'sV', 'Rang up twice', null, '[{"id":"mvV1","productId":"p2","qty":2}]',
  '[{"id":"ceVc","accountId":"cash","amount":130000},{"id":"ceVg","accountId":"gcash","amount":50000}]', '4821');
commit;
select _check((select voided and voided_at is not null and void_reason = 'Rang up twice' and voided_by = 's_cash' from public.sales where id = 'sV'), 'sale is voided with when, who and why');
select _check((select quantity from public.stock_levels where product_id = 'p2' and location = 'STORE') = 10, 'tyres are back on the shelf');
select _check((select reason::text || ref_id || to_location::text from public.stock_movements where id = 'mvV1') = 'returnsVSTORE', 'return movement uses the app''s id, ref is the sale');
select _check((select amount from public.cash_entries where id = 'ceVc') = 130000 and (select amount from public.cash_entries where id = 'ceVg') = 50000,
  'money taken goes back out per account (cash less change), with the app''s ids');
select _check((select bool_and(direction = 'out' and category = 'adjustment' and ref_type = 'void') from public.cash_entries where ref_id = 'sV'), 'void rows are adjustment / void');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _check((public.void_sale(gen_random_uuid(), 'sV', 'again', null, '[]', '[]', '4821')->>'duplicate')::boolean, 'voiding again is a harmless duplicate');
commit;
select _check((select quantity from public.stock_levels where product_id = 'p2' and location = 'STORE') = 10 and (select count(*) from public.cash_entries where ref_id = 'sV') = 2,
  'and changes nothing');

-- A cashier cannot void a sale from another day or after her shift closed; the owner can.
insert into public.sales (id, receipt_no, total, subtotal, staff_id, created_at) values ('sOld', 'R-OLD', 100, 100, 's_cash', now() - interval '3 days');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.void_sale(gen_random_uuid(), 'sOld', 'x', null, '[]', '[]', '4821')$$, 'BK030', 'cashier cannot void an older sale');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.record_sale(gen_random_uuid(), '{"id":"sLate","receiptNo":"R-LATE","shiftId":"sh_cash","lines":[{"productId":"p2","qty":1,"unitPrice":90000}],"payments":[{"method":"cash","amount":90000}]}');
commit;
update public.shifts set closed_at = now() - interval '1 minute' where id = 'sh_cash';
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.void_sale(gen_random_uuid(), 'sLate', 'x', null, '[]', '[]', '4821')$$, 'BK030', 'cashier cannot void after the shift closed');
select _check((public.void_sale(gen_random_uuid(), 'sLate', 'Wrong item', null, '[]', '[]', '4821', now() - interval '2 minutes')->>'ok')::boolean,
  'a void made on the device before the shift closed is accepted when it syncs later');
commit;
update public.shifts set closed_at = null where id = 'sh_cash';
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.void_sale(gen_random_uuid(), 'sOld', 'Owner fix');
commit;
select _check((select voided from public.sales where id = 'sOld'), 'the owner can void any sale, no PIN');

-- ---------------------------------------------------------------- void of a repair bill: job back to Ready, parts held, deposit kept
begin; select _as('00000000-0000-0000-0000-00000000000c');
select public.create_job(gen_random_uuid(), '{"id":"wV","jobNo":"J-V","customerId":"c1","mechanicId":"s_mech","scheduledStart":"2031-01-01T08:00:00Z","scheduledEnd":"2031-01-01T09:00:00Z",
  "lines":[{"kind":"part","refId":"p2","qty":2,"unitPrice":90000},{"kind":"labor","refId":"svc","qty":1,"unitPrice":50000}]}');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.add_cash_entry(gen_random_uuid(), '{"id":"ceDV","direction":"in","accountId":"cash","amount":30000,"category":"deposit","refType":"deposit","refId":"wV"}');
commit;
update public.work_orders set status = 'ready' where id = 'wV';
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.complete_repair_billing(gen_random_uuid(), '{"id":"sJ","receiptNo":"R-J","workOrderId":"wV","shiftId":"sh_cash",
  "payments":[{"method":"cash","amount":30000,"ref":"Deposit","isDeposit":true},{"method":"cash","amount":200000}]}');
commit;
select _check((select quantity || '/' || reserved from public.stock_levels where product_id = 'p2' and location = 'STORE') = '8/0', 'billing took the held tyres');
select _check((select (labor->>'mechanic')::bigint from public.sales where id = 'sJ') = 32500, 'labour snapshot 65% of 50,000');
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.void_sale(gen_random_uuid(), 'sJ', 'Billed the wrong job', 'ready');
commit;
select _check((select status from public.work_orders where id = 'wV') = 'ready', 'job is back to Ready');
select _check((select quantity || '/' || reserved from public.stock_levels where product_id = 'p2' and location = 'STORE') = '10/2', 'tyres back and held for the job again');
select _check((select deposit from public.work_orders where id = 'wV') = 30000, 'deposit stays with the job');
select _check((select sum(amount) from public.cash_entries where ref_id = 'sJ' and ref_type = 'void') = 200000, 'only the money paid today goes back out');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _check((public.complete_repair_billing(gen_random_uuid(), '{"id":"sJ2","receiptNo":"R-J2","workOrderId":"wV",
  "payments":[{"method":"cash","amount":30000,"ref":"Deposit","isDeposit":true},{"method":"cash","amount":200000}]}')->>'review')::boolean = false,
  'the job can be billed again, cleanly');
commit;

-- ---------------------------------------------------------------- refunds
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.record_sale(gen_random_uuid(), '{"id":"sR1","receiptNo":"R-R1","lines":[{"productId":"p2","qty":3,"unitPrice":90000,"kind":"part"}],"discount":1000,
  "payments":[{"method":"cash","amount":269000}]}');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.refund_sale(gen_random_uuid(), '{"id":"rfX","refundNo":"RF-X","saleId":"sR1","lines":[{"lineIndex":0,"productId":"p2","qty":1}],"accountId":"cash","reason":"x","restock":true}')$$,
  '42501', 'refunds are for the owner only');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.refund_sale(gen_random_uuid(), '{"id":"rf1","refundNo":"RF-000001","saleId":"sR1","lines":[{"lineIndex":0,"productId":"p2","qty":1,"kind":"part"}],
  "accountId":"cash","reason":"Wrong size","restock":true}', '[{"id":"mvRF1","productId":"p2","qty":1}]', 'ceRF1');
commit;
select _check((select amount from public.refunds where id = 'rf1') = 89667, 'refund amount is the line''s share after the discount (90,000 x 269,000 / 270,000)');
select _check((select amount from public.cash_entries where id = 'ceRF1' and ref_type = 'refund' and direction = 'out') = 89667, 'money out with the app''s id');
select _check((select to_location::text || qty from public.stock_movements where id = 'mvRF1' and reason = 'return' and ref_id = 'rf1') = 'STORE1', 'one tyre back to the Store');
select _check((select refunded_qty from public.sale_items where sale_id = 'sR1') = 1, 'the sale line knows one was refunded');
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect($$select public.refund_sale(gen_random_uuid(), '{"id":"rf2x","refundNo":"RF-2","saleId":"sR1","lines":[{"lineIndex":0,"productId":"p2","qty":3}],"accountId":"cash","reason":"x"}')$$,
  'BK006', 'cannot refund more than is left');
select _expect($$select public.refund_sale(gen_random_uuid(), '{"id":"rf2y","refundNo":"RF-2","saleId":"sR1","lines":[{"lineIndex":0,"productId":"p1","qty":1}],"accountId":"cash","reason":"x"}')$$,
  'BK005', 'the line must be the product the app saw');
select public.refund_sale(gen_random_uuid(), '{"id":"rf2","refundNo":"RF-000001","saleId":"sR1","lines":[{"lineIndex":0,"productId":"p2","qty":2}],"accountId":"gcash","reason":"All back","restock":false}');
select _expect($$select public.void_sale(gen_random_uuid(), 'sR1', 'x')$$, 'BK004', 'a refunded sale cannot be voided');
commit;
select _check((select sum(amount) from public.refunds where sale_id = 'sR1') = 269000, 'partial refunds add up to exactly the sale total');
select _check((select refund_no from public.refunds where id = 'rf2') like 'RF-000001-%', 'a refund number already used gets a suffix');
select _check(not exists (select 1 from public.stock_movements where ref_id = 'rf2'), 'not restocked: nothing goes back on the shelf');

-- Labour refund: a negative adjustment on the refund; the snapshot on the sale is not touched.
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.refund_sale(gen_random_uuid(), '{"id":"rfL","refundNo":"RF-L","saleId":"sJ2","lines":[{"lineIndex":1,"productId":null,"qty":1,"kind":"labor"}],"accountId":"cash","reason":"Redo free","restock":false}');
commit;
select _check((select labor from public.refunds where id = 'rfL') = '{"mechanicId":"s_mech","pct":65,"net":-50000,"mechanic":-32500,"shop":-17500}'::jsonb,
  'mechanic share cut by the same part of the snapshot');
select _check((select (labor->>'mechanic')::bigint from public.sales where id = 'sJ2') = 32500, 'the billing snapshot is unchanged');

-- A refunded frame can be sold again without a review flag.
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.record_sale(gen_random_uuid(), '{"id":"sB1","receiptNo":"R-B1","lines":[{"productId":"pB","qty":1,"unitPrice":1500000,"serial":"SN-9"}],"payments":[{"method":"cash","amount":1500000}]}');
select public.refund_sale(gen_random_uuid(), '{"id":"rfB","refundNo":"RF-B","saleId":"sB1","lines":[{"lineIndex":0,"productId":"pB","qty":1}],"accountId":"cash","reason":"Returned","restock":true}');
select public.record_sale(gen_random_uuid(), '{"id":"sB2","receiptNo":"R-B2","lines":[{"productId":"pB","qty":1,"unitPrice":1500000,"serial":"sn-9"}],"payments":[{"method":"cash","amount":1500000}]}');
select public.record_sale(gen_random_uuid(), '{"id":"sB3","receiptNo":"R-B3","lines":[{"productId":"pB","qty":1,"unitPrice":1500000,"serial":"SN-9"}],"payments":[{"method":"cash","amount":1500000}]}');
commit;
select _check(not (select review_stock from public.sales where id = 'sB2'), 'reselling a refunded frame is not flagged');
select _check((select review_stock from public.sales where id = 'sB3'), 'selling it a third time is');

-- ---------------------------------------------------------------- deposit refund for a cancelled job never billed (owner only)
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.add_cash_entry(gen_random_uuid(), '{"id":"ceDw1","direction":"in","accountId":"gcash","amount":40000,"category":"deposit","refType":"deposit","refId":"w1"}');
select _expect($$select public.refund_deposit(gen_random_uuid(), 'w1', '{"id":"ceOut1"}')$$, '42501', 'a cashier cannot hand a deposit back');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect($$select public.refund_deposit(gen_random_uuid(), 'w1', '{"id":"ceOut1"}')$$, 'BK004', 'the job must be cancelled first');
select public.set_job_status(gen_random_uuid(), 'w1', 'cancelled');
select public.refund_deposit(gen_random_uuid(), 'w1', '{"id":"ceOut1"}');
select _check((public.refund_deposit(gen_random_uuid(), 'w1', '{"id":"ceOut1"}')->>'duplicate')::boolean, 'sending it again is a duplicate');
select _expect($$select public.refund_deposit(gen_random_uuid(), 'w1', '{"id":"ceOut2"}')$$, 'BK004', 'never handed back twice');
commit;
select _check((select account_id || amount from public.cash_entries where id = 'ceOut1' and direction = 'out' and ref_type = 'deposit') = 'gcash40000', 'whole deposit back, to the account it came in');
select _check((select deposit from public.work_orders where id = 'w1') = 0, 'the job holds no deposit now');
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _expect($$select public.refund_deposit(gen_random_uuid(), 'wV', '{}')$$, 'BK004', 'a billed job refunds its bill, not the deposit');
commit;

-- ---------------------------------------------------------------- Needs review
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.mark_sale_reviewed(gen_random_uuid(), 'sB3')$$, '42501', 'only the owner marks a sale checked');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.mark_sale_reviewed(gen_random_uuid(), 'sB3');
select _expect($$select public.mark_sale_reviewed(gen_random_uuid(), 'nope')$$, 'BK005', 'unknown sale');
commit;
select _check((select reviewed_at is not null and reviewed_by = 's_owner' from public.sales where id = 'sB3'), 'checked, by whom');

-- ---------------------------------------------------------------- privileges and visibility
begin; select _as(null);
select _expect($$select public.void_sale(gen_random_uuid(), 'sB3', 'x')$$, '42501', 'anon cannot call void_sale');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$insert into public.refunds (id, refund_no, sale_id) values ('hack', 'RF-H', 'sB3')$$, '42501', 'refunds are written only by the RPCs');
select _check((select count(*) from public.refunds) = 4, 'a cashier reads the refunds');
rollback;
begin; select _as('00000000-0000-0000-0000-00000000000d');
select _check((select count(*) from public.refunds) = 0, 'a mechanic does not');
rollback;
