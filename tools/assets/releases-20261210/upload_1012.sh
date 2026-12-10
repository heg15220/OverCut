#!/usr/bin/env bash
# Upload the heavy files that differ from the releases (need.tsv: group, path, size) to dated releases <group>-20261210.
REPO=heg15220/overcut-manager-assets
BASE=/c/Users/hugoe/Documents/Proyectos/OverCut/overcut/frontend/public/manager-assets
S=${1:-$(dirname "$0")}
cd "$BASE" || exit 1
done=0; fail=0
for grp in $(cut -f1 "$S/need.tsv" | sort -u); do
  tag="$grp-20261210"
  if ! gh release view "$tag" -R $REPO >/dev/null 2>&1; then
    gh release create "$tag" -R $REPO --title "$tag" --notes "OverCut Manager: ficheros de $grp cambiados tras el respaldo del 08/12 (alerón delantero separado - etapa frontwing, INCIDENTS INC-5). Solo lo que difiere en nombre o tamaño de las releases anteriores." >/dev/null 2>&1 || { echo "CREATE FAILED $tag"; continue; }
  fi
  existing=$(gh release view "$tag" -R $REPO --json assets -q '.assets[].name' 2>/dev/null)
  grep -P "^$grp\t" "$S/need.tsv" | while IFS=$'\t' read -r g p size; do
    name=$(basename "$p")
    if echo "$existing" | grep -qx "$name"; then continue; fi
    ok=0
    for try in 1 2 3 4; do
      if gh release upload "$tag" "$p" -R $REPO >/dev/null 2>&1; then ok=1; break; fi
      sleep $((60 * try))
    done
    if [ $ok = 1 ]; then echo "OK $tag $name"; else echo "FAILED $tag $name"; fi
    sleep 4
  done
done
echo "UPLOAD DONE"
