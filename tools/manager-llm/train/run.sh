#!/usr/bin/env bash
# The whole training, unattended: words, requests, tuning, export and measures (README.md). Each step that already left its
# file is skipped, so the same command goes on after a stop.
#
#   bash tools/manager-llm/train/run.sh full        data in E:/OverCut-ai/data/full, which must hold plan.jsonl
set -euo pipefail
name=${1:?name of the run}
here=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)
root=E:/OverCut-ai
data=$root/data/$name
venv=$root/venv/Scripts/python.exe
export PYTHONUTF8=1
step() { echo "== $(date +%H:%M) $*"; }

node "$here/../bench/server.mjs" --port 5191 > "$data/server.log" 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
sleep 2
kill -0 $server || { echo "the server of port 5191 did not start"; cat "$data/server.log"; exit 1; }

if [ ! -s "$data/worded.jsonl" ]; then
  step words
  python "$here/generate.py" --plan "$data/plan.jsonl" --out "$data/worded.jsonl" >> "$data/generate.log" 2>&1
fi
if [ ! -s "$data/ex.jsonl" ]; then
  step requests
  node "$here/states.mjs" fill < "$data/worded.jsonl" > "$data/ex.part"
  mv "$data/ex.part" "$data/ex.jsonl"
fi
if [ ! -f "$data/train.done" ]; then
  step tuning
  "$venv" "$here/train.py" --data "$data/ex.jsonl" --out "$root/runs/$name" --epochs 3 > "$data/train.log" 2>&1
  touch "$data/train.done"
fi
if [ ! -f "$data/export.done" ]; then
  step export
  "$venv" "$root/bin/llama.cpp-b13733/convert_lora_to_gguf.py" "$root/runs/$name" --base "$root/hf/Qwen3.5-2B" --outtype f16 --outfile "$root/gguf/$name-lora.gguf" > "$data/export.log" 2>&1
  touch "$data/export.done"
fi
for who in base "$name"; do
  if [ ! -f "$data/eval-$who.done" ]; then
    step "measure $who"
    lora=()
    [ "$who" = base ] || lora=(--lora "$name-lora.gguf")
    python "$here/evaluate.py" run --data "$data/ex.jsonl" --name "$who" "${lora[@]}" > "$data/eval-$who.log" 2>&1
    touch "$data/eval-$who.done"
  fi
done
step score
python "$here/evaluate.py" score --data "$data/ex.jsonl" --names base "$name" | tee "$data/scores.txt"
step done
