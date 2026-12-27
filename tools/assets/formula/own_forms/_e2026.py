"""Pieces that only the 2026 block uses: solved flap heights, the front hinge line, the slatted board, the rear plate."""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403


def cols(F):
    """(x, y, z, chord, rise) of the right half, as hinges.py reads them."""
    return [(x,y,z,c*cos(t*pi/180),c*sin(t*pi/180)) for x,y,z,c,t,k,h in F.R.tolist() if x>=-1e-9]


def heights(prev,chord,top,X,start,end,gap,over,camber,thick,n,rows=11):
    """Last element behind prev whose trailing edge follows the heights top=[(x,z)...]."""
    H,C=Rule(top),Rule(chord); out=[]
    for x in np.linspace(start,end,rows):
        q=prev.at_x(x,1.); y,z=q[1]+over,q[2]+gap; c=float(C(x/X))
        a=np.degrees(np.arcsin(np.clip((float(H(x))-z)/c,.03,.80)))
        out.append((x,y,z,c,a,camber,thick))
    return Foil(out,n=n)


def front_hinge(d,v,s,wing,leaves,main,flap):
    """Both flaps of a side turn on one bearing line, fixed by the first variant."""
    from hinges import forward_travel, inclined_axis
    side='l' if s<0 else 'r'
    blade=[(s*x,y,z,c,h) for x,y,z,c,h in cols(flap)]
    if s not in leaves:
        centre,axis,bearings=inclined_axis(blade[0],blade[-1])
        leaves[s]=(d.part('front_flap_'+side,centre,wing),bearings)
        d.mounts.setdefault('front',[]).append({'node':'front_flap_'+side,'axis':'x','hinge':axis,'sign':1,'angleRad':.24,'elements':[2,3]})
    node,bearings=leaves[s]
    angle,travel=forward_travel(sorted((s*x,y,z,c,h) for x,y,z,c,h in cols(main)),blade,(.095,.050),bearings,.24)
    row=next(m for m in d.mounts['front'] if m['node']==node.name)
    row['angleRad']=min(row['angleRad'],angle)
    d.slots[f'front_{v}_{side}']=travel
    return d.part(f'p_frontWing_{v}_flap_{side}',tuple(node.centre),node)


def louvred_board(p,plan,cuts,top,gap=.012,step=.014):
    """Three stacked slats in the plan of the board: each upper one steps inboard and laps the one below."""
    n=len(cuts)-1
    for i in range(n):
        lo=[]; hi=[]
        for j,(x,y) in enumerate(plan):
            t=j/(len(plan)-1); roof=float(top(y))
            a=mix(*cuts[i],t)+(gap if i else 0); b=roof if cuts[i+1][0] is None else mix(*cuts[i+1],t)
            a,b=min(a,roof-.012*(n-i)-.01),min(b,roof-.012*(n-1-i))
            lo.append((x-step*i+.005,y,a)); hi.append((x-step*i-.016,y,b))
        vane(p,'carbon',lo,hi,thick=.006,other='paint',step=.045)


def loft_plate(d,p,prof,xj,X,v):
    """Rear corner and endplate in one sheet: wing section, short radius, upright wall that draws in towards the diffuser."""
    ya,yb=prof[0,0],prof[-1,0]; zm=prof[:,1].mean()
    t=(prof[:,0]-ya)/(yb-ya)
    def row(x,z,lead,trail,flat,dx=None):
        y=lead+(trail-lead)*t
        base=mix(prof[:,1],np.full(len(t),zm),flat)+(z if flat<1 else z-zm)
        xx=np.full(len(t),x) if dx is None else x+dx*t
        return np.stack((xx,y,base),-1).tolist()
    r=.046
    fold=.008 if v=='a' else 0.
    N=[row(xj,0,ya,yb,0),row(X-r*.45,.001,ya,yb,0),row(X-.002,-.003,ya-.001,yb-.004,.02),row(X,-.030,ya-.002,yb-.030,.20),row(X,-.075,ya-.004,yb-.070,.62)]
    N+=[row(X-.006,.735,-.180,-.712,1,fold),row(.548,.665,-.212,-.700,1,fold),row(.498,.590,-.255,-.684,1,fold*.5),row(.428,.515,-.298,-.664,1),row(.376,.450,-.332,-.646,1),row(.362,.405,-.352,-.634,1),row(.360,.352,-.378,-.622,1)]
    if v=='b':
        # Lower edge swept up in a curve.
        for q,lift in ((-1,.085),(-2,.034)):
            for i in range(len(t)): N[q][i][2]+=lift*float(ease(t[i],.72,1.))
    S=Surf(N); us,vs=S.us(lod(p,17,9,5)),S.vs(lod(p,32,16,8))
    q=S.normals(us,vs); sg=1. if q[len(vs)//2,len(us)//2,0]>0 else -1.
    G,O=shell(p,S,.0055,0,0,mat='paint',under='paint',us=us,vs=vs,out=sg,rims=(1,1,0,1))
    if p.build.lod<2:
        e=O[:,-1]; k=[i for i in range(len(vs)) if .52<e[i,2]<.86]
        if v!='c':
            for s in SIDES: p.hose('brake',[tuple((e[i]+A((-.003,-.003,0)))*A((s,1,1))) for i in k],.0048,steps=6)
        if v=='a':
            # Diagonal pleat on the outer face.
            P=S.rows(np.linspace(.10,.92,13)[:,None],np.linspace(float(S.v_of(.52,.2,2)),float(S.v_of(.80,.8,2)),13))[:,0]
            for s in SIDES:
                a=P+A((.005,0,0)); b=P+A((.016,-.004,-.004)); K=A((s,1,1))
                emit(p,'paint',np.stack((a,b))*K,out=(0,0,1)); emit(p,'paint',np.stack((a-A((0,0,.012)),b))*K,out=(s*.5,0,-1))
        if v=='c':
            # Saw-tooth trailing edge.
            z=np.linspace(.80,.56,6)
            for a,b in zip(z,z[1:]):
                pa,pb=(np.array([np.interp(h,e[::-1,2],e[::-1,i]) for i in range(3)]) for h in (a,b))
                tip=pa+A((0,-.036,-.004))
                for s in SIDES:
                    K=A((s,1,1))
                    for dx,o in ((0,1),(-.0055,-1)): face(p,'paint',(A([pa,tip,pb])+A((dx,.010*0+.003,0)))*K,(s*o,0,0))
                    for u,w,o in ((pa,tip,(0,0,1)),(tip,pb,(0,-1,-1))): face(p,'raw',A([u,w,w-A((.0055,0,0)),u-A((.0055,0,0))])*K,o)
    return S
