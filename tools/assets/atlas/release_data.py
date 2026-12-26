"""RF-3D-01/02/03/04 RNF-02/03/04/05/07/09 §7.2. Publish *checked* data only.

The commit carries the live manifest. The release carries GLBs, native
scenes, the georeferenced inputs and the evidence needed to audit them.
"""
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import struct
import sys

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[2]
CACHE=HERE.parent/".cache"
STAGE=CACHE/"atlas-stage"
PUBLIC=REPO/"overcut/frontend/public"
MANAGER=REPO/"overcut/frontend/src/modules/overcutManager"
NOTICES=PUBLIC/"atlas-credits.txt"
TAG="atlas-20261226-history"
OUT=STAGE/TAG
OUT.mkdir(exist_ok=True)
READ=lambda path:json.loads(path.read_bytes())
CATALOG=READ(STAGE/"data/atlasCatalog.json")
SITES={row["id"]:row for row in CATALOG if row["available"]}
IDS=sorted(SITES)
PHOTO_CREDITS=READ(HERE/"orthos/credits.json")
FOLDERS=("web","masters","blend")
# A former layout is authored in a tree of its own (periods/layouts/mirror.py).
LAYOUT=os.environ.get("ATLAS_LAYOUT")=="1"
# Venues of former Grands Prix (periods/courses). 164 to 217 are layouts.
COURSES={row["id"] for row in READ(HERE/"periods/courses/venues.json")["venues"]}
if not LAYOUT and (set(IDS)!=set(range(1,164))-{56,148,162}|COURSES or {s["id"] for s in CATALOG if not s["available"]}!={56,148}):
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


def check_sign_rows(path, vertices):
    """City labels use four corners per glyph panel, starting at its lower edge."""
    data=path.read_bytes()
    if not vertices or vertices%4 or len(data)!=vertices*8:
        raise ValueError(f"{path.name} incomplete lettering")
    for _,bottom,_,top,_,other_top,_,other_bottom in struct.iter_unpack("<8f",data):
        if not (0<=top<bottom<=1 and top==other_top and bottom==other_bottom):
            raise ValueError(f"{path.name} inverted or distorted lettering")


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
    mesh_names=[item["name"] for item in native["meshes"]]
    if len(set(mesh_names))!=len(mesh_names):
        raise ValueError(f"{i} duplicate Blender export name")
    if SITES[i]["kind"]=="road":
        edge=stats.get("trackside",{})
        kerbs=edge.get("kerbs",{})
        painted=next((m for m in native["meshes"] if m["name"]=="atlas-kerb"),None)
        # 4 longitudinal stations × 5 transverse samples = 3 × 4 quads.
        if not (painted and painted["color"] and painted["triangles"]==24*kerbs["units"]
                and min(kerbs["entryM"],kerbs["exitM"])>0 and edge["barrierM"]):
            raise ValueError(f"{i} missing circuit kerbs or barriers")
        shades=READ(MANAGER/"data/balance/atlas-kerbs.json")["venues"][str(i)]["stripes"]
        if not LAYOUT and kerbs["colours"]!=["#%02x%02x%02x"%tuple(rgb) for rgb in shades]:
            raise ValueError(f"{i} stale kerb colours")
    sheet=HERE/f"fieldwork/{i}/sheet.json"
    if sheet.exists():
        if stats.get("trackside",{}).get("measured")!=READ(sheet)["edition"]:
            raise ValueError(f"{i} missing measured street furniture")
        prefix="atlas-jeddah-" if i==159 else "atlas-city-"
        if not any(name.startswith(prefix) for name in mesh_names):
            raise ValueError(f"{i} missing event facilities")
        for mesh in native["meshes"]:
            if mesh["name"].startswith(("atlas-city-signs","atlas-jeddah-signs")):
                check_sign_rows(d/(mesh["name"]+".uv"),mesh["vertices"])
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
    sheet=HERE/f"fieldwork/{i}/sheet.json"
    if sheet.exists():
        data=READ(sheet)
        lines.append(f"    Street survey {data['edition']} | fieldwork/{i}/sheet.json")
        for key,source in data["sources"].items():
            lines.append("    "+" | ".join(str(x) for x in
                         (key,source.get("title"),source.get("date"),source.get("licence")) if x))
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
        if SITES[i]["kind"]=="road":
            edge=stats["trackside"]
            item["survey"]["trackside"]={key:edge[key] for key in
                ("kerbs","mappedBarrierShare","barrierM","surfaceM2","assumedGravelM2","photoGravelM2","detailSamples","paintedM2")}
        if "pitFront" in stats:
            item["survey"]["frontageM"]=round(sum(r["spanM"] for r in stats["pitFront"]["runs"]),2)
        elif i==7 and stats.get("venueCity",{}).get("parts",{}).get("pits"):
            # Miami's dedicated pits replace pit/front.py. Match the long
            # side of the measured rectangle used by c007.of in scene metres.
            from atlasgeo import Venue
            from measured import survey
            sheet=survey(Venue(i,False))
            block=next(v for v in sheet.data["structures"] if v["kind"]=="pit_building")
            ring=sheet.polygon(block).minimum_rotated_rectangle.exterior.coords
            from math import dist
            item["survey"]["frontageM"]=round(max(dist(a,b) for a,b in zip(ring,ring[1:])),2)
        if i==163:
            item["survey"].update(frontageM=stats["valencia"]["Tinglado 4"],garageCount=24)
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


def former():
    """Checked layouts of earlier seasons, collected by periods/layouts/collect.py."""
    folder=CACHE/"atlas-layouts"
    rows=[READ(p) for p in sorted(folder.glob("*/entry.json"),key=lambda p:int(p.parent.name))]
    for row in rows:
        i=row["site"]["id"]
        glb=folder/str(i)/Path(row["model"]["path"]).name
        if i in SITES or i<164 or sha(glb)!=row["model"]["sha256"] or glb.stat().st_size!=row["model"]["bytes"]:
            raise ValueError(f"{i} incomplete layout")
    return folder,rows


def install(ids=IDS):
    from pit.pack import package
    manifest,results=publication(ids)
    if ids!=IDS:
        # Verified subset over the shipped manifest. The other venues keep
        # the files, hashes and credits of the release they came from.
        shipped=READ(MANAGER/"data/atlasModels.json")["models"]
        merged={str(i):manifest["models"].get(str(i)) or shipped[str(i)] for i in IDS}
        manifest["models"]=merged
    folder,layouts=former()
    manifest["models"]|={str(row["site"]["id"]):row["model"] for row in layouts}
    manifest["hash"]=hashlib.sha256(encode(manifest["models"])).hexdigest()[:16]
    roads={str(i):READ(scene(i)/"pit.json") for i in IDS if SITES[i]["kind"]!="hill"}
    materialize(package(roads),STAGE/"data/atlasPitLanes.json")
    lanes=READ(STAGE/"data/atlasPitLanes.json")|{str(row["site"]["id"]):row["pit"] for row in layouts}
    lanes=("{\n"+",\n".join(json.dumps(k)+":"+json.dumps(v,separators=(",",":")) for k,v in lanes.items())+"\n}\n").encode()
    materialize(encode(manifest),STAGE/"data/atlasModels.json")
    materialize(encode(results),OUT/"Atlas-audit.json")
    # Write binaries first. Do not remove any files from earlier releases.
    for key,model in manifest["models"].items():
        if int(key) not in ids:
            continue
        path=Path(model["path"])
        materialize(STAGE/"web"/path.name,PUBLIC/"manager-assets"/path)
    for i in IDS:
        path=f"atlas/{i}.json"
        materialize(STAGE/"data"/path,MANAGER/"data"/path)
    for row in layouts:
        i=row["site"]["id"]
        name=Path(row["model"]["path"]).name
        materialize(folder/str(i)/name,PUBLIC/"manager-assets"/row["model"]["path"])
        materialize(folder/str(i)/"layout.json",MANAGER/f"data/atlas/{i}.json")
    catalogue=READ(STAGE/"data/atlasCatalog.json")+[row["site"] for row in layouts]
    materialize((json.dumps(catalogue,ensure_ascii=False,separators=(",",":"))+"\n").encode(),MANAGER/"data/atlasCatalog.json")
    materialize(lanes,MANAGER/"data/atlasPitLanes.json")
    materialize(STAGE/"data/atlasModels.json",MANAGER/"data/atlasModels.json")
    materialize(credits(IDS).rstrip()+("".join("\n\n"+row["credit"] for row in layouts)+"\n").encode(),NOTICES)
    print("INSTALLED",len(ids),"of",len(IDS),manifest["hash"],sum(s["bytes"] for s in manifest["models"].values()))


if __name__=="__main__":
    if sys.argv[1:2]==["--install"]:
        install(sorted(int(n) for n in sys.argv[2:]) or IDS)
    elif sys.argv[1:2]==["--export"]:
        from pit.pack import compact
        manifest,results=publication(IDS)
        i=IDS[0]
        row=dict(site=SITES[i],model=manifest["models"][str(i)],pit=compact(READ(scene(i)/"pit.json")),credit=site_credit(i),audit=results[0])
        Path(sys.argv[2]).write_bytes(encode(row))
    else:
        ids=[int(n) for n in sys.argv[1:]] or IDS
        manifest,results=publication(ids)
        print("VERIFIED",len(results),manifest["hash"])
