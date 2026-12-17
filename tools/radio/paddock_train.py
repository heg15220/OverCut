"""Offline bilingual dialogue ranker. Run with the local radio training environment."""
import hashlib
import json
from pathlib import Path
import random

import torch
from safetensors.torch import save_file
from qwen_data import CACHE, REV
from qwen_train import load, encode, loss, batches, SEED

SOURCE = Path(__file__).with_name("paddock.txt")
OUTPUT = SOURCE.parents[2]/"overcut/frontend/src/modules/overcutManager/data/paddock-dialogue.model.json"
FILE = CACHE/"paddock.safetensors"
CUES = dict(base="neutral", sport="competitive", stability="cautious", status="assertive",
            familiar="established relationship", tense="lost trust", deadline="late in the season",
            contest="competing teams", repeat="follow-up to a previous conversation")
scenes, replies = {}, {}
for line in SOURCE.read_text("utf8").splitlines():
    if line.startswith("["):
        topic, scene = line[1:].split("] ")
        scenes[topic], replies[topic] = scene, []
    elif line.strip():
        es, en = line.split("|")
        replies[topic].append([es, en])
assert len(scenes) == 30 and all(len(r) == 4 for r in replies.values())


def pair(topic, lang, cue, variant, i):
    driver, team = [("Marín", "Lince"), ("Lee", "Blue"), ("García", "Solar"),
                    ("Hill", "Racer"), ("Rossi", "Apex"), ("Diaz", "Orion"), ("Smith", "Falcon")][i]
    values = dict(driver=driver, team=team, year=1990+i, next=1991+i, until=1993+i,
                  rating=76+i, ceiling=88+i, salary=f"{i+1} M", duration=["dos años", "two years"][lang],
                  area=["aerodinámica", "aerodynamics"][lang], part=["alerón", "wing"][lang],
                  terms=[f"{i+1} M, dos años y paridad", f"{i+1} M, two years and equal status"][lang],
                  seat=[" como titular", " as a race driver"][lang], focus=["ritmo", "pace"][lang],
                  cost=f"{i+2} M", rounds=i+1, runs=60+i, items=120+i)
    line = replies[topic][variant][lang]
    info = ", ".join(str(v) for key, v in values.items() if "{"+key+"}" in line)
    return (f"<|im_start|>user\nF1 paddock ({['es','en'][lang]}). {scenes[topic]}. {info}. "
            f"{CUES[cue]}<|im_end|>\n<|im_start|>assistant\n", line.format(**values))


def main():
    model, tok, params = load()
    train = [pair(t, l, cue, v, i) for t in scenes for l in range(2) for v in range(3)
             for i, cue in enumerate(["base", ["sport", "stability", "status"][v],
                                      ["deadline", "familiar", "tense"][v],
                                      ["contest", "repeat", "base"][v]])]
    test = [pair(t, l, "base", 3, 6) for t in scenes for l in range(2)]
    held = batches(encode(tok, test))

    @torch.no_grad()
    def evaluate():
        nll = sum(loss(model, b).sum().item() for b in held)
        return round(nll / sum(len(a) for b in held for _, a in b), 5)

    before = evaluate()
    print("held out NLL", before)
    groups = batches(encode(tok, train))
    random.Random(SEED).shuffle(groups)
    opt = torch.optim.AdamW(params.values(), lr=2e-4)
    for i, b in enumerate(groups):
        opt.zero_grad(set_to_none=True)
        v = loss(model, b).mean()
        v.backward()
        torch.nn.utils.clip_grad_norm_(params.values(), 1., error_if_nonfinite=True)
        opt.step()
        if i % 10 == 0:
            print(i, v.item())
    after = evaluate()
    print("held out NLL", after)
    save_file(params, str(FILE), metadata={"base":REV})
    # Average the ES/EN response log likelihoods per cue. Remove each line's
    # unconditional preference (including preference for seen training lines).
    keys = [(t, c, v, l) for t in scenes for c in CUES for v in range(4) for l in range(2)]
    rows = encode(tok, [pair(t, l, c, v, 5) for t, c, v, l in keys])
    scores = {}
    with torch.no_grad():
        for start in range(0, len(rows), 16):
            b = rows[start:start+16]
            parts = loss(model, b).split([len(a) for _, a in b])
            for key, part in zip(keys[start:], parts):
                scores[key] = -part.mean().item()
    weights = {}
    for t in scenes:
        weights[t] = {}
        for c in list(CUES)[1:]:
            delta = [sum(scores[t,c,v,l]-scores[t,"base",v,l] for l in range(2))/2 for v in range(4)]
            avg = sum(delta)/len(delta)
            weights[t][c] = [round((d-avg)/max(0.01, max(delta)-min(delta)), 4) for d in delta]
    metadata = dict(revision=REV, train=len(train), heldOut=len(test), before=before, after=after,
                    source=hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                    adapter=hashlib.sha256(FILE.read_bytes()).hexdigest())
    OUTPUT.write_text(json.dumps(dict(metadata=metadata, replies=replies, weights=weights),
                                 ensure_ascii=False, indent=2, allow_nan=False)+"\n", encoding="utf8")
    print(OUTPUT, metadata)


if __name__ == "__main__":
    main()
