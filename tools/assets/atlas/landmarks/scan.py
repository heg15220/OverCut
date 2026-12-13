"""RF-3D-03 §7.2. Candidate detection from registered height above ground.

Run with Blender's Python. Example: scan.py 69:40:8:2 69:32:14:3 69:21:24:2
Arguments are ID:minimum metres:minimum return cells:closing kernel. This
operates on 3DEP / CanElevation point returns or regional surface rasters,
never on rendered game assets. A candidate is NOT an identification. Check
its footprint in the ortho, object height, survey date and venue documents.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import np, Venue, cv, shp


def components(site,minimum,area,closing):
    cloud=site.lidar
    if not cloud.present or cloud.historic:
        return
    mask=(cloud.height>=minimum).astype("u1")
    if closing>0:
        kernel=np.ones((closing,closing),"u1")
        # Paired anchors prevent an even kernel from translating the
        # component centre by a full metre on a 1 m raster.
        start=(closing-1)//2
        end=closing//2
        mask=cv.dilate(mask,kernel,anchor=(start,start))
        mask=cv.erode(mask,kernel,anchor=(end,end))
    _,labels,stats,_=cv.connectedComponentsWithStats(mask,connectivity=8)
    for j in np.argsort(stats[:,4])[::-1]:
        if not j:
            continue
        x,z,w,d,pix=stats[j]
        if pix<area:
            break
        sub=labels[z:z+d,x:x+w]==j
        pts=(np.column_stack(np.where(sub))[:,::-1]+[x,z]+.5)*cloud.step+cloud.origin
        ctr,sz,deg=cv.minAreaRect(pts.astype("f4"))
        h=cloud.height[z:z+d,x:x+w][sub]
        h=h[h>0]
        if not len(h):
            continue
        bearing=(deg+90 if sz[0]>sz[1] else deg)%180
        yield [*ctr,bearing,max(sz)+cloud.step,min(sz)+cloud.step,
               *np.percentile(h,[20,85,99.5]),pix*cloud.step**2]


if __name__=="__main__":
    print("id east south heading width depth p20 p85 p99.5 area")
    args=[x for x in sys.argv[1:] if not x.startswith("--")]
    limit=next((int(x.split("=")[1]) for x in sys.argv[1:] if x.startswith("--limit=")),25)
    focus=next((float(x.split("=")[1]) for x in sys.argv[1:] if x.startswith("--start=")),None)
    for raw in args:
        code,minimum,area,closing=list(map(int,raw.split(":")))
        site=Venue(code)
        count=0
        for row in components(site,minimum,area,closing):
            if focus is not None:
                if np.linalg.norm(np.asarray(row[:2])-site.frames[0,:2])>focus:
                    continue
            if "--track" in sys.argv:
                if site.track.distance(shp.Point(row[:2]))>295:
                    continue
            print(code," ".join(str(x) for x in np.round(row,1)))
            count+=1
            if count>=limit:
                break
