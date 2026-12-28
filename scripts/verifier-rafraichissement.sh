#!/bin/sh
# Une boutique construite (npm run build), lancée avec BOUTIQUE_CLE_RAFRAICHIR=<clé> :
# après un rafraîchissement, aucune page de la boutique ne doit disparaître.
# Usage : sh scripts/verifier-rafraichissement.sh http://localhost:3002 <clé>
B=$1; ko=0
[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "x-boutique-cle: $2" "$B/api/boutique/rafraichir")" = 200 ] || { echo "Rafraîchissement refusé"; exit 1; }
for u in $(curl -s "$B/sitemap.xml" | grep -oE 'https://www.neoperformance.ca/boutique[^<]*' | sed 's#https://www.neoperformance.ca##'); do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$B$u"); [ "$c" = 200 ] || { echo "$c $u"; ko=1; }
done
[ "$(curl -s -o /dev/null -w '%{http_code}' "$B/boutique/categorie/inconnue")" = 404 ] || { echo "Une catégorie inconnue ne répond pas 404"; ko=1; }
[ $ko = 0 ] && echo "Toutes les pages répondent."
exit $ko
