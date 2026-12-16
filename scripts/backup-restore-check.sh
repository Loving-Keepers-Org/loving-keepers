#!/usr/bin/env bash
# Backup and restore check: takes a full dump of the live database (our schemas plus Supabase's auth
# and storage records), restores it into a throwaway Postgres on this machine, and checks every table
# came back with the same number of rows. Run it before launch and after big migrations.
#
#   SUPABASE_DB_URL='postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres' \
#     scripts/backup-restore-check.sh
#
# SUPABASE_DB_URL: Supabase dashboard > Connect > Session pooler. Keep it in .env.local, never in git.
# Needs PostgreSQL 17 client tools (PG_BIN, default /Library/PostgreSQL/17/bin). The dump holds personal
# data: it is written to a private temporary folder and deleted when the script ends, pass or fail.
set -euo pipefail

: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL (session pooler connection string)}"
PG_BIN=${PG_BIN:-/Library/PostgreSQL/17/bin}
SCHEMAS=(public private auth storage)
PORT=${RESTORE_PORT:-54398}

WORK=$(mktemp -d)
chmod 700 "$WORK"
cleanup() {
  "$PG_BIN/pg_ctl" -D "$WORK/data" stop -m immediate >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

echo "1. Dumping ${SCHEMAS[*]}"
args=()
for s in "${SCHEMAS[@]}"; do args+=(-n "$s"); done
"$PG_BIN/pg_dump" "$SUPABASE_DB_URL" -Fc --no-owner --no-acl "${args[@]}" -f "$WORK/backup.dump"
echo "   $(du -h "$WORK/backup.dump" | cut -f1) written"

echo "2. Restoring into a throwaway Postgres"
"$PG_BIN/initdb" -D "$WORK/data" -U postgres --auth=trust >/dev/null
"$PG_BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK" -l "$WORK/pg.log" start -w >/dev/null
R=("$PG_BIN/psql" -h "$WORK" -p "$PORT" -U postgres -X -q -v ON_ERROR_STOP=1)
"${R[@]}" -d postgres -c "create database restored" >/dev/null
# The Supabase roles and extension schema the dump refers to.
"${R[@]}" -d restored <<'SQL' >/dev/null
do $$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','authenticator','supabase_admin','supabase_auth_admin','supabase_storage_admin','dashboard_user','pgbouncer'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
SQL
set +e
"$PG_BIN/pg_restore" -h "$WORK" -p "$PORT" -U postgres -d restored --no-owner --no-acl "$WORK/backup.dump" 2>"$WORK/restore.log"
set -e
# "schema public already exists" is expected: every new database has it.
grep -A1 "^pg_restore: error" "$WORK/restore.log" | grep -v -- "^--$" | paste - - | grep -v 'schema "public" already exists' > "$WORK/errors.log" || true
errors=$(wc -l < "$WORK/errors.log" | tr -d ' ')

echo "3. Comparing row counts"
count_sql="select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where c.relkind in ('r','p') and n.nspname in ('public','private','auth','storage') order by 1"
tables=$("$PG_BIN/psql" "$SUPABASE_DB_URL" -X -At -c "$count_sql")
ok=0; bad=0
for t in $tables; do
  src=$("$PG_BIN/psql" "$SUPABASE_DB_URL" -X -At -c "select count(*) from $t")
  dst=$("${R[@]}" -d restored -At -c "select count(*) from $t" 2>/dev/null || echo "missing")
  if [ "$src" = "$dst" ]; then ok=$((ok + 1)); else bad=$((bad + 1)); echo "   DIFFERENT $t: live $src, restored $dst"; fi
done

echo
echo "Tables matching: $ok, different: $bad, restore errors: $errors"
if [ "$errors" -gt 0 ]; then echo "Restore errors (first 10):"; head -10 "$WORK/errors.log"; fi
[ "$bad" -eq 0 ] && echo "PASS: the backup restores with every row." || { echo "FAIL"; exit 1; }
