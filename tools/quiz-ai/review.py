"""Reconcile source reviews and corrections without republishing discarded answers."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path

from prepare import WORK, document, dump, editorial_archive, sources, sources_report, validate
from quiz_data import LANGUAGES, ROOT, read, split


AUDITS = ROOT / "audits"
CHANGES = AUDITS / "resolutions.jsonl"
REPORTS = ("archive","official","press","technical")
VERDICTS = ("supported","ambiguous","incorrect")
ORIGINAL = "3e5502c57b62c8c4df3c56934c90d273ee2372f55364ae27bf787f7c805c7693"


def fingerprint(row):
    raw = json.dumps(row,ensure_ascii=False,sort_keys=True,separators=(",",":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def resolutions(original, current):
    """Derive a small change ledger once. Original snapshot stays local."""
    if hashlib.sha256(original.read_bytes()).hexdigest()!=ORIGINAL:
        raise ValueError("Unexpected original quiz snapshot")
    old = {r["id"]:r for r in read(original) if "facts" not in r}
    for key, before in sorted(old.items()):
        after = current[key]
        if before==after:
            continue
        attributes = [f for f in set(before)|set(after)
                      if f not in LANGUAGES and before.get(f)!=after.get(f)]
        for lang in LANGUAGES:
            for field in set(before[lang])|set(after[lang]):
                if before[lang].get(field)!=after[lang].get(field):
                    attributes.append(lang+"."+field)
        changes = [l for l in LANGUAGES if before[l]["options"][0]!=after[l]["options"][0]]
        yield {"id":key,"fields":sorted(attributes),"changed_answer":changes,
               "before":fingerprint(before),"after":fingerprint(after)}


def assess_reviews(cards, reviews, changes):
    """Require a substantive resolution for every originally disputed fact."""
    covered = set()
    disputed = set()
    by_file = {}
    evidence = set()
    for name, items in reviews.items():
        seen = set()
        counts = Counter()
        for row in items:
            key = row["id"]
            rating = row["verdict"]
            if key not in cards or key in seen or rating not in VERDICTS:
                raise ValueError(f"{name}: unknown question, duplicate or invalid verdict at {key}")
            if len(row["reason"].strip())<12:
                raise ValueError(f"Missing evidence note at {key}")
            evidence.add(document(row["evidence"]))
            seen.add(key)
            counts[rating]+=1
            if rating!="supported":
                disputed.add(key)
        covered.update(seen)
        by_file[name] = dict(counts)
    if covered!=set(cards):
        raise ValueError(f"Missing source review for {sorted(set(cards)-covered)[:10]}")
    resolved = set()
    fields = Counter()
    keys = 0
    for change in changes:
        key = change["id"]
        if (key in resolved or change["after"]==change["before"] or
                fingerprint(cards[key])!=change["after"] or not change["fields"]):
            raise ValueError(f"Stale change ledger at {key}")
        if key in disputed and not any("." in f for f in change["fields"]):
            raise ValueError(f"Review requires more than metadata at {key}")
        fields.update(change["fields"])
        keys+=bool(change["changed_answer"])
        resolved.add(key)
    if disputed-resolved:
        raise ValueError(f"Unresolved reviews {sorted(disputed-resolved)}")
    return {"by_file":by_file,"reviewed_ids":len(covered),"reviews":sum(sum(v.values()) for v in by_file.values()),
            "review_documents":len(evidence),"disputed_ids":len(disputed),"corrected_ids":len(resolved),
            "corrected_answers":keys,"fields_updated":dict(sorted(fields.items())),"unresolved":0}


def publication(row):
    if not row.get("published"):
        return "undated"
    delta = int(row["published"][:4])-row["year"]
    return "same_year" if not delta else "retrospective" if delta>0 else "advance"


def assess_features(cards):
    features = {k:v for k,v in cards.items() if k.startswith("feature-")}
    reviews = {p.stem:list(read(p)) for p in sorted(AUDITS.glob("features-*.jsonl"))}
    report = assess_reviews(features,reviews,[])
    per_year = Counter()
    documents = Counter()
    used = {u for r in cards.values() if not r["id"].startswith("feature-") for u in sources(r)}
    for key,row in features.items():
        if publication(row)!="same_year" or split(row)!="train":
            raise ValueError(f"Not contemporary training news at {key}")
        per_year[row["year"]]+=1
        documents[document(row["source"])]+=1
    expected = {y:12 for y in range(1950,2027) if split({"year":y})=="train"}
    if per_year!=expected:
        raise ValueError(f"Incomplete training archive {sorted(per_year.items())}")
    if max(documents.values())>2:
        raise ValueError(f"Overrepresented source {documents.most_common(1)}")
    return {**report,"by_year":dict(sorted(per_year.items())),"unique_primary":len(documents),
            "new_primary":len(documents.keys()-used)}


def review(cards):
    historical = {k:v for k,v in cards.items() if not k.startswith(("period-","feature-"))}
    reports = {n:list(read(AUDITS/f"{n}.jsonl")) for n in REPORTS}
    initial = assess_reviews(historical,reports,read(CHANGES))
    result_rows = list(read(AUDITS/"results.jsonl"))
    addresses = set()
    for r in result_rows:
        key = r["id"],r["field"]
        if r["url"]!=cards[r["id"]][r["field"]] or key in addresses:
            raise ValueError(f"Stale or repeated results reference {key}")
        addresses.add(key)
    additions = {k:v for k,v in cards.items() if k.startswith("period-")}
    more = {p.stem:list(read(p)) for p in sorted(AUDITS.glob("period-*.jsonl"))}
    current = assess_reviews(additions,more,[])
    for key,row in additions.items():
        if publication(row)!="same_year" or row["category"]!="news":
            raise ValueError(f"Not contemporary news at {key}")
    all_years = set(range(1950,2027))
    by_kind = Counter(publication(r) for r in cards.values())
    if {r["year"] for r in additions.values()}!=all_years:
        raise ValueError("Missing contemporary press years")
    usage = defaultdict(lambda:dict(primary_cards=0,cited=set(),years=set(),issue_years=set()))
    for r in cards.values():
        publisher = document(r["source"]).split("/")[0]
        usage[publisher]["primary_cards"]+=1
        for url in sources(r):
            meta = usage[url.split("/")[0]]
            meta["cited"].add(url)
            meta["years"].add(r["year"])
        if r.get("published"):
            usage[publisher]["issue_years"].add(int(r["published"][:4]))
    hosts = {k:dict(primary_cards=m["primary_cards"],documents=len(m["cited"]),
                    subject_years=len(m["years"]),publication_years=len(m["issue_years"]))
             for k,m in sorted(usage.items())}
    return {"original_snapshot_sha256":ORIGINAL,"initial":initial,"new":current,
            "contemporary_training":assess_features(cards),
            "result_urls_checked":len({document(r["url"]) for r in result_rows}),
            "result_references_checked":len(addresses),"published_relative_to_event":dict(by_kind),
            "totals":sources_report(list(cards.values())),"hosts":hosts}


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",type=Path,default=WORK/"review.json")
    p.add_argument("--derive",type=Path,help="Local original snapshot, only for rebuilding the correction ledger")
    args = p.parse_args()
    rows = sorted(editorial_archive(ROOT/"curated"),key=lambda r:r["id"])
    validate(rows)
    indexed = {r["id"]:r for r in rows}
    if args.derive:
        print("Correction ledger",dump(CHANGES,list(resolutions(args.derive,indexed))))
    else:
        report = review(indexed)
        args.out.parent.mkdir(exist_ok=True,parents=True)
        args.out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
        print("Covered",len(rows),"previous disputes",report["initial"]["disputed_ids"],
              "corrections",report["initial"]["corrected_ids"],"answer changes",report["initial"]["corrected_answers"])
        print(report["published_relative_to_event"])
