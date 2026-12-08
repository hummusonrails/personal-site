#!/bin/zsh
# Exports the two cups from the netilat-cup model (NETILAT_CUP, default ../netilat-cup next to this repo) as one-piece
# meshes for the cup viewer and renders, with a sample family line, and packs them into public/cups/models/<variant>.json.
# Needs OpenSCAD and a Python with trimesh (TRIMESH_PYTHON, default python3). Run: npm run cups:models
set -e
here=${0:A:h}; root=${here:h:h}; cup=${NETILAT_CUP:-${root:h}/netilat-cup}; tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
py=${TRIMESH_PYTHON:-python3}
p2p="$HOME/Library/Application Support/Prompt2Print/pyenv/bin/python"
if [[ -z $TRIMESH_PYTHON ]] && ! "$py" -c "import trimesh" 2>/dev/null && [[ -x $p2p ]]; then py=$p2p; fi
family="משפחת כהן"
for v in white galaxy; do
  openscad --backend Manifold --export-format binstl -D "variant=\"$v\"" -D 'part="cup"' -D "size_scale=1.15" \
    -D "family=\"$family\"" -o $tmp/$v.stl $cup/cup.scad 2>&1 | grep -iE "warn|error" || true
  "$py" $cup/stl_to_json.py $tmp/$v.stl $root/public/cups/models/$v.json
done
