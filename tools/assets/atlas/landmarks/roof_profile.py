"""RF-3D-03 §7.2. Reproduce the height cross-checks from the cached surveys.

Run with Blender's Python. Requires the atlas stage, returns and atlas-libs.
Rows run front to back and columns run left to right in the building frame.
A dash indicates missing coverage, which is not an elevation of zero.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import np, Venue
from landmarks import plan, records, CATALOG
from landmarks.geometry import rectangle

BUCKETS={"coaster":(31,1),"baden":(8,7),"ravenol":(9,4),"sachs":(7,7),
         "daytona":(14,6),"rheinland":(11,7),"mosport":(16,5)}


def profile(site,r):
    w,d=r["widthM"],r["depthM"]
    cut=plan(site,r,rectangle(0,0,w*.95,d*.88))
    h=site.lidar.heights_in(cut)
    if h is None:
        print(site.id,r["name"],"no returns in core")
        return
    print(site.id,r["name"],"p10 p20 p50 p80 p95 p99",
          np.round(np.percentile(h,[10,20,50,80,95,99]),2).tolist(),
          "eaves",site.lidar.structure(cut,"building"))
    if r["kind"] not in BUCKETS:
        return
    n,m=BUCKETS[r["kind"]]
    for k in range(m):
        samples=[]
        for j in range(n):
            x=w*((j+.5)/n-.5)
            z=d*((k+.5)/m-.5)
            p=plan(site,r,rectangle(x,z,w/n,d/m))
            y=site.lidar.heights_in(p)
            samples.append(str(round(float(np.percentile(y,88)))).rjust(2)
                           if y is not None else " -")
        print(" ".join(samples))


if __name__=="__main__":
    for number in (list(map(int,sys.argv[1:])) or sorted(map(int,CATALOG))):
        site=Venue(number)
        if not site.lidar.present:
            print(site.id,"no returns")
            continue
        for record in records(site):
            profile(site,record)
