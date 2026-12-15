"""Halo assembly and seat fit, RF-3D-01/02/04/05/06 and RNF-02/03/04.

See research/chassis/README.md. The datum for the mounts is the floor
reference plane. Teams use a common structure with different outer fairings.
The artwork lives on the sweep itself, including around the front bend.
"""
from functools import lru_cache
from math import asin, cos, sin, pi, tau, dist, hypot, sqrt
from pathlib import Path
import json

MM=.001
ROOT=Path(__file__).with_name('research')/'halo'


@lru_cache(maxsize=10)
def profiles(year):
    return json.loads((ROOT/f'{year}.json').read_text('utf-8'))


def profile(key):
    return profiles(int(key[:4]))[key]


def fit(d):
    """Fit the driver under both side arms and the inclined reference line.

    Y runs forward from the rear axle. The original station headY locates
    the tub. Moving the driver must not drag the tub, steering or mirrors.
    Called again if the roll-hoop height changes during metrology.reconcile.
    """
    cfg=profile(d.id)
    ahead,margin=(v*MM for v in cfg['seat'])
    # First post station is the aft end of the nose shoe. The transverse
    # axis of the front pin is 90 mm further forward (FIA 12.4.2).
    fy=d.headY+(cfg['post'][0]+90)*MM
    fz=d.floorZ+.660
    rz=d.floorZ+.695
    hy=d.headY+ahead
    # Actual top vent reaches +149.6 mm. Account for the offset of that
    # vent in front of the head and the slope of the reference line.
    slope=(d.backbone-.075-fz)/(fy-d.backY)
    arm=d.rimZ+d.form['haloHeight']
    d.headZ=min(arm-.150-margin, fz+(fy-hy)*slope-.162)
    d.steerZ=min(d.rimZ-.159,d.headZ-.128)
    # Eye through the clear part of the visor, below the sun strip.
    d.eyeBehind=d.steerY-hy-.080
    gltf=lambda y,z:[0,round(z,6),round(-y,6)]
    d.cockpit.update(headM=gltf(hy,d.headZ),eyeM=gltf(hy+.080,d.headZ+.014),
                     frontPinM=gltf(fy,fz),rearFaceM=round(rz,6),
                     hoopM=gltf(d.backY,d.backbone),armM=round(arm,6))


def guide(d):
    """Independent plan and elevation. The last tangent crosses the centre
    plane at right angles, so the two half bows share a smooth crown.
    """
    from surface import arc, mix, smooth, spline, ratio
    cfg=profile(d.id)
    half,bend,tip,exponent,heel=cfg['plan']
    # The plan station is measured behind the radiused link into the post.
    tip+=cfg['post'][2]*.49
    width,depth,chord,height,top,bow=cfg['section']
    h=d.rimZ*1000
    arm=h+1000*d.form['haloHeight']
    # Cross-sections are defined across the arm, not on horizontal planes.
    # Roll from the outboard side face around to the leading edge.
    xy=[(-heel,half-32),(-.78*heel,half-22),(-.51*heel,half-9),
        (-.23*heel,half-3),(0,half),(bend*.48,half+1),(bend,half)]
    plan=spline(xy,d.level(4,3,2))[:-1]
    for a in arc(d.level(29,20,13),0.,pi/2):
        f=0 if a>=pi/2 else cos(a)**(2./exponent)
        plan.append((bend+(tip-bend)*sin(a)**(2./exponent),half*f))
    # Top envelope, with a shallower gradient where it blends into the
    # V junction. The short heel sits on its shoe behind the helmet.
    end=top-arm
    stations=[(-heel,1000*d.cockpit['rearFaceM']+24),(-.78*heel,h+34),
              (-.51*heel,arm-39),(-.23*heel,arm-12),(0,arm),
              (bend,arm+end*(bend/tip)+bow),(.74*tip,arm+end*.757+bow),
              (.948*tip,top-2.6),(tip,top)]
    elevation=spline(stations,14)
    out=[]
    for y,x in plan:
        a,b=next((a,b) for a,b in zip(elevation,elevation[1:]) if a[0]-1e-8<=y<=b[0]+1e-8)
        roof=mix(a[1],b[1],ratio(y,a[0],b[0]))
        root=smooth(ratio(y,-.29*heel,-heel))
        f=smooth(ratio(y,bend*.74,tip))
        rx=.5*mix(width,chord,f)+root*8.
        rz=.5*mix(depth,height,f)+root*7.
        out.append((x*MM,d.headY+y*MM,(roof-rz)*MM,rx*MM,rz*MM))
    return out


class Bow:
    def __init__(self,d):
        self.d=d
        self.cfg=profile(d.id)
        self.rows=rows=guide(d)
        self.frames=[]
        self.lengths=[0.]
        for i,(x,y,z,rx,rz) in enumerate(rows):
            prev=rows[max(0,i-1)][:3]
            nxt=rows[i+1][:3] if i+1<len(rows) else (-prev[0],prev[1],prev[2])
            dx,dy,dz=(b-a for a,b in zip(prev,nxt))
            h=hypot(dx,dy)
            # n is the horizontal normal. b points up in the section.
            nx,ny=dy/h,-dx/h
            t=hypot(h,dz)
            self.frames.append((nx,ny,ny*dz/t,-nx*dz/t,h/t))
            if i:
                self.lengths.append(self.lengths[-1]+dist(prev,(x,y,z)))

    def at(self,i,s,out,up):
        x,y,z,_,_=self.rows[i]
        nx,ny,bx,by,bz=self.frames[i]
        return s*(x+nx*out+bx*up), y+ny*out+by*up, z+bz*up

    def section(self,i,s,a):
        from surface import signed, ratio, smooth
        x,y,z,rx,rz=self.rows[i]
        # The leading shoulder has a round lip. Taper the trailing side of
        # the sleeve, broaden its underside into the stem only near the fork.
        u,v=sin(a),cos(a)
        end=smooth(ratio(x,.205,0.))
        xx=rx*signed(u,.94-.15*end)*(1.-.065*v)
        xx-=end*(.0028*v*v+.004*max(0.,-u)**3)
        zz=rz*v*(1.-.13*max(0.,-u)**1.4)
        return self.at(i,s,xx,zz)

    def skin(self,p):
        from surface import SIDES, arc, ratio, sat
        d=self.d
        finish=self.cfg['finish']
        n=d.level(32,20,12)
        angles=arc(n,-pi,pi)
        total=self.lengths[-1]
        start=len(p.pts)
        rainbow=d.form.get('rainbowCrest')
        lettering=d.form.get('haloText')
        for s in SIDES:
            # Split the angular/length charts only where paint changes.
            # Shared positions are joined before export to keep their normals.
            # Cut an elliptical opening in the underside of the bow.
            edge=min(range(len(self.rows)),key=lambda i:abs(self.rows[i][0]-self.cfg['post'][2]*MM))
            r=self.rows[edge][0]
            cut=[min(1,x/r) if i>=edge else 1 for i,(x,*_) in enumerate(self.rows)]
            theta=[[a*(.5+asin(t)/pi) for a in angles] for t in cut]
            lines=[[self.section(i,s,a) for a in values] for i,values in enumerate(theta)]
            opening=[(lines[i][-1],cut[i],1) for i in reversed(range(edge,len(lines)))]
            opening.extend((lines[i][0],cut[i],-1) for i in range(edge+1,len(lines)))
            self.joint(p,s,opening)
            def material(i,j):
                mid=(self.lengths[i]+self.lengths[i+1])/(2*total)
                a=(theta[i][j]+theta[i][j+1])*.5
                if 'badge' in finish and mid>.966 and cos(a)>.1:
                    return finish['badge']
                if 'wings' in finish and mid<.778+.024*max(0,-sin(a)):
                    return finish['wings']
                if d.feature('rainbow-halo') and .30<mid<.481:
                    return ('red','orange','amber','green','blue','violet')[min(5,int((mid-.30)*33.34))]
                if 'line' in finish and not lettering and .41<mid and .50<a<.50+tau/n:
                    return finish['line']
                if 'cap' in finish and cos(a)>.23 and a<1.53:
                    return finish['cap']
                if 'under' in finish and (cos(a)<-.51 or a<-1.17) and mid<.86:
                    return finish['under']
                if lettering and (a>0 or rainbow):
                    return '@floor'
                return d.finish.side('halo',s)
            # UV coordinates from physical arclength keep characters at the
            # same position on both arms, independent of tessellation.
            def chart(i,j):
                if rainbow:
                    u=.5*self.lengths[i]/total
                    v=.5+theta[i][j]/tau
                elif d.team=='mercedes':
                    # Full arm-to-arm run for the centred star and two
                    # mirrored sets of outer shoulder partner marks.
                    u=.5*self.lengths[i]/total
                    v=sat(.5+.51*cos(theta[i][j]))
                else:
                    u=ratio(self.lengths[i]/total,.073,.994)
                    v=sat(.5+.554*cos(theta[i][j]))
                return (u if s>0 else 1-u),v
            for i,(line,nxt) in enumerate(zip(lines,lines[1:])):
                j=0
                while j<n:
                    mat=material(i,j)
                    k=j+1
                    while k<n and mat==material(i,k):
                        k+=1
                    mapping=None
                    if mat=='@floor':
                        mapping=lambda q,u,v:chart(i+round(v),j+round((k-j)*u))
                    p.grid(mat,[line[j:k+1],nxt[j:k+1]],flip=s<0,uv=mapping,
                           tile=(4,.12) if mat=='weave' else (1,1))
                    j=k
            p.poly(finish.get('shoe','halo'),lines[0][:-1],flip=s>0)
        p.continuous(start)
        p.join_skin()
        self.fair_joint(p)

    def fair_joint(self,p):
        """Relax only the transition between the two swept surfaces.

        Relax with inverse edge-length weighting. Opposite sides share
        welds and the upper skin retains its UV seams.
        """
        import numpy as np
        from surface import smooth, ratio
        if self.d.lod==2:
            return
        _,cy,cz,rx,rz=self.rows[-1]
        r=self.cfg['post'][2]*MM
        xyz=np.asarray(p.pts,dtype=float)
        chosen={i:.62*smooth(ratio(abs(x),r+.028,r*.67))*smooth(ratio(z,cz+.014,cz-.006))*
                  smooth(ratio(z,cz-.088,cz-.045))
                for i,(x,y,z) in enumerate(xyz)
                if abs(x)<r+.028 and abs(y-cy)<.077 and cz-.088<z<cz+.014}
        pairs={(i,j) for f in p.faces for a,b in zip(f,f[1:]+f[:1])
               for i,j in ((a,b),(b,a)) if i in chosen and i!=j}
        if not pairs:
            return
        i,j=np.array(sorted(pairs)).T
        which=np.array(sorted(chosen))
        weight=np.array([chosen[k] for k in which])
        delta=xyz[j]-xyz[i]
        inv=1./np.maximum(.0005,np.linalg.norm(delta,axis=1))
        denom=np.bincount(i,inv,minlength=len(xyz))[which]
        alpha=weight/np.maximum(denom,1.)
        for _ in range(self.d.level(8,3,0)):
            shift=xyz[j]-xyz[i]
            avg=np.array([np.bincount(i,inv*x,minlength=len(xyz))[which] for x in shift.T])
            xyz[which]+=avg.T*alpha[:,None]
        for k in which:
            p.pts[k]=tuple(xyz[k])

    def fairings(self,p):
        from surface import SIDES, arc, mix, smooth, ratio
        trim=self.cfg['trim']
        d=self.d
        if not trim:
            return
        kind,start,chord,lift,mat=trim
        start*=MM
        c=chord*MM
        rise=lift*MM
        first=next(i for i,row in enumerate(self.rows) if row[1]>=d.headY+start)
        # One continuous bridge over the front of the bow. Short uprights
        # stay in the flow direction at the canted corners.
        path=[(i,1) for i in range(first,len(self.rows))]
        path.extend((i,-1) for i in reversed(range(first,len(self.rows)-1)))
        blade=[]
        posts=[]
        for i,s in path:
            x,y,z,rx,rz=self.rows[i]
            w=smooth(ratio(self.lengths[i]-self.lengths[first],0,.092))
            chord=c*(.35+.65*w)
            rise_i=rise*(.42+.58*w)
            if kind=='slot':
                h=rz+rise_i
                sec=[(.45,-.0012),(.27,.0003),(-.21,.0033),(-.6,.0051),
                     (-.64,.0032),(-.21,-.0001),(.29,-.0031),(.43,-.0026)]
                if d.lod==2:
                    sec=sec[::2]
                line=[self.at(i,s,m*chord,h+dz) for m,dz in sec]
                posts.append(self.at(i,s,-.18*chord,h))
            else:
                # A rolled edge grows out of the tube instead of floating.
                h=rz-.002
                line=[self.at(i,s,chord*q,h+rise_i*t) for q,t in (
                    (.39,-.40),(.28,.29),(-.18,.92),(-.65,1.15),(-.63,.88),(-.29,.40),(-.18,-.34))]
            blade.append(line+[line[0]])
        p.grid(mat,blade,wrap=True,flip=True)
        p.poly(mat,blade[0][:-1])
        p.poly(mat,blade[-1][:-1],True)
        if posts:
            # Thin chordwise ribs, not transverse rods bridging the gap.
            at={0,len(path)-1,len(path)//2}
            for offset in (.16,.35):
                n=round(offset*(len(path)-1))
                at.update((n,len(path)-1-n))
            for j in sorted(at):
                i,s=path[j]
                q=posts[j]
                r=self.at(i,s,-.1*c,self.rows[i][4]-.006)
                nx,ny,*_=self.frames[i]
                p.rod('carbon',r,q,.009,.006,steps=d.level(10,8,5),
                      oval=.225,hint=(ny,-nx*s,0))
        if kind=='keel':
            for s in SIDES:
                i=min(range(first,len(self.rows)),key=lambda i:abs(self.rows[i][0]-.142))
                r=-self.rows[i][4]
                rib=[self.at(i,s,u,r+t) for u,t in ((-.034,.015),(.021,.009),(-.015,-.015))]
                nx,ny,*_=self.frames[i]
                p.slab('carbon',rib,(.003*ny,-.003*nx*s,0),'carbon')

    def joint(self,p,side,boundary):
        """One fork continuous with the bow. At the ends of the cut the
        outer and inner arcs meet under the arm with a horizontal tangent.
        The cross-section narrows to a slender aerofoil at the visor.
        """
        from surface import arc, mix, smooth, ratio, samples, spline
        d=self.d
        finish=self.cfg['finish']
        stem=finish.get('stem','halo')
        post,throat,cove,foot=(v*MM for v in self.cfg['post'])
        _,yc,zc,rx,rz=self.rows[-1]
        yf=-d.cockpit['frontPinM'][2]
        pin=d.cockpit['frontPinM'][1]
        waist=throat*.5
        neck=zc-.092
        reach=yf-yc-.010
        def centre(z):
            return yc+reach*ratio(z,zc,pin)**1.17
        stations=[(d.coaming-.024, yf-.016,foot,.102),
                  (d.coaming-.003, yf-.010,foot*.77,.089),
                  (pin-.011,yf-.004,.016,.054),
                  (pin,yf-.010,waist+.004,.047),
                  (pin+.031,centre(pin+.031),waist,.041),
                  (neck-.024,centre(neck-.024),waist,.039),
                  (neck,centre(neck),waist,.038)]
        if not all(a[0]<b[0] for a,b in zip(stations,stations[1:])):
            raise ValueError(f'{d.id} halo post station order')
        # From front centre to the outermost point of the cut, then back
        # along its inner edge. Both arm halves meet at the two centre seams.
        profile=spline(stations,d.level(4,2,1))
        rows=[[] for _ in profile]
        f=[[] for _ in range(d.level(14,9,5)+1)]
        for pt,u,signe in boundary:
            # u is lateral chord fraction. At u=1 both ends share one vertex.
            v=signe*sqrt(max(0.,1-u*u))
            w=u*(1+.18*v)
            for row,(z,y,hw,hl) in zip(rows,profile):
                row.append((side*hw*w,y+hl*v,z))
            x0,y0,z0=pt
            for line,t in zip(f,samples(len(f)-1)):
                curve=(1-t)**2
                x=mix(side*waist*w,x0,curve)
                z=mix(z0,neck,t*(1-u*u*(1-t)))
                y=centre(z)+mix(.038*v,y0-centre(z0),curve)
                line.append((x,y,z))
        rows.extend(reversed(f[:-1]))
        if d.team=='mercedes' and d.form.get('haloText'):
            # The central emblem crosses the tangent between the crown
            # and the fork. Continue the same atlas chart down the post.
            def emblem(q,u,v):
                x,y,z=q
                return .5-x/(2*self.lengths[-1]),max(.145,.5+.51*(z-zc)/rz)
            half=len(boundary)//2
            p.grid('@floor',[line[:half+1] for line in rows],flip=side>0,uv=emblem)
            p.grid(stem,[line[half:] for line in rows],flip=side>0)
        else:
            p.grid(stem,rows,flip=side>0)
        p.poly(stem,rows[0],flip=side<0)
        if 'spine' in finish:
            # Use two half-width strips directly over the leading edge.
            stripe=[[(side*u,y+.00038,z) for u in (0.,.00168)] for x,y,z in (r[0] for r in rows)]
            p.grid(finish['spine'],stripe,flip=side>0)
        if d.lod<2:
            a=(side*.012,yf,pin-.001)
            b=(side*.017,yf,pin-.001)
            p.rod('graphite',a,b,.0054,.0051,12)
            p.rod('brushed',b,(b[0]+side*.0007,yf,pin-.001),.0032,steps=6)
        if not d.lod and side>0:
            seam=[(x,y-.0001,z) for x,y,z in (row[-1] for row in rows[3:-3])]
            p.hose('matte',seam,.00063,steps=5)

    def shoes(self,p):
        from surface import SIDES, arc, signed, spline, ratio
        d=self.d
        foot=d.cockpit['rearFaceM']
        x,y,z,rx,rz=self.rows[0]
        shoe=self.cfg['finish'].get('shoe','halo')
        for s in SIDES:
            # Transition from a flush, wide horizontal shoulder to the
            # tapering arm. Hollow edges on the outboard side take the bolts.
            rows=[]
            for t,ww,h in spline([(-.049,.011,.014),(-.035,.035,.034),
                     (-.006,.044,.052),(.026,.044,.064),(.060,.039,.079),
                     (.099,.035,.071),(.136,.028,.058),(.169,.009,.025)],d.level(3,2,1)):
                x0=x+.010+.018*ratio(t,-.024,.122)
                lo=foot-.039+.041*ratio(t,-.009,.12)
                hi=foot+h+(d.rimZ-.775)*.73
                rows.append([(s*(x0+ww*signed(cos(a),.82)),y+t,(lo+hi)*.5+
                             .5*(hi-lo)*signed(sin(a),.77)) for a in arc(d.level(16,12,8))])
            p.grid(shoe,rows,wrap=True,flip=s>0)
            p.poly(shoe,rows[0][:-1],flip=s<0)
            p.poly(shoe,rows[-1][:-1],flip=s>0)
            if d.lod<2:
                for t in (.007,.044):
                    u=x+.010+.018*ratio(t,-.024,.122)+(.043 if t<.02 else .041)
                    a=(s*(u-.008),y+t,d.rimZ+.001)
                    b=(s*(u+.001),y+t,d.rimZ+.001)
                    p.rod('raw',a,b,.0088,.008,12)
                    p.rod('brushed',b,(b[0]+s*.0007,b[1],b[2]),.0056,steps=8)
                    p.rod('shadow',b,(b[0]+s*.0010,b[1],b[2]),.0028,steps=6)
            if d.lod==0:
                curve=[r[1] for r in rows[3:-2]]
                p.hose('matte',curve,.00084,steps=5)


def guard(d):
    p=d.part('Halo')
    bow=Bow(d)
    bow.skin(p)
    bow.shoes(p)
    bow.fairings(p)
