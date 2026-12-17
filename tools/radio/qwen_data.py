"""Chronological driver/engineer radio turns. Use only evidence available at transmission time."""
from collections import defaultdict, Counter
from datetime import datetime
import json
from pathlib import Path
import re

CACHE = Path(__file__).resolve().parents[1] / "assets/.cache/radio-ai"
TIMING = CACHE/"timing"
QWEN = CACHE/"qwen"
REV = "70d244cc86ccca08cf5af4e1e306ecf908b1ad5e"


def clock(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def lines(file):
    return [json.loads(line) for line in (CACHE/file).read_text("utf8").splitlines()]


def scenario(prompt, language="en"):
    return f"<|im_start|>user\nF1 team radio ({language}). {prompt}<|im_end|>\n<|im_start|>assistant\n"


def context_index():
    by_date = {}
    counts = Counter()
    for path in sorted(TIMING.glob("sessions-*.json")):
        for session in json.loads(path.read_bytes()):
            key = session["session_key"]
            index = defaultdict(list)
            for endpoint in ("laps", "position", "race_control", "stints"):
                file = TIMING/f"{endpoint}-{key}.json"
                if not file.exists():
                    continue
                counts[endpoint] += 1
                for item in json.loads(file.read_bytes()):
                    start = item.get("date_start") or item.get("date")
                    car = str(item.get("driver_number"))
                    if endpoint == "stints":
                        index[endpoint, car].append((item["lap_start"], item))
                    elif start:
                        index[endpoint, car].append((clock(start), item))
            for values in index.values():
                values.sort(key=lambda pair: pair[0])
            by_date[session["date_start"][:10]] = index
    print("Timing files", counts, flush=True)
    return by_date


def at_clock(index, car, t):
    facts = []
    def latest(endpoint, before=t, number=car):
        return next((row for at, row in reversed(index.get((endpoint, number), [])) if at <= before), {})
    lap = latest("laps")
    if not lap:
        return facts
    n = lap["lap_number"]
    if t - clock(lap["date_start"]) > (lap.get("lap_duration") or 180) + 60:
        return facts
    facts.append(f"lap {n}")
    if lap.get("is_pit_out_lap"):
        facts.append("pit exit")
    last = latest("laps", clock(lap["date_start"]) - 0.1)
    if last.get("lap_duration"):
        facts.append(f"last lap {last['lap_duration']:.1f}s")
    pos = latest("position").get("position")
    if pos:
        facts.append(f"P{pos}")
    tyres = latest("stints", n)
    if tyres.get("compound") and n <= tyres["lap_end"]:
        age = n - tyres["lap_start"] + (tyres.get("tyre_age_at_start") or 0)
        facts.append(f"{tyres['compound']} age {age}")
    for who in (car, "None"):
        msg = latest("race_control", t, who)
        if msg and t-clock(msg["date"]) <= 45 and msg.get("message"):
            facts.append(msg["message"][:70])
    return facts


def samples():
    meta = {r["id"]: r for r in lines("messages.jsonl")}
    data = lines("sequence.jsonl")
    index = context_index()
    last, seen, examples = {}, set(), []
    counts = Counter()
    for r in sorted(data, key=lambda row: clock(row["message_timestamp"])):
        text = " ".join((r["transcription"] or "").split())
        key = re.sub(r"\W+", " ", text.lower()).strip()
        if not (2 <= len(key.split()) <= 54) or re.search(r"\b(\w+)(?: \1){4,}\b", key) or "<|" in text:
            continue
        car, race = r["racing_number"], r["race_id"]
        now = clock(r["message_timestamp"])
        previous = last.get((race, car))
        last[race, car] = now, text
        if key in seen:
            continue
        seen.add(key)
        facts = at_clock(index.get(r["session_date"], {}), car, now)
        timed = bool(facts)
        prior = bool(previous and 0 < now - previous[0] <= 180)
        if prior:
            facts.append("prior: " + previous[1][:118])
        speaker = meta.get(r["id"], {}).get("speaker")
        if speaker in ("driver", "engineer"):
            facts.append(speaker)
        subject = race.replace("_Grand_Prix", "").replace("_", " ")
        facts.insert(0, subject)
        test = race.startswith("2025_")
        examples.append((scenario(", ".join(facts)), text, test))
        counts["heldout" if test else "train"] += 1
        counts["timed"] += timed
        counts["prior"] += prior
        counts["train_timed"] += timed and not test
        counts["train_prior"] += prior and not test
        counts["position"] += any(re.match("P[0-9]", x) for x in facts)
        counts["tyre"] += any(" age " in x for x in facts)
    print("Examples", counts, flush=True)
    return examples


if __name__ == "__main__":
    samples()
