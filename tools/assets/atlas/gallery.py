"""RF-3D-03/04, RNF-05/08/09, SRS §7.2. Offline review of the Blender masters.

A single file for opening from disk. No network, server or render engine.
All views are tied to the SHA of the actual scene, even for partial reviews.
"""
from release_data import HERE, STAGE, OUT, IDS, SITES, TAG, MANAGER, READ, credits, scene
from base64 import b64encode
import math
import json
import sys

VIEWS = ("Grid", "Sector", "Overview")
WIDTH = 960
SAMPLES = 5
NAME = "OverCut-Atlas.html"
REVIEW = STAGE/"qa"/"review"


def picture(i, view, digest):
    return REVIEW / f"{i:03}-{view}-{WIDTH}-{SAMPLES}-{digest[:10]}.jpg"


def profile(points, closed):
    line = points + points[:1] if closed else points
    stations = [0.]
    for p, q in zip(line, line[1:]):
        stations.append(stations[-1]+math.hypot(q[0]-p[0],q[2]-p[2]))
    if stations[-1] < 100:
        raise ValueError("Invalid centreline")
    # Keep both extrema of each interval. A uniformly decimated outline
    # would flatten short ramps, especially on circuits with a flyover.
    stride = max(1, len(line)//250)
    keep = {0, len(line)-1}
    for start in range(0,len(line),stride):
        block = range(start, min(len(line), start+stride))
        keep.update((start,min(block,key=lambda k:line[k][1]),max(block,key=lambda k:line[k][1])))
    return [[round(stations[k],2),*line[k][:3]] for k in sorted(keep)]


def collect(i):
    path = scene(i)
    proof = READ(path/"checked.json")
    native = READ(path/"blender.json")
    model = READ(path/"web.json")
    data = READ(STAGE/f"data/atlas/{i}.json")
    site = SITES[i]
    if proof["version"] != "survey-5" or proof["blendSha"]!=native["masterSha256"] or proof["webSha"]!=model["sha256"]:
        raise ValueError(f"{i} stale verification")
    photos = []
    for view in VIEWS:
        jpeg = picture(i, view, proof["blendSha"]).read_bytes()
        if not jpeg.startswith(b"\xff\xd8") or not jpeg.endswith(b"\xff\xd9"):
            raise ValueError(f"Truncated preview of {i} {view}")
        photos.append(b64encode(jpeg).decode())
    stats = native["stats"]
    lidar = stats.get("lidar") or {}
    text = {key:site[key] for key in ("name","kind","surface","country","geometrySource","elevationSource","confidence")}
    line=profile(data["points"],data["closed"])
    return dict(**text,id=i,estimated=site.get("estimated",[]),closed=data["closed"],
                metres=line[-1][0],base=data["heightBase"],line=line,
                web=model["bytes"],digest=proof["blendSha"],photos=photos,
                trees=stats["trees"],buildings=stats["buildings"],seats=stats["modelledSeats"],
                source=stats["photo"],step=stats["photoStepM"],extent=stats["landscape"]["extentM"],
                returns=lidar.get("source") if not lidar.get("historicExclusion") else None)


def generate(selection=None):
    ids=IDS if selection is None else selection
    records=[collect(i) for i in ids]
    if selection is None:
        audit=READ(OUT/"Atlas-audit.json")
        if [(r["id"],r["blendSha"]) for r in audit] != [(r["id"],r["digest"]) for r in records]:
            raise ValueError("Different generations in views and audit")
    body=json.dumps(dict(tag=TAG,items=records,credits=credits(ids).decode()),ensure_ascii=False,
                    allow_nan=False,separators=(",",":")).replace("<","\\u003c")
    html=(HERE/"gallery.html").read_text(encoding="utf-8")
    if html.count("/*ATLAS*/")!=1:
        raise ValueError("Invalid gallery template")
    logo=MANAGER.parent/"app/components/Resources/LogoOverCut.png"
    html=html.replace("__LOGO__",b64encode(logo.read_bytes()).decode())
    full=html.replace("/*ATLAS*/",body)
    out=(OUT/NAME) if selection is None else STAGE/"qa"/"sample.html"
    out.parent.mkdir(exist_ok=True,parents=True)
    tmp=out.with_suffix(".html.tmp")
    tmp.write_bytes(full.encode())
    tmp.replace(out)
    print(f"{len(ids)} scenes, {len(ids)*len(VIEWS)} views, {out.stat().st_size} bytes",flush=True)
    return out


if __name__=="__main__":
    generate([int(i) for i in sys.argv[1:]] or None)
