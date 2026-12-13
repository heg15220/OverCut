"""SRS §7.2 RF-3D-03. Measure Mugello on the CC BY regional DSM.

This is the public photogrammetric *surface* grid (Italian Remote Sensing
for Regione Toscana, 2021). Never consume the restricted 1 m terrain model.
Only keep smooth samples compatible with the local road deck. A retained
height is an original measurement, never a synthetic filled trajectory.
"""
import json
import sys

from bare import publish_ground
from elevations import georef, read_tif
from lidar import ROOT, OUTPUT, cv2, digest, footprint, NODATA, np, Transformer, world
from surveys import CACHE, DOCS, download, source
from terrain import STAGE, sample

URL="https://www502.regione.toscana.it/wmsraster/com.rt.wms.RTmap/wms?map=wmsmorfologia&map_resolution=91&SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:7791&BBOX=688988,4873162,691302,4875476&WIDTH=2314&HEIGHT=2314&LAYERS=rt_morfologia.iddsm2021.1m.rt&FORMAT=image/tiff"
TERMS="https://www502.regione.toscana.it/geoscopio/geometa/html/r_toscan_c5c907bf-50cc-4a76-8787-abc547509c8d.htm"


def road_mask(heights,site,x,z,width):
    """Test local continuity across the 14 m racing surface.

    Estimate a resistant reference from the cross-sections, then reject
    objects above it. This reference is used only for the support test.
    """
    shape=heights.shape
    layout=json.loads((STAGE/"data"/"atlas"/f"{site}.json").read_bytes())
    vertices=np.array(layout["points"])[:,[0,2]]-[x+.5,z+.5]
    tangent=np.roll(vertices,-1,axis=0)-np.roll(vertices,1,axis=0)
    normal=tangent[:,::-1]*[1,-1]/np.linalg.norm(tangent,axis=1)[:,None]
    cross=vertices[:,None,:]+normal[:,None,:]*np.arange(-5,6)[None,:,None]
    u,v=cross[:,:,0].astype("f4"),cross[:,:,1].astype("f4")
    profile=np.median(cv2.remap(heights,u,v,cv2.INTER_LINEAR),axis=1)
    # A bridge usually crosses the whole road. Use medians from 15–35 m
    # either side, away from the single cross-section, as a second check.
    offsets=range(3,8)
    reference=np.median([(np.roll(profile,k)+np.roll(profile,-k))*.5 for k in offsets],axis=0)
    line=np.zeros(shape,np.uint8)
    points=np.rint(vertices).astype("i4")
    cv2.polylines(line,[points],True,1,width)
    result=np.zeros(shape,bool)
    too_high=0
    segments=np.roll(vertices,-1,axis=0)-vertices
    for i,origin in enumerate(vertices):
        if abs(profile[i]-reference[i])>1.3:
            too_high+=1
            continue
        along=segments[i]
        axis=along/np.linalg.norm(along)
        xi,yi=points[i]
        rows=slice(yi-10,yi+11)
        cols=slice(xi-10,xi+11)
        yy,xx=np.mgrid[yi-10:yi+11,xi-10:xi+11]-origin[::-1,None,None]
        distance=axis[0]*xx+axis[1]*yy
        next_index=(i+1)%len(vertices)
        grade=(profile[next_index]-profile[i])/np.linalg.norm(along)
        if abs(grade)>.25:
            continue
        local=heights[rows,cols]
        pass_height=np.abs(local-(profile[i]+grade*distance))<=.42+.135*np.abs(normal[i,0]*xx+normal[i,1]*yy)
        result[rows,cols]|=(distance>=-.8)&(distance<=np.linalg.norm(along)+.8)&pass_height
    return (line>0) & result,too_high


def build():
    site=24
    record={"name":"mug24.tif","url":URL,"date":"2021","sourceSpacingM":1}
    path=DOCS/record["name"]
    if not path.exists():
        path=CACHE/record["name"]
        if "--acquire" in sys.argv:
            download([record])
    record.update(sha256=digest(path))
    meta=json.loads((ROOT/"atlas-ortho"/"24.json").read_bytes())
    x,z,n=meta["x"],meta["z"],round(meta["size"])
    trans=Transformer.from_crs(4326,7791,always_xy=True,allow_ballpark=False)
    gx,gy,interpolation=world(site,x,z,n,trans)
    (left,_,_,top),pitch,_=georef(path)
    heights=sample(read_tif(path),left,top,pitch,gx,gy)
    if heights.min()<100 or heights.max()>500:
        raise ValueError("Check coverage and vertical units")
    if "--export-dsm" in sys.argv:
        export_dsm(heights)
        return
    pavement,failed=road_mask(heights,site,x,z,14)
    # Surface gradients / second derivative reject steep faces and thin
    # gantries without changing any accepted pixel elevation.
    dx=cv2.Sobel(heights,cv2.CV_32F,1,0,scale=.125)
    dz=cv2.Sobel(heights,cv2.CV_32F,0,1,scale=.125)
    residual=np.abs(heights-cv2.medianBlur(heights,5))
    smooth=(np.hypot(dx,dz)<.33)&(residual<.23)
    nearby=cv2.erode(smooth.astype(np.uint8),np.ones((3,3),np.uint8))>0
    roofs=footprint(site,x,z,n)
    ground=np.where(pavement&nearby&~roofs,heights,NODATA).astype(np.float32)
    spec=source(7791,"Regione Toscana – DSM 2021, pavimentazione 1 m",
                "Regione Toscana – DSM 2021, Italian Remote Sensing S.r.l., selezione della superficie stradale",
                "CC BY", TERMS,"https://creativecommons.org/licenses/by/4.0/")
    spec.update(groundMethod="Photogrammetric DSM restricted to continuous road surface. Not a bare-earth DTM.",
                filteredSections=failed,tiles=[{"surface":record}])
    publish_ground(site,spec,ground,[record],interpolation)
    export_dsm(heights)


def export_dsm(heights):
    """Preserve the complete measured surface with the exact .ground datum."""
    info=json.loads((OUTPUT/"24.json").read_bytes())
    layer=OUTPUT/"24.dsm"
    raw=np.where(heights!=NODATA,heights-info["heightBase"]-info["verticalOffsetM"],NODATA)
    raw.astype("<f4").tofile(layer.with_suffix(".dsm.part"))
    ground=np.fromfile(OUTPUT/"24.ground","<f4").reshape(heights.shape)
    valid=ground!=NODATA
    if np.max(abs(ground[valid]-raw[valid]))>.0001:
        raise ValueError("Inconsistent pavement datum")
    layer.with_suffix(".dsm.part").replace(layer)
    info.update(hasDSM=True,dsmSha256=digest(layer),dsmReference="same datum and row order as .ground")
    temp=OUTPUT/"24.json.part"
    temp.write_text(json.dumps(info,ensure_ascii=False),encoding="utf-8")
    temp.replace(OUTPUT/"24.json")
    print("24 complete registered surface",raw.shape,int(valid.sum()),flush=True)


if __name__=="__main__":
    build()
