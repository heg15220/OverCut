"""Shared artwork with three/periodTyres.js. Measurements in canvas radii and degrees.
Only the editable car and standalone GLB carry a static tyre. The web edition reuses
the Manager's compound material on the measured geometry of the two sidewalls.
"""
from math import cos, sin, radians, ceil
from design import MARKINGS, TYRES

WALL='#202126'


def polar(b,angle,r):
    a=radians(angle)
    return (.5+.5*r*sin(a),.5-.5*r*cos(a))


def decalt(b,points,ink):
    # Subdivide long edges before bending them around the sidewall.
    out=[]
    for j,(a,r) in enumerate(points):
        u,v=points[j-1]
        n=max(1,ceil(abs(u-a)/1.6))
        for i in range(n):
            t=i/n
            out.append(polar(b,u+(a-u)*t,v+(r-v)*t))
    b.path(out,ink)


def tyre_art(b,d):
    row=d.sidewall
    kind=row['kind']
    b.clear(WALL)
    era=next(t for t in MARKINGS['eras'] if t['from']<=d.year<=t['to'])
    mount='hard' if d.active else 'soft' if d.year<2019 else 'medium'
    ink=row.get('ink') or row.get('inks',{}).get(mount) or era['colors'][mount]
    radius=TYRES['radius']
    def band(start,end,r,h,col):
        decalt(b,[(start,r-h/2),(start,r+h/2),(end,r+h/2),(end,r-h/2)],col)
    # Moulded bead, shoulder, short calibration ticks and vulcanisation marks.
    for r,h,col in ((.625,.009,'#121317'),(.636,.005,'#37383b'),(.923,.004,'#303236'),
                    (.94,.008,'#141519'),(.953,.006,'#353539'),(.975,.021,'#292a2e')):
        band(0,360,r,h,col)
    for i in range(120):
        band(i*3,i*3+.4,.948,.026 if i%10==0 else .015,'#24262a')
    for s in (0,180):
        for j in range(25):
            band(s+72+j*.26,s+72+j*.26+(.13 if j%3 else .22),.685,.026,'#a4a39c')
        for r in (.009,.004):
            b.oval(*polar(b,s+110,.68),r/2,r/2,'#aca799' if r>.005 else '#313338')
    b.arc_letters('MOTORSPORT   '+str(d.year),-123,-67,.449,.013,'#616367','technical')
    for i,text in enumerate(row['labels']):
        center=360*i/len(row['labels'])
        span=row['span'][i]
        height=row['height']
        lo=center-span/2
        hi=center+span/2
        for path in TYRES['wordmarks'][text]:
            void=path[0]<0
            pts=path[1:] if void else path
            decalt(b,[(lo+x*span/1000,radius+height*(.5-y/100)) for x,y in zip(pts[::2],pts[1::2])],WALL if void else ink)
        mid=center+180-row['span'][1-i]/2
        if kind=='ring':
            q=TYRES['ring']
            band(hi+q['gapDeg'],mid-q['gapDeg'],q['radius'],q['width'],ink)
        if kind=='flag':
            q=TYRES['chequers']
            left=hi+q['gapDeg']
            gap=(mid-q['gapDeg']-left)/q['cells']
            for j in range(q['cells']):
                amp=q['height']*(1-.83*j/q['cells'])
                band(left+j*gap,left+(j+.969)*gap,radius+amp*(.25 if j%2 else -.25),amp*.5,ink)
    if era['style']=='stripe' and mount in era['marked']:
        band(0,360,.912,.029,era['stripeColor'])
