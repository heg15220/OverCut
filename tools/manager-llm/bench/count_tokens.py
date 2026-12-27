"""Input plus output of every request with the model's own tokenizer: 1,024 tokens at most (GESTION-VIVA 8.4, 12.3).

    node tools/manager-llm/bench/prompts.mjs count > E:/OverCut-ai/data/bench/all.jsonl
    E:/OverCut-ai/venv/Scripts/python.exe tools/manager-llm/bench/count_tokens.py E:/OverCut-ai/data/bench/all.jsonl

Input: one JSON per line, `{ id, type, understand: { messages }, speak: { messages } }`, from the bench or from the
engine (`validacion` runs it again with the packets the engine dumps). One request over its limit fails the run.
`--write` saves the rows with their counts. `--pad 800 845` first lengthens both requests with older turns up to
those sizes, so app_check.py measures the time of nearly full requests.
"""
import argparse
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf8")
here = os.path.dirname(os.path.abspath(__file__))
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("rows", nargs="?")
parser.add_argument("--serve", action="store_true", help="answer one count for each JSON text on stdin (prompts.mjs uses it)")
parser.add_argument("--tokenizer", default="E:/OverCut-ai/hf/Qwen3.5-2B")
parser.add_argument("--config", default=os.path.join(here, "../../../overcut/frontend/src/modules/overcutManager/data/balance/dialogue-model.json"))
parser.add_argument("--write")
parser.add_argument("--pad", type=int, nargs=2, metavar=("UNDERSTAND", "SPEAK"))
args = parser.parse_args()

from transformers import AutoTokenizer  # noqa: E402  (slow import, after the arguments are known to be right)

budgets = json.load(open(args.config, encoding="utf8"))["budgets"]
tokenizer = AutoTokenizer.from_pretrained(args.tokenizer)


def tokens(messages):
    text = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    return len(tokenizer(text, add_special_tokens=False).input_ids)


def length(text):
    return len(tokenizer(text, add_special_tokens=False).input_ids)


if args.serve:
    for line in sys.stdin.buffer:
        print(length(json.loads(line)), flush=True)
    sys.exit(0)
if not args.rows:
    parser.error("rows is needed")

OLDER = [
    "La fábrica trabaja en dos turnos y las piezas nuevas llegan con cada carrera.",
    "We looked at the calendar together and agreed to speak again after the next race.",
    "El equipo quiere mantener al mismo grupo de personas durante toda la temporada.",
    "The last meeting was short, and both sides left with the same open question.",
]


def pad(messages, target, seed):
    """Older turns before the message, whole sentences, never past the target."""
    head, body = messages[0], messages[1]["content"]
    extra, step = f" ({seed})", seed  # The number keeps two turns from sharing text the engine could reuse
    while True:
        longer = f"{extra} {OLDER[step % len(OLDER)]}"
        candidate = [head, {"role": "user", "content": f"ANTES{longer}\n{body}"}]
        if tokens(candidate) > target:
            return [head, {"role": "user", "content": f"ANTES{extra}\n{body}"}] 
        extra, step = longer, step + 1


rows = [json.loads(line) for line in open(args.rows, encoding="utf8") if line.strip()]
if args.pad:
    for at, row in enumerate(rows):
        for kind, target in zip(("understand", "speak"), args.pad):
            row[kind]["messages"] = pad(row[kind]["messages"], target, at)
table, over = {}, []
for row in rows:
    for kind in ("understand", "speak"):
        limit = budgets[kind]
        count = tokens(row[kind]["messages"])
        rules = length(row[kind]["messages"][0]["content"])
        row[kind]["tokens"] = count
        cell = table.setdefault((row.get("type", "?"), kind), [0, 0])
        cell[0], cell[1] = max(cell[0], count), max(cell[1], rules)
        if count > limit["input"] or count + limit["output"] > budgets["requestTokens"]:
            over.append((row["id"], kind, count))
print(f"{'type':16}{'understand':>11}{'rules':>7}{'speak':>8}{'rules':>7}")
for kind in dict.fromkeys(name for name, _ in table):
    a, b = table[(kind, "understand")], table[(kind, "speak")]
    print(f"{kind:16}{a[0]:>11}{a[1]:>7}{b[0]:>8}{b[1]:>7}")
print(f"{len(rows)} situations, {2 * len(rows)} requests; limits {budgets['understand']['input']}+{budgets['understand']['output']} and {budgets['speak']['input']}+{budgets['speak']['output']}; over: {len(over)}")
for item in over[:20]:
    print("  over", *item)
if args.write:
    os.makedirs(os.path.dirname(args.write), exist_ok=True)
    with open(args.write, "w", encoding="utf8", newline="\n") as out:
        out.writelines(json.dumps(row, ensure_ascii=False) + "\n" for row in rows)
sys.exit(1 if over else 0)
