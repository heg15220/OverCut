"""Build a paraphrased press recall probe and compare paired model responses.

The press probe measures recall of *training facts* with unseen wording.
Only the seven test seasons evaluate transfer to untrained event years.
Aggregations keep all answer orderings on the same side of each comparison.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path

from history.build import has_answer
from metrics import answer_key, describe, observation
from prepare import WORK, dump, sources, validate
from quiz_data import LANGUAGES, ROOT, TEST_YEARS, normalized, pool, read, split


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_split(train, all_rows):
    known = [r for r in train if split(r)=="train"]
    reserved = [r for r in all_rows if split(r)!="train"]
    if {r["id"] for r in known} & {r["id"] for r in reserved}:
        raise ValueError("Held-out question in training inputs")
    cited = {url for r in known for url in sources(r)}
    held_out = {url for r in reserved for url in sources(r)}
    if cited & held_out:
        raise ValueError("Held-out document in training sources")
    dev_urls = set().union(*(sources(r) for r in train if split(r)=="dev"))
    if any(not dev_urls.isdisjoint(sources(r)) for r in reserved if split(r)!="dev"):
        raise ValueError("Selection or test source in development split")
    return {"training_rows":len(known),"reserved_rows":len(reserved),
            "training_documents":len(cited),"reserved_documents":len(held_out),"shared_documents":0}


def recall_probe(train, rewrites):
    source = {r["id"]:r for r in train if "facts" not in r and split(r)=="train"}
    out = []
    for rewrite in rewrites:
        if set(rewrite)!={"id","es","en"} or rewrite["id"] not in source:
            raise ValueError("Not a unique training article: "+rewrite["id"])
        original = source.pop(rewrite["id"])
        # Get a new permutation independent of those used for training.
        probe = {**original,"id":"probe-"+original["id"]}
        for lang in LANGUAGES:
            text = rewrite[lang]
            previous = [original[lang]["question"],original[lang].get("rewrite","")]
            if (normalized(text) in map(normalized,previous)
                    or any(has_answer(text,c) for c in pool(original,lang))):
                raise ValueError(f"Original wording or answer leak in {probe['id']} {lang}")
            probe[lang] = dict(original[lang],question=text)
        out.append(probe)
    validate(out)
    if not out:
        raise ValueError("No recall examples")
    return sorted(out,key=lambda r:r["id"])


def practice_probe(train, final, audits=ROOT/"audits"):
    """Unseen wording of *known* stories for development only.

    Half of each decade's articles had a second wording in SFT. No common
    article with the independent 160-story final probe, even as corroboration.
    """
    samples = [list(read(audits/f"practice-{i}.jsonl")) for i in range(3)]
    if any(len(group)!=64 for group in samples):
        raise ValueError("Incomplete development samples")
    items = recall_probe(train,(record for group in samples for record in group))
    expected = {(year,augmented):12 for year in range(1950,2021,10) for augmented in (True,False)}
    if Counter((r["year"]//10*10,"rewrite" in r["es"]) for r in items)!=expected:
        raise ValueError("Unbalanced rehearsal")
    reserved = {url for r in final for url in sources(r)}
    for row in items:
        if not reserved.isdisjoint(sources(row)):
            raise ValueError("Reused document in development: "+row["id"])
        reserved.update(sources(row))
    return items


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def trace(path, report):
    ids = set(report["ids"])
    rotations = report["rotations"]
    if rotations not in ([0,2],[0,1,2,3]):
        raise ValueError("Invalid rotation schedule")
    metrics = report["results"][0]["measures"]
    events = defaultdict(dict)
    for item,task,rotation,correct,logits in load(path):
        key = (item,task)
        if item not in ids or task not in metrics or rotation not in rotations or rotation in events[key]:
            raise ValueError(f"Unexpected or duplicate observation {key}")
        events[key][rotation] = observation(logits,correct,rotation)
    if any(len(presentations)!=len(rotations) for presentations in events.values()):
        raise ValueError("Missing presentation")
    for group,m in metrics.items():
        scores = [values[rot] for (_,task),values in events.items() if task==group for rot in rotations]
        if describe(scores,rotations)!=m:
            raise ValueError(f"Trace does not match model metrics for {group}")
    return {k:sum(record[0] for record in v.values()) for k,v in events.items()}


def free_trace(path, rows, report):
    expected = {(r["id"],lang):r[lang]["options"][0] for r in rows for lang in LANGUAGES}
    result = {}
    for uid,lang,reply,reference,hit in load(path):
        key = uid,lang
        if expected.pop(key,None)!=reference or (answer_key(reply)==answer_key(reference))!=hit:
            raise ValueError(f"Unexpected free recall observation {key}")
        result[key] = int(hit)
    if expected:
        raise ValueError("Missing free recall observations")
    for lang in LANGUAGES:
        hits = sum(v for (_,l),v in result.items() if l==lang)
        expected = {"n":len(rows),"hits":hits,"accuracy":round(hits/len(rows),4)}
        if expected!=report["results"][0]["free_recall"][lang]:
            raise ValueError("Mismatched free recall metrics")
    return result


def summarize(pairs, width):
    """Report movement in question-level units, not independent token samples."""
    n = len(pairs)
    before,after = map(sum,zip(*pairs))
    return {"questions":n,"base":round(before/(width*n),5),"adapter":round(after/(width*n),5),
            "base_all_correct":sum(a==width for a,b in pairs),"adapter_all_correct":sum(b==width for a,b in pairs),
            "delta_pp":round(100*(after-before)/(width*n),3),"better":sum(b>a for a,b in pairs),
            "equal":sum(b==a for a,b in pairs),"worse":sum(b<a for a,b in pairs)}


def paired(work, name, rows):
    before,after = (load(work/f"{name}-{key}.json") for key in ("base","adapter"))
    for key in ("split","sample_sha256","input_sha256","ids","rotations"):
        if before[key]!=after[key]:
            raise ValueError("Not a paired experiment: "+key)
    if (len(before["results"])!=1 or len(after["results"])!=1 or
            before["results"][0]["model"]!=after["results"][0]["model"] or
            before["adapter_sha256"] or not after["adapter_sha256"]):
        raise ValueError("Expected the same base with and without an adapter")
    indexed = {row["id"]:row for row in rows}
    if set(indexed)!=set(before["ids"]):
        raise ValueError("Incomplete test population")
    a,b = (trace(work/f"{name}-{key}-trace.json",report)
           for key,report in (("base",before),("adapter",after)))
    if a.keys()!=b.keys():
        raise ValueError("A model is missing trials")
    groups = defaultdict(list)
    for (key,task),score in a.items():
        row = indexed[key]
        kind = "history" if "facts" in row else "editorial"
        domains = ["all",kind,str(row["year"])]
        if name=="practice":
            domains.append("two_wordings" if "rewrite" in row["es"] else "one_wording")
        for group in domains:
            groups[group,task].append((score,b[key,task]))
    if name in ("recall","practice"):
        one,two = (free_trace(work/f"{name}-{key}-free.json",rows,report)
                   for key,report in (("base",before),("adapter",after)))
        for (uid,lang),hit in one.items():
            groups["all","free_"+lang].append((hit,two[uid,lang]))
            if name=="practice":
                cohort = "two_wordings" if "rewrite" in indexed[uid]["es"] else "one_wording"
                groups[cohort,"free_"+lang].append((hit,two[uid,lang]))
    summary = defaultdict(dict)
    for (group,task),pairs in sorted(groups.items()):
        summary[group][task] = summarize(pairs,1 if task.startswith("free_") else len(before["rotations"]))
    return {"split":before["split"],"sample_sha256":before["sample_sha256"],
            "adapter_sha256":after["adapter_sha256"],"population":len(rows),"paired":dict(summary)}


def run(work, phase, probe_path):
    train = list(read(work/"supervised.jsonl"))
    all_rows = list(read(work/"all.jsonl"))
    audit = verify_split(train,all_rows)
    if phase in ("probe","practice-probe"):
        rewrites = recall_probe(train,read(probe_path))
        if phase=="practice-probe":
            rewrites = practice_probe(train,rewrites)
        print("Probe",len(rewrites),dict(Counter(r["year"]//10*10 for r in rewrites)))
        print(dump(work/("recall.jsonl" if phase=="probe" else "practice.jsonl"),rewrites))
        return
    if phase=="test":
        dataset = work/"holdout.jsonl"
        items = [r for r in all_rows if split(r)=="test"]
        if [r for r in read(dataset) if split(r)=="test"]!=items:
            raise ValueError("The test seasons must be complete")
        protected = {url for r in items for url in sources(r)}
        if any(not protected.isdisjoint(sources(r)) for r in read(dataset) if split(r)!="test"):
            raise ValueError("Test source seen during model selection")
        if {r["year"] for r in items}!=TEST_YEARS:
            raise ValueError("Missing seasons")
    else:
        dataset = work/f"{phase}.jsonl"
        items = recall_probe(train,read(probe_path))
        if phase=="practice":
            items = practice_probe(train,items)
        if list(read(dataset))!=items:
            raise ValueError("Probe was changed after inference")
    if load(work/f"{phase}-base.json")["input_sha256"]!=digest(dataset):
        raise ValueError("Input file has changed")
    result = paired(work,phase,items)
    if phase=="test":
        result["separation"] = audit
    (work/f"{phase}-paired.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(json.dumps(result["paired"]["all"],indent=2))


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("phase",choices=("probe","test","recall","practice-probe","practice"))
    p.add_argument("--probe",type=Path,default=ROOT/"audits"/"recall.jsonl")
    p.add_argument("--work",type=Path,default=WORK)
    args = p.parse_args()
    run(args.work,args.phase,args.probe)
