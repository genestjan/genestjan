-- A shop after the setup wizard: owner linked, team partly linked. Loaded as superuser (bypasses RLS).
insert into public.staff (id, user_id, name, role, pin, labor_share_pct) values
 ('s_owner',  '00000000-0000-0000-0000-00000000000a', 'Rogel',   'owner',     '4821', 65),
 ('s_cash',   '00000000-0000-0000-0000-00000000000b', 'Cathy',   'cashier',   '5930', 65),
 ('s_adv',    '00000000-0000-0000-0000-00000000000c', 'Ada',     'advisor',   '6142', 65),
 ('s_mech',   '00000000-0000-0000-0000-00000000000d', 'Mike',    'mechanic',  '7351', 65),
 ('s_wh',     '00000000-0000-0000-0000-00000000000e', 'Wally',   'warehouse', '8265', 65),
 ('s_mech2',  '00000000-0000-0000-0000-000000000010', 'Mario',   'mechanic',  '9174', 100),
 ('s_owner2', null,                                   'Co-owner','owner',     '3087', 65),
 ('s_cash2',  null,                                   'New hire','cashier',   '2468', 65);
insert into public.settings (id) values ('shop');
insert into public.products (id, sku, name, cost, price) values ('p1','BRK-1','Brake pad', 20000, 35000), ('p2','TYR-1','Tyre', 50000, 90000);
insert into public.stock_levels (product_id, location, quantity) values ('p1','STORE',1), ('p1','WAREHOUSE',0), ('p2','STORE',10);
insert into public.customers (id, name, phone) values ('c1','Cust One','0917'), ('c2','Cust Two','0918');
insert into public.suppliers (id, name) values ('sup1','Supplier');
insert into public.work_orders (id, job_no, customer_id, mechanic_id, scheduled_start, scheduled_end, status)
  values ('w1','J-1','c1','s_mech', now(), now()+interval '1 hour','scheduled'),
         ('w2','J-2','c2','s_mech2', now(), now()+interval '1 hour','scheduled');
insert into public.shifts (id, staff_id, opening_cash) values ('sh_cash','s_cash', 100000), ('sh_other','s_cash2', 500000);
insert into public.accounts (id, opening_balance) values ('cash', 2500000);
