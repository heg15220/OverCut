"""RF-SIM-12 RF-3D-03 RNF-05/06/07 SRS §7.2. Compact transport for saved races."""
from pathlib import Path
import hashlib
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlasgeo import HERE, STAGE, load, np, selection, LineString
from pit.registry import length


def encode(points):
    out = []
    previous = np.zeros(2,dtype=int)
    for p in np.rint(points*100).astype(int):
        for v in p-previous:
            n = -2*v-1 if v<0 else 2*v
            while n>=32:
                out.append(chr(95+(int(n)&31)))
                n >>= 5
            out.append(chr(63+int(n)))
        previous = p
    return "".join(out)


def compact(row):
    # Douglas-Peucker for transport only. Bound lateral and accumulated
    # drift, as long straight garage fronts often need just two anchors.
    line = LineString(row["points"])
    reduced = line.simplify(.018,preserve_topology=False)
    if line.length - reduced.length > .075:
        reduced = line
    pts = np.asarray(reduced.coords)
    total = length(pts)[-1]
    mid, a, b = [row[k] for k in ("lineM","boxStartM","boxEndM")]
    # The limits have to span every box as well as the timing station.
    # These are gameplay marks, not the organiser's regulatory coordinates.
    first = min(a, mid)
    last = max(b, mid)
    start = max(first*.3,first-36.)
    end = min(total-(total-last)*.3,last+36.)
    if not (0 < start < first and last < end < total and a-start>8. and end-b>8.):
        raise ValueError(f"{row['id']} invalid limiter span")
    share = lambda metres: round(metres/row["lengthM"],8)
    data = dict(revision=row["revision"],kind=row["kind"],side=row["side"],
                path=encode(pts),lineAt=share(mid),boxFrom=share(a),boxTo=share(b),
                limitFrom=share(start),limitTo=share(end))
    data["hash"]=hashlib.sha256(json.dumps(data,separators=(",",":")).encode()).hexdigest()[:16]
    return data


def package(rows):
    if set(rows)!={str(i) for i in selection([]) if i!=55}:
        raise ValueError("Check coverage of closed circuits")
    props = [json.dumps(i)+":"+json.dumps(compact(row),separators=(",",":")) for i,row in rows.items()]
    return ("{\n"+",\n".join(props)+"\n}\n").encode()


if __name__ == "__main__":
    if sys.argv[1:] not in (["--review"],[]):
        raise SystemExit("Pass --review for an intermediate route QA, or no arguments to pack the Blender outputs")
    rows = (load(STAGE/"qa/pit-lanes.json") if sys.argv[1:] == ["--review"] else
            {str(i):load(STAGE/f"scene/{i}/pit.json") for i in selection([]) if i!=55})
    path = STAGE/"data"/"atlasPitLanes.json"
    payload = package(rows)
    path.write_bytes(payload)
    print(len(rows),path.name,len(payload))
