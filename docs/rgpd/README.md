# Confidentialité et RGPD


- Page **Confidentialité** (`renderPrivacy` dans `app.js`, lien en bas de chaque écran et sous le formulaire de compte) : les informations
  de l'article 13 du RGPD (responsable, données sans et avec compte, party, bases légales, prestataires et lieux, durées, droits, CNIL).
  Elle décrit ce que fait l'appli : à mettre à jour avec chaque nouveau traitement, comme `docs/rgpd/registre.md`.
- `docs/rgpd/registre.md` : registre des traitements (modèle CNIL) ; `docs/rgpd/fuite.md` : conduite à tenir en cas de fuite de données.
- « Signaler un problème » (Données › À propos, Mentions légales) : un e-mail pré-rempli vers `ZESTE_CONTACT` (`gaspi.js`) avec la version,
  le mode (installée ou navigateur), la taille d'écran et le navigateur. Aucun outil de suivi d'erreurs : ce serait un traceur tiers.
- Aperçu des liens : balises Open Graph dans `index.html`, image `icons/og.png` (1200 × 630).
- Fenêtre « Installer » (Android, ordinateur) : captures `icons/captures/` déclarées dans `screenshots` du manifeste, refaites par
  `scripts/captures-manifeste.mjs` (version publique imitée, photos sans crédit à afficher seulement : faites pour Zeste ou licence Unsplash).
