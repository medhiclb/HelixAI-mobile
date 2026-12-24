#!/usr/bin/env bash
# Lance Gradle, et recommence seulement si un téléchargement a été refusé
# (Maven Central limite parfois les machines de GitHub, 24/12/2026). Un essai
# ou une compilation qui échoue s'arrête tout de suite : le relancer jusqu'à ce
# qu'il passe cacherait un vrai défaut.
set -uo pipefail
journal=$(mktemp)
miroir="$(cd "$(dirname "$0")" && pwd)/miroir-maven.init.gradle"
for essai in 1 2 3 4; do
  ./gradlew -I "$miroir" "$@" --console=plain 2>&1 | tee "$journal"
  code=${PIPESTATUS[0]}
  [ "$code" -eq 0 ] && exit 0
  grep -qE "Could not (GET|HEAD|download|get resource)|MavenArtifactFetcher" "$journal" || exit "$code"
  echo "Téléchargement refusé, nouvel essai dans $((essai * 30)) s"
  sleep $((essai * 30))
done
exit "$code"
