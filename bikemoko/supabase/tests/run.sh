#!/usr/bin/env bash
# Runs the cloud schema regression tests against a throwaway local Postgres (16 or newer). Never touches Supabase.
#
#   bash supabase/tests/run.sh            all tests, on a fresh schema, on one upgraded from v1+v2, and on one upgraded from v1-v4
#
# What it does:
#   1. makes a brand new database cluster in $BK_PGTEST_DIR (default /var/tmp/bikemoko-pgtest) on port $BK_PGTEST_PORT (55434)
#   2. checks schema.sql loads on an empty database, loads again on top of itself, and loads over the old v1+v2 schema
#      (taken from git, commit 5f4bf3f) that already holds duplicate receipt and job numbers
#   3. runs every NN_*.sql test three times: on a fresh schema, on one upgraded from v1+v2 and on one upgraded from the last
#      v1-v4 release (commit 758a66c, before voids and refunds) (*.empty.sql tests get no seed data)
#   4. stops Postgres and deletes the cluster. Exit code 0 only if everything passed.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCHEMA="$HERE/../schema.sql"
V12_COMMIT="${BK_V12_COMMIT:-5f4bf3f}"
V4_COMMIT="${BK_V4_COMMIT:-758a66c}"
DIR="${BK_PGTEST_DIR:-/var/tmp/bikemoko-pgtest}"
PORT="${BK_PGTEST_PORT:-55434}"
PGBIN="${PGBIN:-$( (pg_config --bindir 2>/dev/null) || ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$PGBIN/initdb" ] || { echo "Postgres binaries not found. Set PGBIN."; exit 2; }

as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
PSQL=(psql -X -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)

rm -rf "$DIR"; mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
as_pg "'$PGBIN/initdb' -D '$DIR/data' -A trust -U postgres >/dev/null" || exit 2
as_pg "'$PGBIN/pg_ctl' -D '$DIR/data' -w -l '$DIR/pg.log' -o \"-c unix_socket_directories='' -c listen_addresses=127.0.0.1 -p $PORT -c fsync=off\" start >/dev/null" || exit 2
stop() { as_pg "'$PGBIN/pg_ctl' -D '$DIR/data' -w -m fast stop >/dev/null"; rm -rf "$DIR"; }
trap stop EXIT

V12="$DIR/schema_v1v2.sql"
if ! git -C "$HERE" show "$V12_COMMIT:bikemoko/supabase/schema.sql" > "$V12" 2>/dev/null; then
  echo "Could not read the v1+v2 schema from git commit $V12_COMMIT"; exit 2
fi
V4="$DIR/schema_v1v4.sql"
if ! git -C "$HERE" show "$V4_COMMIT:bikemoko/supabase/schema.sql" > "$V4" 2>/dev/null; then
  echo "Could not read the v1-v4 schema from git commit $V4_COMMIT"; exit 2
fi

fails=0
ok() { echo "  PASS  $1"; }
bad() { echo "  FAIL  $1"; fails=$((fails + 1)); }
quiet() { grep -v -E 'NOTICE:  (relation|function|policy|trigger|index|extension|schema|type|constraint|column|database|role)|wal_level|HINT:  Set wal_level|^$' || true; }

newdb() {  # newdb <name> <fresh|upgraded|upgraded-v4>
  "${PSQL[@]}" -d postgres -c "drop database if exists $1" -c "create database $1" >/dev/null 2>&1
  "${PSQL[@]}" -d "$1" -f "$HERE/stub.sql" >/dev/null 2>&1 || return 1
  if [ "$2" = upgraded ]; then "${PSQL[@]}" -d "$1" -f "$V12" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ] || return 1; fi
  if [ "$2" = upgraded-v4 ]; then "${PSQL[@]}" -d "$1" -f "$V4" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ] || return 1; fi
  "${PSQL[@]}" -d "$1" -f "$SCHEMA" 2>&1 | quiet; return "${PIPESTATUS[0]}"
}

echo "Schema loads"
if newdb load_fresh fresh; then ok "fresh database"; else bad "fresh database"; fi
if "${PSQL[@]}" -d load_fresh -f "$SCHEMA" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "run again on itself"; else bad "run again on itself"; fi
"${PSQL[@]}" -d postgres -c "drop database if exists load_up" -c "create database load_up" >/dev/null 2>&1
"${PSQL[@]}" -d load_up -f "$HERE/stub.sql" >/dev/null 2>&1
if "${PSQL[@]}" -d load_up -f "$V12" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "old v1+v2 schema"; else bad "old v1+v2 schema"; fi
"${PSQL[@]}" -d load_up -c "insert into customers (id, name) values ('c1','C');
  insert into sales (id, receipt_no, total) values ('a','R-000001',1),('b','R-000001',1),('c','R-000001-2',1);
  insert into work_orders (id, job_no, customer_id, scheduled_start, scheduled_end) values
    ('w1','J-1','c1',now(),now()+interval '1h'),('w2','J-1','c1',now()+interval '2h',now()+interval '3h');" >/dev/null
if "${PSQL[@]}" -d load_up -f "$SCHEMA" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "upgrade v1+v2 (with duplicate numbers) to current"; else bad "upgrade v1+v2 to current"; fi
if "${PSQL[@]}" -d load_up -f "$SCHEMA" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "run again after the upgrade"; else bad "run again after the upgrade"; fi
dups=$("${PSQL[@]}" -d load_up -tA -c "select string_agg(receipt_no, ',' order by id) from sales")
[ "$dups" = "R-000001,R-000001-3,R-000001-2" ] && ok "duplicate receipt numbers renamed ($dups)" || bad "duplicate receipt numbers renamed (got $dups)"
# The last live release (v1-v4) holding a sale, a voided sale and a cash entry, then the current schema (v5) on top, twice.
"${PSQL[@]}" -d postgres -c "drop database if exists load_v4" -c "create database load_v4" >/dev/null 2>&1
"${PSQL[@]}" -d load_v4 -f "$HERE/stub.sql" >/dev/null 2>&1
if "${PSQL[@]}" -d load_v4 -f "$V4" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "last v1-v4 release"; else bad "last v1-v4 release"; fi
"${PSQL[@]}" -d load_v4 -c "insert into sales (id, receipt_no, total, voided) values ('a','R-1',100,false),('b','R-2',100,true);
  insert into sale_items (sale_id, line_no, name, qty, unit_price) values ('a',1,'x',2,50);
  insert into cash_entries (id, direction, account_id, amount, ref_type) values ('e1','in','cash',100,'manual');" >/dev/null
if "${PSQL[@]}" -d load_v4 -f "$SCHEMA" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "upgrade v1-v4 (with sales) to current"; else bad "upgrade v1-v4 to current"; fi
if "${PSQL[@]}" -d load_v4 -f "$SCHEMA" 2>&1 | quiet; [ "${PIPESTATUS[0]}" = 0 ]; then ok "run again after the v4 upgrade"; else bad "run again after the v4 upgrade"; fi
kept=$("${PSQL[@]}" -d load_v4 -tA -c "select count(*) || '/' || sum(refunded_qty) || '/' || (select count(*) from cash_entries) || '/' || (select count(*) from refunds)
  || '/' || (select count(*) from sales where voided and voided_at is null) from sale_items")
[ "$kept" = "1/0/1/0/1" ] && ok "v4 rows kept, new columns filled ($kept)" || bad "v4 rows kept (got $kept)"

for mode in fresh upgraded upgraded-v4; do
  echo "Tests on a $mode schema"
  for t in "$HERE"/[0-9][0-9]_*.sql; do
    name="$(basename "$t")"
    db="t_$(echo "${name%%.*}" | tr -c 'a-z0-9_\n' '_')"
    if ! newdb "$db" "$mode"; then bad "$name (schema did not load)"; continue; fi
    case "$name" in *.empty.sql) ;; *) "${PSQL[@]}" -d "$db" -f "$HERE/seed.sql" >/dev/null || { bad "$name (seed)"; continue; } ;; esac
    out="$("${PSQL[@]}" -d "$db" -f "$t" 2>&1)"; code=$?
    n=$(grep -c 'NOTICE:  ok:' <<<"$out")
    if [ $code = 0 ] && ! grep -q 'FAILED' <<<"$out"; then ok "$name ($n checks)"
    else bad "$name"; grep -E 'FAILED|ERROR' <<<"$out" | head -5 | sed 's/^/        /'; fi
    [ -n "${VERBOSE:-}" ] && grep 'ok:' <<<"$out" | sed 's/.*NOTICE:  /        /'
  done
done

echo
if [ $fails = 0 ]; then echo "All schema tests passed."; else echo "$fails schema test(s) failed."; fi
exit $(( fails > 0 ))
