-- M2, M4, M3 deposits, mechanic scope.
\set ON_ERROR_STOP 1
begin; select _as('00000000-0000-0000-0000-00000000000d');
select _expect($$select public.toggle_timer(gen_random_uuid(), 'no_such_job')$$, 'BK005', 'timer press for a job the cloud lacks is an error (parks), not a silent ok');
select _expect($$select public.toggle_timer(gen_random_uuid(), 'w2')$$, 'BK021', 'someone else''s job has its own error code');
rollback;

-- M4: a mechanic cannot complete a job without billing.
begin; select _as('00000000-0000-0000-0000-00000000000c');
select public.create_job(gen_random_uuid(), '{"id":"wF","jobNo":"J-F","customerId":"c1","mechanicId":"s_mech","scheduledStart":"2030-01-01T08:00:00Z","scheduledEnd":"2030-01-01T09:00:00Z",
  "lines":[{"kind":"part","refId":"p2","qty":2,"unitPrice":90000},{"kind":"labor","refId":"svc","qty":1,"unitPrice":50000}]}');
commit;
begin; select _as('00000000-0000-0000-0000-00000000000d');
select public.set_job_status(gen_random_uuid(), 'wF', 'checked_in');
select public.set_job_status(gen_random_uuid(), 'wF', 'in_repair');
select public.set_job_status(gen_random_uuid(), 'wF', 'quality_check');
select public.set_job_status(gen_random_uuid(), 'wF', 'ready');
select _expect($$select public.set_job_status(gen_random_uuid(), 'wF', 'completed')$$, 'BK004', 'ready -> completed only by billing');
commit;

-- Deposits only through the cash book.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.update_job(gen_random_uuid(), 'wF', '{"deposit":230000}');
commit;
select _check((select deposit from public.work_orders where id = 'wF') = 0, 'update_job cannot set a deposit');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select public.add_cash_entry(gen_random_uuid(), '{"id":"ceD","direction":"in","accountId":"cash","amount":300000,"category":"deposit","refType":"deposit","refId":"wF"}');
select public.add_cash_entry(gen_random_uuid(), '{"id":"ceD2","direction":"in","accountId":"cash","amount":5,"category":"deposit","refType":"deposit","refId":"wF"}');
commit;
select _check((select deposit from public.work_orders where id = 'wF') = 300000, 'a deposit cash entry sets the job deposit, once per job');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.add_cash_entry(gen_random_uuid(), '{"id":"ceR0","direction":"out","accountId":"cash","amount":70000,"category":"deposit","refType":"deposit","refId":"wF"}')$$,
  'BK006', 'no refund before the job is billed');
select public.complete_repair_billing(gen_random_uuid(), '{"id":"sF","receiptNo":"R-F","workOrderId":"wF","payments":[{"method":"cash","amount":300000,"ref":"Deposit","isDeposit":true}]}');
select _expect($$select public.add_cash_entry(gen_random_uuid(), '{"id":"ceR1","direction":"out","accountId":"cash","amount":70001,"category":"deposit","refType":"deposit","refId":"wF"}')$$,
  'BK006', 'the front desk cannot hand back more than the extra deposit');
select public.add_cash_entry(gen_random_uuid(), '{"id":"ceR2","direction":"out","accountId":"cash","amount":70000,"category":"deposit","refType":"deposit","refId":"wF"}');
commit;
select _check(exists (select 1 from public.cash_entries where id = 'ceR2'), 'the refund of the extra deposit is stored (not swallowed by the one-deposit index)');
select _check(not (select review_stock from public.sales where id = 'sF'), 'a normal repair bill is not flagged');

-- H4: a deposit taken offline whose job has not reached the cloud yet is kept, and counted when the job arrives.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _check((public.add_cash_entry(gen_random_uuid(), '{"id":"ceEarly","direction":"in","accountId":"cash","amount":20000,"category":"deposit","refType":"deposit","refId":"wLate"}')->>'ok')::boolean,
  'deposit IN before its job is accepted, not parked');
select public.create_job(gen_random_uuid(), '{"id":"wLate","jobNo":"J-LATE","customerId":"c1","scheduledStart":"2031-01-01T08:00:00Z","scheduledEnd":"2031-01-01T09:00:00Z","lines":[{"kind":"labor","refId":"svc","qty":1,"unitPrice":50000}]}');
commit;
select _check((select deposit from public.work_orders where id = 'wLate') = 20000, 'the job picks up the deposit when it arrives');

-- A cashier cannot invent a deposit-out for a job that does not exist.
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.add_cash_entry(gen_random_uuid(), '{"id":"ceX","direction":"out","accountId":"cash","amount":1000,"category":"deposit","refType":"deposit","refId":"nojob"}')$$,
  'BK006', 'deposit refund needs a real, billed job');
rollback;

-- add_job_labor: price from the services list, same service raises the quantity, checklist added once, open jobs only.
insert into public.services (id, name, labor_fee, duration_mins, checklist) values ('svc_tune', 'Tune-up', 25000, 45, '["Check brakes","Oil chain"]');
begin; select _as('00000000-0000-0000-0000-00000000000d');
select public.add_job_labor(gen_random_uuid(), 'w1', 'svc_tune', 1);
select public.add_job_labor(gen_random_uuid(), 'w1', 'svc_tune', 2);
select _expect($$select public.add_job_labor(gen_random_uuid(), 'w2', 'svc_tune', 1)$$, 'BK021', 'a mechanic adds labour only to his own job');
commit;
select _check((select qty || '@' || unit_price from public.work_order_items where work_order_id = 'w1' and ref_id = 'svc_tune') = '3@25000', 'one labour line, quantity 3, services price');
select _check((select jsonb_array_length(checklist) from public.work_orders where id = 'w1') = 2, 'checklist items added once');
begin; select _as('00000000-0000-0000-0000-00000000000b');
select _expect($$select public.add_job_labor(gen_random_uuid(), 'wF', 'svc_tune', 1)$$, 'BK004', 'no labour on a completed job');
rollback;
