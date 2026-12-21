# Architecture

Zeste est une application web installable (PWA) écrite en JavaScript, HTML et CSS sans framework ni bibliothèque.
Le site est statique (GitHub Pages) ; la seule partie serveur est une base Supabase (Postgres, Auth, Storage),
appelée directement par l'appli à travers son API REST.

```
Navigateur (appli)                         Supabase (eu-west-1)
├─ index.html + scripts dans l'ordre       ├─ catalogue : recipes, ingredients, preps, collections (lecture publique)
├─ état S, gardé dans IndexedDB            ├─ comptes : profiles, user_data (RLS : chaque compte ses lignes)
├─ sw.js : hors ligne, mises à jour        ├─ zeste_party.* : party, par fonctions party_* seulement
└─ appels fetch vers /rest, /auth,         ├─ community_recipes, trends : publications et tendances
   /storage avec la clé publique           └─ zeste_compte.* : comptes inactifs (pg_cron, Brevo)
```

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page, balises Open Graph, chargement des scripts |
| `app.css` | Styles (téléphone et grand écran, thèmes clair et sombre) |
| `data.js` | Catalogue de secours : ingrédients, recettes, collections, préparations (`PREPS`), photos (`PHOTOS`, `PHOTO_STATUS`, `PHOTO_CREDITS`), `DATA_VERSION`, `PUBLIC_RELEASE` |
| `infos.js` | Fiches des ingrédients (origine, conservation, rôle en cocktail) |
| `compte.js` | Compte utilisateur, synchronisation des données perso, suppression du compte |
| `qr.js` | QR code du lien d'invitation (encodeur SVG intégré, sans bibliothèque) |
| `party.js` | Zeste party : hôte (lancer, vitrine, envies, « Servi ») et invités (lentille « Chez l'hôte ») |
| `fiche.js` | Fiche de la soirée et images à partager (`cardPalette()`, charte commune des fiches) |
| `proches.js` | Recettes proches : « Dans le même esprit » sur la fiche, « Pour vous » sur l'accueil |
| `prepa.js` | Mode préparation : la recette en grand, écran allumé, étapes à toucher |
| `gaspi.js` | Anti-gaspi du bar : dates d'ouverture, « À utiliser bientôt », pastilles ; contact (`ZESTE_CONTACT`) |
| `glace.js` | Liste de courses chiffrée (bouteilles, glace, agrumes) et repère de glace de la party |
| `carnet.js` | Carnet privé (ce qui a été préparé) et « Mon année Zeste » |
| `accueil.js` | Présentation au premier lancement, astuces, rappel d'installation |
| `communaute.js` | Publications pour tous, signalements, nom affiché, écran Modération, Conditions d'utilisation |
| `tendances.js` | Rangées « Les plus aimés » et « Préparés en ce moment » |
| `audience.js` | Mesure d'audience sans cookie (Umami Cloud, UE) |
| `app.js` | Cœur de l'appli : état, stockage, catalogue en ligne, vues, formulaire, verrerie, partage, événements |
| `sw.js` | Service worker : cache de l'appli (`VERSION`) et cache des photos (`photos-zeste`) |
| `manifest.webmanifest` | Nom, icônes, couleurs et captures de l'appli installée |
| `icons/`, `fonts/`, `photos/` | Icônes, polices hébergées sur le site (hors ligne), photos du catalogue |
| `supabase/` | Scripts SQL de la base et modèles des e-mails, voir [supabase.md](supabase.md) |
| `scripts/` | Sauvegarde du catalogue, captures du manifeste |
| `tests/` | Tests de la base et de l'appli en situation, voir [tests.md](tests.md) |
| `.github/workflows/` | Sauvegarde hebdomadaire du catalogue |

## Chargement

Les scripts sont des fichiers classiques (pas de modules ES), chargés dans l'ordre d'`index.html` et partageant la portée globale :
`data.js` et `infos.js` d'abord (constantes du catalogue), puis les fichiers de fonctionnalités, et `app.js` en dernier, qui lance l'appli.
Un fichier de fonctionnalité ne fait donc que déclarer des fonctions et des constantes ; il peut appeler celles d'`app.js` au moment
où elles servent, pas au chargement.

Ajouter un fichier : la balise `<script>` dans `index.html` (avant `app.js`) **et** son nom dans `ASSETS` de `sw.js`,
sinon l'appli installée ne le trouve pas hors ligne.

## État et stockage

- `S` : toutes les données de l'appareil (bar `owned`, ingrédients `ings`, recettes `recipes`, listes, étoiles, avis, préparations,
  collections, courses, verrerie, carnet, réglages…). Créé par `seed()` sur un appareil neuf, lu par `load()`, enregistré par `save()`.
- `save()` regroupe les écritures (250 ms) dans IndexedDB (base `zeste`, magasin `kv`) et prévient la synchronisation du compte
  (`accSchedule()`) et la vitrine de la party (`partySchedule()`). Toujours passer par `save()` après une modification de `S`.
- D'autres clés d'IndexedDB gardent ce qui vient du serveur : `catalog` (dernier catalogue reçu), `community`, `trends`.
- `UI` : état de l'interface (vue, recherche, filtres, onglets), jamais enregistré.
- Chez un invité de party, `S` est un Proxy (« lentille ») qui montre les données de l'hôte ; `realS()` donne les vraies données.
  Les écrans Données, courses et formulaires retirent la lentille (`partyExitLens()`).

## Vues et navigation

- `render()` (`app.js`) redessine la vue `UI.view` dans `#view` : `home`, `catalogue`, `bar`, `lists`, `shop`, `data`,
  et sous Données : `about`, `privacy`, `terms`, `mod`. Les fiches (recette, ingrédient, collection, formulaire) s'ouvrent
  dans une feuille (`sheetState`).
- Chaque écran et chaque fiche ouverte est une entrée de l'historique (`pushNav`, `replaceNav`) : le bouton « retour » du téléphone
  revient à l'écran précédent, et ne quitte l'appli que depuis l'accueil.
- Liens partagés : `#/recette/<id>` (lu par `openLinked` dans `app.js`) et `#/party/<jeton>` (lien d'invitation, lu par `party.js`),
  retirés de l'adresse aussitôt lus.
- Les clics passent par un écouteur délégué (`data-act` sur les boutons), dans la partie « événements » d'`app.js`.

## Appels à Supabase

- Adresse et clé publique dans `SB` (`app.js`). La clé « publishable » est publique par nature : elle ne donne que les droits
  accordés par les règles de la base. **Aucune clé secrète ne doit entrer dans le dépôt.**
- `sbGet()` lit sans compte (catalogue, publications, tendances) ; `sbAuthed()` ajoute le jeton du compte connecté.
- Le catalogue n'est retéléchargé que si son empreinte change (dernière modification et nombre de lignes de chaque table).
- Les droits sont toujours vérifiés par la base (RLS, fonctions `security definer`), jamais seulement par l'appli.

## Hors ligne et mises à jour

`sw.js` met en cache tous les fichiers de `ASSETS` à l'installation, sous le nom `VERSION`. Changer `VERSION` crée un nouveau cache :
l'appli prend la nouvelle version d'elle-même dans les 20 premières secondes après l'ouverture (rien d'entamé), sinon elle affiche
« Une nouvelle version de Zeste est prête », dont le bouton envoie `SKIP_WAITING` au nouveau service worker.
Les photos (dossier `photos/` et stockage Supabase) ont leur propre cache, `photos-zeste`, gardé d'une version à l'autre.
