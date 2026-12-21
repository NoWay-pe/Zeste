# Conventions

Règles à suivre pour toute modification de Zeste. Elles viennent des décisions de l'éditeur et s'appliquent au code, aux textes
de l'appli, aux e-mails et aux scripts SQL.

## Versions

À chaque mise en ligne, changer **les deux** :

- `APP_VERSION` dans `app.js` (ex. `0.72.4`), affichée dans Données › À propos et dans « Signaler un problème » ;
- `VERSION` dans `sw.js` (ex. `zeste-0.72.4`), qui déclenche la mise à jour des appareils. Sans ce changement, les appareils
  gardent l'ancienne version en cache.

Les deux numéros sont identiques. Versions 0.x pendant le développement : le dernier chiffre pour une correction, celui du milieu
pour une nouveauté ; la 1.0 sera la première mise en ligne publique.

`DATA_VERSION` (`data.js`) n'augmente que si le catalogue de secours change (recettes, ingrédients, collections, `PUBLIC_RELEASE`) :
les appareils récupèrent alors les nouveautés sans toucher aux recettes que l'utilisateur a modifiées.

Un nouveau fichier JavaScript se déclare dans `index.html` (avant `app.js`) et dans `ASSETS` de `sw.js`.

## Textes de l'appli et des e-mails

- **Jamais de tutoiement.** Le style est impersonnel, à l'infinitif ou au nom : « Saisir le code », « Choisir un nouveau mot de passe »,
  « Ajouter aux courses ». La même règle vaut pour les e-mails (`supabase/modeles-emails.md`) et les pages légales.
- **« Zeste » s'écrit toujours avec un Z majuscule**, y compris le zeste d'agrume (« Exprimer un Zeste de citron »).
  Les textes du catalogue sont corrigés à l'affichage par `zZ()` (`app.js`) sans toucher aux données ; « zester » et « zesteur »
  restent en minuscule. Dans un nouveau texte, écrire « Zeste » directement.
- Le rôle de modération s'appelle « modérateur » (jamais d'abréviation).
- Français soigné : espaces avant `:` `;` `?` `!`, guillemets « », apostrophe droite `'` dans le code, nombres décimaux avec une virgule (`fr()`).
- Chaque écran porte la mention « L'abus d'alcool est dangereux pour la santé. À consommer avec modération. » (`legalHTML()`).

## Unités

- Affichage en unités SI : **mL, cL, L** (L majuscule). `UNIT_LBL` (`app.js`) fait la conversion d'affichage.
- Les données gardent les valeurs internes `ml` et `cl` (minuscules) : ne pas les changer dans la base ni dans `data.js`.
- `oz` et `cup` ne sont que des unités de saisie, converties en mL.
- Unité « Zeste » : valeur interne `zeste`, l'ingrédient est le fruit entier (ex. `pamplemousse-entier`), la fiche affiche
  « 1 Zeste de pamplemousse » (`rowName`, `zDe`). Toujours un nombre entier, au moins 1.

## Code

- JavaScript sans framework ni dépendance. Le dépôt garde des sources lisibles ; une minification éventuelle se fait au déploiement.
- Tout texte venu de l'utilisateur, d'un invité, d'une publication ou de la base passe par `esc()` avant d'entrer dans du HTML.
  Une photo n'est affichée que si `okPhoto()` reconnaît son adresse. Ce qui vient d'un autre appareil (vitrine de party,
  publications) est vérifié champ par champ avant affichage.
- Les droits se vérifient dans la base (RLS, droits par colonne, fonctions `security definer` avec `set search_path`),
  jamais seulement dans l'appli.
- Sobriété : peu de requêtes et des réponses courtes (empreintes, réponses « rien de neuf » de quelques octets), pas d'interrogation
  appli fermée ou en arrière-plan, photos compressées et mises en cache. Supabase est en offre gratuite, et la batterie des téléphones compte.
- Hors ligne d'abord : toute fonctionnalité doit marcher sans réseau, ou dire clairement qu'elle a besoin d'une connexion.
- Commentaires en français, qui disent pourquoi, au-dessus du code concerné.
- Tester en situation (téléphone et ordinateur, thèmes clair et sombre) avant de proposer une modification : voir [tests.md](tests.md).

## Scripts SQL

- Un script par fonctionnalité dans `supabase/`, avec en tête : ce qu'il fait, la version de l'appli qui en a besoin, l'ordre
  de lancement, et « Peut être relancé sans risque ».
- Scripts relançables : `create … if not exists`, `create or replace`, `drop policy if exists` avant `create policy`.
- Toute nouvelle table a ses règles RLS ; toute fonction `security definer` révoque les droits par défaut puis ne donne `execute`
  qu'aux rôles qui en ont besoin (`anon`, `authenticated`).
- Un script lié à une version se lance dans Supabase **avant** la mise en ligne de cette version.

## Secrets et données perso

- Jamais de secret dans le dépôt : clé secrète Supabase, clé API Brevo, mots de passe SMTP restent dans le Vault de Supabase
  ou dans les réglages des services. Seule la clé publique (`sb_publishable_…`) apparaît dans le code.
- Les tests et captures n'utilisent que des données inventées.
- Toute nouvelle donnée collectée se déclare dans la page Confidentialité (`renderPrivacy`) et dans `docs/rgpd/registre.md`.
