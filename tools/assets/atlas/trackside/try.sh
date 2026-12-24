#!/bin/sh
# trackside/try.sh ID OUT.jpg [preview options]: rebuild one master and render its turns.
cd "$(dirname "$0")/.." || exit 1
id=$1; out=$2; shift 2
node compile.mjs "$id" --jobs=1 --to=blend | grep -v "^Atlas" || exit 1
grep -h -A12 Traceback "$(ls -td ../.cache/atlas-stage/logs/*/ | head -1)"*.log && exit 1
"${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}" -b -t 6 --factory-startup --python-exit-code 1 \
  --python trackside/preview.py -- "$id" --out "$out" "$@" 2>&1 | grep -E "SHEET|Error|Traceback"
