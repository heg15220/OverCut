"""Base against adapter in real Chrome, with the same requests and grammars as the game (GESTION-VIVA 8.8).

    python tools/manager-llm/train/evaluate.py run --data examples.jsonl --name base
    python tools/manager-llm/train/evaluate.py run --data examples.jsonl --name trial --lora trial-lora.gguf
    python tools/manager-llm/train/evaluate.py score --data examples.jsonl --names base trial

Only the test seasons, which the training never saw. `understand` is compared with the engine's acts; `speak` goes
through the game's guard, first try and no second chance. `family: new` are combinations of acts never trained.
"""
import argparse
import collections
import json
import os
import random
import statistics
import subprocess
import sys

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..", "bench"))
sys.stdout.reconfigure(encoding="utf8")
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("step", choices=["run", "score"])
parser.add_argument("--data", required=True)
parser.add_argument("--name")
parser.add_argument("--names", nargs="+")
parser.add_argument("--lora")
parser.add_argument("--limit", type=int)
parser.add_argument("--host", default="http://127.0.0.1:5191")
args = parser.parse_args()
rows = [row for row in map(json.loads, open(args.data, encoding="utf8")) if row["split"] == "test"][: args.limit]


def out_path(name):
    return f"{os.path.splitext(args.data)[0]}-out-{name}.jsonl"


def run():
    from browser import CHAT, LOAD, chrome

    asks = []
    for at, row in enumerate(rows):
        rest = {"temperature": 0, "max_tokens": 160} if row["task"] == "understand" else {"temperature": 0.7, "top_p": 0.9, "seed": at, "max_tokens": 130}
        asks.append({"messages": row["messages"], "grammar": row["grammar"], **rest})
    with chrome(args.host) as page, open(out_path(args.name), "w", encoding="utf8", newline="\n") as out:
        print("loaded in", page.evaluate(LOAD, {"model": "Qwen3.5-2B-Q4_0.gguf", **({"lora": args.lora} if args.lora else {})}), "ms", flush=True)
        for start in range(0, len(asks), 20):
            for row, reply in zip(rows[start:], page.evaluate(CHAT, asks[start : start + 20])):
                out.write(json.dumps({"id": row["id"], "task": row["task"], **reply}, ensure_ascii=False) + "\n")
            print(min(start + 20, len(asks)), "of", len(asks), flush=True)


def macro(pairs):
    """Macro F1 over the labels that appear; each pair is (gold, found) as sets."""
    scores = []
    for label in {label for gold, _ in pairs for label in gold}:
        hit = sum(label in gold and label in found for gold, found in pairs)
        wrong = sum((label in gold) != (label in found) for gold, found in pairs)
        scores.append(2 * hit / (2 * hit + wrong))
    return statistics.mean(scores) if scores else 0


def spread(pairs):
    rng = random.Random(7)
    many = sorted(macro([rng.choice(pairs) for _ in pairs]) for _ in range(400))
    return [round(macro(pairs), 3), round(many[10], 3), round(many[389], 3)]


def label(act):
    return act["a"] + (f":{act.get('t')}" if act["a"] == "ask" else "")


def score():
    table = {}
    for name in args.names:
        outs = {row["id"]: row for row in map(json.loads, open(out_path(name), encoding="utf8"))}
        acts, topics, marks, groups = [], [], collections.defaultdict(list), collections.defaultdict(list)
        checks, told = [], []
        for row in rows:
            out = outs[row["id"]]
            if row["task"] == "understand":
                try:
                    found = json.loads(out["text"])["acts"]
                except (ValueError, KeyError, TypeError):
                    found = []
                real = [act for act in found if act["q"] in row["message"]]
                gold = row["gold"]
                pair = ({act["a"] for act in gold}, {act["a"] for act in real} or {"unclear"})
                acts.append(pair)
                topics.append(({label(act) for act in gold}, {label(act) for act in real} or {"unclear"}))
                groups[row["lang"]].append(pair)
                groups[row["family"]].append(pair)
                marks["JSON complete"].append(bool(found))
                marks["copied word for word"].append(bool(found) and len(real) == len(found))
                marks["same acts and topics"].append(topics[-1][0] == topics[-1][1])
                marks["promise not made"].append("promise" in pair[1] - pair[0])
                if any(act["a"] == "promise" for act in gold):
                    want = {(key, str(act[key]).lower()) for act in gold for key in ("y", "c") if key in act}
                    have = {(key, str(act[key]).lower()) for act in real for key in ("y", "c") if key in act}
                    marks["promise right, whole"].append(want == have and "promise" in pair[1])
            else:
                checks.append({"kind": "reply", "reply": {"reaction": row["reaction"], "packet": row["packet"]}, "text": out["text"].strip(), "recent": []})
                told.append(out)
        answers = subprocess.run(["node", os.path.join(here, "states.mjs"), "check"], input="\n".join(json.dumps(row, ensure_ascii=False) for row in checks), capture_output=True, text=True, encoding="utf8", check=True).stdout
        codes = [json.loads(line).get("error") for line in answers.splitlines() if line.strip()]
        entry = {"F1 acts": spread(acts), "F1 acts and topics": spread(topics)}
        for group, pairs in sorted(groups.items()):
            entry[f"F1 acts, {group} ({len(pairs)})"] = spread(pairs)
        for key, values in marks.items():
            entry[key] = f"{sum(values)}/{len(values)} = {sum(values) / len(values):.3f}"
        entry["reply good at the first try"] = f"{codes.count(None)}/{len(codes)} = {codes.count(None) / max(1, len(codes)):.3f}"
        entry["reply errors"] = dict(collections.Counter(code for code in codes if code).most_common())
        entry["different replies"] = round(len({out["text"] for out in told}) / max(1, len(told)), 3)
        table[name] = entry
    json.dump(table, open(f"{os.path.splitext(args.data)[0]}-scores.json", "w", encoding="utf8"), ensure_ascii=False, indent=1)
    for key in table[args.names[0]]:
        print(key, "|", " | ".join(str(table[name].get(key)) for name in args.names))


{"run": run, "score": score}[args.step]()
