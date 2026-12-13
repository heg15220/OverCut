"""RF-3D-03 §7.2. Original faceted silhouettes at surveyed public features.

The panel pattern, stance and jets are interpretations, not a tracing of
any artwork. Only the location, scale and orientation are survey controls.
"""
from .geometry import (math, np, TAU, PEARL, WHITE, IRON, SHADOW, INK, BLUE, ellipse,
                       edges, rectangle)


CORTEN=("#87441f","#9e5125","#6d361f","#ac5c2f","#804022","#944927","#663323")
GOLD=("#ffcf50","#b8801a","#f2ac24","#daa020")
BRONZE=("#32585b","#437068","#497572","#284749")


def sweep(g,spine,n,palette,up=(1.,0.,0.),lattice=False,material="metal"):
    # Parallel-transport the section so the surface does not twist at
    # vertical tangents. The two radii are independent at every station.
    xyz=np.asarray([s[:3] for s in spine])
    u=np.array(up)
    rings=[]
    for i,(_,_,_,rx,ry) in enumerate(spine):
        t=xyz[min(i+1,len(xyz)-1)]-xyz[max(i-1,0)]
        t=t/np.linalg.norm(t)
        u=u-t*(u@t)
        u=u/np.linalg.norm(u)
        v=np.cross(t,u)
        ring=[]
        for j in range(n):
            angle=TAU*(j+(.29 if lattice and i%2 else 0))/n
            p=xyz[i]+u*(math.cos(angle)*rx)+v*(math.sin(angle)*ry)
            ring.append(tuple(map(float,p)))
        rings.append(ring)
    for k,(first,last) in enumerate(zip(rings,rings[1:])):
        for j in range(n):
            a,b,c,d=first[j-1],last[j-1],last[j],first[j]
            tint=(j*31+k*157+j*k*47+7)
            color=palette[tint%len(palette)]
            if lattice:
                # The corrosion-resistant steel is pierced. Leave true
                # openings between the webs instead of a black texture.
                g.beam(a,b,.136,color,material,.113)
                g.beam(a,d,.145,color,material,.126)
                if (k+j)%2==0:
                    g.beam(a,c,.159,palette[(tint+1)%len(palette)],material)
                else:
                    g.beam(b,d,.159,palette[(tint+2)%len(palette)],material)
                if tint%5==1:
                    g.m[material].add([g.point(*p) for p in (a,b,c)],(0,1,2),color)
            else:
                g.quad(a,b,c,d,color,material)
    for side,ring in enumerate((rings[0],rings[-1])):
        g.m[material].add([g.point(*p) for p in ring],
            [q for j in range(1,n-1) for q in ((0,j+1,j) if side else (0,j,j+1))],palette[0])


def bull(g):
    # Splayed, tapered arch with two different runs of metal flashing.
    arch=[]
    for j in range(37):
        u=(j-18)/18
        arch.append((u*10.08,0,g.h-.43-(g.h+1.23)*u*u,1.02+.93*u*u,.42+.45*u*u))
    sweep(g,arch,8,("#adaeac","#b6b4ae","#938d84"),(0.,0.,1.))
    for sign in (-1,1):
        x=10.08*sign
        g.box(x,0,2.25,4.2,g.floor(x,0,2.25,4.2),max(.17,g.grade(x,0)+.14),
              "#999993","mineral")
        for j in range(8):
            u=(18-j)*sign/18
            h=g.h-.43-(g.h+1.23)*u*u
            q=(18-j-1)*sign/18
            k=g.h-.43-(g.h+1.23)*q*q
            g.quad((u*10.08-.72,1.06+.93*u*u,h),(u*10.08+.72,1.06+.93*u*u,h),
                   (q*10.08+.62,1.06+.93*q*q,k),(q*10.08-.62,1.06+.93*q*q,k),
                   "#a0734d","metal")
    # Hind legs land on the hill. Forelegs fold back under the chest.
    for s in (-1,1):
        x,z=s*3.18,-4.73+s*.78
        low=min(.05,g.grade(x,z)-.48)
        sweep(g,[(x,z+.31,low,.68,1.1),(x,z,.58,.55,.72),
                 (x*.89,z-.22,1.21,.35,.47),(x*.73,z-.49,2.96,.43,.61),
                 (x*.64,z-.3,4.1,.56,.67)],8,CORTEN)
        sweep(g,[(x*.73,z-.49,2.96,.42,.64),(x*.67,z-.27,3.98,.59,.78),
                 (x*.59,z+.21,5.23,.78,1.04),(x*.5,z+.59,6.42,1.01,1.33),
                 (x*.39,z+.88,7.36,1.34,1.54),(x*.31,z+1.25,8.52,1.14,1.21),
                 (x*.21,z+1.52,9.43,.57,.72)],10,CORTEN,lattice=True)
        sweep(g,[(s*1.52,2.48,11.02,.92,1.24),(s*1.85,3.01,10.05,.86,1.03),
                 (s*1.96,4.38,9.91,.54,.67),(s*1.93,5.17,9.37,.43,.56),
                 (s*1.85,5.17,8.95,.38,.48),(s*1.76,4.44,8.38,.29,.45),
                 (s*1.59,3.48,8.24,.32,.45),(s*1.5,2.81,8.34,.42,.54),
                 (s*1.48,2.41,8.61,.39,.45)],8,CORTEN)
    sweep(g,[(0,-5.27,7.91,.54,.81),(0,-4.78,8.17,1.44,1.5),
             (0,-3.96,8.63,2.06,1.94),(0,-3.21,8.84,2.08,2.17),
             (0,-2.36,8.96,1.89,2.12),(0,-1.23,9.31,1.76,2.2),
             (0,-.12,9.82,1.96,2.34),(0,.91,10.43,2.26,2.56),
             (0,1.94,11.12,2.54,2.7),(0,3.11,11.82,2.69,2.81),
             (0,4.17,12.23,2.49,2.37),(0,5.24,12.43,2.25,2.02),
             (0,6.46,12.41,1.77,1.49),(0,7.13,12.35,1.57,1.34)],
            17,CORTEN,lattice=True)
    sweep(g,[(0,-4.26,8.57,.35,.32),(.03,-5.97,7.75,.23,.22),
             (.81,-6.37,6.06,.16,.17),(1.54,-6.84,4.98,.17,.19),
             (1.72,-6.91,4.57,.28,.31),(1.93,-6.99,4.01,.12,.17)],7,CORTEN)
    sweep(g,[(0,5.94,12.62,1.43,1.7),(0,6.96,12.57,1.73,1.57),
             (0,7.78,12.22,1.54,1.5),(0,8.19,11.46,1.17,1.32),
             (0,8.19,10.67,.88,1.09),(0,8.08,9.94,.97,.99),
             (0,7.86,9.63,.67,.67)],11,CORTEN)
    for s in (-1,1):
        sweep(g,[(s*1.11,7.01,13.07,.62,.54),(s*1.68,7.62,13.47,.5,.45),
                 (s*2.39,8.16,13.65,.33,.32),(s*3.01,8.91,13.62,.24,.21),
                 (s*3.32,9.74,13.51,.161,.132),(s*3.44,10.44,13.44,.073,.082),
                 (s*3.46,10.97,13.54,.02,.02)],10,GOLD,(0.,0.,1.))
        sweep(g,[(s*1.31,6.84,12.31,.26,.38),(s*1.99,6.73,12.86,.56,.21),
                 (s*2.72,6.27,13.36,.1,.13)],6,CORTEN,(0.,1.,0.))
        g.post(s*1.31,8.49,.34,11.83,12.1,INK,"metal",7)


def dolphin(g,x,z,angle,h,scale):
    def at(u,v,y):
        return (x+scale*(u*math.cos(angle)-v*math.sin(angle)),
                z+scale*(v*math.cos(angle)+u*math.sin(angle)),h+scale*y)
    def member(data,n=8):
        sweep(g,[(*at(u,v,y),r*scale,d*scale) for u,v,y,r,d in data],
              n,BRONZE,(math.cos(angle),math.sin(angle),0.))
    member([(0,-.9,-1.47,.09,.08),(0,-.94,-1.11,.17,.18),
            (0,-.82,-.53,.24,.3),(0,-.56,.04,.32,.35),(0,-.2,.35,.34,.36),
            (0,.28,.54,.31,.34),(0,.75,.49,.25,.26),(0,.91,.41,.13,.14),
            (0,1.16,.37,.09,.08),(0,1.23,.34,.043,.051)])
    member([(0,-.59,.24,.13,.28),(0,-.85,.56,.076,.23),
            (0,-1.17,.77,.021,.036)],6)
    for sign in (-1,1):
        member([(0,-.91,-1.42,.09,.11),(sign*.38,-.97,-1.49,.07,.17),
                (sign*.61,-1.09,-1.58,.019,.01)],6)
        member([(sign*.24,.07,.13,.088,.19),(sign*.56,-.11,-.07,.063,.17),
                (sign*.76,-.28,-.27,.014,.026)],6)


def fountain(g):
    n=48
    low=g.floor(0,0,18,18)
    edge=g.w/2-1.11
    g.block(ellipse(edge*2,edge*2,n),low,.21,PEARL,"mineral")
    g.block(ellipse(20,20,n),.21,.56,"#c7b9aa","mineral")
    g.block(ellipse(18.9,18.9,n),.56,.62,"#3d909e","glass")
    g.rim(ellipse(19.42,19.42,n),.76,.36,WHITE,"mineral",.48)
    g.block(ellipse(4.64,4.64,18),.61,1.13,BRONZE[1],"metal")
    for j in range(3):
        a=TAU*j/3
        rad=1.61-j*.21
        x,z=rad*math.cos(a),rad*math.sin(a)
        h=g.h-1.03-.81*j
        dolphin(g,x,z,a,h,1.18-.08*j)
        g.beam((x,z,1.01),(x,z,h+.3),.12,BRONZE[0])
    for j in range(32):
        a=TAU*j/32
        def p(t):
            r=8.91-6.94*t
            return r*math.cos(a),r*math.sin(a),.62+(2.31 if j%2 else 3.14)*4*t*(1-t)
        for k in range(8):
            g.beam(p(k/8),p((k+1)/8),.07,"#b8e3e3","glass")


def lighthouse(g):
    top=g.h
    r=g.w/2
    g.block(ellipse(g.w+1.22,g.d+1.22,24),g.floor(0,0,g.w,g.d),.46,PEARL,"mineral")
    g.taper(ellipse(g.w,g.d,24),ellipse(g.w*.66,g.d*.66,24),.46,top-5.31,WHITE)
    g.box(0,-r,.98,.18,.46,2.62,IRON)
    for j in range(10):
        y=2.8+j*1.07
        a=j*TAU/4
        rho=r*(1-.34*(y-.46)/(top-5.77))
        u,v=math.cos(a),math.sin(a)
        g.box(u*rho,v*rho,.48 if j%2 else .34,.34 if j%2 else .48,y,y+.78,BLUE,"glass")
    g.taper(ellipse(g.w*.66,g.d*.66,24),ellipse(g.w*1.03,g.d*1.03,24),
            top-5.31,top-4.57,WHITE)
    g.block(ellipse(g.w*1.09,g.d*1.09,24),top-4.57,top-4.24,IRON,"metal")
    g.block(ellipse(3.12,3.12,16),top-4.24,top-3.52,"#a8382a")
    for a,b in edges(ellipse(2.69,2.69,12)):
        g.panes(a,b,top-3.52,top-1.77,1,"#e8c17c",INK)
    for a,b in edges(ellipse(4.57,4.57,16)):
        g.rail(a,b,top-4.24,1.25,.98,INK)
    g.block(ellipse(3.62,3.62,16),top-1.77,top-1.48,"#ab372b")
    g.taper(ellipse(3.62,3.62,16),ellipse(.28,.28,16),top-1.48,top-.39,"#953829")
    g.post(0,0,.24,top-.48,top,IRON)
    g.lamp(0,0,top)
