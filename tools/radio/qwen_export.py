"""Compile LoRA conditional likelihoods of original dialogue into a small bilingual HUD ranker."""
from pathlib import Path
import hashlib
import json
import re
import torch

from qwen_data import REV, scenario
from qwen_train import encode, load, loss
from qwen_rank import RANKED

BASE = Path(__file__).resolve().parent
TARGET = BASE.parents[1] / "overcut/frontend/src/modules/overcutManager/data/driver-dialogue.model.json"
SCENES = {
    "base": "lap 24, P9",
    "wet": "lap 24, P9, WET age 5, heavy rain on track",
    "worn": "lap 24, P9, SOFT age 22, prior: These tyres are going away.",
    "late": "lap 55 of 56, P9, prior: Two laps to go.",
    "front": "lap 24, P2, prior: You're fighting for the win.",
    "tense": "lap 24, P9, prior: He's three tenths behind. Keep him there.",
    "severe": "lap 24, P9, prior: That was a big hit. Are you okay?",
    "afterHit": "lap 24, P9, prior: We saw the contact. How's the car?",
    "afterPush": "lap 24, P9, prior: Push hard this lap.",
    "afterSave": "lap 24, P9, prior: Manage the tyres, please.",
    "unexpected": "chequered flag, prior: No one thought we could finish this high.",
    "calm": "lap 24, P9, prior: All good, keep that rhythm.",
}
SLOTS = {"corner": "six", "rival": "Lewis", "compound": "mediums", "pos": "3",
         "penalty": "five seconds", "offence": "track limits"}


def parse():
    prompts, bank = {}, {}
    for raw in (BASE / "dialogue.txt").read_text("utf8").splitlines():
        if not raw or raw.startswith("#"):
            continue
        if raw.startswith("["):
            topic, prompt = raw[1:].split("] ", 1)
            assert topic not in prompts
            prompts[topic], bank[topic] = prompt, []
            continue
        tags, en, es = raw.split("|")
        needs, _, reply = tags.partition(">")
        flags = needs.split() if needs != "-" else []
        slots = set(re.findall(r"{(\w+)}", en))
        assert slots == set(re.findall(r"{(\w+)}", es)) and slots <= set(flags)
        assert en.strip() and es.strip()
        bank[topic].append(dict(en=en, es=es, needs=flags, reply=reply))
    return prompts, bank


@torch.inference_mode()
def compile_dialogue():
    prompts, bank = parse()
    model, tok, _ = load(True, RANKED)
    rows, jobs = [], []
    for topic, turns in bank.items():
        for turn in turns:
            rows.append(turn)
            english = turn["en"].format(**SLOTS)
            jobs.append((scenario("driver"), english))
            for context in SCENES.values():
                jobs.append((scenario(f"{context}, {prompts[topic]} driver"), english))
    tokens = encode(tok, jobs)
    scores = [None] * len(jobs)
    by_length = sorted(range(len(tokens)), key=lambda i: sum(map(len, tokens[i])))
    for start in range(0, len(tokens), 16):
        ix = by_length[start:start+16]
        b = [tokens[i] for i in ix]
        losses = loss(model, b).split([len(a) for _, a in b])
        for i, v in zip(ix, losses):
            scores[i] = -v.mean().item()
    # Centre against the same answer without context, then measure the change
    # per additional cue. Positive weights favour the turn in that context.
    stride = len(SCENES) + 1
    for i, turn in enumerate(rows):
        neutral, base, *rest = scores[i*stride:(i+1)*stride]
        turn["weights"] = [round(x, 5) for x in [base-neutral, *(v-base for v in rest)]]
    result = {"base": REV, "adapter": hashlib.sha256(RANKED.read_bytes()).hexdigest(),
              "features": list(SCENES), "bank": bank}
    TARGET.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", "utf8")
    print(len(bank), "topics", len(rows), "turns", len(jobs), "conditional scores", TARGET.stat().st_size, "bytes")


if __name__ == "__main__":
    compile_dialogue()
