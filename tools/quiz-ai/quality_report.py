"""Reproducible checks of the choices, evidence and published wording.

Run before inference with --input-only and again on the final model bank.
Surface heuristics measure shortcuts. They are not estimates of player skill.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
from statistics import mean

from bank import BANK
from history.build import normalized
from prepare import WORK, sources, validate
from quiz_data import LANGUAGES, distances, pool, read, split
from serve import load_bank


def guess(score, maximize=True):
    """Expected hit if the player breaks ties uniformly."""
    best = (max if maximize else min)(score)
    return int(score[0]==best)/score.count(best)


def surface(local):
    q = " "+normalized(local["question"])+" "
    tokens = set(q.split())
    lengths,overlap = [],[]
    for text in local["options"]:
        answer = normalized(text)
        if " "+answer+" " in q:
            raise ValueError(f"Option in question: {text!r} in {local['question']!r}")
        lengths.append(len(text))
        overlap.append(len({word for word in answer.split() if len(word)>=3} & tokens))
    return dict(longest=guess(lengths),shortest=guess(lengths,False),
                name_overlap=guess(overlap),solution_chars=lengths[0],alternative_chars=mean(lengths[1:]))


def index_choices(row, item):
    positions = []
    for lang in LANGUAGES:
        original = pool(row,lang)
        q = " "+normalized(row[lang]["question"])+" "
        if any(" "+normalized(text)+" " in q for text in original):
            raise ValueError("Answer clue "+row["id"])
        chosen = [original.index(label) for label in item[lang]["options"]]
        if len(set(chosen))!=4 or chosen[0]!=0 or len(chosen)!=4:
            raise ValueError("Changed answer "+row["id"])
        positions.append(chosen)
    if positions[0]!=positions[1]:
        raise ValueError("Changing language reveals answer "+row["id"])
    return [i-1 for i in positions[0][1:]]


def proximity(row, indexes):
    delta = distances(row)
    threshold = sorted(delta)[2]
    near = sum(delta[i]<=threshold for i in indexes)
    if near<2:
        raise ValueError("Lost all close peers "+row["id"])
    return dict(near_choices=near,all_three=int(near==3),one_closest=int(min(delta) in [delta[i] for i in indexes]),
                random_near=3*sum(d<=threshold for d in delta)/len(delta))


def add(bucket, values):
    bucket.update(values)
    bucket["n"] += 1


def aggregate(bucket):
    return {bucket_name:{"n":b["n"],**{k:round(x/b["n"],5) for k,x in b.items() if k!="n"}}
            for bucket_name,b in sorted(bucket.items())}


def quality(corpus, bank=None):
    raw = list(read(corpus))
    validate(raw)
    revision, items = load_bank(bank) if bank else (None,{})
    audit, peers = defaultdict(Counter),defaultdict(Counter)
    count, comparisons, dates = Counter(),Counter(),Counter()
    collections = defaultdict(set)
    event = defaultdict(set)
    period = Counter()
    for row in raw:
        key = row["id"]
        item = items.pop(key) if bank else row
        if sources(row)!=sources(item) or row["year"]!=item["year"] or row.get("facts")!=item.get("facts"):
            raise ValueError(f"Unmatched evidence at {key}")
        indexes = index_choices(row,item)
        domain = "history" if "facts" in row else "editorial"
        count[domain]+=1
        if domain=="editorial":
            for doc in sources(row):
                host = doc.split("/")[0]
                collections[host].add(doc)
                event[host].add(row["year"])
            stamp = row.get("published")
            if not stamp:
                dates["unknown"]+=1
            else:
                year = int(stamp[:4])
                if year==row["year"]:
                    dates["period"]+=1
                    period[year]+=1
                elif year>row["year"]:
                    dates["retrospective"]+=1
                else:
                    dates["preview"]+=1
        if "observations" in row:
            values = proximity(row,indexes)
            add(peers["all"],values)
            add(peers[split(row)],values)
            if len(row["observations"])>4:
                add(peers["choice_of_more_than_three"],values)
        for lang in LANGUAGES:
            local = item[lang]
            if any(row[lang][k]!=local[k] for k in ("question","explanation")):
                raise ValueError("Unreviewed wording "+key)
            metrics = surface(local)
            add(audit[domain+"_"+lang],metrics)
            add(audit["all_"+lang],metrics)
            if domain=="history":
                notes = local.get("alternatives",[])
                comparisons[lang]+=sum(bool(t) for t in (notes if bank else notes[:3]))
    if items:
        raise ValueError("Unknown facts in bank")
    return {"revision":revision,"corpus_sha256":hashlib.sha256(corpus.read_bytes()).hexdigest(),
            "cards":dict(count),"comparisons":dict(comparisons),"dates":dict(dates),
            "period_cards_by_event_year":dict(sorted(period.items())),
            "domains_by_distinct_evidence":{h:{"documents":len(collections[h]),"event_years":len(event[h]),
                 "first_event":min(event[h]),"last_event":max(event[h])}
                 for h in sorted(collections,key=lambda h:(-len(collections[h]),h))},
            "heuristics":aggregate(audit),"historical_peer_distance":aggregate(peers)}


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--corpus",type=Path,default=WORK/"all.jsonl")
    p.add_argument("--bank",type=Path,default=BANK)
    p.add_argument("--input-only",action="store_true")
    p.add_argument("--out",type=Path)
    args = p.parse_args()
    report = quality(args.corpus,None if args.input_only else args.bank)
    path = args.out or WORK/("quality-input.json" if args.input_only else "quality-bank.json")
    path.write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(path,report["cards"],report["heuristics"]["all_es"],report["historical_peer_distance"]["all"])
