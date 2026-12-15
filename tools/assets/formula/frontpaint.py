"""Front-wing paints on the four independent profiles of the 2022–25 cars.

A tile can span several slots. Position its artwork by physical span and
chord, independently of the number of columns kept in a particular LOD.
"""
from functools import lru_cache
from pathlib import Path

from design import load
from surface import sat


@lru_cache(maxsize=4)
def workshop(year):
    path=Path(__file__).with_name('research')/'frontpaint'/f'{year}.json'
    return load(path)


def strip(d,part,i,columns,thickness,camber):
    """Keep the one-piece centre of an exposed mainplane continuous.

    A badge straddling X=0 belongs here, once, on the right-hand chart.
    The outer halves can still carry separate left and right graphics.
    """
    from wings import section
    scheme=workshop(d.year)[d.id]
    code=scheme['centre'][i]
    start=len(part.uv)
    top=section(part,columns,code,t=thickness,camber=camber,detail=i>0,band=(1,1))
    if code.startswith('@'):
        _reframe(d,part,code,start,top,scheme['strip'],(0,1),0)


def inboard(d,plate,s,n):
    """Branding on the inside face reads towards the other tyre.

    The two cheek polygons from wings.endplate have opposing windings.
    Draw only inside a dedicated subregion of an existing wing chart.
    """
    scheme=workshop(d.year)[d.id]
    hem=scheme.get('rim')
    if hem:
        # n outer vertices, n inner, then one quad per wrapped edge.
        paint=d.finish.mapping(hem)(.5,.5)
        for j in range(1,n-4):
            begin=2*n+j*4
            plate.uv[begin:begin+4]=[paint]*4
    spec=scheme.get('inboard')
    if not spec:
        return
    code,lo,hi=spec
    out=d.finish.mapping(d.finish.side('@frontEnd',s))
    inner=d.finish.mapping(d.finish.side(code,-s))
    u0,v0=out(0,0)
    u1,v1=out(1,1)
    for k in range(n):
        x,y=plate.uv[n-1-k]
        u=(u1-x)/(u1-u0)
        v=(y-v0)/(v1-v0)
        plate.uv[n+k]=inner(u,lo+(hi-lo)*v)
        plate.tint[n+k]=.92


def lip(d,part,start_uv,profile):
    """Paint the outside radius of the diveplane, following its true camber.

    The ring starts with the horizontal top run and ends with the lower
    run and the closing wall. Keep these three surfaces in bare carbon.
    """
    spec=workshop(d.year)[d.id].get('lip')
    if not spec:
        return
    code,lo,hi=spec
    pigment=d.finish.mapping(code)(.5,.5)
    width=len(profile[0])-1
    count=width-3
    for k in range(1,count+1):
        if lo<=(k-.5)/count<=hi:
            for j in range(len(profile)-1):
                begin=start_uv+4*(j*width+k)
                part.uv[begin:begin+4]=[pigment]*4


def finish(d,s,i,interval):
    scheme=workshop(d.year)[d.id]
    code=scheme['coats'][i]
    if code.startswith('@'):
        # Feeding a complete tile to section() enables cosine chord UVs.
        # project() can then place irregular strips accurately in it.
        span=tuple(x*.001 for x in scheme[code])
        return d.finish.side(code,s),(1,1),span
    return d.finish.side(code,s),None,interval


def project(d,part,s,i,start_uv,grid):
    """Reframe just the top of the foil. The underside and returns stay bare."""
    scheme=workshop(d.year)[d.id]
    code=scheme['coats'][i]
    if not code.startswith('@'):
        return
    lo,hi=scheme['rows'][i]
    # Signed movement of the reference line towards the wheel in mm from
    # LE to TE. The left atlas has already mirrored its composition.
    a,b=scheme[code]
    shear=s*scheme.get('skew',(0,0,0,0))[i]/(b-a)
    span=scheme.get('outer',(0,1)) if code=='@frontWing' else (0,1)
    if s<0:
        span=1-span[1],1-span[0]
    _reframe(d,part,d.finish.side(code,s),start_uv,grid,span,(lo,hi),shear)


def _reframe(d,part,code,start_uv,grid,span,row,shear):
    left,right=span
    lo,hi=row
    if (left,right,lo,hi)==(0,1,0,1) and not shear:
        return
    tile=d.finish.mapping(code)
    u0,v0=tile(0,0)
    u1,v1=tile(1,1)
    count=4*(len(grid)-1)*(len(grid[0])-1)
    for k in range(start_uv,start_uv+count):
        u,v=part.uv[k]
        f=(v-v0)/(v1-v0)
        x=sat((u-u0)/(u1-u0)+shear*(f-.5))
        part.uv[k]=tile(left+(right-left)*x,lo+(hi-lo)*f)
