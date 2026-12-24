"""RF-3D-02/03 RNF-02/03, SRS §7.2. Adaptive DEM tessellation for Blender.

Retain salient changes of grade, lake margins and both edges of each road.
A DEM can only encode one surface at an overpass. The two road decks are
kept separate from this mesh and only the lower one cuts the ground.
"""
from atlasgeo import np, math, cv
from scipy.spatial import cKDTree, Delaunay


class Ground:
    def __init__(self,site):
        self.site = site
        self.frames = site.ribbons
        dress = getattr(site,"dress",None)
        if dress:
            self.frames = dress.cor.platform(self.frames)
        self.tree = cKDTree(self.frames[:,:2])
        self.raw = np.fromfile(site.path/"detail.f32","<f4")
        side = math.isqrt(len(self.raw))
        self.raw.shape=(side,side)
        self.step = site.size/(side-1)
        self.filtered = site.lidar.dtm(cv.GaussianBlur(self.raw,(3,3),.58))
        if dress and dress.sheet.get("bareEarthM"):
            # The survey is a surface model: marquees, decks and tree crowns
            # by the road read as boulders. Take off anything narrower than
            # this span and leave the hillsides beyond the course alone.
            k = max(3,int(dress.sheet["bareEarthM"]/self.step)|1)
            disc = cv.getStructuringElement(cv.MORPH_ELLIPSE,(k,k))
            bare = cv.morphologyEx(self.filtered.astype("f4"),cv.MORPH_OPEN,disc,borderType=cv.BORDER_REPLICATE)
            bare = cv.GaussianBlur(bare,(0,0),3.5/self.step)
            gz,gx = np.mgrid[:side,:side]*self.step
            away = self.tree.query(np.column_stack((gx.ravel()+site.origin[0],gz.ravel()+site.origin[1])),
                                   workers=2)[0].reshape(side,side)
            t = np.clip((away-110)/90,0,1)
            t = t*t*(3-2*t)
            self.filtered = (bare*(1-t)+self.filtered*t).astype(self.filtered.dtype)
        # Exclude buildings from an older surface model that still contains
        # rooftop returns. Treat stadiums as a temporary floor at event height.
        self.stadium = site.id in (43,74)
        if self.stadium:
            z,x = np.ogrid[:side,:side]
            x = x*self.step+site.x
            z = z*self.step+site.z
            if site.id==43:
                outside = np.hypot(np.maximum(0,np.abs(x+6.5)-55),z-14)-41
            else:
                outside = np.maximum(np.abs(x-120)-64,np.abs(z+4.8)-57)
            height=self.frames[0,2]
            self.filtered[:,:]=height+np.clip(outside/(26 if site.id==43 else 9),0,1)*(self.filtered-height)
        from water.surface import basins, local_rims
        self.basins = basins(site)
        self.ponds = local_rims(site,self.basins,self.step)
        self.make_mesh()

    def sample(self,xz):
        q = np.clip((xz-self.site.origin)/self.step,0,len(self.raw)-1)
        x,z = np.minimum(q.astype("i4"),len(self.raw)-2).T
        u,v=q[:,0]-x,q[:,1]-z
        f = self.filtered
        return (f[z,x]*(1-u)+f[z,x+1]*u)*(1-v)+(f[z+1,x]*(1-u)+f[z+1,x+1]*u)*v



    def adaptive_samples(self):
        size = len(self.raw)
        # A regular coarsest level keeps long triangles away from slopes.
        # Finer samples ranked by deviation from that level preserve ditches,
        # dunes and raised platforms without imposing a regular dense grid.
        step=max(1,(size-1)//128)
        small=self.filtered[::step,::step]
        xx,zz=np.meshgrid(np.arange(size,dtype="f4")/step,np.arange(size,dtype="f4")/step)
        residual=np.abs(self.filtered-cv.remap(small,xx,zz,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE))
        route=np.rint((self.frames[:,:2]-self.site.origin)/self.step).astype("i4")
        mask=np.full((size,size),255,dtype="u1")
        cv.polylines(mask,[route],False,0,1)
        dist=cv.distanceTransform(mask,cv.DIST_L2,5)*self.step
        strength = residual/(1+dist/145)+.095*np.exp(-dist/80)
        # Sample enough flat areas to keep the close-up projection stable.
        selected=np.zeros_like(mask,dtype=bool)
        selected[::step,::step]=True
        for stride,quota in ((max(1,step//2),32000),(max(1,step//4),23500),(1,15500)):
            score=strength[::stride,::stride].copy()
            score[selected[::stride,::stride]]=0
            active=np.flatnonzero(score>.022)
            if len(active)>quota:
                active=active[np.argpartition(score.ravel()[active],-quota)[-quota:]]
            r,c=np.unravel_index(active,score.shape)
            selected[r*stride,c*stride]=True
        if self.site.measured:
            rows,cols=np.nonzero(selected&(dist<18))
            q=self.site.origin+np.column_stack((cols,rows))*self.step
            near=dist[rows,cols]<self.site.half_at(q)+.5
            selected[rows[near],cols[near]]=False
        else:
            selected[dist<(self.site.width/2+.5)]=False
        rows,cols=np.nonzero(selected)
        return self.site.origin+np.column_stack((cols,rows))*self.step

    def cross_section(self,xz):
        # Project onto both real incident segments instead of relying on the
        # nearest individual station. Distances are in the same tangent frame
        # as the road normals, including the closing edge.
        _,nearest=self.tree.query(xz)
        frames=self.frames
        def at(idx):
            a=frames[idx]
            b=frames[idx+1]
            dx=b[:,:2]-a[:,:2]
            off=xz-a[:,:2]
            frac=np.clip(np.einsum("ij,ij->i",dx,off)/np.maximum(.00001,(dx*dx).sum(axis=1)),0,1)
            p=a+(b-a)*frac[:,None]
            return np.linalg.norm(xz-p[:,:2],axis=1),p
        i,j=nearest-1,nearest.copy()
        if self.site.site["closed"]:
            i%=len(frames)-1
            j%=len(frames)-1
        else:
            i=np.clip(i,0,len(frames)-2)
            j=np.clip(j,0,len(frames)-2)
        d1,a=at(i)
        d2,b=at(j)
        f=np.where((d1<d2)[:,None],a,b)
        signed=np.sum((xz-f[:,:2])*f[:,3:5],axis=1)
        high=np.minimum(d1,d2)
        edge=np.where(signed<0,f[:,6],f[:,7])
        y=f[:,2]+np.clip(signed,-f[:,10]-.8,f[:,10]+.8)*f[:,5]
        return y, high, edge, f[:,8]>.1

    def make_mesh(self):
        site=self.site
        f=self.frames
        half=f[:,10]
        points=[self.adaptive_samples()]
        pit=getattr(site,"pit",None)
        if pit:
            points.extend(pit.breaklines(self))
        for side in (-1,1):
            verge=f[:,6] if side<0 else f[:,7]
            # The transverse slope ends 80 cm past the paint. The TIN
            # needs this exact breakline on the low side of a banked oval.
            for offset in (half,half+.8,verge,verge+1.5,verge+5.0):
                points.append(f[:,:2]+side*f[:,3:5]*np.asarray(offset).reshape(-1,1))
        points.append(f[:,:2])
        for shape in self.ponds:
            points.extend(np.asarray(r.coords)[:-1] for r in [shape.exterior,*shape.interiors])
        xz=np.vstack(points)
        _,idx=np.unique(np.rint(xz*100).astype("i4"),axis=0,return_index=True)
        xz=np.ascontiguousarray(xz[idx])
        # Grading uses signed transverse slope. A banked oval must not be
        # excavated down to its inside edge underneath the outside grandstand.
        h=self.sample(xz)
        y,dist,edge,bridge=self.cross_section(xz)
        k=np.clip((dist-edge)/max(5,self.step*2),0,1)
        mix=k*k*(3-2*k)
        designed=y-.115
        h=np.where(bridge,np.minimum(h,y-4.1*(1-mix)-.15),designed*(1-mix)+h*mix)
        for basin in self.basins:
            if not basin.inside.is_empty:
                basin.cut(xz,h)
        if site.id==87:
            from venues import spa
            h=spa.paddock(self,xz,h,dist,edge)
        if pit:
            pit.grade(xz,h)
        # Keep triangulation efficient with spatially coherent input order.
        order=np.lexsort((xz[:,0],np.floor((xz[:,1]-site.z)/12)))
        self.xz=xz[order]
        self.h=h[order]
        self.tri=Delaunay(self.xz)
        self.triangles=self.tri.simplices[:,::-1]
        # Verify the complete width between adjacent stations. Where terrain
        # triangles cut a crown, lower just those vertices. This leaves both
        # flyover decks and their datum untouched.
        strips=[]
        for share in np.linspace(-1,1,7):
            side=half*share
            p=f[:,:2]+f[:,3:5]*side[:,None]
            ph=f[:,2]+f[:,5]*side
            strips.extend((np.column_stack((p,ph)),np.column_stack(((p[1:]+p[:-1])/2,(ph[1:]+ph[:-1])/2))))
        # Include both paved rows and their triangle centroids. A diagonal
        # through two differently banked stations is not the bilinear midline.
        lane_count=sum(len(p) for p in strips)
        for side in (-1,1):
            verge=f[:,6] if side<0 else f[:,7]
            def offset(d):
                p=f[:,:2]+side*f[:,3:5]*np.asarray(d).reshape(-1,1)
                return np.column_stack((p,f[:,2]+side*f[:,5]*np.minimum(d,half+.8)))
            rows=(offset(half),offset(half+.8),offset(verge))
            for a,b in zip(rows,rows[1:]):
                strips.extend([b,(b[1:]+b[:-1])*.5,
                               (a[:-1]+a[1:]+b[:-1])/3,(a[1:]+b[:-1]+b[1:])/3,
                               (a[:-1]+b[1:]+a[1:]+b[:-1])*.25])
        check = np.vstack(strips)
        data = self.tri.find_simplex(check[:,:2])
        if (data<0).any():
            raise ValueError(f"{site.id} road outside triangulation")
        for _ in range(2):
            loss = self.evaluate(check[:,:2],data)-check[:,2]+.066
            bad = loss>1.e-4
            if not bad.any():
                break
            corrections=np.zeros_like(self.h)
            np.maximum.at(corrections,self.tri.simplices[data[bad]].ravel(),np.repeat(loss[bad]+.02,3))
            self.h-=corrections
        gaps=check[:,2]-self.evaluate(check[:,:2],data)
        self.clearance=float(gaps[:lane_count].min())
        self.apron_clearance=float(gaps[lane_count:].min())
        if min(self.clearance,self.apron_clearance)<.035:
            raise ValueError(f"{site.id} terrain intrudes into lane or apron ({self.clearance:.3f}, {self.apron_clearance:.3f})")

    def evaluate(self,xz,cell):
        k=self.tri.transform[cell]
        bc=np.einsum("nij,nj->ni",k[:,:2,:],xz-k[:,2,:])
        heights=self.h[self.tri.simplices[cell]]
        return (heights[:,:2]*bc).sum(axis=1)+heights[:,2]*(1-bc.sum(axis=1))

    def height(self,points):
        xz=np.asarray(points)
        p=np.clip(xz.reshape(-1,2),self.site.origin+.000001,self.site.origin+self.site.size-.000001)
        cell=self.tri.find_simplex(p)
        if (cell<0).any():
            raise ValueError(f"{self.site.id} missing terrain under feature")
        return self.evaluate(p,cell).reshape(xz.shape[:-1])

    def upper(self,points):
        arr=np.asarray(points)
        p=arr.reshape(-1,2)
        y,dist,edge,bridge=self.cross_section(p)
        return np.maximum(self.height(p),np.where((dist<=edge)&~bridge,y,-1.e6)).reshape(arr.shape[:-1])
