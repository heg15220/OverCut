"""RF-3D-03 §7.2. The Pike elevated crossing in Long Beach."""
from .geometry import PEARL, WHITE, IRON


def coaster(g):
    half=g.w/2
    y=g.top
    d=g.d/2
    g.box(0,0,g.w,g.d,y,y+.53,PEARL,"mineral")
    g.box(0,0,g.w,g.d-.73,y+.53,y+.63,"#b7a598","mineral")
    for z in (-d+.29,0,d-.29):
        g.beam((-half,z,y),(half,z,y),.52,WHITE,"painted",.62,True)
    # Piers are clear of both carriageways on Shoreline Drive. The higher
    # steelwork is a visual interpretation of the old roller coaster.
    for x in (-half+1.16,-43.1,-3.3,17.1,38.8,half-1.16):
        for s in (-1,1):
            z=s*d*.57
            lo=g.floor(x,z,1.08,1.42)
            g.post(x,z,1.43,min(lo,y-2.1),y-.86,PEARL,"mineral",10)
            g.beam((x,z,y-1.67),(x,s*(d-.18),y-.18),.54,WHITE,"metal",.63)
        g.box(x,0,1.14,g.d,y-.96,y-.24,WHITE)
    # Each bin is four metres long. Scale the measured envelope to the
    # documented maximum and use shape-preserving Hermite interpolation.
    from scipy.interpolate import PchipInterpolator
    roof=g.record["roofM"]
    points=[-half]+[g.w*((k+.5)/len(roof)-.5) for k in range(len(roof))]+[half]
    heights=[h*g.h/max(roof) for h in [roof[0],*roof,roof[-1]]]
    spline=PchipInterpolator(points,heights)
    def height(x):
        return float(spline(x))
    n=48
    for s in (-1,1):
        z=s*(d-.18)
        g.rail((-half,z*.86),(half,z*.86),y+.63,2.52,1.45,IRON)
        for j in range(n):
            x=-half+g.w*j/n
            xx=-half+g.w*(j+1)/n
            h,h2=height(x),height(xx)
            g.beam((x,z,y+.51),(x,z,h),.171,WHITE,"painted")
            g.beam((x,z,h),(xx,z,h2),.24,"#276d96","painted",.26)
            for k in range(4):
                t=k/4
                a=y+.58+(h-y-.58)*t
                b=y+.58+(h2-y-.58)*t
                m=a+(h-y-.58)/4
                l=b+(h2-y-.58)/4
                g.beam((x,z,a),(xx,z,b),.114,WHITE)
                if (k+j)%2:
                    g.beam((x,z,a),(xx,z,l),.121,WHITE)
                else:
                    g.beam((x,z,m),(xx,z,b),.121,WHITE)
            if j%2==0:
                g.beam((x,z,y+3.32),(x,0,y+3.69),.198,WHITE)
                g.beam((x,z,y+2.06),(x,s*.44*d,y+3.49),.128,WHITE)
            if j%3==0:
                g.beam((x,z,h),(x,0,h-.84),.151,WHITE)
        g.beam((half,z,y+.53),(half,z,height(half)),.171,WHITE)
