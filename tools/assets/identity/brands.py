"""Fictional racing wordmarks, used only while painting car assets.

SRS §7.2, RF-3D-01/02/04/05/06, RF-FIN-05 and RNF-02/03/04.
No network, font, rendering or game-state dependency. Only replace explicit
wordmarks. Never invent text for a number, driver, control or unknown label.
"""

from functools import lru_cache
import json
from pathlib import Path
import re
import unicodedata


CATALOGUE = Path(__file__).with_name("brands.json")
DATA = json.loads(CATALOGUE.read_text(encoding="utf-8"))
_APOSTROPHES = "’‘ʼ'"
_TABLE = str.maketrans({**{c: "'" for c in _APOSTROPHES}, "‑": "-", "‐": "-"})
_WS = re.compile(r"\s+")
_PROTECTED = frozenset(DATA["protected"])
_PERSON = re.compile(r"^(?:[A-ZÀ-ÖØ-Þ]\.\s*){1,3}[A-ZÀ-ÖØ-Þ][\wÀ-ÿ'’.-]+(?:\s+[\wÀ-ÿ'’.-]+)?$")


def _key(text):
    return _WS.sub(" ", unicodedata.normalize("NFC", text).translate(_TABLE).casefold().strip())


def _index():
    index = {}
    single = set()
    for family, rows in DATA["groups"].items():
        for label, alias_ in rows.items():
            key = _key(label)
            if not key or not alias_.strip() or key in index or key == _key(alias_):
                raise ValueError(f"Invalid or duplicate wordmark: {label!r}")
            index[key] = alias_
            if family == "fragments":
                single.add(key)
    return index, single


_INDEX, _SINGLE = _index()
_KEEP = frozenset(_key(label) for label in DATA["generic"])


def _pattern():
    # Longest first so "Red Bull" and "Red Bull Cola" stay coherent with
    # their short variants. Never match a syllable inside another word.
    phrases = []
    for key in sorted(_INDEX.keys() - _SINGLE, key=lambda x: (-len(x), x)):
        item = re.escape(key).replace(r"\ ", r"\s+").replace("'", "['’‘ʼ]").replace(r"\-", "[-‐‑]")
        phrases.append(item)
    return re.compile(r"(?<!\w)(?:" + "|".join(phrases) + r")(?!\w)", re.IGNORECASE)


_PHRASE = _pattern()


def _case(source, target):
    if source.isupper():
        return target.upper()
    if source.islower():
        return target.lower()
    if source.istitle() and target.islower():
        return target.title()
    return target


def _styled(source, target):
    # Reuse the car's typography (case, internal spacing, punctuation).
    words = _WS.split(source)
    parts = target.split(" ")
    if len(words) == len(parts):
        separators = _WS.findall(source) + [""]
        result = "".join(_case(word, part) + gap for word, part, gap in zip(words, parts, separators))
    else:
        result = _case(source, target)
    for mark in ("'", "’", "‘", "ʼ"):
        if mark in source:
            result = re.sub("['’‘ʼ]", mark, result)
            break
    return result


def _tracked(source):
    # "L E Y T O N   H O U S E" is typeset on a single panel. Preserve the
    # tracking and the wider gap between words rather than rendering "LAYTONHALL".
    if not re.fullmatch(r"[^\s](?:\s+[^\s]){1,}", source):
        return None
    chunks = re.split(r"(\s{2,})", source)
    plain = " ".join("".join(chunk.split()) for chunk in chunks[::2])
    target = _INDEX.get(_key(plain))
    if target is None:
        return None
    parts = _styled(plain, target).split(" ")
    if len(parts) != len(chunks[::2]):
        return None
    return "".join(" ".join(part) + gap for part, gap in zip(parts, chunks[1::2] + [""]))


@lru_cache(maxsize=16384)
def alias(text: str) -> str:
    """Return a livery label. Preserve unknown, technical and driver text verbatim."""
    if not text or not isinstance(text, str):
        return text
    source = text.strip()
    if not source or source in _PROTECTED:
        return text
    key = _key(source)
    if key in _KEEP:
        return text
    if key in _INDEX:
        target = _styled(source, _INDEX[key])
    elif _PERSON.fullmatch(source):
        return text
    else:
        target = _tracked(source)
        if target is None:
            target = _PHRASE.sub(lambda m: _styled(m[0], _INDEX.get(_key(m[0]), m[0])), source)
    pos = text.index(source)
    return text[:pos] + target + text[pos + len(source):]
