"""Audit bilingual evidence, reserve sources, and build reproducible news SFT data."""
import argparse
from collections import Counter, defaultdict
from datetime import date
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlparse

from quiz_data import LANGUAGES, ROOT, distances, normalized, pool, read, split
from comparisons import Evidence

CATEGORIES = {"races", "drivers", "teams", "brands", "tracks", "qualifying", "championships",
              "engineering", "stories", "regulations", "news"}
WORK = Path("outputs/quiz-ai")


def document(url):
    """Count a PDF once and collapse different locales of the same Motorsport story."""
    parsed = urlparse(url)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or not parsed.path.strip("/") or any(ch.isspace() for ch in url)):
        raise ValueError(f"Invalid source {url!r}")
    host = parsed.hostname.removeprefix("www.")
    path = unquote(parsed.path).rstrip("/")
    if host == "formula1.com":
        # Slugs can be translated, contain escaped spaces or even repeat the
        # article ID. The case-sensitive CMS ID is the stable part of the URL.
        match = re.search(r"/article[./].*\.([A-Za-z0-9]{16,26})(?:\.html)?$", path)
        if match:
            path = "/article/" + match[1]
    if host.endswith(".motorsport.com") or host == "motorsport.com":
        host = "motorsport.com"
        if path.rsplit("/", 1)[-1].isdecimal():
            path = "/" + path.rsplit("/", 1)[-1]
    return host + path


def sources(row):
    return {document(row[k]) for k in ("source", "corroboration") if row.get(k)}


def issue_month(url):
    """Keep the original issue date at monthly precision. Never invent a day."""
    months = ("january","february","march","april","may","june","july","august",
              "september","october","november","december")
    match = re.match(r"motorsportmagazine\.com/archive/article/([a-z]+)-(\d{4})/",document(url))
    if match and match[1] in months:
        return f"{match[2]}-{months.index(match[1])+1:02d}"
    return None


def editorial_archive(folder):
    for path in folder.glob("*.jsonl"):
        for row in read(path):
            month = issue_month(row["source"])
            # The web timestamp on a scanned issue is often its digitisation date.
            if month:
                row["published"] = month
            yield row


def validate(rows):
    ids, seen = set(), {lang: {} for lang in LANGUAGES}
    for row in rows:
        key = row["id"]
        if key in ids or not re.fullmatch(r"[a-z0-9-]+", key):
            raise ValueError(f"Invalid or duplicate ID {key}")
        ids.add(key)
        if not (1950 <= row["year"] <= 2026 and row["category"] in CATEGORIES):
            raise ValueError(f"Bad event year or category for {key}")
        first = document(row["source"])
        if row.get("corroboration") and document(row["corroboration"]) == first:
            raise ValueError(f"Same document cited twice at {key}")
        if "published" in row:
            stamp = row["published"]
            if len(stamp)==7 and stamp==issue_month(row["source"]):
                stamp += "-01"
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",stamp) or date.fromisoformat(stamp)>date(2026,12,31):
                raise ValueError(f"Invalid source date at {key}")
        for lang in LANGUAGES:
            local = row[lang]
            q, reason, options = local["question"], local["explanation"], pool(row, lang)
            if (not q.endswith("?") or (lang == "es" and "¿" not in q)
                    or len(q) > 400 or not 12 <= len(reason) <= 700):
                raise ValueError(f"Invalid question or explanation at {key} {lang}")
            norm = normalized(q)
            if norm in seen[lang]:
                raise ValueError(f"Repeated {lang} question {key} = {seen[lang][norm]}")
            seen[lang][norm] = key
            if (len(local["options"]) != 4 or len(options)>7
                    or len(set(map(normalized, options))) != len(options)
                    or any(len(o)>160 or not normalized(o) for o in options)):
                raise ValueError(f"Invalid options at {key} {lang} {options}")
            if "alternatives" in local and len(local["alternatives"])!=len(options)-1:
                raise ValueError(f"Misaligned counterexamples at {key} {lang}")
            notes = [s for s in local.get("alternatives",[]) if s]
            for text in (q, reason, *options, *notes):
                if not text.strip() or text.strip()!=text or re.search(r"[\x00-\x1f]|<\|",text):
                    raise ValueError(f"Bad text at {key} {lang} {text!r}")
        if len(pool(row,"es")) != len(pool(row,"en")):
            raise ValueError(f"Different number of translations {key}")
        if "observations" in row:
            d = distances(row)
            if len(d)!=len(pool(row,"es"))-1 or min(d)!=d[0]:
                raise ValueError(f"Wrong nearest peer for {key}")


def dump(path, rows):
    with path.open("w",encoding="utf-8",newline="\n") as output:
        for item in rows:
            print(json.dumps(item,ensure_ascii=False,separators=(",",":")),file=output)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def eligible(rows):
    """Keep the test seasons whole. Quarantine cross-split document aliases.

    Check both the primary article and secondary evidence, including shared
    technical specifications and retrospective features. A quarantined example
    is still eligible for the game, only the ML experiment is restricted.
    """
    owners = defaultdict(set)
    for row in rows:
        owners[split(row)].update(sources(row))
    withheld = {}
    seen = set()
    for name in ("test", "selection", "dev", "train"):
        withheld[name] = seen.copy()
        seen.update(owners[name])
    return [r for r in rows if sources(r).isdisjoint(withheld[split(r)])]


def supervised(cards, history):
    return [r for r in eligible(history + cards) if split(r) in ("train", "dev")]


def sources_report(cards):
    index = defaultdict(set)
    for r in cards:
        for url in sources(r):
            index[url.split("/",1)[0]].add(url)
    return {
        "cards":len(cards),
        "unique_primary_documents":len({document(r["source"]) for r in cards}),
        "unique_documents_by_host":{k:len(v) for k,v in sorted(index.items())},
        "additional_citations":sum(1 for r in cards if r.get("corroboration")),
        "issue_months":sum(len(r.get("published",""))==7 for r in cards),
        "event_years":sorted({r["year"] for r in cards}),
        "by_category":dict(Counter(r["category"] for r in cards)),
        "by_publication_year":dict(sorted(Counter(r.get("published","unknown")[:4]
                                                    if "published" in r else "unknown" for r in cards).items()))
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--history",type=Path,default=WORK/"history-final.jsonl")
    parser.add_argument("--database",type=Path,default=WORK/"f1db.db")
    parser.add_argument("--curated",type=Path,default=ROOT/"curated")
    parser.add_argument("--out",type=Path,default=WORK)
    parser.add_argument("--without-variants",action="store_true",
                        help="Prepare the unaugmented reference corpus for comparison")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    history = list(read(args.history))
    cards = sorted(editorial_archive(args.curated),key=lambda r:r["id"])
    if not cards or not history or not all("facts" in r for r in history):
        raise ValueError("Both structured facts and editorial cards are required")
    if any("facts" in r for r in cards):
        raise ValueError("Editorial cards must use their own explanation as evidence")
    from history.quality import Reviewer
    evidence = Evidence(args.database)
    try:
        reviewer = Reviewer(evidence.db)
        history = [checked for r in history if (checked := reviewer.review(r)) is not None]
        for item in history:
            evidence.enrich(item)
    finally:
        evidence.close()
    rows = history + cards
    validate(rows)
    experiment = eligible(rows)
    variants = None
    if not args.without_variants:
        from variants import training_variants
        variants = training_variants(rows,experiment)
        validate(cards)
    stage = [r for r in experiment if split(r) in ("train", "dev")]
    holdout = [r for r in experiment if split(r) in ("test", "selection")]
    supervised_ids = {r["id"] for r in stage}
    report = {"all_questions":len(rows),"editorial":sources_report(cards),"training_variants":variants,
              "history_questions":len(history),"reviewed_history_ids":len(reviewer.changes),
              "masked_driver_clues":sum(r["family"] in {"fastest-lap-constructor","podium-engine"} for r in history),
              "incl_counterexamples":sum("alternatives" in r["es"] for r in history),
              "split":dict(Counter(split(r) for r in rows)),
              "isolated_split":dict(Counter(split(r) for r in experiment)),
              "editorial_in_training":sum(split(r)=="train" and "facts" not in r for r in stage),
              "history_in_training":sum(split(r)=="train" and "facts" in r for r in stage),
              "history_excluded_by_source":sum(split(r)=="train" and r["id"] not in supervised_ids for r in history),
              "excluded_cross_split_sources":[r["id"] for r in cards if split(r)=="train" and r["id"] not in supervised_ids],
              "hashes":{"history_input":hashlib.sha256(args.history.read_bytes()).hexdigest(),
                        "holdout":dump(args.out/"holdout.jsonl",holdout),
                        "supervised":dump(args.out/"supervised.jsonl",stage),
                        "corpus":dump(args.out/"all.jsonl",rows)}}
    (args.out/"corpus.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False))


if __name__ == "__main__":
    main()
