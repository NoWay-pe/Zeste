# Tests

Pas de dépendance dans le dépôt : chaque suite dit ce qu'il faut installer à part (Postgres, PostgREST, Playwright, jsQR).
Les tests en navigateur servent eux-mêmes le dépôt sur un port local et imitent Supabase quand ils n'ont pas besoin de la vraie base.
Ils n'utilisent que des données inventées et ne touchent jamais la base en ligne.

| Dossier | Ce qui est vérifié | Lancement | Détails |
| --- | --- | --- | --- |
| `tests/party/` | Scripts SQL à travers PostgREST (party, comptes, suppression, sécurité, communauté, tendances, inactifs), puis l'appli en situation avec plusieurs navigateurs (party, compte, communauté, tendances) | `run.sh`, puis `e2e.sh` | [README](../tests/party/README.md) |
| `tests/nouveautes/` | Fonctionnalités de l'appli dans Chrome : recettes proches, mode préparation, anti-gaspi, courses, carnet, appareil neuf, pages légales, accueil, mots de passe, recadrage, unité Zeste… | `node tests/nouveautes/<suite>.mjs` | [README](../tests/nouveautes/README.md) |
| `tests/qr/` | Chaque QR code de `qr.js` relu par un décodeur indépendant (jsQR) | `node tests/qr/qr.test.mjs` | [README](../tests/qr/README.md) |

## Mise en place type (Linux)

```sh
# Postgres 16 local
initdb -D /tmp/pg/data -U postgres --auth=trust
pg_ctl -D /tmp/pg/data -o "-p 54329 -k /tmp/pg" start
# PostgREST 12 (version de Supabase) : binaire des « releases » GitHub de PostgREST
# Playwright et Chrome
npm i --prefix /tmp/pw playwright

POSTGREST=/chemin/vers/postgrest tests/party/run.sh
POSTGREST=/chemin/vers/postgrest PLAYWRIGHT=/tmp/pw/node_modules/playwright tests/party/e2e.sh
PLAYWRIGHT=/tmp/pw/node_modules/playwright node tests/nouveautes/e2e.mjs
```

## Habitudes

- Une nouveauté arrive avec sa suite (ou ses vérifications dans une suite existante), décrite dans le README du dossier.
- Vérifier aussi à l'œil : téléphone et ordinateur, thème clair et sombre. Les suites enregistrent des captures dans `$OUT`.
- Les suites qui ne testent pas l'accueil posent `localStorage['zeste.intro'] = 'off'` pour couper la présentation.
- Un script SQL nouveau ou modifié s'ajoute à `run.sh` et `e2e.sh`, chargé deux fois s'il doit pouvoir être relancé.
