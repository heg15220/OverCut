"""Build a bilingual F1 quiz from the pinned CC BY 4.0 F1DB tables.

Only Python 3.10+ and the standard library are required. The stored answer
comes first for training. Always shuffle before rendering a quiz to a player.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import sqlite3
import tempfile
import unicodedata
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

if __package__:
    from .races import race_questions
    from .standings import championship_questions
    from .circuits import calendar_questions
    from .technology import engineering_questions
    from .careers import career_questions
else:
    from races import race_questions
    from standings import championship_questions
    from circuits import calendar_questions
    from technology import engineering_questions
    from careers import career_questions

VERSION = "v2026.23.0"
RELEASE = f"https://github.com/f1db/f1db/releases/download/{VERSION}/f1db-sqlite.zip"
ZIP_HASH = "07ab1ff7725546e0dccb656f374ba4503ec27d66ed4d257d377866a240d993bc"
DB_HASH = "45f41354d72c24060daf6160c18c924e21a5cb074977778b26de25c53069b836"
SOURCE = f"https://github.com/f1db/f1db/blob/{VERSION}/src/data/"
DEFAULT_DB = Path(__file__).resolve().parents[3] / "outputs/quiz-ai/f1db.db"
CATEGORIES = {"races", "drivers", "teams", "brands", "tracks", "qualifying", "championships",
              "engineering", "stories", "regulations", "news"}


def database(path: Path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(RELEASE, timeout=90) as response:
            payload = response.read(32 * 1024 * 1024)
        if hashlib.sha256(payload).hexdigest() != ZIP_HASH:
            raise ValueError(f"Unexpected download for {VERSION}. Check checksums_sha256.txt")
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            data = archive.read("f1db.db")
        if hashlib.sha256(data).hexdigest() != DB_HASH:
            raise ValueError("Unexpected SQLite content")
        with path.open("xb") as file:
            file.write(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != DB_HASH:
        raise ValueError(f"Expected F1DB {VERSION} at {path}. Supply the pinned release via --database")
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)
    db.row_factory = sqlite3.Row
    return db


def normalized(text):
    """Treat accented/unaccented aliases, punctuation and case as equivalent."""
    return " ".join(re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", text).casefold()
                               .encode("ascii", "ignore").decode("ascii")))


def has_answer(question, option):
    return " " + normalized(option) + " " in " " + normalized(question) + " "


def validate(item):
    if not 1950 <= item["year"] <= 2026 or item["category"] not in CATEGORIES:
        raise ValueError(item["id"])
    if not item["source"].startswith(SOURCE) or not item["source"].endswith(".yml"):
        raise ValueError(item["source"])
    for lang in ("es", "en"):
        data = item[lang]
        question, choices = data["question"], data["options"] + data["extras"]
        if not question.endswith("?") or (lang == "es" and "¿" not in question):
            raise ValueError(question)
        if len(data["options"]) != 4 or len(set(map(normalized, choices))) != len(choices):
            raise ValueError(choices)
        if not all(s.strip() == s and s and "\n" not in s for s in [question, *choices, data["explanation"]]):
            raise ValueError(item)
        if any(has_answer(question, choice) for choice in choices):
            raise ValueError(f"Option embedded in question {item['id']}")
        if choices[0] not in data["explanation"]:
            raise ValueError(f"No explicit answer in explanation of {item['id']}")


class Corpus:
    """One fact per id. Rank negatives by proximity and use seeded tie breaking."""

    def __init__(self, stream, seed):
        self.stream, self.seed = stream, seed
        self.categories, self.families, self.years = Counter(), Counter(), Counter()
        self.ids = set()
        self.questions = {"es": set(), "en": set()}
        self.excluded = Counter()

    def rank(self, key):
        return hashlib.blake2b(f"{self.seed}:{key}".encode(), digest_size=8).digest()

    def put(self, event, year, category, family, source, answer, candidates, es, en, facts, suffix=""):
        """candidates is a list of (distance, label), sorted here. An option
        may be a literal string for both languages or an (es, en) pair."""
        item_id = f"db-{event}-{family}" + (f"-{suffix}" if suffix else "")
        if item_id in self.ids:
            raise ValueError(f"Duplicate id {item_id}")

        def pair(label):
            return (label, label) if isinstance(label, str) else tuple(label)

        # Exclude an option in either language if already named in a clue.
        choices = []
        used = [set(), set()]

        def accept(label):
            labels = pair(label)
            for i, question in enumerate([es[0], en[0]]):
                key = normalized(labels[i])
                if not key or key in used[i] or has_answer(question, labels[i]):
                    return False
            choices.append(labels)
            for i, label in enumerate(labels):
                used[i].add(normalized(label))
            return True

        if not accept(answer):
            self.excluded["answer-in-clue"] += 1
            return
        ordered = sorted(candidates, key=lambda x: (x[0], self.rank(f"{item_id}:{x[1]}")))
        for _, name in ordered:
            accept(name)
            if len(choices) == 7:
                break
        if len(choices) < 4:
            self.excluded["too-few-distinct-peers"] += 1
            return
        data = dict(id=item_id, category=category, year=year, family=family, event=event, source=SOURCE + source,
                    facts={"year": year, **{k: v for k, v in facts.items() if v is not None}})
        for i, (lang, (question, explanation)) in enumerate([("es", es), ("en", en)]):
            key = normalized(question)
            if key in self.questions[lang]:
                raise ValueError(f"Duplicate question {item_id} {question}")
            self.questions[lang].add(key)
            data[lang] = dict(question=question, options=[label[i] for label in choices[:4]],
                              explanation=explanation, extras=[label[i] for label in choices[4:]])
        validate(data)
        self.stream.write(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
        self.ids.add(item_id)
        self.categories[category] += 1
        self.families[family] += 1
        self.years[year] += 1

    def summary(self):
        return {"source": VERSION, "seed": self.seed, "count": len(self.ids), "years": len(self.years),
                "categories": self.categories, "families": self.families, "excluded": self.excluded}


def build(db, output, seed):
    output.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False, mode="w", encoding="utf-8",
                                     newline="\n", suffix=".part") as stream:
        temp = Path(stream.name)
        try:
            corpus = Corpus(stream, seed)
            race_questions(db, corpus)
            championship_questions(db, corpus)
            calendar_questions(db, corpus)
            engineering_questions(db, corpus)
            career_questions(db, corpus)
            if set(corpus.years) != set(range(1950, 2027)):
                raise ValueError("Missing year")
        except Exception:
            stream.close()
            temp.unlink(missing_ok=True)
            raise
    os.replace(temp, output)
    return corpus.summary()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=DEFAULT_DB, help="F1DB SQLite v2026.23.0")
    parser.add_argument("--output", type=Path, required=True, help="UTF-8 JSON Lines output")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    if args.database.resolve() == args.output.resolve():
        parser.error("Choose different database and output paths")
    db = database(args.database)
    try:
        print(json.dumps(build(db, args.output, args.seed), indent=2, sort_keys=True))
    finally:
        db.close()


if __name__ == "__main__":
    main()
