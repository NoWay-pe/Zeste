# Base Supabase

Projet Supabase en offre gratuite, région eu-west-1 (Irlande). L'appli l'appelle par l'API REST avec la clé publique
(`SB` dans `app.js`) ; tous les droits sont tenus par la base. Les scripts de `supabase/` décrivent la base à l'identique :
sur une base neuve, les lancer dans l'ordre ci-dessous dans Supabase › SQL Editor. Ils peuvent tous être relancés sans risque.

## Scripts, dans l'ordre

| Ordre | Script | Contenu |
| --- | --- | --- |
| 1 | `catalogue.sql` | Tables du catalogue (`recipes`, `ingredients`, `preps`, `collections`), `admins` et `is_admin()`, espace de stockage `photos` |
| 2 | `comptes.sql` | `profiles`, `user_data` (une ligne par compte et par section), `user_data_put()`, espace `user-photos` |
| 3 | `carnet.sql` | Section « carnet » de `user_data` |
| 4 | `conservation.sql` | Colonne `keep_days` des ingrédients et durées des préparations (anti-gaspi) |
| 5 | `party.sql` | Schéma `zeste_party` et fonctions `party_*` (demande `pg_cron`) |
| 6 | `suppression-compte.sql` | `delete_my_account()` |
| 7 | `securite.sql` | Corrections de l'Advisor de Supabase et liste des avertissements voulus |
| 8 | `photos-revue.sql` | Espace privé `photos-revue` (photos à vérifier, admins seulement) |
| 9 | `communaute.sql` | Nom affiché, `community_recipes`, demandes, signalements, `moderators`, fonctions `community_*` |
| 10 | `tendances.sql` | Table `trends` et `trends_compute()` |
| 11 | `inactifs.sql` | Schéma `zeste_compte` : avertissement et effacement des comptes inactifs (Vault, `pg_net`, Brevo) |

Scripts de données, déjà lancés sur la base en ligne et inutiles sur une base neuve qui reçoit le catalogue à jour :
`verrerie-glace.sql`, `verrerie-corrections.sql`, `volume-tablee.sql`.

`modeles-emails.md` : modèles des e-mails d'Auth (confirmation, mot de passe oublié, code de suppression), à coller dans
Authentication › Emails › Templates. Le reste de la mise en route d'Auth (SMTP Brevo, URL, limites) est dans [comptes.md](comptes.md).

## Principes de sécurité

- **RLS sur chaque table publiée par l'API.** Catalogue : lecture par tous, écriture par `is_admin()`. `user_data` et `profiles` :
  chaque compte ne voit et ne modifie que ses lignes ; droits par colonne sur `profiles` (un compte ne peut pas se donner le badge `verified`).
- **Schémas non publiés** (`zeste_party`, `zeste_compte`) : l'API ne les voit pas, tout passe par des fonctions
  `security definer` à `search_path` fixé, qui vérifient elles-mêmes qui appelle (`auth.uid()`, secret d'invité, rôle).
- `execute` révoqué par défaut sur les fonctions, puis donné seulement aux rôles qui en ont besoin : les fonctions d'invité de party
  à `anon`, les autres à `authenticated`. Les tâches de nuit (`trends_compute()`, `zeste_compte.run()`, ménages) ne sont pas appelables par l'API.
- Administrateurs : table `public.admins`, sans règle RLS (inaccessible par l'API), lue par `is_admin()`.
  Modérateurs : table `public.moderators`, lue par `is_moderator()`.
- Inscriptions anonymes coupées, `pg_graphql` désactivé.
- Secrets (clé API Brevo, clé secrète Supabase pour l'API Storage) rangés dans le Vault, jamais dans le dépôt.
- Avertissements de l'Advisor laissés exprès : listés et expliqués en tête de `securite.sql`.

## Tâches planifiées (pg_cron)

| Tâche | Heure (UTC) | Fonction |
| --- | --- | --- |
| `zeste-party-menage` | chaque heure, à la 7ᵉ minute | `zeste_party.gc()` : parties finies, journaux de plus de 48 h, codes faux de plus d'une heure |
| `zeste-inactifs` | 2 h 41 et 3 h 41 | `zeste_compte.run()` : avertissements et effacements des comptes inactifs |
| `zeste-tendances` | 3 h 17 | `trends_compute()` |
| `zeste-communaute-menage` | 4 h 23 | `community_gc()` : signalements et demandes traités depuis plus d'un an |

Sans `pg_cron`, l'appli marche quand même ; seul le ménage attend.

## Gestes d'administration

- Nommer un admin : `insert into public.admins (user_id) select id from auth.users where email = '…';`
- Nommer un modérateur : `insert into public.moderators (user_id) select id from auth.users where email = '…';`
- État des comptes inactifs sans rien envoyer : `select zeste_compte.status();`
- Changer le catalogue : par le mode admin de l'appli, ou par un script SQL lancé dans le SQL Editor (la clé publique ne peut pas écrire).

## Tester la base en local

`tests/party/run.sh` monte un Postgres local avec PostgREST et un `supabase-mini.sql` qui imite les rôles de Supabase, charge les
scripts (certains deux fois, pour vérifier qu'ils se relancent) et lance les tests de l'API. Voir [tests.md](tests.md).
