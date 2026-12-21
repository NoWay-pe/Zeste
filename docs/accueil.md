# Accueil des nouveaux venus


- Premier lancement d'un appareil neuf (`accueil.js`) : bienvenue, installation (dans le navigateur ; sur téléphone elle passe d'abord,
  car sur iPhone l'appli installée ne voit pas les données de Safari), grille de 24 bouteilles et ingrédients courants (`INTRO_BAR`)
  avec le compteur des recettes réalisables, compte facultatif. Plein écran sur téléphone, fenêtre au centre sur ordinateur.
  « Passer la présentation » à chaque étape. Pas de présentation sur un appareil qui a déjà des données, ni à l'ouverture d'un lien de
  recette ou d'invitation (elle attend le lancement suivant).
- Installation selon l'appareil (`installHow`) : fenêtre du système quand Chrome ou Edge la proposent ; sinon les gestes d'iPhone et iPad
  (Partager › Sur l'écran d'accueil, Ouvrir comme app web), d'Android (menu ⋮), de Samsung Internet (passer par Chrome), de Safari sur Mac
  (Fichier › Ajouter au Dock), de Chrome et Edge sur ordinateur ; Firefox sur ordinateur n'installe pas, ce qui est dit simplement.
- Astuces montrées une fois : Préparer (première fiche), filtres (premier passage dans le catalogue), party (accueil, à la 2ᵉ ouverture).
  Un seul rappel d'installation, à la 3ᵉ ouverture dans le navigateur. Données › À propos › « Revoir la présentation » remet tout à zéro.
- État de l'appareil, jamais synchronisé : `S.intro` (`done`, `opens`, `tips`) et `S.installDismissed`. « Tout effacer » garde `S.intro`.
- Tests automatiques : `localStorage['zeste.intro'] = 'off'` coupe présentation, astuces et rappel (les suites qui ne testent pas l'accueil le posent).
