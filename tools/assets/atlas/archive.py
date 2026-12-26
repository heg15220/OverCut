"""RF-3D-01/03 RNF-03/04/05/07 §7.2. Independent ZIPs, not multipart streams.

python archive.py 1               # venues 1 to 25, all four formats
python archive.py --finalize      # verify every ZIP against the installed set
"""
from release_data import (HERE,REPO,CACHE,STAGE,MANAGER,PUBLIC,OUT,IDS,TAG,READ,SITES,sha,
                          encode,scene,credits,publication,former)
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED,ZIP_STORED
import hashlib
import shutil
import sys
import re
import json
from urllib.request import urlopen
from pathlib import Path

FORMATS=("Web","Blender","GLB-PNG","Geo")
BANDS=((1,25),(26,50),(51,75),(76,100),(101,125),(126,152),(153,157),(158,163),(218,230),(231,243),(244,262))
# Former layouts share numbers 164-217 and 255-283 with no venue of their own.
# Their inputs are the Geo package of the venue plus periods/layouts/mirror.py.
FORMER=((164,181),(182,199),(200,217),(255,268),(269,283))
FORMER_FORMATS=("Web","Blender","GLB-PNG")
LICENSES={
    "GPL-3.0.txt":("GPL-3.0-only","fb981668c18a279e285fc4d83fba1e836cc84dd4daa73c9697d3cfd2d8aca6e0"),
    "CDLA-Permissive-2.0.txt":("CDLA-Permissive-2.0","4531a67d443284d93ffed0803df5b10634aff21c3d77e381f2d48af01d875868"),
    "ODbL-1.0.txt":("ODbL-1.0","77d2692c3d64efdd4db18dce2407699baf62930e2b50d6e5ed90b48acf16b7c1"),
    "CC-BY-SA-4.0.txt":("CC-BY-SA-4.0","cde7883b9050a1104f4ac19a1572aafd6e5d7323b68351aaf51fbf4beba54966"),
}
MAX_FILE=1_980_000_000


def licenses():
    for name,(code,digest) in LICENSES.items():
        path=CACHE/"atlas-cnig"/name
        if not path.exists():
            path.parent.mkdir(exist_ok=True,parents=True)
            with urlopen(f"https://raw.githubusercontent.com/spdx/license-list-data/main/text/{code}.txt",timeout=60) as r:
                path.write_bytes(r.read())
        if digest!=sha(path):
            raise ValueError(f"Check SPDX license text {code} against upstream")
        yield name,path


def geo_inputs(i):
    # Only the normalised processing products. Never archive arbitrary
    # downloads, executable dependencies, authentication data or UI captures.
    yield CACHE/f"atlas-ortho/{i}.jpg"
    yield CACHE/f"atlas-ortho/{i}.json"
    yield CACHE/f"atlas-context/{i}.json"
    yield CACHE/f"atlas-hydro/{i}.json"
    yield CACHE/f"atlas-skyline/{i}.json"
    for ext in ("json","jpg","f32"):
        yield CACHE/f"atlas-distance/{i}.{ext}"
    if (CACHE/f"atlas-city/{i}.json").exists():
        yield CACHE/f"atlas-city/{i}.json"
    if (CACHE/f"atlas-canopy/{i}.json").exists():
        yield CACHE/f"atlas-canopy/{i}.json"
        yield CACHE/f"atlas-canopy/{i}.u8"
    yield STAGE/f"data/atlas/{i}.json"
    if SITES[i]["kind"]!="hill":
        yield scene(i)/"pit.json"
    for name in ("frames.json","grid.bin","detail.f32","verge.f32","verge.u32"):
        yield scene(i)/name
    for ext in (".json",".ground",".f32",".u8",".intensity",".fine",".dsm"):
        item=CACHE/f"atlas-lidar/{i}{ext}"
        if item.exists():
            yield item
    for key in (f"atlas-context/lidar/{i}/index.json",f"atlas-ept/{i}-sources.json",f"atlas-sections/{i}.json",
                f"atlas-elevation/local/{i}.dem",f"atlas-elevation/local/{i}.json",f"atlas-elevation/local/{i}.objects"):
        if (CACHE/key).exists():
            yield CACHE/key
    if i==95:
        # Keep the imagery, derived textures and M3DC source separate and
        # reusable under their own respective licences.
        yield scene(i)/"ortho.png"
        yield scene(i)/"apron.png"
        for item in sorted((CACHE/"atlas-pmsp").rglob("*")):
            if item.is_file() and item.suffix.lower() in (".laz",".json"):
                yield item


def entries(kind,ids,models):
    for i in ids:
        path=Path(models[str(i)]["path"])
        if kind=="Web":
            yield (STAGE/"web"/path.name,"manager-assets/"+path.as_posix())
        elif kind=="GLB-PNG":
            yield (STAGE/"masters"/path.name,"masters/"+path.name)
        elif kind=="Blender":
            yield (STAGE/"blend"/f"{i:03}.blend","blend/"+path.stem+".blend")
        else:
            for file in geo_inputs(i):
                yield file,file.relative_to(REPO).as_posix()


def append(z,name,data,store=False):
    if name.startswith("/") or "\\" in name or ".." in name.split("/") or name in z.NameToInfo:
        raise ValueError(name)
    info=ZipInfo(name,(2026,12,13,0,0,0))
    info.compress_type=ZIP_STORED if store else ZIP_DEFLATED
    info.compress_level=2
    info.external_attr=0o100644<<16
    digest=hashlib.sha256()
    if name.endswith((".txt",".json",".md")):
        payload=data if isinstance(data,bytes) else data.read_bytes()
        if re.search(rb"X-Amz-(?:Signature|Security-Token)|[?&](?:access_token|sig|token|key|api_key)=|C:.{1,5}Users|hugoe|@gmail",payload,re.I):
            raise ValueError("Check private or transient metadata in "+name)
        data=payload
    with z.open(info,mode="w") as w:
        if isinstance(data,bytes):
            w.write(data)
            digest.update(data)
        else:
            with data.open("rb") as f:
                while buf:=f.read(1<<20):
                    digest.update(buf)
                    w.write(buf)
    return digest.hexdigest()


def filename(kind,lo,hi):
    return OUT/f"OverCut-Atlas-{kind}-{lo:03}-{hi:03}.zip"


def bundle(lo,hi,formats):
    ids=[i for i in IDS if lo<=i<=hi]
    manifest,reports=publication(ids)
    models=manifest["models"]
    digests={s["id"]:s for s in reports}
    print(f"CHECKED {lo}-{hi} {len(ids)}",flush=True)
    for kind in formats:
        out=filename(kind,lo,hi)
        temp=out.with_suffix(".zip.tmp")
        key=out.stem.replace("OverCut-Atlas-","")
        header=f"Atlas/{key}/"
        with ZipFile(temp,"w") as z:
            hashes=[]
            def add(name,data,store=False):
                h=append(z,name,data,store)
                hashes.append(f"{h}  {name}")
                return h
            add(header+"atlas-credits.txt",credits(ids))
            add(header+"index.json",encode(dict(release=TAG,format=kind,ids=ids,models=models)))
            add(header+"checks.json",encode(reports))
            add(header+"README.md",HERE/"INSTALL.md")
            for name,path in licenses():
                add(header+"licenses/"+name,path)
            if kind=="Geo":
                for name in ("atlasCatalog.json","atlasPitLanes.json"):
                    add("tools/assets/.cache/atlas-stage/data/"+name,STAGE/"data"/name)
                add(header+"coverage.json",CACHE/"atlas-context/coverage.json")
                inputs=READ(CACHE/"atlas-elevation/stage-sources.json")
                add(header+"terrain.json",encode([s for s in inputs if s["id"] in ids]))
                if 95 in ids:
                    for part in ("geosampa.py","ept.py","pointheight.py","atlasgeo.py","earthwork.py"):
                        add(header+"PMSP/"+part,HERE/part)
            for path,entry in entries(kind,ids,models):
                digest=add(entry,path,path.suffix in (".jpg",".png",".blend",".laz"))
                if kind!="Geo":
                    i=int(path.name[:3])
                    which={"Web":"webSha","GLB-PNG":"editableSha","Blender":"blendSha"}[kind]
                    if digest!=digests[i][which]:
                        raise ValueError(f"Edited during packaging: {path.name}")
            append(z,header+"SHA256SUMS",("\n".join(hashes)+"\n").encode())
        if temp.stat().st_size>=MAX_FILE:
            raise ValueError(f"Too large for a single upload: {out.name}")
        with ZipFile(temp) as z:
            bad=z.testzip()
            if bad is not None:
                raise ValueError(bad)
        temp.replace(out)
        h=sha(out)
        print(out.name,out.stat().st_size,h,flush=True)


def former_source(kind,row):
    """File, entry name and expected SHA-256 of a former layout."""
    i,base=row["site"]["id"],row["site"]["base"]
    path=Path(row["model"]["path"])
    stage=CACHE/f"atlas-mirror/{i}/tools/assets/.cache/atlas-stage"
    if kind=="Web":
        return CACHE/f"atlas-layouts/{i}"/path.name,"manager-assets/"+path.as_posix(),row["model"]["sha256"]
    if kind=="Blender":
        return stage/f"blend/{base:03}.blend","blend/"+path.stem+".blend",row["audit"]["blendSha"]
    # The master keeps the number of its venue inside the file.
    return next((stage/"masters").glob(f"{base:03}-*.glb")),"masters/"+path.name,row["audit"]["editableSha"]


def bundle_former(lo,hi,formats=FORMER_FORMATS):
    rows=[row for row in former()[1] if lo<=row["site"]["id"]<=hi]
    ids=[row["site"]["id"] for row in rows]
    for kind in formats:
        out=filename(kind,lo,hi)
        temp=out.with_suffix(".zip.tmp")
        header="Atlas/"+out.stem.replace("OverCut-Atlas-","")+"/"
        with ZipFile(temp,"w") as z:
            hashes=[]
            def add(name,data,store=False):
                h=append(z,name,data,store)
                hashes.append(f"{h}  {name}")
                return h
            add(header+"atlas-credits.txt",credits([])+("\n\n".join(row["credit"] for row in rows)+"\n").encode())
            add(header+"index.json",encode(dict(release=TAG,format=kind,ids=ids,models={str(r["site"]["id"]):r["model"] for r in rows})))
            add(header+"checks.json",encode([row["audit"] for row in rows]))
            add(header+"README.md",HERE/"INSTALL.md")
            for name,path in licenses():
                add(header+"licenses/"+name,path)
            for row in rows:
                source,name,digest=former_source(kind,row)
                if add(name,source,source.suffix==".blend")!=digest:
                    raise ValueError(f"Edited during packaging: {name}")
            append(z,header+"SHA256SUMS",("\n".join(hashes)+"\n").encode())
        if temp.stat().st_size>=MAX_FILE:
            raise ValueError(f"Too large for a single upload: {out.name}")
        with ZipFile(temp) as z:
            if z.testzip() is not None:
                raise ValueError(out.name)
        temp.replace(out)
        print(out.name,len(ids),out.stat().st_size,sha(out),flush=True)


def finalize():
    manifest=READ(MANAGER/"data/atlasModels.json")
    report=READ(OUT/"Atlas-audit.json")
    expected={s["id"]:s for s in report}
    if set(expected)!=set(IDS) or manifest["release"]!=TAG:
        raise ValueError("Install checked data first")
    items=[]
    for kind in FORMATS:
        seen=[]
        for lo,hi in BANDS:
            path=filename(kind,lo,hi)
            folder="Atlas/"+path.stem.replace("OverCut-Atlas-","")+"/"
            with ZipFile(path) as z:
                index=json.loads(z.read(folder+"index.json"))
                checks=json.loads(z.read(folder+"checks.json"))
                ids=[i for i in IDS if lo<=i<=hi]
                if index["ids"]!=ids or index["release"]!=TAG or index["format"]!=kind:
                    raise ValueError(path.name)
                if z.read(folder+"atlas-credits.txt")!=credits(ids):
                    raise ValueError("Repackage credits "+path.name)
                if checks!=[expected[i] for i in ids]:
                    raise ValueError("Repackage changed scene "+path.name)
                hashes={line[66:]:line[:64] for line in z.read(folder+"SHA256SUMS").decode().splitlines()}
                for i in ids:
                    if manifest["models"][str(i)]!=index["models"][str(i)]:
                        raise ValueError(f"Repackage changed manifest: {path.name} {i}")
                for source,name in entries(kind,ids,index["models"]):
                    if name not in z.NameToInfo or z.getinfo(name).file_size!=source.stat().st_size or hashes[name]!=sha(source):
                        raise ValueError("Repackage changed input "+name)
                seen.extend(ids)
            items.append(path)
            print("READY",path.name,flush=True)
        if seen!=IDS:
            raise ValueError("Inconsistent coverage "+kind)
    rows=former()[1]
    for kind in FORMER_FORMATS:
        seen=[]
        for lo,hi in FORMER:
            path=filename(kind,lo,hi)
            folder="Atlas/"+path.stem.replace("OverCut-Atlas-","")+"/"
            with ZipFile(path) as z:
                index=json.loads(z.read(folder+"index.json"))
                hashes={line[66:]:line[:64] for line in z.read(folder+"SHA256SUMS").decode().splitlines()}
                for row in rows:
                    i=row["site"]["id"]
                    if lo<=i<=hi:
                        source,name,digest=former_source(kind,row)
                        if (hashes[name]!=digest or manifest["models"][str(i)]!=index["models"][str(i)] or
                                index["release"]!=TAG or z.getinfo(name).file_size!=source.stat().st_size):
                            raise ValueError(f"Repackage changed layout: {path.name} {i}")
                        seen.append(i)
            items.append(path)
            print("READY",path.name,flush=True)
        if sorted(seen)!=sorted(row["site"]["id"] for row in rows):
            raise ValueError("Inconsistent layout coverage "+kind)
    for file,name in [(PUBLIC/"atlas-credits.txt","atlas-credits.txt"),
                      (MANAGER/"data/atlasModels.json","atlasModels.json"),
                      (MANAGER/"data/atlasCatalog.json","atlasCatalog.json"),
                      (HERE/"INSTALL.md","INSTALL.md")]:
        shutil.copyfile(file,OUT/name)
        items.append(OUT/name)
    items.append(OUT/"Atlas-audit.json")
    if "--gallery" in sys.argv:
        from gallery import generate
        items.append(generate())
    sums="".join(f"{sha(p)}  {p.name}\n" for p in sorted(items))
    (OUT/"SHA256SUMS.txt").write_bytes(sums.encode())
    print(len(items)+1,"assets",sum(p.stat().st_size for p in items),"bytes, plus checksums")


if __name__=="__main__":
    if "--finalize" in sys.argv:
        finalize()
    else:
        selection={int(x) for x in sys.argv[1:] if x.isdecimal()}
        formats=[s for s in FORMATS if s in sys.argv[1:]]
        for k,(lo,hi) in enumerate(BANDS,1):
            if not selection or k in selection:
                bundle(lo,hi,formats or FORMATS)
        for k,(lo,hi) in enumerate(FORMER,len(BANDS)+1):
            if not selection or k in selection:
                bundle_former(lo,hi,[s for s in FORMER_FORMATS if not formats or s in formats])
