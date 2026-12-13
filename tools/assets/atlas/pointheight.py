"""SRS §7.2 RF-3D-02/03 RNF-05/07. Cross-reference the point returns with
the correctly registered polygons. Never substitute zero for a data gap.
"""
import numpy as np
import cv2 as cv
import json
from pathlib import Path
import math

DIR = Path(__file__).resolve().parents[1]/".cache"/"atlas-lidar"


class Returns:
    def __init__(self,site):
        self.site = site
        self.path = DIR / str(site.id)
        self.present = self.path.with_suffix(".json").exists()
        self.measured = {}
        if not self.present:
            return
        self.info = json.loads(self.path.with_suffix(".json").read_bytes())
        self.origin = np.array([self.info["x"],self.info["z"]])
        self.n = int(self.info["n"])
        self.step = self.info["size"]/self.n
        self.height = self.read(".f32","<f4")
        self.filtered=False
        if site.id==24 and self.info.get("hasDSM"):
            # Objects above a morphological ground estimate from the
            # Tuscany DSM. These are photogrammetry, not LiDAR returns.
            derived=DIR.parent/"atlas-elevation/local/24.objects"
            if derived.is_file():
                self.height=np.memmap(derived,dtype="<f4",mode="r",shape=(self.n,self.n))
                self.filtered=True
        self.cls = self.read(".u8","u1") if self.info.get("hasClasses") else np.zeros_like(self.height,dtype="u1")
        self.ground = self.read(".ground","<f4") if self.path.with_suffix(".ground").exists() else None
        if not np.isfinite(self.height).all():
            raise ValueError(f"{site.id} invalid cloud")
        if self.info.get("id",site.id)!=site.id:
            raise ValueError(f"{site.id} cloud ID")
        # Never use a modern survey of the dismantled Lakeland warehouses
        # as a record of the race-era grandstand, or the roof as a race deck.
        last_year = {84:2020,116:2010,130:2019,136:2008,145:2008}.get(site.id)
        self.historic = bool(last_year and int(self.info.get("date") or 2100)>last_year)
        self.indoor = site.id==74

    def read(self,suffix,typ):
        return np.memmap(self.path.with_suffix(suffix),dtype=typ,mode="r",shape=(self.n,self.n))

    def grid(self,values,size,empty=-9999,interp=cv.INTER_NEAREST):
        # Centre-of-pixel georeferencing: support different extents and
        # resolutions between the DEM, classified heights and colour imagery.
        grid=(np.arange(size)+.5)*self.site.size/size
        p=(self.site.origin+grid[:,None]-self.origin)/self.step-.5
        u,v=np.meshgrid(p[:,0].astype("f4"),p[:,1].astype("f4"))
        return cv.remap(values,u,v,interp,borderMode=cv.BORDER_CONSTANT,borderValue=empty)

    def _registered_ground(self,ref,scale=.65):
        # detail.f32 stores vertices on an endpoint-inclusive grid. self.ground
        # stores elevations at pixel centres and may cover a different extent.
        n=len(ref)
        step=self.site.size/(n-1)
        p=(self.site.origin+step*np.arange(n)[:,None]-self.origin)/self.step-.5
        u,v=np.meshgrid(p[:,0].astype("f4"),p[:,1].astype("f4"))
        sigma=scale*step/self.step
        def projected(field):
            # Sparse support must not drag sentinel values into the surface.
            if sigma>=.45:
                field=cv.GaussianBlur(field,(0,0),sigma,borderType=cv.BORDER_CONSTANT)
            return cv.remap(field,u,v,cv.INTER_LINEAR,borderMode=cv.BORDER_CONSTANT,borderValue=0)
        good=np.isfinite(self.ground)&(self.ground>-9998)
        weight=projected(good.astype("f4"))
        values=projected(np.where(good,self.ground,0).astype("f4"))/np.maximum(weight,.001)
        values+=self.info.get("heightBase",self.site.site["heightBase"])-self.site.site["heightBase"]
        return values,weight

    def dtm(self,ref):
        if not self.present or self.ground is None or self.historic or self.indoor:
            return ref
        # RF-3D-03 §7.2. Anti-alias the measured field before downsampling
        # and register both ends of the grid. Do not mix no-data pixels
        # into the new heights. Keep the datum and historic survey limits.
        threshold=7 if self.site.id in (84,123,136,145) else 4 if self.site.id==95 else 1.9
        values,weight=self._registered_ground(ref)
        strength=np.clip((weight-.2)/.45,0,1)*np.clip((threshold-np.abs(ref-values))/.45,0,1)
        corrected=ref+strength*(values-ref)
        return cv.medianBlur(corrected.astype("f4"),3)*.35+corrected*.65

    def heights_in(self,poly):
        if not self.present or self.historic:
            return None
        def px(points):
            return np.rint((np.asarray(points)-self.origin)/self.step-.5).astype("i4")
        outer=px(poly.exterior.coords)
        x,z=np.maximum(0,outer.min(axis=0))
        w,h=np.minimum(self.n,outer.max(axis=0)+1)-[x,z]
        if w<2 or h<2:
            return None
        mask=np.zeros((h,w),"u1")
        offset=np.array([x,z],dtype="i4")
        cv.fillPoly(mask,[outer-offset]+[px(r.coords)-offset for r in poly.interiors],1)
        if min(w,h)>5 and mask.sum()>28:
            inner=cv.erode(mask,np.ones((3,3),"u1"),borderType=cv.BORDER_CONSTANT,borderValue=0)
            if np.count_nonzero(inner)>=8:
                mask=inner
        vals=self.height[z:z+h,x:x+w]
        cls=self.cls[z:z+h,x:x+w]
        known=(mask>0)&(vals>=0)&(cls!=2)
        if known.sum()<max(5,mask.sum()*.21):
            return None
        return vals[known]

    def structure(self,poly,usage):
        h=self.heights_in(poly)
        if h is None:
            return None
        # Buildings are measured near the eaves; the upper percentiles of
        # a stand include its top terrace and overhead structure. Confidence
        # checks reject low returns from vehicles and small roof clutter.
        elevated=h[(h>=1.8)&(h<380)]
        if len(elevated)<max(5,len(h)*(.26 if usage=="stand" else .45)):
            return None
        p10,p45,p65,p88,p95=np.percentile(elevated,[10,45,65,88,95])
        if usage!="stand" and (p88-p10)>max(6,p45*.75):
            return None
        estimate=p95 if usage=="stand" else p65
        self.measured[usage]=self.measured.get(usage,0)+1
        return round(float(estimate),2)

    def summary(self):
        if not self.present:
            return None
        return {"source":self.info["source"],"stepM":round(self.step,3),
            "date":self.info.get("date"),"points":self.info.get("pointCount"),
            "coverage":self.info.get("coverage"),"observedFraction":self.info.get("observedFraction"),
            "eraMismatch":bool(self.info.get("eraMismatch")), "measured":self.measured,
            "groundOnly":not self.filtered and bool(self.info.get("groundOnly")),
            "filteredDSM":self.filtered,"historicExclusion":self.historic}
