# Déploiement

Zeste est un site statique publié par GitHub Pages à partir de la branche `main`. Le dépôt garde les sources lisibles : une éventuelle
étape de préparation des fichiers (minification) se fait au moment du déploiement, jamais dans les fichiers du dépôt.

## Publier une nouvelle version

1. Modifier les fichiers.
2. Dans `sw.js`, changer `VERSION` (par exemple `zeste-0.15.1`), et `APP_VERSION` dans `app.js`.
   Numérotation : versions 0.x pendant le développement ; la 1.0 sera la première mise en ligne publique.
   Si les recettes ou ingrédients de départ changent, augmenter `DATA_VERSION` dans `data.js` : les appareils récupèrent alors les nouveautés sans toucher aux recettes modifiées par l'utilisateur.
3. Pousser sur la branche `main`. GitHub Pages met le site à jour en une minute environ.

Les appareils qui ont déjà l'appli affichent alors « Une nouvelle version de Zeste est prête », avec un bouton pour mettre à jour.

## Adresse du site

Zeste est servi par GitHub Pages sur `https://zeste-cocktail.fr/` (domaine chez OVH), en remplacement de `noway-pe.github.io/Zeste/`.
La bascule a été faite le 9 décembre 2026, en deux temps, car les données de l'appareil sont liées à l'adresse du site et ne la suivent pas :
1. Version avec le bandeau « Zeste déménage » (affiché seulement sur l'ancienne adresse) : chacun ouvre l'appli, la met à jour et se connecte à un compte.
2. Fichier `CNAME` (contenu : `zeste-cocktail.fr`) à la racine, une fois la zone DNS OVH en place : GitHub Pages sert alors le domaine
   et redirige l'ancienne adresse. L'appli déjà installée tourne encore depuis son cache sur l'ancienne adresse (bandeau compris) :
   elle est à réinstaller depuis la nouvelle.

Zone DNS OVH : 4 entrées A sur le domaine nu (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`),
4 entrées AAAA (`2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`), `www` en CNAME vers `noway-pe.github.io.`
Dans la zone OVH, ne pas toucher aux entrées MX (boîte contact@), aux entrées de Brevo (authentification du domaine d'envoi) ni à DNSSEC.
Supabase › Authentication › URL Configuration : Site URL `https://zeste-cocktail.fr/`, et les deux adresses dans les Redirect URLs.

## Sauvegarde du catalogue

- Sauvegarde du catalogue : l'offre gratuite de Supabase n'en fait aucune. Chaque lundi, GitHub Actions copie les quatre tables du catalogue
  (une ligne JSON par entrée) et les photos rangées dans l'espace `photos` sur la branche `sauvegardes`, seulement si quelque chose a changé.
  Lecture avec la clé publique, comme l'appli : aucun secret, aucune donnée perso. Une sauvegarde à la demande : Actions › Sauvegarde du catalogue › Run workflow.

## Vérifier une mise en ligne

- `https://zeste-cocktail.fr/sw.js` doit montrer la nouvelle `VERSION`.
- Ouvrir l'appli installée : le message « Une nouvelle version de Zeste est prête » apparaît ; après la mise à jour, Données › À propos affiche `APP_VERSION`.
- Un script SQL lié à la version (voir l'en-tête du script, « à lancer avant de mettre en ligne la 0.xx ») doit avoir été lancé dans Supabase **avant** de pousser sur `main`.
