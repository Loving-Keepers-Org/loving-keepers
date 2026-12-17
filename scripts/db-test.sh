#!/usr/bin/env bash
# Runs the pgTAP tests in supabase/tests against the linked project (pnpm db:test).
#
# Why not plain `supabase test db --linked`: the CLI signs in with a temporary role
# (cli_login_postgres) that is a member of postgres but does not inherit its privileges, so it
# cannot use the extensions schema where pgTAP lives, and every file fails at `select plan(...)`.
# This runs copies of the tests that first switch to postgres (and return to it where a test
# says `reset role`), with extensions on the search path. The test files themselves are unchanged.
#
# Each test file runs in a transaction that ends in rollback, so nothing it creates is kept.
# Needs Docker running (the CLI runs pg_prove in a container).
#
# Usage: pnpm db:test                                   all tests
#        pnpm db:test supabase/tests/payments.test.sql  only the files named
set -euo pipefail

cd "$(dirname "$0")/.."

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker Desktop, then run this again." >&2
  exit 1
fi

if [ "$#" -gt 0 ]; then
  files=("$@")
else
  files=(supabase/tests/*.test.sql)
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

for f in "${files[@]}"; do
  {
    echo 'set role postgres;'
    echo 'set search_path = "$user", public, extensions;'
    sed -E 's/^([[:space:]]*)reset role;/\1set role postgres;/' "$f"
  } >"$tmp/$(basename "$f")"
done

supabase test db --linked "$tmp"/*.test.sql
