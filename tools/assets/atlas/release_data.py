"""RF-3D-01/02/03/04 RNF-02/03/04/05/07/09 §7.2. Publish *checked* data only.

The commit carries the live manifest. The release carries GLBs, native
scenes, the georeferenced inputs and the evidence needed to audit them.
"""
from pathlib import Path
import hashlib
import json
import re
import shutil
import sys

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[2]
CACHE=HERE.parent/".cache"
STAGE=CACHE/"atlas-stage"
PUBLIC=REPO/"overcut/frontend/public"
MANAGER=REPO/"overcut/frontend/src/modules/overcutManager"
NOTICES=PUBLIC/"atlas-credits.txt"
TAG="atlas-20261213-grand-prix"
OUT=STAGE/TAG
OUT.mkdir(exist_ok=True)
READ=lambda path:json.loads(path.read_bytes())
CATALOG=READ(STAGE/"data/atlasCatalog.json")
SITES={row["id"]:row for row in CATALOG if row["available"]}
IDS=sorted(SITES)
PHOTO_CREDITS=READ(HERE/"orthos/credits.json")
FOLDERS=("web","masters","blend")
if set(IDS)!=set(range(1,158))-{56,148} or {s["id"] for s in CATALOG if not s["available"]}!={56,148}:
    raise ValueError("Unexpected atlas coverage")


def sha(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source,"sha256").hexdigest()


def encode(obj):
    return (json.dumps(obj,ensure_ascii=False,allow_nan=False,indent=2)+"\n").encode()


def scene(i):
    return STAGE/"scene"/str(i)


def check_compressed_images(web, expected):
    """Check all images, including signs hidden from the two web cameras."""
    with web.open("rb") as f:
        f.seek(12)
        length=int.from_bytes(f.read(4),"little")
        if f.read(4)!=b"JSON" or length>web.stat().st_size-28:
            raise ValueError(f"{web.name} invalid GLB JSON")
        doc=json.loads(f.read(length))
        body=int.from_bytes(f.read(4),"little")
        if f.read(4)!=b"BIN\x00" or body+28+length!=web.stat().st_size:
            raise ValueError(f"{web.name} invalid GLB body")
        if len(doc.get("images",[]))!=expected or expected<1:
            raise ValueError(f"{web.name} missing texture")
        for image in doc["images"]:
            view=doc["bufferViews"][image["bufferView"]]
            start=view.get("byteOffset",0)
            if (image.get("mimeType")!="image/ktx2" or view.get("buffer",0)!=0 or
                start<0 or view["byteLength"]<80 or start+view["byteLength"]>body):
                raise ValueError(f"{web.name} invalid KTX2 range")
            f.seek(28+length+start)
            header=f.read(80)
            if header[:12]!=bytes.fromhex("ab4b5458203230bb0d0a1a0a"):
                raise ValueError(f"{web.name} invalid KTX2 magic")
            w,h=(int.from_bytes(header[n:n+4],"little") for n in (20,24))
            if not w or not h or w%4 or h%4:
                raise ValueError(f"{web.name} {image.get('name')} invalid block dimensions {w}x{h}")


def checked(i):
    d=scene(i)
    proof=READ(d/"proof.json")
    report=READ(d/"checked.json")
    model=READ(d/"web.json")
    native=READ(d/"blender.json")
    surveyed=READ(d/"survey.json")
    target=Path(model["path"])
    if not re.fullmatch(r"circuits/atlas/\d{3}-[a-z0-9-]+\.glb",model["path"]) or not target.name.startswith(f"{i:03}-"):
        raise ValueError(f"{i} invalid release filename")
    web=STAGE/"web"/target.name
    master=STAGE/"masters"/target.name
    blend=STAGE/"blend"/f"{i:03}.blend"
    if set(proof)!={"survey","foundation","blend","web","check"} or report["id"]!=i:
        raise ValueError(f"{i} unfinished authoring")
    if model["build"]!="survey-5" or model["build"]!=report["version"] or model["build"]!=native["version"] or native["id"]!=i:
        raise ValueError(f"{i} mixed generation")
    if native["inputs"]!=surveyed["sources"] or surveyed["sources"]["layout"]!=sha(STAGE/f"data/atlas/{i}.json"):
        raise ValueError(f"{i} stale layout")
    projections={"photo":CACHE/f"atlas-ortho/{i}.jpg",
                 "landscape":CACHE/f"atlas-distance/{i}.json","canopy":CACHE/f"atlas-canopy/{i}.json",
                 "water":CACHE/f"atlas-hydro/{i}.json","district":CACHE/f"atlas-skyline/{i}.json",
                 "vectors":HERE/"periods/oran.py" if i==116 else CACHE/f"atlas-context/{i}.json",
                 "frames":d/"frames.json","elevation":d/"detail.f32",
                 "city":CACHE/f"atlas-city/{i}.json","lidar":CACHE/f"atlas-lidar/{i}.json"}
    for field,path in projections.items():
        if surveyed["sources"][field]!=(sha(path) if path.exists() else None):
            raise ValueError(f"{i} stale {field}")
    if not (sha(web)==report["webSha"]==model["sha256"]
            and sha(master)==report["editableSha"]
            and sha(blend)==report["blendSha"]==native["masterSha256"]):
        raise ValueError(f"{i} release SHA mismatch")
    for p in (web,master):
        with p.open("rb") as f:
            if f.read(8)!=b"glTF\x02\0\0\0" or int.from_bytes(f.read(4),"little")!=p.stat().st_size:
                raise ValueError(f"{i} malformed GLB")
    if not (0<web.stat().st_size==model["bytes"]<=60000000 and model["maxDeviationM"]<=.01
            and report["maxDeviationM"]<=.01 and report["packedImages"]>0):
        raise ValueError(f"{i} budget, packing or centreline failure")
    check_compressed_images(web,model["textures"])
    stats=native["stats"]
    if SITES[i]["kind"]!="hill":
        from pit.pack import compact
        from pit.registry import register, Venue
        saved=READ(d/"pit.json")
        info=stats.get("pit",{})
        if (saved["id"]!=i or saved.get("revision")!=SITES[i]["revision"] or
                compact(saved)["hash"]!=info.get("hash") or sha(d/"pit.json")!=info.get("registration") or
                saved!=register(Venue(i,False))):
            raise ValueError(f"{i} stale or incompatible service lane")
        if not any(item["name"]=="atlas-pit-lane" and item["triangles"]>10 for item in native["meshes"]):
            raise ValueError(f"{i} missing pit deck")
    elif "pit" in stats:
        raise ValueError(f"{i} unexpected service lane on open hill climb")
    if min(stats["minimumClearanceM"],stats["minimumApronClearanceM"])<.0349:
        raise ValueError(f"{i} insufficient terrain clearance")
    if SITES[i]["kind"] in ("oval","trioval") and stats["outerWallClearanceM"]<.26:
        raise ValueError(f"{i} broken perimeter")
    if any(c["score"]<4 for c in stats["cameras"].values()):
        raise ValueError(f"{i} blocked review camera")
    return model,report,stats,(web,master,blend)


def site_credit(i):
    photo=READ(CACHE/f"atlas-ortho/{i}.json")
    source=photo["source"]
    record=PHOTO_CREDITS[source]
    extra=CACHE/f"atlas-elevation/local/{i}.json"
    p=CACHE/f"atlas-lidar/{i}.json"
    lines=[f"{i:03}  {SITES[i]['name']}",
           f"    {source} | {record['credit']} | {record['license']}",
           f"    {record['url']}  {record.get('terms','')}"]
    for path in [extra,p,CACHE/f"atlas-city/{i}.json",CACHE/f"atlas-canopy/{i}.json",
                 CACHE/f"atlas-distance/{i}.json",CACHE/f"atlas-hydro/{i}.json",CACHE/f"atlas-skyline/{i}.json"]:
        if not path.exists():
            continue
        data=READ(path)
        fields=[data.get(k) for k in ("source","project","credit","dateAccessed","license")]
        lines.append("    "+" | ".join(str(s) for s in fields if s))
        urls=[*data.get("urls",[]),data.get("url"),data.get("terms")]
        for url in list(dict.fromkeys(u for u in urls if u and len(u)<260))[:4]:
            lines.append("    "+url)
    lines.append("    "+SITES[i]["elevationSource"]+" | "+SITES[i]["geometrySource"])
    stats=READ(scene(i)/"blender.json")["stats"]
    for key in ("mexico","rudskogen","eventBridges","spectatorLawns","nuerburgring","pit",
                "southAustralia","montreal","buckingham","adelaideHeights",
                "pitFront","jerez","jerezStands","eastPits","openPits"):
        source=stats.get(key)
        if not source:
            continue
        if key=="pit":
            lines.append("    Service road: "+("registered" if source["kind"]=="survey" else "provisional apron"))
            if i in (39,79,80,88,91):
                lines.append("    Infield access interpreted from NAIP. Event routing and stalls are estimates.")
        if source.get("source"):
            lines.append("    "+str(source["source"])+" | "+str(source.get("license","")))
        for value in source.get("sources",[]):
            lines.append("    "+str(value))
    return "\n".join(line.rstrip() for line in lines)


def credits(ids):
    # Keep the original copyright and MIT grant of the source project.
    mit=NOTICES.read_text(encoding="utf-8").split("F1 Circuits, ",1)[1]
    mit=mit.split("\n## ",1)[0].rstrip()
    header=(HERE/"NOTICE.txt").read_text(encoding="utf-8").strip()
    body="\n\n".join(site_credit(i) for i in ids)
    return (header+"\n\nF1 Circuits, "+mit+"\n\n## Fuentes por sede / Site sources\n\n"+body+"\n").encode()


def publication(ids):
    models={}
    results=[]
    for i in ids:
        model,check,stats,paths=checked(i)
        photo=READ(CACHE/f"atlas-ortho/{i}.json")
        item=dict(model)
        item["survey"]=dict(image=photo["source"],imageUrl=PHOTO_CREDITS[photo["source"]]["url"],
            terrain=(stats.get("lidar") or {}).get("source"),sampleM=stats["photoStepM"],trees=stats["trees"],
            buildings=stats["buildings"],grandstands=stats["standFootprints"],landmarks=stats.get("landmarks",0),
            district=stats["district"]["volumes"],water=stats["hydrography"]["bodies"],
            landscapeM=stats["landscape"]["extentM"],estimatedCanopyHeights=stats["estimatedCanopyHeights"],
            municipalTreeHeights=stats["vegetation"].get("inspection",0),laserTreeHeights=stats["laserTreeHeights"],
            photogrammetricTreeHeights=stats["photogrammetricTreeHeights"])
        if "pitFront" in stats:
            item["survey"]["frontageM"]=round(sum(r["spanM"] for r in stats["pitFront"]["runs"]),2)
        if i==31:
            block,stand=stats["jerez"],stats["jerezStands"]
            item["survey"].update(frontageM=block["lengthM"],garageCount=block["garages"],
                                  grandstandFrontM=stand["frontM"])
        if "pit" in stats:
            lane=stats["pit"]
            item["survey"]["pit"]={k:lane[k] for k in ("kind","hash","lengthM","widthM")}
        if stats["vegetation"].get("vicmap"):
            item["survey"]["vicmapTreeHeights"]=stats["vegetation"]["vicmap"]
        models[str(i)]=item
        results.append(dict(**check,name=SITES[i]["name"],geometry=SITES[i]["geometrySource"],
            reference=SITES[i].get("reference"),elevation=SITES[i]["elevationSource"],
            model=model,statistics=stats))
    version=hashlib.sha256(encode(models)).hexdigest()[:16]
    return dict(hash=version,author="OverCut",credits="atlas-credits.txt",release=TAG,models=models),results


def materialize(src,destination):
    destination.parent.mkdir(exist_ok=True,parents=True)
    data=src if isinstance(src,bytes) else None
    digest=hashlib.sha256(data).hexdigest() if data is not None else sha(src)
    if destination.exists() and digest==sha(destination):
        return
    temp=destination.with_suffix(destination.suffix+".part")
    if data is not None:
        temp.write_bytes(data)
    else:
        shutil.copyfile(src,temp)
    if sha(temp)!=digest:
        raise IOError(str(destination))
    temp.replace(destination)


def install():
    from pit.pack import package
    manifest,results=publication(IDS)
    roads={str(i):READ(scene(i)/"pit.json") for i in IDS if SITES[i]["kind"]!="hill"}
    materialize(package(roads),STAGE/"data/atlasPitLanes.json")
    materialize(encode(manifest),STAGE/"data/atlasModels.json")
    materialize(encode(results),OUT/"Atlas-audit.json")
    # Write binaries first. Do not remove any files from earlier releases.
    for model in manifest["models"].values():
        path=Path(model["path"])
        materialize(STAGE/"web"/path.name,PUBLIC/"manager-assets"/path)
    for i in IDS:
        path=f"atlas/{i}.json"
        materialize(STAGE/"data"/path,MANAGER/"data"/path)
    for name in ("atlasCatalog.json","atlasPitLanes.json","atlasModels.json"):
        materialize(STAGE/"data"/name,MANAGER/"data"/name)
    materialize(credits(IDS),NOTICES)
    print("INSTALLED",len(IDS),manifest["hash"],sum(s["bytes"] for s in manifest["models"].values()))


if __name__=="__main__":
    if sys.argv[1:]==["--install"]:
        install()
    else:
        ids=[int(n) for n in sys.argv[1:]] or IDS
        manifest,results=publication(ids)
        print("VERIFIED",len(results),manifest["hash"])
