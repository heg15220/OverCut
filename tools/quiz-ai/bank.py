"""Build the private, reproducible Spring resource from reviewed model decisions."""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path

from prepare import WORK, document, validate
from feedback import Feedback
from quiz_data import LANGUAGES, distances, pool, read, split, stable

BANK = Path("overcut/src/main/resources/quiz-ai/questions.jsonl.gz")


def check_sample(rows, count):
    """Predetermine sequential checks across sources, splits and languages."""
    groups = defaultdict(list)
    for row in rows:
        groups[split(row),"facts" in row].append(row["id"])
    for entries in groups.values():
        entries.sort(key=lambda key:stable("sequential/"+key))
    sample = []
    while len(sample)<count and any(groups.values()):
        for key in sorted(groups):
            if groups[key]:
                uid = groups[key].pop()
                sample.extend((uid,lang) for lang in LANGUAGES)
    return sample[:count]


def select_negatives(scores, proximity=None, distance=None):
    """Combine the historical distance prior with position-averaged LLM confusion.

    Index zero is always the verified fact. Negative candidates already belong
    to the same event, season, comparison or vetted editorial group. Preserve
    two of the three closest historical peers or improve on them, even if the
    model assigns high scores to more famous but more distant alternatives.
    """
    if not 4 <= len(scores) <= 7 or not all(math.isfinite(x) for x in scores):
        raise ValueError("Invalid distractor logits")
    if proximity is not None and (len(proximity)!=len(scores)-1 or not all(math.isfinite(x) for x in proximity)):
        raise ValueError("Invalid proximity logits")
    # Rank aggregation is invariant to temperature. Compare the model's
    # unaided confusion and its separate evidence-based near-miss task.
    by_confusion = sorted(range(1,len(scores)),key=lambda i:scores[i],reverse=True)
    nearest = (sorted(range(1,len(scores)),key=lambda i:proximity[i-1],reverse=True)
               if proximity is not None else list(range(1,len(scores))))
    def cost(i):
        return 2*by_confusion.index(i)+2*nearest.index(i)+(i-1)
    ranked = sorted(range(1,len(scores)),key=cost)
    if distance is not None and len(distance)!=len(scores)-1:
        raise ValueError("Invalid distance list")
    peers = sorted(ranked,key=lambda i:distance[i-1] if distance is not None else i)
    near = [i for i in ranked if i in peers[:3]][:2]
    return near + [next(i for i in ranked if i not in near)]


def shared_order(row, prediction):
    """Pick one set of people/facts for both languages. Switching locales
    must not let a player eliminate answers by intersecting the two lists."""
    def combine(key, others):
        size = len(pool(row,"es")) - int(others)
        ranks = [0]*size
        for lang in LANGUAGES:
            values = prediction[lang][key]
            if len(values)!=size or not all(math.isfinite(x) for x in values):
                raise ValueError("Mismatched language predictions for "+row["id"])
            # Aggregate ranks to avoid one language winning by logit scale.
            # Include only negative options in the ordering.
            start = 0 if others else 1
            for i in range(start,size):
                ranks[i] += sum(x<values[i] for x in values[start:])
        return ranks
    graded = ["proximity" in prediction[lang] for lang in LANGUAGES]
    if any(graded) and not all(graded):
        raise ValueError("Missing second language ranking")
    nearby = combine("proximity", True) if all(graded) else None
    delta = distances(row) if "observations" in row else None
    chosen = select_negatives(combine("confusion", False),nearby,delta)
    # Keep a canonical order for the authoring prompt. The API reshuffles it.
    return [0]+sorted(chosen)


def localize(row, lang, prediction, keep):
    local = row[lang]
    options = pool(row,lang)
    logits = prediction["confusion"]
    if (len(options) != len(logits) or type(prediction["exact"]) is not bool or
            type(prediction["supported_key"]) is not bool or not -1<=prediction["modelScore"]<=3):
        raise ValueError("Inference does not correspond to fact " + row["id"])
    content = {"question":local["question"],"options":[options[i] for i in keep],
               "explanation":local["explanation"],"generated":prediction["exact"],
               "modelScore":prediction["modelScore"]}
    if "alternatives" in local:
        content["alternatives"] = [local["alternatives"][i-1] for i in keep[1:]]
    return content


def pack(row, prediction):
    if row["id"] != prediction["id"]:
        raise ValueError("Out-of-order decision for " + row["id"])
    # Keep the structured authoring input with the four calibrated options.
    # Spring skips it. The local model can reconstruct the exact prompt
    # without reading the full training corpus or the original database.
    item = {key:row[key] for key in ("id","year","category","source","published","corroboration","family","facts")
            if key in row}
    item["event"] = row.get("event") or document(row["source"])
    keep = shared_order(row,prediction)
    for lang in LANGUAGES:
        item[lang] = localize(row,lang,prediction[lang],keep)
    return item


def write_bank(path, items):
    path.parent.mkdir(parents=True,exist_ok=True)
    digest = hashlib.sha256()
    temp = path.with_suffix(".tmp")
    with temp.open("wb") as target, gzip.GzipFile(filename="",fileobj=target,mode="wb",mtime=0) as zipped:
        for item in items:
            data = (json.dumps(item,separators=(",",":"),ensure_ascii=False)+"\n").encode()
            digest.update(data)
            zipped.write(data)
    temp.replace(path)
    return digest.hexdigest()


def assemble(corpus, decisions, bank, report_file, database=None):
    manifest = json.loads((decisions/"manifest.json").read_text(encoding="utf-8"))
    if hashlib.sha256(corpus.read_bytes()).hexdigest()!=manifest["corpus_sha256"]:
        raise ValueError("Recompute the decisions after updating the evidence")
    rows = list(read(corpus))
    validate(rows)
    if len(rows) != manifest["rows"]:
        raise ValueError("Cannot publish a partial run")
    predictions = (p for f in sorted(decisions.glob("batch-*.jsonl")) for p in read(f))
    totals = defaultdict(Counter)
    feedback = Feedback(database) if database else None

    def packages():
        for row, output in zip(rows,predictions,strict=True):
            item = pack(row,output)
            if feedback:
                feedback.attach(row,item)
            kind = "history" if "facts" in row else "editorial"
            for lang in LANGUAGES:
                viewed = output[lang]
                for key in (lang, f"{kind}_{lang}", f"{kind}_{split(row)}_{lang}"):
                    count = totals[key]
                    count.update(rows=1,exact=int(viewed["exact"]),
                                 changed=int(set(item[lang]["options"])!=set(row[lang]["options"])),
                                 supported_key=int(viewed["supported_key"]))
                    if "proximity" in viewed:
                        proximity = viewed["proximity"]
                        best = proximity.index(max(proximity))
                        delta = distances(row)
                        closest = min(delta)
                        threshold = sorted(delta)[2]
                        count.update(ranked=1, top_one=int(delta[best]==closest),
                                     top_three=int(delta[best]<=threshold),
                                     random_top_one=delta.count(closest)/len(delta),
                                     random_top_three=sum(v<=threshold for v in delta)/len(delta))
                    if "table_hits" in viewed:
                        count.update(tables=1,table_agree=int(viewed["table_hits"]==2),
                                     table_hits=viewed["table_hits"])
                    if "alternatives" in item[lang]:
                        count.update(comparisons=sum(bool(text) for text in item[lang]["alternatives"]))
            yield item
        if not all(totals[f"history_{lang}"]["exact"] for lang in LANGUAGES):
            raise ValueError("No matching greedy generations")
        if not all(totals[f"editorial_{lang}"]["rows"] for lang in LANGUAGES):
            raise ValueError("No editorial cards")

    try:
        revision = write_bank(bank,packages())
    finally:
        if feedback:
            feedback.close()
    report = {**manifest,"totals":dict(totals),"revision":revision,"size":bank.stat().st_size}
    report_file.write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--corpus",type=Path,default=WORK/"all.jsonl")
    p.add_argument("--decisions",type=Path,default=WORK/"decisions")
    p.add_argument("--bank",type=Path,default=BANK)
    p.add_argument("--report",type=Path,default=WORK/"bank.json")
    p.add_argument("--database",type=Path,default=WORK/"f1db.db")
    args = p.parse_args()
    assemble(args.corpus,args.decisions,args.bank,args.report,args.database)
