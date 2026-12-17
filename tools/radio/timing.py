"""Fetch only past race sessions used in the transcript collection. RF-CMD-03."""
from pathlib import Path
import json
import subprocess
import time

CACHE = Path(__file__).resolve().parents[1] / "assets/.cache/radio-ai"
TIMING = CACHE/"timing"


def fetch(endpoint, query):
    file = TIMING / (endpoint + "-" + query.split("=")[-1] + ".json")
    if not file.exists():
        time.sleep(2.1)
        raw = subprocess.check_output(["curl", "-fsSL", "--retry", "3", "--max-time", "35",
                                       f"https://api.openf1.org/v1/{endpoint}?{query}"])
        if not isinstance(json.loads(raw), list):
            raise ValueError(endpoint)
        file.write_bytes(raw)
    return json.loads(file.read_bytes())


if __name__ == "__main__":
    TIMING.mkdir(exist_ok=True)
    dates = {json.loads(line)["session_date"] for line in (CACHE/"races.jsonl").read_text("utf8").splitlines()}
    sessions = [s for y in (2023, 2024, 2025) for s in fetch("sessions", f"session_name=Race&year={y}")
                if s["date_start"][:10] in dates]
    print(len(sessions), "sessions", flush=True)
    for endpoint in ("laps", "race_control", "position", "stints"):
        for i, session in enumerate(sessions):
            if i % 10 == 0:
                print(endpoint, i, flush=True)
            fetch(endpoint, "session_key=" + str(session["session_key"]))
