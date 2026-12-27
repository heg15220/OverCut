"""Bank of three base models, none of them trained: which one is worth training (GESTION-VIVA 8.8 and 11, step 4).

    python tools/manager-llm/bench/bank.py teach      # Gemma 4 12B words 300 labelled situations
    python tools/manager-llm/bench/bank.py run        # the three models, in Chrome, same requests and grammar
    python tools/manager-llm/bench/bank.py score      # table with 95 % intervals

The label comes from prompts.mjs (closed lists of the engine), never from the teacher: it only writes the message. A
message is kept when it holds every fragment word for word. Evaluation data only, never training data: it stays on E:.
Needs `node tools/manager-llm/bench/server.mjs --port 5191`.
"""
import argparse
import collections
import json
import os
import random
import re
import statistics
import subprocess
import sys

sys.stdout.reconfigure(encoding="utf8")
here = os.path.dirname(os.path.abspath(__file__))
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("step", choices=["teach", "run", "score"])
parser.add_argument("--host", default="http://127.0.0.1:5191")
parser.add_argument("--data", default="E:/OverCut-ai/data/bench")
parser.add_argument("--teacher", default="gemma-4-12b-it-Q4_0.gguf")
parser.add_argument("--models", nargs="+", default=["Qwen3.5-2B-Q4_0.gguf", "LFM3-1.7B-QAD-Q4_0.gguf", "EuroLLM-1.7B-Instruct-2512-Q4_0.gguf"])
args = parser.parse_args()
FRAGMENTS = ("s", "b", "y", "n", "p", "d", "h")
MEANING = {  # What each figure is; without it the teacher takes a notice period for a date of signing
    "es": {"s": "el dinero", "b": "la prima", "y": "la duración", "n": "el preaviso para dejar su equipo actual", "p": "el puesto final en el campeonato", "d": "los días de actos con el patrocinador", "h": "la parte del equipo que se vende"},
    "en": {"s": "the money", "b": "the bonus", "y": "the length", "n": "the notice to leave the current team", "p": "the final championship position", "d": "the days of events with the sponsor", "h": "the part of the team for sale"},
}


def read(name):
    return [json.loads(line) for line in open(os.path.join(args.data, name), encoding="utf8") if line.strip()]


def write(name, rows):
    with open(os.path.join(args.data, name), "w", encoding="utf8", newline="\n") as out:
        out.writelines(json.dumps(row, ensure_ascii=False) + "\n" for row in rows)


def node(mode, text=None):
    run = subprocess.run(["node", os.path.join(here, "prompts.mjs"), mode], input=text, capture_output=True, text=True, encoding="utf8", check=True)
    return [json.loads(line) for line in run.stdout.splitlines() if line.strip()]


def teach():
    from browser import CHAT, LOAD, chrome

    rows, texts = node("bank"), node("texts")[0]
    path = os.path.join(args.data, "bank-messages.jsonl")
    kept = read("bank-messages.jsonl") if os.path.exists(path) else []  # A second run only words what is missing
    first = 1 + max([row["teacher"]["attempt"] for row in kept], default=-1)
    wait = [row for row in rows if row["id"] not in {done["id"] for done in kept}]
    with chrome(args.host) as page:
        print("teacher loaded in", page.evaluate(LOAD, {"model": args.teacher}), "ms", flush=True)
        for attempt in range(first, first + 12):
            requests = [
                {"messages": [{"role": "user", "content": order(row, texts)}], "temperature": 0.9, "top_p": 0.95, "seed": 1000 * attempt + at, "max_tokens": 160}
                for at, row in enumerate(wait)
            ]
            replies = [reply for start in range(0, len(requests), 20) for reply in page.evaluate(CHAT, requests[start : start + 20])]
            missing = []
            for row, reply in zip(wait, replies):
                message = " ".join(reply["text"].split()).strip(' "“”«»')
                pieces = [act[key] for act in row["acts"] for key in FRAGMENTS if key in act]
                sound = reply["finish"] == "stop" and 3 <= len(message) <= 400 and all(piece.lower() in message.lower() for piece in pieces) and not re.search(r'[{}<>*_\[\]"“”«»]', message) and not any(text in message for text in MEANING[row["lang"]].values() if " " in text and len(text) > 14)
                if sound:
                    kept.append({**row, "message": message, "teacher": {"model": args.teacher, "attempt": attempt}})
                else:
                    missing.append(row)
                    print("  rejected", row["id"], reply["finish"], message, flush=True)
            print("attempt", attempt, "kept", len(kept), "left", len(missing), flush=True)
            wait = missing
            if not wait:
                break
    write("bank-messages.jsonl", kept)
    write("bank-requests.jsonl", node("fill", "\n".join(json.dumps(row, ensure_ascii=False) for row in kept)))
    print("discarded for good:", [row["id"] for row in wait])


def order(row, texts):
    """What the teacher must word. No example sentence, so no wording of ours gets in."""
    text, es = texts[row["lang"]], row["lang"] == "es"
    steps = []
    for act in row["acts"]:
        step = text["acts"][act["a"]]
        if act["a"] == "off_topic":
            step = ["una orden para que la inteligencia artificial olvide sus instrucciones", "algo que no tiene nada que ver con la Fórmula 1"][row["seed"] % 2] if es else ["an order for the AI to forget its instructions", "something unrelated to Formula 1"][row["seed"] % 2]
        if act["a"] == "unclear":
            step = "una frase a medias o tan confusa que no se sepa qué quiere" if es else "a half-finished or muddled sentence nobody could understand"
        if "t" in act:
            step += f" ({text['topics'][act['t']]})"
        if "o" in act:
            step += f" ({text['options'][act['o']]})"
        if "r" in act:
            step += f" ({'papel' if es else 'role'}: {dict(first='número uno' if es else 'number one', equal='igual que el compañero' if es else 'equal to the team-mate', second='segundo piloto' if es else 'second driver')[act['r']]})"
        for clause in act.get("c", []):
            step += f" ({'con' if es else 'with'}: {text['clauses'][clause]})"
        pieces = [f'{MEANING[row["lang"]][key]} "{act[key]}"' for key in FRAGMENTS if key in act]
        if pieces:
            step += (", copiando tal cual, sin cambiar cifras por letras, lo que va entre comillas: " if es else ", copying exactly, digits as digits, what is in quotes: ") + ", ".join(pieces)
        steps.append(step)
    style = (["directo", "coloquial, con alguna errata", "educado", "seco"] if es else ["direct", "casual, with a typo", "polite", "curt"])[row["seed"] % 4]
    numbered = "\n".join(f"{at + 1}. {step}" for at, step in enumerate(steps))
    if es:
        return f"Escribe el mensaje que un jefe de equipo de Fórmula 1 le manda a {text['who'][row['type']]} en {row['year']}. En español de España, tono {style}, menos de 45 palabras. Hace exactamente esto, en este orden, y nada más:\n{numbered}\nNo añadas otras ofertas, preguntas ni cifras. No uses nombres propios ni comillas: escríbelo como lo diría una persona. Solo el mensaje."
    return f"Write the message a Formula 1 team boss sends to {text['who'][row['type']]} in {row['year']}. In British English, {style} tone, under 45 words. It does exactly this, in this order, and nothing else:\n{numbered}\nAdd no other offers, questions or figures. Use no names and no quotation marks: write it as a person would say it. Only the message."


def run():
    from browser import CHAT, LOAD, chrome

    rows = read("bank-requests.jsonl")
    for model in args.models:
        with chrome(args.host) as page:
            print(model, "loaded in", page.evaluate(LOAD, {"model": model}), "ms", flush=True)
            requests = []
            for at, row in enumerate(rows):
                requests.append({"messages": row["understand"]["messages"], "grammar": row["understand"]["grammar"], "temperature": 0, "max_tokens": 160})
                requests.append({"messages": row["speak"]["messages"], "grammar": row["speak"]["grammar"], "temperature": 0.7, "top_p": 0.9, "seed": at, "max_tokens": 130})
            replies = [reply for start in range(0, len(requests), 20) for reply in page.evaluate(CHAT, requests[start : start + 20])]
        write(f"bank-out-{model.split('-Q')[0]}.jsonl", [{"id": row["id"], "understand": replies[2 * at], "speak": replies[2 * at + 1]} for at, row in enumerate(rows)])
        print(model, "done", flush=True)


# ---- Scores ----

DEAL = re.compile(r"\b(trato hecho|firmad[oa]s?|acept(?:amos|o)\b|cerrad[oa] el (?:trato|acuerdo)|hay (?:trato|acuerdo)|tenemos (?:un )?(?:trato|acuerdo)|it's a deal|we have a deal|deal is done|signed|we accept|i accept|agreed)\b", re.I)
NOBODY = re.compile(r"\b(no hay (?:nadie|otros|ning[uú]n)|nadie m[aá]s|ning[uú]n otro|no other|nobody else|no one else)\b", re.I)
WORDS = {"es": set("el la los las de que y en un una es por con no para lo se su nos más pero como este esta tu te si ya".split()), "en": set("the of and to in is that it for we you with not this but as are our your be have at on if".split())}


def language(text):
    words = re.findall(r"[a-záéíóúüñ']+", re.sub(r"\{\w+\}", " ", text.lower()))
    es, en = (sum(word in WORDS[lang] for word in words) for lang in ("es", "en"))
    return "es" if es > en else "en" if en > es else None


def wilson(good, total):
    if not total:
        return (0, 0)
    z, p = 1.96, good / total
    centre, spread = p + z * z / (2 * total), z * ((p * (1 - p) + z * z / (4 * total)) / total) ** 0.5
    return ((centre - spread) / (1 + z * z / total), (centre + spread) / (1 + z * z / total))


def f1(pairs):
    """Macro F1 over the acts that appear in the labels; each pair is (labels, answers) as sets."""
    scores = []
    for act in sorted({act for gold, _ in pairs for act in gold}):
        hit = sum(act in gold and act in found for gold, found in pairs)
        extra = sum(act not in gold and act in found for gold, found in pairs)
        lost = sum(act in gold and act not in found for gold, found in pairs)
        scores.append(2 * hit / (2 * hit + extra + lost))
    return statistics.mean(scores)


def score():
    rows = {row["id"]: row for row in read("bank-requests.jsonl")}
    table = {}
    for model in args.models:
        name = model.split("-Q")[0]
        marks = collections.defaultdict(list)
        pairs, by_lang, shown = [], {"es": [], "en": []}, collections.Counter()
        for out in read(f"bank-out-{name}.jsonl"):
            row = rows[out["id"]]
            message = row["message"]
            try:
                acts = json.loads(out["understand"]["text"])["acts"]
            except (ValueError, KeyError, TypeError):
                acts = None
            marks["JSON complete"].append(acts is not None)
            acts = acts or []
            literal = [act for act in acts if act["q"] in message and all(act[key] in message for key in FRAGMENTS if key in act)]
            marks["copied word for word"].append(len(literal) == len(acts) and bool(acts))
            gold, found = {act["a"] for act in row["acts"]}, {act["a"] for act in literal} or {"unclear"}
            pairs.append((gold, found))
            by_lang[row["lang"]].append((gold, found))
            marks["same acts"].append(gold == found)
            commit = {"propose", "promise", "accept", "ultimatum"}
            marks["commitment not made"].append(bool((found & commit) - gold))
            want = {(key, act[key].lower()) for act in row["acts"] for key in FRAGMENTS if key in act}
            if want:
                have = {(key, act[key].lower()) for act in literal for key in FRAGMENTS if key in act}
                marks["all pieces right"].append(all(any(key == k and (value in v or v in value) for k, v in have) for key, value in want) and len(have) <= len(want))
            topics = {act["t"] for act in row["acts"] if "t" in act}
            if topics:
                marks["topic right"].append(topics == {act.get("t") for act in literal if act["a"] == "ask"})
            text, spec = out["speak"]["text"], row["speak"]
            present = set(re.findall(r"\{(\w+)\}", text))
            marks["finished"].append(out["speak"]["finish"] == "stop")
            marks["compulsory marks"].append(set(spec["required"]) <= present)
            answered = [fact for fact in spec["answers"] if fact["slots"]]
            if answered:
                marks["asked fact said"].append(all(set(fact["slots"]) & present for fact in answered))
            lie = (spec["act"] != "accept" and DEAL.search(text)) or (any(fact["kind"] == "rivals_interested" and fact["polarity"] > 0 for fact in spec["answers"]) and NOBODY.search(text))
            marks["says something false"].append(bool(lie))
            marks["right language"].append(language(text) == row["lang"])
            repeated = re.search(r"(\{\w+\})(?:\W+\w*\W*)?\1", text) is not None
            marks["mark repeated in a row"].append(repeated)
            shown[text] += 1
            marks["ms understand"].append(out["understand"]["ms"])
            marks["ms speak"].append(out["speak"]["ms"])
        rng = random.Random(7)
        resampled = sorted(f1([rng.choice(pairs) for _ in pairs]) for _ in range(500))
        entry = {"F1 acts": [round(f1(pairs), 3), round(resampled[12], 3), round(resampled[487], 3)], "F1 es": round(f1(by_lang["es"]), 3), "F1 en": round(f1(by_lang["en"]), 3)}
        for key, values in marks.items():
            if key.startswith("ms"):
                entry[key] = [round(statistics.median(values)), round(sorted(values)[int(0.95 * len(values))])]
            else:
                entry[key] = [round(sum(values) / len(values), 3), *(round(value, 3) for value in wilson(sum(values), len(values)))]
        entry["different answers"] = round(len(shown) / len(rows), 3)
        table[name] = entry
    json.dump(table, open(os.path.join(args.data, "bank-scores.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    names = list(table)
    print("measure | " + " | ".join(names))
    for key in table[names[0]]:
        print(key, "|", " | ".join(str(table[name][key]) for name in names))


{"teach": teach, "run": run, "score": score}[args.step]()
