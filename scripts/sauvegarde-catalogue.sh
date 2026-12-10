#!/bin/sh
# Zeste : copie du catalogue en ligne (recettes, ingrédients, collections, préparations) et des photos rangées dans la base.
# Lit la base comme l'appli, avec la clé publique (lecture seule) : aucun secret, aucune donnée perso.
# Usage : scripts/sauvegarde-catalogue.sh <dossier de destination>
set -eu
DEST=${1:?dossier de destination}
mkdir -p "$DEST/photos"
# Adresse et clé publique : lues dans app.js, pour ne les écrire qu'à un endroit.
URL=$(sed -n "s/^const SB = { url: '\([^']*\)'.*/\1/p" app.js)
KEY=$(sed -n "s/^const SB = .*key: '\([^']*\)'.*/\1/p" app.js)
[ -n "$URL" ] && [ -n "$KEY" ] || { echo "Adresse ou clé introuvable dans app.js" >&2; exit 1; }
for T in ingredients recipes collections preps; do
  curl -sSf --retry 3 "$URL/rest/v1/$T?select=*&order=id" -H "apikey: $KEY" -o "$DEST/$T.tmp"
  # Tri des clés et une ligne par entrée : un changement ne touche que sa ligne dans l'historique.
  jq -S -c '.[]' "$DEST/$T.tmp" > "$DEST/$T.jsonl"
  N=$(wc -l < "$DEST/$T.jsonl")
  [ "$N" -gt 0 ] || { echo "$T : aucune ligne, sauvegarde abandonnée" >&2; exit 1; }
  rm "$DEST/$T.tmp"
  echo "$T : $N lignes"
done
# Photos du catalogue rangées dans l'espace « photos » de la base (les autres sont dans le dépôt, dossier photos/).
jq -r '.data.photo // empty' "$DEST/recipes.jsonl" | grep "/storage/v1/object/public/photos/" | sort -u | while read -r P; do
  F="$DEST/photos/$(basename "$P")"
  [ -s "$F" ] || curl -sSf --retry 3 "$P" -o "$F"
done
echo "photos : $(ls "$DEST/photos" | wc -l) fichiers"
