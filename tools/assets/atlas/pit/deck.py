"""RF-3D-02/03/04 RF-SIM-12 RNF-02/03/05/07 §7.2. Pit civil works.

All stations use the registered polyline in east/south metres. Only the
outer apron changes grade. The racing deck, flyovers, banking and their
paint remain independent. Untagged crossfalls and finishes are estimates.
"""
from atlasgeo import HERE, LineString, cv, load, math, np, save, shp
from pit.registry import ease, length, normal, register, sample
from pit.pack import compact
from pit import service
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.spatial import cKDTree

CONFIG = load(HERE.parents[2]/"overcut/frontend/src/modules/overcutManager/data/balance/atlas-pits.json")


class Lane:
    def __init__(self,site):
        self.site = site
        self.row = row = register(site)
        self.cfg = CONFIG[row["kind"]]
        self.half = self.cfg["width"]/2
        self.side = row["side"]
        self.mapped = row["kind"]=="survey"
        self.q = sample(np.asarray(row["points"]),1.05)
        self.s = length(self.q)
        self.n = normal(self.q)
        self.a,self.b = row["boxStartM"],row["boxEndM"]
        self.route = LineString(self.q)
        self.tree = cKDTree(self.q)
        # Keep a rolling envelope through turns and pit stops. This is
        # smaller than the full paved margin, including 26 cm of footing.
        self.guard = min(self.half+.14,3.55)
        self.drive = self.route.buffer(self.guard,quad_segs=5)
        self.resited = self.removed = 0.
        shp.prepare(self.drive)
        # Where the crews work, up to the doors of the garages.
        self.depth = service.depth(row["kind"])
        self.service = service.strip(row)
        shp.prepare(self.service)
        self.levelled = False

    def locate(self,points):
        """Close projection on a polyline with distinct start and end."""
        _, k = self.tree.query(points)
        def project(i):
            v = self.q[i+1]-self.q[i]
            w = points-self.q[i]
            t = np.clip((v*w).sum(1)/np.maximum(.00001,(v*v).sum(1)),0,1)
            shift = w-t[:,None]*v
            return np.column_stack(((shift*shift).sum(1),self.s[i]+t*(self.s[i+1]-self.s[i]),shift))
        a,b = project(np.maximum(k-1,0)),project(np.minimum(k,len(self.q)-2))
        return np.where(a[:,:1]<b[:,:1],a,b)

    def barriers(self,line):
        """Follow the surveyed wall with small corrections on straight
        reaches. Cut openings at crossing roads instead of bending the ends
        of a fence into the direction of traffic."""
        if not self.drive.intersects(line) and not self.service.intersects(line):
            return line
        q = np.array(line.segmentize(1.7).coords)
        d,s,x,z = self.locate(q).T
        gap = np.sqrt(d)
        delta = np.column_stack([x,z])
        direction = delta/np.maximum(gap,.001)[:,None]
        alignment = np.abs((normal(q)*direction).sum(axis=1))
        # Behind the boxes the wall stands clear of the crews, not of the road.
        work = service.RULE
        k = np.clip(np.searchsorted(self.s,s),0,len(self.s)-1)
        boxes = ((s>self.a-work["behindM"]-.3)&(s<self.b+work["aheadM"]+.3)&
                 ((delta*self.n[k]).sum(1)*self.side>0))
        edge = np.where(boxes,self.depth+.09,self.guard)
        move = (gap>edge-np.where(boxes,3.2,1.82))&(gap<edge+.21)&(alignment>.90)
        if move.any():
            shift = direction*(edge+.21-gap)[:,None]
            q[move] += shift[move]
            self.resited += np.linalg.norm(np.diff(q,axis=0),axis=1)[move[1:]&move[:-1]].sum()
            line = LineString(q)
        safe=line.difference(self.drive.union(self.service))
        self.removed += max(0,line.length-safe.length)
        return safe

    def clear_of_crews(self,points):
        """Points of a structure behind the boxes, moved out of the strip."""
        q = np.asarray(points,float).copy()
        d,s,x,z = self.locate(q).T
        gap = np.sqrt(d)
        delta = np.column_stack([x,z])
        k = np.clip(np.searchsorted(self.s,s),0,len(self.s)-1)
        a,b = self.a-service.RULE["behindM"]-1.,self.b+service.RULE["aheadM"]+1.
        near = (gap>2.)&(s>a)&(s<b)&((delta*self.n[k]).sum(1)*self.side>0)
        need = np.where(near,np.maximum(0,self.depth+.3-gap),0.)
        return q+delta/np.maximum(gap,.001)[:,None]*need[:,None]

    def ramp(self,s):
        # The ground profiles from IGN LiDAR HD, Land Steiermark ALS and
        # PMSP resolve these ramps separately from the racing surface.
        # Taking the nearest racing section on both sides of a hairpin
        # introduced a height step in the middle of the service road.
        start,end,fade={26:(-30.,127.,30.),60:(770.,910.,34.),
                        95:(202.,1002.,85.)}.get(self.site.id) or self.site.site["pitRamp"]
        return ease((s-start)/fade)*ease((end-s)/fade)

    def breaklines(self,ground):
        self.ground = ground
        q,n = self.q, self.n
        dy,dist,edge,bridge = ground.cross_section(q)
        # A median across five terrain samples rejects stray parapet and
        # grandstand returns. Preserve long longitudinal climbs, including
        # the uphill garages at Le Mans and the access ramp at Bathurst.
        profile = np.median([ground.sample(q+n*k) for k in (-2.,-1.,0.,1.,2.)],axis=0)
        profile = median_filter(profile,size=9,mode="nearest")
        gap = np.maximum(0,dist-edge)
        mix = ease((gap-2.)/24)
        if self.site.id==87:
            # The Spa F1 paddock sits on a retaining shelf; the public DTM
            # also contains the ravine immediately against its rear wall.
            shelf = ease((self.s-154)/35)*ease((634-self.s)/36)
            mix *= 1-shelf
        self.rated=(self.site.id in (26,60,95) and self.site.lidar.present and self.site.lidar.ground is not None
                    or bool(self.site.site.get("pitRamp")))
        ramp=self.ramp(self.s) if self.rated else np.zeros(len(q))
        mix+=ramp*(1-mix)
        mix[bridge]=1
        self.level = gaussian_filter1d(dy+(profile-dy)*mix,9.,mode="nearest")
        # Remove short, non-drivable steps in a coarse DEM without flattening
        # genuine height differences. Bound positive and negative gradients.
        slope=.107+ramp*({26:.080,60:.010,95:.036}.get(self.site.id,0))
        cap=np.diff(self.s)*np.minimum(slope[:-1],slope[1:])
        for seq,limits in ((self.level,cap),(self.level[::-1],cap[::-1])):
            for k,rise in enumerate(limits,1):
                seq[k]=min(seq[k],seq[k-1]+rise)
        self.level = gaussian_filter1d(self.level,4,mode="nearest")
        steps = (0,self.half*.56,-self.half*.56,self.half,-self.half,
                 self.half+.9,-self.half-.9,self.half+4.5,-self.half-4.5)
        lines = [(q+n*k)[::(3 if abs(k)>self.half else 2)] for k in steps]
        # A bank or a kerbed step at the garages would bury the crews. Only
        # there is the shelf of the lane carried as far as the doors.
        at = self.boxes(self.s)>.99
        if at.any():
            outer = np.linspace(self.half,self.depth+.2,6)
            step = np.array([ground.sample(q[at]+n[at]*self.side*k)-self.level[at] for k in outer])
            self.levelled = bool(np.quantile(np.abs(step),.995)>.6*service.RULE["riseM"])
        if self.levelled:
            at = self.boxes(self.s)>0
            lines += [(q[at]+n[at]*self.side*k)[::3] for k in (self.depth+.35,self.depth+2.4,self.depth+4.9)]
        return lines

    def boxes(self,s):
        """1 along the row of garages, easing to 0 in 5 m at both ends."""
        a,b = self.a-service.RULE["behindM"],self.b+service.RULE["aheadM"]
        return ease((s-a+5.)/5.)*ease((b+5.-s)/5.)

    def heights(self,p,s):
        y,dist,edge,bridge = self.ground.cross_section(p)
        grade = np.interp(s,self.s,self.level)
        # The top of the original shoulder carries the exact track camber.
        # Let both meet smoothly before introducing the service grade.
        mix = np.where(bridge,1.,ease((dist-edge)/8.))
        margin = dist-self.site.half_at(p)
        if self.rated:
            mix += (1-mix)*self.ramp(s)*ease((margin-.8)/4.3)
        level = y + mix*(grade-y)
        if self.site.site["kind"] in ("oval","trioval"):
            # Fillet on the low side of the banking only. A 1.6 m
            # quadratic meets the sloped road and the flat apron
            # tangentially. The original breakline is at 0.8 m.
            near = (margin>0.) & (margin<1.6)
            if near.any():
                k = self.ground.tree.query(p[near])[1]
                f = self.ground.frames[k]
                side = np.sign(np.sum((p[near]-f[:,:2])*f[:,3:5],axis=1))
                slope = np.clip(-side*f[:,5],0.,.65)
                level[near] += slope*np.minimum(margin[near],1.6-margin[near])**2/3.2
        return level,margin,dist-edge,bridge

    def grade(self,p,h):
        reach=(self.depth if self.levelled else self.half)+5.5
        active=self.tree.query(p,distance_upper_bound=reach)[0]<reach
        points = p[active]
        d,s,x,z = self.locate(points).T
        y,margin,verge,bridge = self.heights(points,s)
        # Do not let a service strip change the ground beneath a bridge.
        flat = self.half+.55
        if self.levelled:
            k = np.clip(np.searchsorted(self.s,s),0,len(self.s)-1)
            garage = (x*self.n[k,0]+z*self.n[k,1])*self.side>0
            flat = flat+np.where(garage,self.boxes(s),0.)*(self.depth+.3-flat)
        factor = (1-ease((np.sqrt(d)-flat)/4.4))*ease(verge/.9)
        factor[bridge]=0
        h[active]+=factor*(y-.084-h[active])

    def texture(self):
        """Rubber pickup, two wheel paths, worn aggregate, expansion
        joints, sealed repairs and a drainage strip. Tile length 14 m."""
        h,w=512,1024
        rng=np.random.default_rng(8642+self.site.id)
        transverse,x=np.mgrid[:h,:w].astype("f4")
        t=(transverse+.5)/h
        def noise(a,b):
            base = rng.standard_normal((a,b),dtype="f4")
            return cv.remap(base,x*b/w,t*a,cv.INTER_CUBIC,borderMode=cv.BORDER_WRAP)
        grain=rng.standard_normal((h,w),dtype="f4")
        pits=np.maximum(0,grain-1.46)
        patch=noise(12,21)
        wear=noise(50,5)
        rock=noise(211,392)
        u=(t-.5)*self.half*2
        channel=u+self.cfg["fast"]
        trace=np.exp(-((np.abs(channel+.04*patch)-.81)/.26)**2)
        value=119+grain*7+rock*6+patch*3+wear*1.6-pits*20
        value-=trace*(13+2*wear)+9*np.exp(-(channel/1.26)**2)
        hard=self.site.site["surface"]!="dirt" or self.site.id in (79,91)
        if hard:
            joint=np.abs(((x+256)%512)-256)
            value+=(18-21*np.exp(-(joint/1.6)**2))*ease((u-.1)/.4)
            value-=13*np.exp(-((u-.18)/.026)**2)
            corner=np.maximum(0,rng.normal(.22,.6,grain.shape))
            value-=corner*trace*6
            drain=(u>self.half-.19)
            value[drain]*=(.41+.36*(x[drain]%7>2))
            if self.mapped:
                for v,paint in ((-self.half+.18,218),(self.half-.32,203)):
                    mask=1-ease((np.abs(u-v)-.054)*35)
                    value += mask*np.clip(.89+.06*patch+.06*rock-.24*pits,0,1)*(paint-value)
            rgb=np.stack([value+2,value+1,value],axis=2)
        else:
            value+=noise(205,4)*4+noise(60,12)*4
            soil=load(self.site.path/"survey.json").get("soilRGB")
            rgb=(value[:,:,None]*np.asarray(soil[::-1])/153. if soil else
                 np.stack([value*.64,value*.89,value*1.16],axis=2))
        if not cv.imwrite(str(self.site.path/"service.png"),np.clip(rgb,0,255).astype("u1")):
            raise OSError("Pit texture")

    def build(self,layer,stats):
        from blender_mesh import Batch,create_object
        from hashlib import sha256
        save(self.site.path/"pit.json",self.row)
        data = compact(self.row)
        info = {k:v for k,v in self.row.items() if k not in ("points","id","revision")}
        stats["pit"]=info
        info.update(hash=data["hash"],widthM=self.half*2,
                    registration=sha256((self.site.path/"pit.json").read_bytes()).hexdigest(),
                    adjustedBarrierM=round(self.resited,1),openedBarrierM=round(self.removed,1))
        self.texture()
        # The visible extent starts at the outer edge of the road. Keep
        # several contact rows across the track camber, including the seam.
        n = self.n*self.side
        q = self.q
        half = self.half
        left = np.full(len(q),-half)
        for rep in range(3):
            xz = q+n*left[:,None]
            _,dist,_,bridge=self.ground.cross_section(xz)
            left = np.minimum(half-.004,left+np.where(bridge,0,np.maximum(0,self.site.half_at(xz)+.11-dist)))
        span = np.maximum(0.,np.minimum(self.s,self.s[-1]-self.s))
        left += (half-left)*(1-ease(span/9.))
        transverse = np.linspace(left,np.full_like(left,half),7,axis=1)
        columns = transverse.shape[1]
        xy = (q[:,None,:]+transverse[:,:,None]*n[:,None,:]).reshape(-1,2)
        d = np.repeat(self.s,columns)
        y,margin,verge,bridge = self.heights(xy,d)
        # Keep the new material above the shoulder. A narrow skirt closes
        # the edge against the TIN. Older service roads stay below this deck.
        y += .014
        xyh = np.column_stack([xy,y])
        uv = np.column_stack([d/14.,.5+transverse.ravel()/self.half/2])
        ix = np.arange(len(d)).reshape(-1,columns)
        a,b,c,e=[x.ravel() for x in (ix[:-1,:-1],ix[:-1,1:],ix[1:,1:],ix[1:,:-1])]
        faces=np.column_stack([a,b,c,a,c,e]).reshape(-1,3)
        mask=(margin[faces].min(1)>.012)&(~bridge[faces].any(1))
        sel=faces[mask]
        ab,ac=xy[sel[:,1]]-xy[sel[:,0]],xy[sel[:,2]]-xy[sel[:,0]]
        area=ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
        keep=area*self.side<-.00001
        sel=sel[keep,::self.side]
        info["areaM2"]=round(np.abs(area[keep]).sum()*.5,1)
        if len(sel)<12 or info["areaM2"]<60:
            raise ValueError(f"{self.site.id} short pit surface")
        # Cover the transition between the edge of the graded TIN and the
        # top of the paving. Avoid a daylight seam in low onboards.
        tris=[sel]
        vertices=[xyh]
        tex=[uv]
        for col,side in ((0,-1),(-1,1)):
            original=ix[:,col]
            edge=xyh[original].copy()
            sign=side*self.side
            edge[:,:2]+=n*(.26*side)
            edge[:,2]=np.minimum(self.ground.height(edge[:,:2])-.03,edge[:,2]-.075)
            base=sum(len(x) for x in vertices)
            other=np.arange(base,base+len(edge))
            vertices.append(edge)
            tex.append(uv[original])
            allowed=(margin[original]>.48)&(left<half-.125)
            band=np.column_stack([original[:-1],other[:-1],other[1:],
                                  original[:-1],other[1:],original[1:]])
            tris.append(band[allowed[:-1]&allowed[1:]].reshape(-1,3)[:,::sign])
        verts=np.vstack(vertices)
        chart=np.vstack(tex)
        indices=np.vstack(tris)
        used,order=np.unique(indices,return_inverse=True)
        surface = create_object(self.site,layer,"atlas-pit-lane",verts[used],order,
                                group="road",uv=chart[used],image="service.png",
                                roughness=.87,repeat=True,shadow=False,smooth=True)
        # Paint follows the two actual triangles of each paving panel.
        # Avoid projecting a ruler between different crossfalls in a bend.
        paint=Batch("pit-paint",roughness=.83,shadow=False,group="road")
        def strip(start,end,near,far,tint):
            s = np.r_[start,self.s[(self.s>start)&(self.s<end)],end]
            if end<=start or start<0 or end>self.s[-1] or np.interp(s,self.s,left).max()>=near-.01:
                return
            s=np.unique(s)
            low=np.searchsorted(self.s,s,side="right")-1
            low=np.clip(low,0,len(self.s)-2)
            v=(s-self.s[low])/(self.s[low+1]-self.s[low])
            def along(lat):
                x=(lat-left)/(np.maximum(.00001,half-left))*(columns-1)
                u=(1-v)*x[low]+v*x[low+1]
                col=np.clip(np.floor(u).astype(int),0,columns-2)
                u-=col
                k=low*columns+col
                m=np.minimum(u,v)
                pos=(xyh[k]*(1-np.maximum(u,v))[:,None]+xyh[k+1]*(u-m)[:,None]+
                     xyh[k+columns]*(v-m)[:,None]+xyh[k+columns+1]*m[:,None])
                pos[:,2]+=.009
                return pos
            a,b=along(near),along(far)
            for i in range(len(s)-1):
                if s[i+1]-s[i]<.002:
                    continue
                quad=[a[i],b[i],b[i+1],a[i+1]]
                uv=[(d/14.,.5+lat/self.half/2) for d,lat in
                    ((s[i],near),(s[i],far),(s[i+1],far),(s[i+1],near))]
                paint.quad(*quad[::self.side],tint,uv[::self.side])
        ink="#e4b54a" if self.mapped else "#e2d5a5"
        work=self.cfg["work"]
        if self.site.site["surface"]!="dirt" or self.site.id in (79,91):
            if self.mapped:
                for s in np.arange(self.a-10,self.b+9,4.0):
                    strip(s,s+2.7,.06,.17,"#e9dfc6")
            # Service marks in the editable master are representative.
            # Eleven teams are spaced over the same frontages as the sim.
            for s in self.a+(self.b-self.a)*(np.arange(11)+.5)/11:
                strip(s+1.35,s+1.49,work-.97,work+.97,ink)
                strip(s+.60,s+1.44,work-.072,work+.072,ink)
                for side in (-1,1):
                    edge=work+side*1.1
                    strip(s-1.72,s-1.,edge-.058,edge+.058,"#eae6d9")
        return [surface,paint.finish(self.site,layer)]
