# Zeste Cocktails

Un carnet de cocktails : un catalogue de classiques, ses propres créations avec photo, son bar, et ce qu'il permet de préparer.

**[zeste-cocktail.fr](https://zeste-cocktail.fr/)**

Zeste est une application web installable (PWA). Elle fonctionne hors ligne et garde les données de l'utilisateur sur l'appareil,
dans le navigateur. Sans compte, rien n'est envoyé en ligne ; avec un compte (facultatif), les données perso sont aussi synchronisées
entre les appareils. Le catalogue de départ est lu dans une base Supabase.

## Ce que fait l'appli

- **Catalogue** : classiques, Cocktails Zeste et créations publiées par les membres, avec recherche et filtres (goût, alcool de base,
  méthode, verre, ingrédients…), fiches détaillées et recettes proches.
- **Mon bar** : bouteilles et ingrédients en stock, recettes réalisables (avec substitutions), préparations maison, Ma verrerie
  (les recettes s'ajustent à la contenance des verres), dates d'ouverture et rappel « À utiliser bientôt ».
- **Créations** : formulaire de recette avec photo recadrée, « Ma version » d'une recette du catalogue, publication pour tous après modération.
- **Listes** : listes perso, collections, carnet de ce qui a été préparé, liste de courses chiffrée (bouteilles, glace, agrumes).
- **Mode préparation** : la recette en grand, écran allumé, étapes à toucher.
- **Zeste party** : un hôte montre son bar à ses invités (lien ou QR code, sans compte pour eux), qui lui envoient leurs envies ;
  fiche de la soirée à partager à la fin.
- **Compte facultatif** : synchronisation entre appareils, suppression du compte confirmée par un code e-mail.
- Thèmes clair et sombre, téléphone et ordinateur, hors ligne.

## Technique en bref

- JavaScript, HTML et CSS sans framework ni dépendance, publiés sur GitHub Pages par le workflow « Mise en ligne » à chaque poussée sur `main`
  (copie minifiée, sources du dépôt inchangées).
- Données de l'appareil dans IndexedDB ; service worker pour le hors ligne et les mises à jour.
- Supabase (Postgres, Auth, Storage, région UE) pour le catalogue, les comptes, la party et les publications ;
  droits tenus par la base (RLS, fonctions `security definer`). E-mails envoyés par Brevo.
- Mesure d'audience sans cookie (Umami Cloud, UE).

## Lancer l'appli en local

Aucune installation : servir le dossier avec n'importe quel serveur statique, puis ouvrir l'adresse dans le navigateur.

```sh
python3 -m http.server 8000
# puis http://localhost:8000/
```

L'appli locale lit le catalogue de la vraie base (lecture publique). Pour essayer les comptes, la party ou la modération,
passer par les tests, qui montent une base locale : voir [docs/tests.md](docs/tests.md).

## Documentation

La documentation pour les développeurs est dans [`docs/`](docs/README.md) :

- [Architecture](docs/architecture.md) et [conventions](docs/conventions.md) (versions, textes, unités, sécurité) ;
- [déploiement](docs/deploiement.md), [base Supabase](docs/supabase.md), [tests](docs/tests.md) ;
- fonctionnement détaillé : [données](docs/donnees.md), [photos](docs/photos.md), [comptes](docs/comptes.md),
  [Zeste party](docs/party.md), [publications et tendances](docs/communaute.md), [accueil](docs/accueil.md),
  [confidentialité et RGPD](docs/rgpd/README.md).

## Publier une version (rappel)

1. Changer `APP_VERSION` dans `app.js` **et** `VERSION` dans `sw.js` (même numéro).
2. Lancer d'abord dans Supabase les scripts SQL dont la version a besoin.
3. Fusionner sur `main` : le workflow « Mise en ligne » publie le site en deux minutes environ, et les appareils proposent la mise à jour.

Détails dans [docs/deploiement.md](docs/deploiement.md).

## Licence

© Noé PERRIER. Tous droits réservés : le code, les textes, les recettes, les illustrations et les photos de Zeste ne peuvent être
copiés, modifiés ni réutilisés sans autorisation écrite (voir le fichier `LICENSE`). Les photos sous licence libre gardent leur
propre licence, indiquée dans l'appli (page Mentions légales).

Contact : contact@zeste-cocktail.fr

L'abus d'alcool est dangereux pour la santé. À consommer avec modération.
