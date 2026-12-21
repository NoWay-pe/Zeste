#!/usr/bin/env bash
# Zeste : construit la copie du site mise en ligne, avec le JavaScript et le CSS minifiés.
# Les fichiers du dépôt ne sont pas touchés : seule la copie (dossier _site par défaut) est minifiée.
# Utilisé par le workflow « Mise en ligne » ; peut aussi se lancer à la main pour vérifier le résultat :
#   scripts/construire-site.sh [dossier]
# Aucune carte source (source map) n'est produite : le site en ligne ne renvoie pas au code lisible.
# Les noms de premier niveau (APP_VERSION, VERSION de sw.js, fonctions partagées entre fichiers) sont gardés tels quels :
# esbuild ne les renomme pas hors module, et les fichiers se partagent ces noms.
set -euo pipefail

ESBUILD_VERSION=0.28.2
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
SORTIE="${1:-$RACINE/_site}"
case "$SORTIE" in /*) ;; *) SORTIE="$PWD/$SORTIE" ;; esac
[ "$SORTIE" != "$RACINE" ] || { echo "Le dossier de sortie ne peut pas être la racine du dépôt." >&2; exit 1; }

rm -rf "$SORTIE"
mkdir -p "$SORTIE"

# Copie du site, sans ce qui ne sert qu'au développement (non chargé par l'appli).
tar -C "$RACINE" -cf - \
  --exclude=./.git --exclude=./.github --exclude=./_site --exclude=./node_modules \
  --exclude=./tests --exclude=./scripts --exclude=./supabase --exclude=./docs \
  --exclude=./README.md --exclude=./LICENSE \
  . | tar -C "$SORTIE" -xf -

# Mention de droits en tête de chaque fichier minifié.
BANDEAU="/* Zeste, https://zeste-cocktail.fr. © $(date -u +%Y) Noé PERRIER, tous droits réservés. Reproduction et réutilisation interdites sans autorisation écrite (contact@zeste-cocktail.fr). */"

ESBUILD=(npx --yes "esbuild@$ESBUILD_VERSION")
JS=()
for f in "$SORTIE"/*.js; do JS+=("$f"); done
# --charset=utf8 : garde les accents tels quels (sinon \u00e9, plus lourd). Pas de --target : le code n'est pas réécrit pour d'anciens navigateurs.
"${ESBUILD[@]}" "${JS[@]}" --minify --charset=utf8 --legal-comments=none \
  --banner:js="$BANDEAU" --outdir="$SORTIE" --allow-overwrite --log-level=warning
"${ESBUILD[@]}" "$SORTIE/app.css" --minify --charset=utf8 --legal-comments=none \
  --banner:css="$BANDEAU" --outfile="$SORTIE/app.css" --allow-overwrite --log-level=warning

# Garde-fous : les numéros de version doivent survivre à la minification (mises à jour de l'appli).
grep -q "APP_VERSION=" "$SORTIE/app.js" || { echo "APP_VERSION absent de app.js minifié." >&2; exit 1; }
grep -q "VERSION=\"zeste-" "$SORTIE/sw.js" || { echo "VERSION absente de sw.js minifié." >&2; exit 1; }
[ -f "$SORTIE/CNAME" ] || { echo "CNAME absent du site." >&2; exit 1; }
[ -f "$SORTIE/fonts/OFL.txt" ] || { echo "fonts/OFL.txt (licence des polices) absent du site." >&2; exit 1; }
# Chaque fichier gardé hors ligne par sw.js (ASSETS) doit être publié, sinon l'installation du service worker échoue.
for a in $(grep -o "'[^']*'\|\"[^\"]*\"" "$RACINE/sw.js" | tr -d "'\"" | grep -E '\.(html|css|js|webmanifest|svg|png|woff2)$'); do
  [ -f "$SORTIE/$a" ] || { echo "$a (listé dans sw.js) absent du site." >&2; exit 1; }
done
if ls "$SORTIE"/*.map >/dev/null 2>&1; then echo "Carte source trouvée : elle ne doit pas être publiée." >&2; exit 1; fi

avant=$(cd "$RACINE" && cat ./*.js app.css | wc -c)
apres=$(cat "$SORTIE"/*.js "$SORTIE/app.css" | wc -c)
echo "Site construit dans $SORTIE : JS et CSS $((avant / 1024)) Ko → $((apres / 1024)) Ko."
