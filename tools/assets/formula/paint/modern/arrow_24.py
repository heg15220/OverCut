"""F1 W15 (mid-season 2024) and W16 (launch trim).
The W15's claret upper inlet, INEOS tail, silver stripe and narrow tip differ
from both the darker W16 fairing and the small stars on the W12.
"""
from math import atan2, cos, sin, tau

import numpy as np

from livery import pin
from paint.modern.brackley import amg, petronas, star
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, supplier, wash
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware

INK='#090C10'
CLARET='#84172B'
ALU='#BFC8CF'


def crowdstrike(b,x,y,w,h,ink):
    direction=-1 if b.left else 1
    icon(b,x-direction*w*.383,y-h*.102,w*.243,h*.822,(
        ((0,.0),(.408,.213),(.719,.415),(.846,.51),(1,.912),(.585,.771),(.673,.685),(.317,.375)),
        ((.04,.242),(.517,.656),(.785,.919),(.682,.983),(.476,.751),(.292,.624)),
    ),ink)
    b.word('CROWDSTRIKE',x+direction*w*.102,y,w*.768,h*.674,'condensed',ink,stretch=True)


def snapdragon(b,x,y,h):
    w=h/b.aspect
    b.oval(x,y,w*.49,h*.49,PAPER)
    upper=arc((.258,.166),(.517,.603),(.773,.206),(.873,.685))
    lower=arc((.873,.685),(.515,.434),(.462,.957),(.281,.901))
    icon(b,x,y,w,h,(upper+lower+[(.073,.711),(.054,.517),(.095,.315)],),INK)


def tv(b,x,y,w,h,ink=PAPER):
    direction=-1 if b.left else 1
    b.word('TeamViewer',x+direction*w*.068,y,w*.838,h*.875,'bold',ink,stretch=True)
    u=x-direction*w*.435
    b.oval(u,y,w*.057,h*.482,ink)
    b.oval(u,y,w*.041,h*.361,INK)
    icon(b,u,y,w*.082,h*.427,(((.051,.5),(.29,.133),(.302,.393),(.72,.394),
        (.718,.12),(.985,.488),(.722,.862),(.71,.601),(.292,.604),(.29,.883)),),ink)


def sap(b,x,y,w,h):
    icon(b,x,y,w,h,(((0,.94),(0,.047),(1,.047),(.578,.94)),),INK)
    b.word('SAP',x-.172*w,y+.039*h,w*.58,h*.652,'black',PAPER,stretch=True)


def stars(b,d):
    """Unroll each silver facet onto the flank at its painted size.

    The atlas uses an orthographic side view. Above a shoulder that is almost
    horizontal a round sticker in that view becomes a long streak. Place the
    decals by arc length around the fitted cover and project *back* onto its
    UV chart. The marks on the flat sail need no such correction.

    Each entry is (forward of rear axle, distance around rib, diameter) in mm.
    Rows follow the staggered groups in the side and high-angle photographs.
    """
    skin=d.guide.get('coverSkin')
    if not skin:  # Wheel-only export has no chassis.
        return
    if d.year==2025:
        sail=((610,791,65),(696,838,78),(771,796,84),(850,845,89),
              (928,893,69),(972,853,57),(1051,894,48))
        rows=(
            (112,((308,60),(411,66),(519,75),(630,79),(741,86),(852,85),(961,73),(1066,53))),
            (198,((363,63),(466,72),(573,86),(684,98),(795,98),(907,88),(1014,70))),
            (282,((422,63),(526,80),(632,94),(743,102),(853,99),(964,77),(1070,60))),
            (368,((581,63),(689,83),(798,88),(908,78),(1017,52))),
        )
    else:
        sail=((645,795,54),(781,842,61),(913,889,62))
        rows=(
            (122,((369,76),(507,99),(650,115),(792,118),(929,85))),
            (241,((442,90),(583,118),(727,132),(869,109))),
            (358,((620,77),(765,105),(902,70))),
        )
    high=d.backbone+.004
    scale=high-d.floorZ-.042
    def uv(y,z):
        return y/(1000*d.podY),(high-z*.001)/scale

    for y,z,height in sail:
        x,v=uv(y,z)
        h=height*.001/scale
        star(b,x,v,h/b.aspect,h,'#E5E8EA','#939CA7',False)

    # Work in the local orthonormal basis of the actual ribs. The second
    # component of the meridian tangent compensates for the longitudinal
    # rise of the body, even where an outlet changes the local gradient.
    strip=np.asarray(skin,dtype=float)*1000
    axis=strip[:,0,1]
    def shell(y,s):
        j=min(len(axis)-2,max(0,int(np.searchsorted(axis,y))-1))
        t=(y-axis[j])/(axis[j+1]-axis[j])
        rib=(1-t)*strip[j]+t*strip[j+1]
        arclength=np.r_[0.,np.cumsum(np.linalg.norm(np.diff(rib,axis=0),axis=1))]
        return np.array([np.interp(s,arclength,p) for p in rib.T])

    def sticker(y,s,diameter):
        side=(shell(y+4,s)-shell(y-4,s))/8
        down=shell(y,s+4)-shell(y,s-4)
        down/=np.linalg.norm(down)
        shear=np.dot(side,down)
        width=np.linalg.norm(side-down*shear)
        turn=.32*atan2((side[2]-shear*down[2])/width,-down[2])
        centre=shell(y,s)
        def project(p):
            x,t=p
            step=x/width
            length=np.linalg.norm(p)
            node=shell(y+step,s+t-shear*step)
            if length:
                gain=length/np.linalg.norm(node-centre)
                node=shell(y+step*gain,s+(t-shear*step)*gain)
            return uv(node[1],node[2])
        origin=np.zeros(2)
        def radial(theta,r):
            return np.array([sin(theta),-cos(theta)])*(.5*r*diameter)
        for k in range(3):
            angle=turn+k*tau/3
            tip=radial(angle,.961)
            for sign,tone in ((-1,'#EEF1F2'),(1,'#959FA9')):
                root=radial(angle+sign*tau/6,.184)
                # Retain curved outlines at the shoulder and the small return
                # at the foot of the fin rather than stretching one triangle.
                points=[project(start+(end-start)*(i/4))
                        for start,end in ((root,tip),(tip,origin)) for i in range(4)]
                b.path(points+[project(origin)],tone)

    for s,centres in rows:
        for y,diameter in centres:
            sticker(y,s,diameter)


def design(b,d):
    latest=d.year==2025
    silver=d.art['colors'][0 if latest else 1]
    cyan=d.art['colors'][2]
    base=Spray(b,INK)
    x,y,e=base.x,base.y,base.transition
    # A silver fog across the spine fed from the front bulkhead.
    boundary=.419+.34*(1-x)**1.561-.043*x
    spray=e(.186,.879,x)*e(boundary+.048,boundary-.144,y)
    base.airbrush('#41484F',spray*.85)
    if latest:
        base.airbrush(silver,e(.435,.643,x)*e(.157,.088,y))
        base.airbrush('#BECAD2',e(.423,.693,x)*e(.536,.429,y)*e(.285,.352,y))
    else:
        base.airbrush(CLARET,e(.329,.544,x)*e(.291,.192,y))
        base.airbrush('#AD1B30',e(.394,.642,x)*e(.186,.086,y))
        base.airbrush('#9DADB9',e(.223,.611,x)*e(.518,.382,y)*e(.244,.331,y))
    base.airbrush('#58616A',e(.127,.312,x)*e(.357,.582,y)*e(.745,.508,y)*.42)
    base.finish()
    if b.layer == 'cowl':
        stars(b,d)
    if latest:
        if b.layer == 'pod':
            line=arc((.274,.756),(.534,.629),(.639,.449),(.949,.404))
            low=arc((.949,.436),(.652,.484),(.529,.647),(.274,.758))
            b.path(line+low,cyan)
            pin(b,line,'#50E4D7',.0036)
            b.path([(.849,.398),(.951,.353),(1,.327),(1,.407),(.96,.436)],'#16ACAB')
            # Follow the outer flank, short of the deep return underneath the inlet.
            b.word('PETRONAS',.704,.621,.321,.102,'bold',PAPER,angle=6,stretch=True)
            return
        tv(b,.593,.307,.194,.054)
        b.word('SOLERA',.58,.199,.126,.041,'bold',PAPER,stretch=True)
        for side in (-1,1):
            x=.58+.077*side
            for i in range(-2,3):
                length=.009-.0024*abs(i)
                u=x-i*.0015
                v=.199+i*.008
                pin(b,[(u-length,v),(u+length,v)],PAPER,.0051)
        # The white-edged two-digit stencil at the far end of the sail.
        b.word(d.number,.196,.259,.062,.078,'fast',INK,'#F1F4F5',outline=9,stretch=True)
    else:
        if b.layer == 'pod':
            line=arc((.244,.765),(.472,.678),(.632,.431),(.914,.381))
            pin(b,line,'#313C48',.026)
            pin(b,line,'#70CDC7',.011)
            b.path([(.794,.397),(.902,.344),(1,.317),(1,.399),(.947,.428)],cyan)
            b.word('PETRONAS',.727,.625,.36,.115,'bold',PAPER,stretch=True)
            return
        b.word('INEOS',.599,.126,.184,.087,'regular',PAPER,stretch=True)
        tv(b,.577,.322,.225,.047)
        b.word(d.number,.18,.299,.073,.078,'fast',INK,'#EDF0F3',outline=8,stretch=True)
        supplier(b,.112,.31,.047,.029,PAPER)


def nose(b,d,ink,cyan,metal):
    latest=d.year==2025
    wash(b,[(0,metal),(.514,'#BAC5CE'),(.913,'#D4DBDE'),(1,'#858B8E')])
    for s in (-1,1):
        a=.5+.5*s
        outer=arc((a,0),(.5+.359*s,.111),(.5+.399*s,.413),(.5+.518*s,.75))
        b.path(outer+[(a,.862),(a,0)],ink)
        mid=arc((.5+.386*s,.013),(.5+.372*s,.244),(.5+.446*s,.438),(.5+.477*s,.705))
        pin(b,mid,cyan,.0046 if latest else .0057)
    tip=.802 if latest else .874
    low=arc((0,tip),(.079,tip+.104),(.912,tip+.1),(1,tip))
    b.path(low+[(1,1),(0,1)],ink)
    nose_hardware(b,.407)
    nose_hardware(b,.513)
    b.word('PETRONAS',.5,.087,.618,.022,'bold',ink,stretch=True)
    b.word('Syntium',.5,.125,.635,.031,'italic',ink,stretch=True)
    b.word(d.number,.5,.317,.658,.101,'fast',ink,PAPER,outline=8,stretch=True)
    b.word(d.number,.5,.317,.615,.093,'fast','#4C535D',ink,outline=6,stretch=True)
    if latest:
        b.word('AMG',.5,.393,.233,.012,'bold',ink,stretch=True)
    petronas(b,.5,.468,.412,.068,cyan,PAPER)
    crowdstrike(b,.50,.567,.637,.032,ink)
    if latest:
        b.word('INEOS',.5,.606,.56,.022,'regular',ink,stretch=True)
    supplier(b,.5,.658,.49,.024,ink)
    b.word('AKKODIS',.5,.708,.552,.019,'fast',ink,stretch=True)
    sap(b,.5,.758,.527,.034)
    star(b,.5,.822 if latest else .872,.53,.083,ink,'#4D555A')
    air_inlet(b,.5,.967,.265)


def silver(b,part,d,c):
    latest=d.year==2025
    metal=c['base'] if latest else c['second']
    cyan=c['accent']
    if part in ('pod','cover','deck','fin'):
        flank(b,part,d,design)
    elif part=='cockpit':
        wash(b,[(0,INK),(.225,INK),(.381,'#424650'),(.784,metal),(1,INK)])
        b.word('G42',.732,.217,.092,.153,'italic',PAPER,stretch=True)
        if not latest:
            b.word('SOLERA',.188,.642,.216,.122,'bold',PAPER,stretch=True)
    elif part=='tub':
        b.clear(INK)
        edge=arc((0,.486 if latest else .173),(.19,.461 if latest else .174),(.317,.31 if latest else .209),(.801,.226))
        b.path([(0,0),(.993,0),(.992,.151)]+edge[::-1],metal)
        pin(b,arc((0,.111),(.346,.157),(.638,.184),(.97,.099)),cyan,.054)
        amg(b,.161,.291,.132,.085,INK if latest else PAPER,False)
        if not latest:
            b.path([(.608,.204),(.717,.167),(.833,.233),(.749,.36),(.674,.343)],CLARET)
            b.word('INEOS',.703,.263,.102,.072,'regular',PAPER,stretch=True)
        b.word('Einhell',.755,.409,.126,.083,'bold',PAPER,angle=-6,stretch=True)
    elif part=='nose':
        nose(b,d,INK,cyan,metal)
    elif part in ('frontWing','frontFlap'):
        b.clear(INK)
        if part=='frontFlap':
            # The 2024 legality strip carries no lettering. Both marks move
            # up one element on the launch specification of the W16.
            u=.186 if latest else .169
            b.rect(u,0,u+.043,1,cyan)
            b.word('PETRONAS',.514 if latest else .449,.188 if latest else .486,
                   .274 if latest else .258,.164,'bold',PAPER,stretch=True)
            b.word('Syntium',.502 if latest else .412,.49 if latest else .784,
                   .279 if latest else .262,.214,'italic',PAPER,stretch=True)
        else:
            from paint.modern.arrow_19 import ineos
            if not latest:
                # The W15 has a claret band on the *inside* of each fence.
                # Its wordmark and the W16's bare carbon are both legible
                # from the other side of the car.
                paint=Spray(b,INK)
                edge=paint.transition(.115,.118,paint.y)*paint.transition(.243,.236,paint.y)
                paint.airbrush(CLARET,edge*paint.transition(.047,.557,paint.x))
                paint.finish()
                tv(b,.558,.798,.514,.155)
            ineos(b,.365,.171,.633,.081,fence=True)
    elif part=='frontEnd':
        b.clear(INK)
        b.word('IWC',.294 if latest else .341,.224 if latest else .241,
               .462,.211 if latest else .227,'serif',PAPER,stretch=True)
    elif part=='rearEnd':
        b.clear(INK)
        s=-1 if b.left else 1
        snapdragon(b,.481-.33*s,.229,.077)
        b.word('Snapdragon',.478+.075*s,.229,.643,.084,'bold',PAPER,stretch=True)
        b.word('PETRONAS',.431,.524,.271,.027,'regular',PAPER,stretch=True)
        b.word('PRIMAX',.431,.571,.291,.052,'fast',PAPER,stretch=True)
    elif part=='rearWing':
        b.clear(INK)
        for t in (.067,.911):
            b.rect(t,0,t+.021,.44,cyan)
    elif part=='flap':
        b.clear(INK)
        b.word('PETRONAS',.5,.53,.751,.741,'black',PAPER,stretch=True)
        for t in (.067,.911):
            b.rect(t,0,t+.021,1,cyan)
    elif part=='flapRear':
        if latest:
            b.clear(INK)
            b.word('CROWDSTRIKE',.522,.493,.771,.658,'black',PAPER,stretch=True)
            pin(b,[(.031,.063),(.068,.311),(.112,.512),(.153,.908)],PAPER,.031)
            pin(b,[(.024,.317),(.06,.594),(.13,.852)],PAPER,.024)
        else:
            from paint.modern.arrow_19 import ineos
            wash(b,[(0,INK),(.079,INK),(.118,'#761231'),(.441,CLARET),
                    (.834,'#88182B'),(.909,INK),(1,INK)],True)
            ineos(b,.5,.477,.695,.863)
    else:
        return False
    return True
