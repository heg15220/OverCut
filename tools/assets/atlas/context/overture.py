"""RF-3D-02/03 RNF-03/04/05, SRS §7.2. Read only the intersecting Overture row groups.
PyArrow 21, Shapely 2.1. Data © Overture Maps Foundation and contributors, ODbL.
"""
import io
import sys
import json
import http.client
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
import math
import time

root = Path(__file__).resolve().parents[2]
cache = root / ".cache/atlas-context"
sys.path.insert(0,str(cache/"pylib"))
import pyarrow.parquet as pq
import pyarrow.compute as pc
from shapely import from_wkb
from shapely.geometry import mapping

kind=next((x for x in sys.argv if x in ("infrastructure","land")),"building")
target = cache / ("overture" if kind=="building" else kind)
structures = kind == "building" and "--structures" in sys.argv
subset = cache / "structures" if structures else target
subset.mkdir(exist_ok=True, parents=True)
classes={
"building": {"grandstand"},
"infrastructure": {"guard_rail","wall","retaining_wall","fence","hedge","parking"},
"land": {"tree","tree_row","sand"}
}
data = root / ".cache/atlas-stage/data"
if not (data / "atlasCatalog.json").exists():
    data = root.parents[1] / "overcut/frontend/src/modules/overcutManager/data"
def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def candidates():
    result={}
    for s in read(data/"atlasCatalog.json"):
        if not s["available"]:
            continue
        lat,lon=s["lat"],s["lon"]
        layout=read(data/"atlas"/(str(s["id"])+".json"))
        x,_,z,_=zip(*layout["points"])
        north=111000
        east=111000*math.cos(math.radians(lat))
        result[s["id"]]=(lon+(min(x)-420)/east,lat-(max(z)+420)/north,
                         lon+(max(x)+420)/east,lat-(min(z)-420)/north)
    return result

def intersects(a,b):
    return a[0]<=b[2] and a[1]<=b[3] and b[0]<=a[2] and b[1]<=a[3]

class Remote(io.RawIOBase):
    def __init__(self,item):
        source=item["assets"]["aws"]
        self.size=source["file:size"]
        self.url=urlparse(source["href"])
        self.n=0
        self.pos=0
        self.folder=target/item['id']
        self.folder.mkdir(exist_ok=True,parents=True)
        self.conn=None
    def readable(self):return True
    def seekable(self):return True
    def tell(self):return self.pos
    def seek(self,offset,whence=0):
        self.pos=[0,self.pos,self.size][whence]+offset
        return self.pos
    def read(self,length=-1):
        begin=self.pos
        end=self.size if length<0 else min(self.size,begin+length)
        if end<=begin:return b""
        self.pos=end
        dest=self.folder/f"{begin}-{end}"
        if dest.exists() and dest.stat().st_size==end-begin:return dest.read_bytes()
        if end-begin>64_000_000:raise ValueError("unbounded read")
        for attempt in range(3):
            try:
                if not self.conn:self.conn=http.client.HTTPSConnection(self.url.hostname,timeout=35)
                self.conn.request("GET",self.url.path,headers={"Range":f"bytes={begin}-{end-1}","User-Agent":"geographic-catalogue/2.0"})
                r=self.conn.getresponse()
                if r.status!=206: raise ValueError(f"expected byte range, HTTP {r.status}")
                buf=r.read()
                if len(buf)!=end-begin:raise IOError("short read")
                dest.write_bytes(buf)
                self.n+=len(buf)
                return buf
            except OSError:
                self.conn.close()
                self.conn=None
                if attempt==2:raise
                time.sleep(2**attempt)
    def close(self):
        if self.conn:self.conn.close()
        super().close()

def extract(item,sites):
    output=subset/(item["id"]+".json")
    if output.exists() and not any(opt in sys.argv for opt in ["--refresh","--inspect","--estimate"]): return
    with Remote(item) as source:
        f=pq.ParquetFile(source,pre_buffer=False)
        idx={f.metadata.row_group(0).column(j).path_in_schema:j for j in range(f.metadata.num_columns)}
        if "--inspect" in sys.argv:
            print("groups",f.num_row_groups,"rows",f.metadata.num_rows)
            print({k:f.metadata.row_group(0).column(i).total_compressed_size for k,i in idx.items()})
            return
        feats=[]
        checked=0
        estimate=0
        for g in range(f.num_row_groups):
            rg=f.metadata.row_group(g)
            def stats(col):
                return rg.column(idx["bbox."+col]).statistics
            bbox=stats("xmin").min,stats("ymin").min,stats("xmax").max,stats("ymax").max
            match={i:b for i,b in sites.items() if intersects(bbox,b)}
            if not match: continue
            checked+=1
            if "--estimate" in sys.argv:
                estimate += sum(rg.column(i).total_compressed_size for key,i in idx.items()
                                if key.startswith("bbox.") or key in
                                {"class","height","min_height","roof_shape","roof_height","num_floors",
                                 "facade_color","roof_color","geometry","is_underground"})
                continue
            category=f.read_row_group(g,columns=["class"],use_threads=False)["class"]
            import pyarrow as pa
            if structures:
                boxes=f.read_row_group(g,columns=["bbox"],use_threads=False)["bbox"].combine_chunks()
                take=None
                for west,south,east,north in match.values():
                    inside=pc.and_(pc.and_(pc.less_equal(boxes.field("xmin"),east),pc.greater_equal(boxes.field("xmax"),west)),
                                   pc.and_(pc.less_equal(boxes.field("ymin"),north),pc.greater_equal(boxes.field("ymax"),south)))
                    take=inside if take is None else pc.or_(take,inside)
                chosen=pc.indices_nonzero(take)
            else:
                chosen=pc.indices_nonzero(pc.is_in(category, value_set=pa.array(sorted(classes[kind]))))
                if not len(chosen):continue
                boxes=f.read_row_group(g,columns=["bbox"],use_threads=False)["bbox"]
            coordinates=boxes.take(chosen).to_pylist()
            positions={}
            for pos,geo in zip(chosen.to_pylist(),coordinates):
                b=[geo[k] for k in ("xmin","ymin","xmax","ymax")]
                ids=[i for i,t in match.items() if intersects(t,b)]
                if ids: positions[pos]=ids
            if not positions: continue
            attrs=["height","min_height","roof_shape","roof_height","num_floors","geometry","id"] if kind=="building" else ["geometry"]
            if structures:attrs=["height","min_height","roof_shape","roof_height","num_floors","facade_color",
                                 "roof_color","geometry","is_underground"]
            values=f.read_row_group(g,columns=attrs,use_threads=False).take(list(positions)).to_pylist()
            for row,(pos,ids) in zip(values,positions.items()):
                if kind!="building" or structures: row["class"]=category[pos].as_py()
                if structures and (row["class"]=="grandstand" or row["is_underground"]):continue
                row["geometry"]=mapping(from_wkb(row["geometry"]))
                feats.append(dict(row,sites=ids))
        if "--estimate" in sys.argv:return estimate
        output.write_text(json.dumps(feats,separators=(",",":")),encoding="utf-8")
        print(item["id"],"groups",checked,"features",len(feats),"bytes",source.n,flush=True)

if __name__=="__main__":
    sites=candidates()
    # Restrict a refresh to the tiles touching this venue. Preserve all
    # neighbouring features in a shared tile when updating the cache.
    requested={int(arg[7:]) for arg in sys.argv if arg.startswith("--site=")}
    if requested.difference(sites):
        raise ValueError(f"Unknown site: {requested.difference(sites)}")
    # A new venue can share a regional Parquet tile with a shipped one.
    # Only update the requested venues in a separate snapshot.
    if "--extension" in sys.argv:
        if not requested:
            raise ValueError("An extension needs explicit --site= arguments")
        sites={k:v for k,v in sites.items() if k in requested}
        subset=cache/"extensions"/("-".join(map(str,sorted(requested))))/subset.name
        subset.mkdir(exist_ok=True,parents=True)
    inputs=[]
    index=cache/("indices" if kind=="building" else kind+"-index")
    for path in sorted(index.glob("*.json")):
        item=read(path)
        matches={k:v for k,v in sites.items() if intersects(v,item["bbox"])}
        if matches and (not requested or requested.intersection(matches)):
            inputs.append((item,matches))
    if "--inspect" in sys.argv:extract(*inputs[0])
    else:
        with ThreadPoolExecutor(max_workers=5) as pool:
            jobs=[pool.submit(extract,*args) for args in inputs]
            result=[j.result() for j in jobs]
            if "--estimate" in sys.argv: print("Expected MB",round(sum(result)/1e6))
