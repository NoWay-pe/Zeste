# Tests de la Zeste party (base de données)

`api.test.mjs` vérifie `supabase/party.sql` à travers l'API, comme l'appli : droits, limite d'essais du code court,
arrivées, envies, « Servi », fin de party, nettoyage et tailles des réponses.

Il faut un Postgres local (16 ou plus, avec pgcrypto), PostgREST 12 (la version de Supabase) et Node 18 ou plus.
`supabase-mini.sql` imite le strict nécessaire de Supabase (rôles `anon` et `authenticated`, `auth.uid()`, droits par défaut sur `public`).

```sh
# Postgres de test, une fois : initdb -D /tmp/pg/data -U postgres --auth=trust
# puis : pg_ctl -D /tmp/pg/data -o "-p 54329 -k /tmp/pg" start
POSTGREST=/chemin/vers/postgrest tests/party/run.sh
```

Le script recrée la base `zt` à chaque lancement et y charge `comptes.sql` puis `party.sql` (deux fois, pour vérifier qu'il se relance sans erreur).
