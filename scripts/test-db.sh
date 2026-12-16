#!/usr/bin/env bash
# Aplica las migraciones en un Postgres desechable y prueba los permisos. Requiere podman o docker.
set -euo pipefail
cd "$(dirname "$0")/.."
engine=$(command -v podman || command -v docker)
name="raciones-db-test-$$"
trap '"$engine" rm -f "$name" >/dev/null 2>&1 || true' EXIT
"$engine" run -d --name "$name" -e POSTGRES_PASSWORD=test docker.io/library/postgres:17-alpine >/dev/null
psql() { "$engine" exec -i "$name" psql -q -U postgres -v ON_ERROR_STOP=1 "$@"; }
for _ in $(seq 60); do psql -h 127.0.0.1 -c 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
# lo mínimo de Supabase que usan las migraciones
psql <<'SQL'
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select jsonb_build_object('sub', auth.uid(), 'email', auth.uid() || '@ejemplo.test') $$;
grant usage on schema auth, public to anon, authenticated;
SQL
cat supabase/migrations/*.sql | psql -1
psql -t < supabase/tests.sql
