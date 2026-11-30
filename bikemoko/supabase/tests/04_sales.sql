-- H4 + M3 + M6: sales and repair bills are always kept; prices from the catalogue; unique receipt numbers.
\set ON_ERROR_STOP 1
-- Two devices sold the LAST brake pad (p1, STORE qty 1) while offline.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.record_sale('aaaaaaaa-0000-0000-0000-000000000001', '{"id":"sA","receiptNo":"R-PH1-000001","lines":[{"productId":"p1","qty":1,"unitPrice":35000,"kind":"part"}],"payments":[{"method":"cash","amount":35000}]}');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000a');
select _check((public.record_sale(gen_random_uuid(), '{"id":"sB","receiptNo":"R-PC1-000001","lines":[{"productId":"p1","qty":1,"unitPrice":35000,"kind":"part"}],"payments":[{"method":"gcash","amount":35000}]}')->>'ok')::boolean,
  'second offline sale of the last unit is accepted, not parked');
commit;
select _check((select quantity from public.stock_levels where product_id = 'p1' and location = 'STORE') = -1, 'shelf went below zero');
select _check((select review_stock from public.sales where id = 'sB') and not (select review_stock from public.sales where id = 'sA'), 'only the short sale is flagged for review');
select _check((select count(*) from public.stock_movements where ref_id = 'sB') = 1, 'its stock movement is recorded');

-- Replays: same key, and the same sale under a new key, never take stock twice.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.record_sale('aaaaaaaa-0000-0000-0000-000000000001', '{}');
select _check((public.record_sale(gen_random_uuid(), '{"id":"sA","receiptNo":"R-PH1-000001","lines":[{"productId":"p1","qty":1,"unitPrice":35000}],"payments":[]}')->>'duplicate')::boolean, 'same sale under a new key is a duplicate');
commit;
select _check((select quantity from public.stock_levels where product_id = 'p1' and location = 'STORE') = -1, 'replays took nothing more');
begin; select _as('00000000-0000-0000-0000-00000000000e');
select _expect($$select public.record_sale('aaaaaaaa-0000-0000-0000-000000000001', '{}')$$, 'BK025', 'another login cannot read the cashier''s stored result');
rollback;

-- M3: the till cannot set its own price; a product cannot be sold as labour; the owner may set a price.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.record_sale(gen_random_uuid(), '{"id":"sG","receiptNo":"R-G","lines":[{"productId":"p2","qty":3,"unitPrice":1,"kind":"part"}],"payments":[{"method":"cash","amount":3}]}');
select _expect($$select public.record_sale(gen_random_uuid(), '{"id":"sL","receiptNo":"R-L","lines":[{"productId":"p2","qty":3,"unitPrice":1,"kind":"labor"}],"payments":[]}')$$,
  'BK006', 'a product line sent as labour is refused');
commit;
select _check((select total from public.sales where id = 'sG') = 270000, 'cashier price of 1 centavo replaced by the catalogue price');
select _check((select review_stock from public.sales where id = 'sG'), 'and the short payment is flagged for the owner');
select _check((select quantity from public.stock_levels where product_id = 'p2' and location = 'STORE') = 7, 'tyres left the shelf');
begin; select _as('00000000-0000-0000-0000-00000000000a');
select public.record_sale(gen_random_uuid(), '{"id":"sO","receiptNo":"R-O","lines":[{"productId":"p2","qty":1,"unitPrice":80000,"kind":"part"}],"payments":[{"method":"cash","amount":80000}]}');
commit;
select _check((select total from public.sales where id = 'sO') = 80000 and not (select review_stock from public.sales where id = 'sO'), 'the owner may sell at their own price');

-- M6: a clashing receipt number is kept with a suffix (and flagged), the index stays unique.
begin; select _as('00000000-0000-0000-0000-00000000000c');
select public.record_sale(gen_random_uuid(), '{"id":"sD","receiptNo":"R-PH1-000001","lines":[{"productId":"p2","qty":1,"unitPrice":90000}],"payments":[{"method":"cash","amount":90000}]}');
commit;
select _check((select receipt_no from public.sales where id = 'sD') like 'R-PH1-000001-%', 'duplicate receipt number saved with a suffix');
select _check((select review_stock from public.sales where id = 'sD'), 'and flagged');
select _check(exists (select 1 from pg_indexes where indexname = 'sales_receipt_no_key' and indexdef like 'CREATE UNIQUE%'), 'sales.receipt_no is unique');
select _check(exists (select 1 from pg_indexes where indexname = 'work_orders_job_no_key' and indexdef like 'CREATE UNIQUE%'), 'work_orders.job_no is unique');
select _expect($$insert into public.sales (id, receipt_no) values ('dup', 'R-G')$$, '23505', 'the database itself refuses a duplicate receipt number');

-- Repair billing: a reserved part that a count took away, on a job the cloud never saw marked ready.
begin; select _as('00000000-0000-0000-0000-00000000000c');
select public.create_job(gen_random_uuid(), '{"id":"wR","jobNo":"J-R","customerId":"c1","mechanicId":"s_mech","scheduledStart":"2030-01-01T08:00:00Z","scheduledEnd":"2030-01-01T09:00:00Z",
  "lines":[{"kind":"part","refId":"p2","qty":2,"unitPrice":1},{"kind":"labor","refId":"svc","qty":1,"unitPrice":50000}]}');
commit;
select _check((select unit_price from public.work_order_items where work_order_id = 'wR' and kind = 'part') = 90000, 'job part priced from the catalogue, not the device');
begin; select _as('00000000-0000-0000-0000-00000000000c');
select _expect($$select public.create_job(gen_random_uuid(), '{"id":"wX","jobNo":"J-X","customerId":"c1","scheduledStart":"2030-03-01T08:00:00Z","scheduledEnd":"2030-03-01T09:00:00Z","lines":[{"kind":"labor","refId":"p2","qty":1,"unitPrice":1}]}')$$,
  'BK006', 'a product cannot ride on a job as labour');
rollback;
update public.stock_levels set quantity = 1 where product_id = 'p2' and location = 'STORE';   -- someone took tyres without the app
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _check((public.complete_repair_billing(gen_random_uuid(), '{"id":"sR","receiptNo":"R-R","workOrderId":"wR","payments":[{"method":"cash","amount":230000}]}')->>'ok')::boolean,
  'repair bill accepted although the job was not ready in the cloud and the shelf is short');
commit;
select _check((select review_stock from public.sales where id = 'sR'), 'repair bill flagged for review');
select _check((select status from public.work_orders where id = 'wR') = 'completed', 'job completed by billing');
select _check((select quantity from public.stock_levels where product_id = 'p2' and location = 'STORE') = -1, 'parts left the shelf (below zero)');
select _check((select reserved from public.stock_levels where product_id = 'p2' and location = 'STORE') = 0, 'reservation released');
