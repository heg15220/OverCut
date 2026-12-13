"""Additional styling stations traced from the photos in research, in metres.

These are artistic estimates for the exterior silhouette. Where possible wheel centres
and the tyre outer diameter are used as independent scales. They are NOT homologation data.
Entries allow individual front/rear overhangs, roof, duct shape, stance and sections.
"""
import json
from pathlib import Path
from functools import lru_cache


@lru_cache(maxsize=1)
def files():
    data={}
    for file in sorted(Path(__file__).with_name('forms').glob('*.json')):
        data.update(json.loads(file.read_text('utf-8-sig')))
    return data


def shape_of(key):
    return files().get(key,{})
