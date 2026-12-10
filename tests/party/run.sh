#!/bin/sh
# Tests de supabase/party.sql et suppression-compte.sql sur un Postgres local (16 ou plus) avec PostgREST (12, comme Supabase).
# Variables : PGHOST, PGPORT (Postgres, défaut /tmp/pg et 54329), POSTGREST (chemin du binaire), API_PORT (défaut 54330).
set -e
cd "$(dirname "$0")/../.."
PGHOST=${PGHOST:-/tmp/pg}; PGPORT=${PGPORT:-54329}; API_PORT=${API_PORT:-54330}; POSTGREST=${POSTGREST:-postgrest}
P="psql -h $PGHOST -p $PGPORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists zt" -c "create database zt" >/dev/null
$P -d zt -f tests/party/supabase-mini.sql >/dev/null 2>&1
$P -d zt -f supabase/catalogue.sql >/dev/null 2>&1
$P -d zt -f supabase/catalogue.sql >/dev/null 2>&1   # relançable aussi
$P -d zt -f supabase/comptes.sql >/dev/null 2>&1
$P -d zt -f supabase/carnet.sql >/dev/null 2>&1
$P -d zt -f supabase/carnet.sql >/dev/null 2>&1
$P -d zt -f supabase/party.sql >/dev/null 2>&1
$P -d zt -f supabase/party.sql >/dev/null 2>&1   # le script doit pouvoir être relancé
$P -d zt -f supabase/suppression-compte.sql >/dev/null 2>&1
$P -d zt -f supabase/suppression-compte.sql >/dev/null 2>&1
$P -d zt -f supabase/securite.sql >/dev/null 2>&1
$P -d zt -f supabase/photos-revue.sql >/dev/null 2>&1
$P -d zt -f supabase/communaute.sql >/dev/null 2>&1
$P -d zt -f supabase/communaute.sql >/dev/null 2>&1   # relançable
$P -d zt -f supabase/tendances.sql >/dev/null 2>&1
$P -d zt -f supabase/tendances.sql >/dev/null 2>&1   # relançable
$P -d zt -f supabase/securite.sql >/dev/null 2>&1
$P -d zt -f tests/party/net-vault-mini.sql >/dev/null 2>&1
$P -d zt -f supabase/inactifs.sql >/dev/null 2>&1
$P -d zt -f supabase/inactifs.sql >/dev/null 2>&1   # relançable
CONF=$(mktemp)
cat > "$CONF" <<CONFEOF
db-uri = "postgres://authenticator@localhost:$PGPORT/zt"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "zeste-test-secret-zeste-test-secret-0123456789"
server-port = $API_PORT
CONFEOF
$POSTGREST "$CONF" >/tmp/zeste-postgrest.log 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; rm -f "$CONF"' EXIT
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s "localhost:$API_PORT/" >/dev/null 2>&1 && break; sleep 0.5; done
API="http://localhost:$API_PORT" PSQL="psql -h $PGHOST -p $PGPORT -U postgres -d zt" node tests/party/api.test.mjs
API="http://localhost:$API_PORT" PSQL="psql -h $PGHOST -p $PGPORT -U postgres -d zt" node tests/party/compte.test.mjs
API="http://localhost:$API_PORT" PSQL="psql -h $PGHOST -p $PGPORT -U postgres -d zt" node tests/party/securite.test.mjs
API="http://localhost:$API_PORT" PSQL="psql -h $PGHOST -p $PGPORT -U postgres -d zt" node tests/party/communaute.test.mjs
API="http://localhost:$API_PORT" PSQL="psql -h $PGHOST -p $PGPORT -U postgres -d zt" node tests/party/tendances.test.mjs
API="http://localhost:$API_PORT" PSQL="psql -h $PGHOST -p $PGPORT -U postgres -d zt" node tests/party/inactifs.test.mjs
