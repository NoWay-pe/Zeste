# Documentation de Zeste pour les développeurs

Cette documentation suit le code : elle se modifie dans la même pull request que la fonctionnalité qu'elle décrit.
Elle ne contient aucun secret (clés, mots de passe) : ceux-ci restent dans les réglages de Supabase, de Brevo et d'OVH.

## Pour commencer

- [Architecture](architecture.md) : fichiers, ordre de chargement, état `S`, stockage, vues, service worker, appels à Supabase.
- [Conventions](conventions.md) : versions, textes (jamais de tutoiement, « Zeste » avec un Z majuscule), unités, code, SQL, secrets.
- [Déploiement](deploiement.md) : publier une version, adresse du site et DNS, sauvegarde du catalogue.
- [Tests](tests.md) : suites de la base et de l'appli en situation.

## Fonctionnement

- [Données de l'appli](donnees.md) : appareil neuf, catalogue en ligne, « Ma version », Ma verrerie, mode admin.
- [Photos](photos.md) : recadrage, format en croix, licences, préparation de la 1.0.
- [Base Supabase](supabase.md) : scripts dans l'ordre, règles de sécurité, tâches planifiées, gestes d'administration.
- [Comptes](comptes.md) : connexion, synchronisation, suppression du compte, mise en route d'Auth, comptes inactifs.
- [Zeste party](party.md) : hôte, invités, vitrine, limites, fiche de la soirée.
- [Publications pour tous et tendances](communaute.md) : modération, signalements, calcul des tendances.
- [Accueil des nouveaux venus](accueil.md) : présentation, installation selon l'appareil, astuces.
- [Confidentialité et RGPD](rgpd/README.md) : page Confidentialité, [registre des traitements](rgpd/registre.md), [conduite en cas de fuite](rgpd/fuite.md).
