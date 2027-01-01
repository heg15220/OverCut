"""Join hand-written paraphrases and wrong answers to *training* articles only."""
from collections import Counter
import re

from history.build import has_answer
from quiz_data import LANGUAGES, ROOT, normalized, pool, read, split


def enrich(rows, experiment, rewrites, probes):
    """Check all paraphrases before touching the bilingual corpus.

    The formal test uses unseen seasons. The independent recall probe uses
    seen facts but not their alternate phrasing. Keep those IDs separate too.
    """
    allowed = {r["id"]:r for r in experiment if split(r)=="train" and "facts" not in r}
    protected = {r["id"] for r in probes}
    seen = {lang:{normalized(r[lang]["question"]) for r in rows} |
                 {normalized(r[lang]) for r in probes} for lang in LANGUAGES}
    required = {"id","es","en","extra_es","extra_en"}
    changes = []
    for rewrite in rewrites:
        key = rewrite["id"]
        if set(rewrite)!=required or key in protected or key not in allowed:
            raise ValueError(f"Unknown, reserved or duplicate training variant {key}")
        row = allowed.pop(key)
        for lang in LANGUAGES:
            q, extra = rewrite[lang], rewrite["extra_"+lang]
            if (not isinstance(q,str) or not 12<=len(q)<=400 or not q.endswith("?")
                    or (lang=="es" and "¿" not in q) or normalized(q) in seen[lang]):
                raise ValueError(f"Repeated or malformed variant {key} {lang}")
            seen[lang].add(normalized(q))
            if (not isinstance(extra,list) or len(extra)>2 or
                    any(not isinstance(x,str) or not normalized(x) or len(x)>160 for x in extra)):
                raise ValueError(f"Bad additional options at {key} {lang}")
            if any(t.strip()!=t or re.search(r"[\x00-\x1f]|<\|", t) for t in (q,*extra)):
                raise ValueError(f"Template or control character at {key} {lang}")
            options = pool(row,lang)+extra
            if len(set(map(normalized,options)))!=len(options) or len(options)>7:
                raise ValueError(f"Repeated option in {key} {lang}")
            for text in (q,row[lang]["question"]):
                for option in options:
                    if has_answer(text,option):
                        raise ValueError(f"Option {option!r} in {key} {lang} question")
        if len(rewrite["extra_es"])!=len(rewrite["extra_en"]):
            raise ValueError(f"Different size pools in {key}")
        changes.append((row,rewrite))
    for row,rewrite in changes:
        for lang in LANGUAGES:
            row[lang]["rewrite"] = rewrite[lang]
            if rewrite["extra_"+lang]:
                row[lang]["extras"] = row[lang].get("extras",[])+rewrite["extra_"+lang]
    return {"bilingual_rewrites":len(changes),
            "additional_wrong_choices":sum(len(r["extra_es"]) for _,r in changes),
            "by_decade":dict(sorted(Counter(r["year"]//10*10 for r,_ in changes).items())),
            "by_new_choices":dict(sorted(Counter(len(r["extra_es"]) for _,r in changes).items()))}


def training_variants(rows,experiment,folder=ROOT/"variants"):
    probes = list(read(ROOT/"audits"/"recall.jsonl"))
    batches = [list(read(folder/f"{i}.jsonl")) for i in range(3)]
    if not all(len(batch)==240 for batch in batches):
        raise ValueError("Incomplete set of press training paraphrases")
    report = enrich(rows,experiment,(v for batch in batches for v in batch),probes)
    if report["by_decade"]!={decade:90 for decade in range(1950,2021,10)}:
        raise ValueError("Paraphrase sample must cover each decade equally")
    return report
