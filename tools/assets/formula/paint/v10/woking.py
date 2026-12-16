"""Chrome and fluorescent orange. MP4-22 (bridge) and short late MP4-24."""

from livery import pin

from .marks import (
    BLACK, WHITE, bib, bridgestone, container, letter, panel_text, path, side,
    star, vodafone,
)
from .projection import Sail


def aigo(b,x,y,w,h,ink):
    """爱国者, drawn on a 20×20 grid to avoid a dependency on CJK fonts."""
    chars=(
        (((2,3),(18,1)),((4,4),(6,7)),((9,3),(10,7)),((15,7),(18,3)),
         ((2,10),(2,8),(18,8),(18,10)),((3,11),(18,11)),
         ((7,9),(6,13),(4,16),(1,19)),((6,13),(16,13),(13,16),(6,19)),
         ((8,13),(11,17),(19,19))),
        (((2,19),(2,1),(18,1),(18,19),(2,19)),((4,5),(16,5)),
         ((5,10),(15,10)),((4,15),(16,15)),((10,5),(10,15)),((13,12),(15,14))),
        (((3,4),(14,4)),((9,1),(9,9)),((1,9),(19,9)),
         ((1,15),(11,9),(18,2)),((6,13),(6,19),(16,19),(16,12),(8,12)),
         ((6,15),(16,15))),
    )
    letter(b,'aigo',side(b,x,-.224*w),y,.544*w,h,'bold',ink)
    for k,strokes in enumerate(chars):
        for line in strokes:
            pin(b,[(side(b,x,(.054+.149*(k+u/20))*w),y+(-.314+.58*v/20)*h)
                   for u,v in line],ink,.049*h)


def bank(b,x,y,w,h,ink):
    u=side(b,x,-.412*w)
    b.oval(u,y+.216*h,.076*w,.237*h,ink)
    for n in (-1,0,1):
        a=u+n*w*.019
        path(b,[(a,y+.198*h),((a-.035*w,y-.079*h),(a-.028*w,y-.137*h),(a-.021*w,y-h*(.674-.16*abs(n)))),
                ((a-.022*w,y-.188*h),(a+.039*w,y-.032*h),(a+.012*w,y+.274*h))],ink)
    letter(b,'Santander',side(b,x,.081*w),y+.009*h,.806*w,.843*h,'serif',ink)


def walker(b,x,y,w,h,ink):
    """Small striding figure, hat, tails, cane and two-line type."""
    def at(i,j):
        return side(b,x,(i-.5)*w),y+(j-.5)*h
    b.oval(*at(.139,.225),.031*w,.096*h,ink)
    pin(b,[at(.061,.191),at(.191,.126)],ink,.041*h)
    b.path([at(.093,.147),at(.084,.032),at(.146,.008),at(.164,.138)],ink)
    b.path([at(.1,.294),at(.172,.264),at(.139,.441),at(.187,.701),
            at(.103,.51),at(.056,.673)],ink)
    for points in ([(.108,.474),(.052,.852),(.013,.936)],
                   [(.121,.461),(.171,.604),(.198,.914),(.233,.924)],
                   [(.122,.321),(.211,.38),(.241,.311)]):
        pin(b,[at(*q) for q in points],ink,.057*h)
    pin(b,[at(.242,.314),at(.205,.931)],ink,.019*h)
    for k,text in enumerate(('JOHNNIE','WALKER')):
        letter(b,text,side(b,x,.14*w),y+(k-.5)*h*.451,w*.687,h*.36,'bold',ink)


def henkel(b,x,y,w,h):
    b.oval(x,y,.5*w,.5*h,BLACK)
    b.oval(x,y,.471*w,.416*h,'#CDD0D4')
    letter(b,'Henkel',x,y,.812*w,.51*h,'bold',BLACK)


def pod(b,p,d,c):
    early=d.year==2007
    silver,red,ink=c['base'],c['second'],c['dark']
    if p=='pod':
        b.clear(silver)
        edge=[(.118 if early else .167,.545),(.372,.269),
              ((.691,.021),(.899,-.037),(.96,.293)),
              ((1.046,.784),(.768,.989),(.44,.843)),(.287,.714)]
        field=[(.173 if early else .182,.545),(.389,.312),
               ((.714,.054),(.907,.018),(.943,.314)),
               ((1.011,.741),(.746,.952),(.447,.801)),(.293,.682)]
        path(b,edge,ink)
        path(b,field,red)
        path(b,[(.111,.544),(.271,.427),(.615,.117),(.618,.213),
                ((.411,.307),(.269,.463),(.111,.544))],'#59606B')
        if early:
            vodafone(b,.792,.451,.19,.669,WHITE,False,red)
            letter(b,'vodafone',.497,.578,.332,.205,'bold',WHITE)
        else:
            vodafone(b,.799,.451,.19,.573,WHITE,False,red)
            letter(b,'vodafone',.506,.499,.359,.203,'bold',WHITE)
        pin(b,[(.323,.766),(.567,.89),(.786,.88)],'#8E272B',.012)
    elif p=='deck':
        b.clear(silver)
        if early:
            path(b,[(.199,.998),(.376,.842),(.458,.82),(.762,.834),
                    ((.478,.599),(.342,.317),(.26,.177)),(.306,.456)],ink)
            path(b,[(.289,.317),(.499,.612),(.658,.787),(.489,.742)],red)
            path(b,[(.083,.813),(.527,.827),(.425,.923)],'#606670')
            # The separate return of the MP4-22 uses the rearLogo panel.
        else:
            path(b,[(.457,.281),(.778,.576),(.807,.721),
                    ((.637,.63),(.499,.531),(.457,.281))],red)
            pin(b,[(.352,.331),(.564,.529),(.793,.84)],ink,.016)
            vodafone(b,.615,.54,.093,.256,WHITE,False,red)
            container(b,.816,.383,.161,.132,'#1B1D21')
            letter(b,'SAP',.816,.39,.117,.073,'bold',WHITE)
            b.rect(.568,.817,1.,1.,silver)
            letter(b,'vodafone',.798,.912,.253,.107,'bold',red)
    elif p=='sill':
        b.clear(silver)
        if early:
            walker(b,.405,.39,.553,.427,ink)
            pin(b,[(.0,.07),(.349,.081),(.893,.012)],'#8B9099',.045)
        else:
            path(b,[(0,.0),(.639,.0),(.437,.267),(.0,.632)],'#5A5D66')
    elif p=='cockpit':
        b.clear(silver)
        container(b,.167,.437,.159,.103,ink)
        letter(b,'BOSS',.166,.438,.137,.071,'serif',WHITE)
        path(b,[(.813,.777),(.976,.544),(1,.663),(.942,.811)],ink)
        if not early:
            letter(b,'vodafone',.552,.287,.29,.097,'bold',red)


def upper(b,p,d,c):
    early=d.year==2007
    silver,red,ink=c['base'],c['second'],c['dark']
    b.clear(silver)
    if p=='fin':
        b=Sail(b,d)
    # Contrasting crown tape on the long, low silver fin. The flame sign
    # sits above the Mobil panel on 2007, close to the visor on 2009.
    path(b,[(-.07,-.19),(1.2,-.12),(1.13,.089),(.655,.096),
            ((.378,.141),(.224,.509),(-.074,.607))],ink)
    path(b,[(-.044,-.29),(1.05,-.36),(1.141,.053),(.641,.064),
            ((.366,.102),(.221,.449),(-.065,.572))],red)
    positions=(.592,.451,.401,.161) if early else (.613,.403,.398,.156)
    x,y,w,h=positions
    # The car used black lettering in place of the usual blue/red oil wordmark.
    letter(b,'Mobil',side(b,x,-.121*w),y,w*.731,h,'bold',ink)
    container(b,side(b,x,.377*w),y,w*.226,h*1.019,ink)
    letter(b,'1',side(b,x,.377*w),y,w*.121,h*.819,'black',WHITE)
    u=.571 if early else .599
    v=.636 if early else .603
    star(b,side(b,u,-.236),v,.083,.162,ink)
    letter(b,'Mercedes-Benz',side(b,u,.051),v,.436,.116,'regular',ink)
    bank(b,.822,.218 if early else .182,.266,.085,ink)
    pin(b,[(.018,.819),(.344,.864),(.71,.961)],'#979998',.016)
    if early:
        pin(b,[(.855,.483),(.865,.684),(.829,.694)],red,.016)
        letter(b,'E',.843,.596,.039,.159,'bold',red)


def forward(b,p,d,c):
    early=d.year==2007
    silver,red,ink=c['base'],c['second'],c['dark']
    b.clear(silver)
    if p=='tub':
        path(b,[(0,.0),(1,.0),(1,.46),(.913,.339),(.726,.231),(.312,.067)],ink)
        path(b,[(.0,.0),(.8,.07),(.993,.162),(1,.264),(.813,.138),(.231,.06)],red)
        aigo(b,.134,.348 if early else .433,.238,.243,ink)
        pin(b,[(.013,.766),(.39,.591),(.642,.683)],'#777C85',.017)
        if not early:
            path(b,[(0,.755),(.207,.729),(.269,.812),(.226,.882),(.0,.809)],ink)
    else:
        for s in (-1,1):
            a=.431 if early else .383
            path(b,[(.5+s*.476,-.013),(.5+s*.445,.256),(.5+s*a,.581),
                    (.5+s*.336,.891),(.5+s*.076,.991),(.5+s*.5,1.016),
                    (.5+s*.5,.0)],ink)
            path(b,[(.5+s*.452,-.013),(.5+s*.396,.36),(.5+s*(a-.026),.581),
                    (.5+s*.281,.91),(.5+s*.027,.983)],red,.011)
        letter(b,'vodafone',.5,.191,1.451,.074,'bold',red,angle=-90)
        vodafone(b,.5,.376,.442,.073,WHITE,False,red)
        bib(b,d,.507,.488,.517,.077,'bold',red,WHITE)
        letter(b,'B',.502,.586,.263,.048,'fast',ink)
        path(b,[(.383,.562),(.501,.562),(.374,.595)],red)
        container(b,.502,.677,.417,.048,ink)
        letter(b,'SAP',.5,.679,.325,.034,'bold',WHITE)
        if early:
            # The six vertical grille elements are modelled in the inlet.
            letter(b,'Mobil',.5,.752,.531,.023,'black',ink)
            container(b,.5,.786,.148,.029,ink)
            letter(b,'1',.5,.786,.074,.021,'black',WHITE)
            b.oval(.5,.871,.324,.068,ink)
            b.oval(.5,.871,.249,.027,'#E7EAED')
            b.oval(.5,.871,.227,.024,ink)
            path(b,[(.5,.846),(.526,.868),(.701,.883),(.5,.875),
                    (.299,.883),(.474,.868)],'#ECEFF1')
            path(b,[(0,.902),(.114,.913),(.516,.945),(.917,.918),(1,.901),(1,1),(0,1)],red)
        else:
            # Late MP4-24. Follow the tape around the leading edge. The
            # aperture and its five bars are geometry in this perspective.
            letter(b,'Mobil',.5,.752,.531,.023,'black',ink)
            container(b,.5,.786,.148,.029,ink)
            letter(b,'1',.5,.786,.074,.021,'black',WHITE)
            b.oval(.5,.903,.346,.081,ink)
            b.oval(.5,.908,.229,.026,'#E7EAED')
            b.oval(.5,.908,.209,.024,ink)
            path(b,[(.5,.882),(.525,.906),(.684,.921),(.5,.912),
                    (.316,.921),(.475,.906)],'#ECEFF1')
            for s in (-1,1):
                u=.5+s*.5
                path(b,[(u,.384),(.5+s*.365,.811),(.5+s*.263,.945),
                        (.5+s*.192,.979),(.5+s*.323,.959),(u,.839)],red)
            path(b,[(0,.911),((.151,.976),(.849,.976),(1,.911)),(1,1),(0,1)],red)


def mclaren(b,p,d,c,l,alt):
    early=d.year==2007
    silver,red,ink=c['base'],c['second'],c['dark']
    if p in ('cover','fin'):
        upper(b,p,d,c)
    elif p in ('pod','sill','deck','cockpit'):
        pod(b,p,d,c)
    elif p in ('nose','tub'):
        forward(b,p,d,c)
    elif p=='frontWing':
        b.clear(silver)
        if early:
            # The Spa front view shows a wide chrome leading edge. The red
            # reflection underneath the nose is supplied by the paint above.
            b.rect(.002,.0,1,.206,red)
            bridgestone(b,.472,.728,.795,.239,ink)
        else:
            # Jerez. The red over the silver of the front plane is the
            # shadow of the auxiliary wing. Preserve its chrome edge.
            pin(b,[(.054,.155),(.438,.139),(.956,.154)],'#525860',.023)
        b.rect(.0,.976,1,1,ink)
    elif p=='frontFlap':
        b.clear(red)
        if early:
            vodafone(b,.353,.257,.152,.381,WHITE,False,red)
            letter(b,'vodafone',.481,.737,.819,.282,'bold',WHITE)
        else:
            vodafone(b,.356,.309,.14,.381,WHITE,False,red)
            pin(b,[(.04,.97),(.538,.966),(.946,.971)],'#8C3236',.026)
        return True
    elif p=='rearLogo' and early:
        b.clear(silver)
        letter(b,'vodafone',.449,.516,.617,.672,'bold',red)
    elif p=='rearLogo' and not early:
        # A separate, nearly horizontal cantilever in front of the stack.
        b.clear(red)
        letter(b,'vodafone',.497,.465,.827,.617,'bold',WHITE)
        b.rect(.002,.916,.998,1,ink)
    elif p=='frontEnd':
        b.clear(silver)
        if early:
            henkel(b,.355,.679,.516,.231)
        else:
            path(b,[(0,.836),(.402,.764),(.735,.433),(.886,.539),
                    (.687,.681),(.48,.784)],'#70747D')
    elif p=='rearEnd':
        b.clear(silver)
        if early:
            henkel(b,.468,.206,.742,.229)
            letter(b,'SCHÜCO',.389,.452,.509,.082,'bold',BLACK)
            for dx in (.579,.606,.633):
                pin(b,[(side(b,.389,dx-.38),.394),(side(b,.389,dx-.354),.377)],BLACK,.012)
        else:
            walker(b,.438,.319,.823,.157,ink)
            bib(b,d,.381,.573,.367,.237,'bold',red,ink)
            letter(b,'Hilton',.352,.793,.477,.059,'serif',ink)
    elif p=='rearWing':
        b.clear(red)
        b.rect(0,.819,1,1,ink)
    elif p=='flap':
        panel_text(b,'vodafone',red,WHITE,'bold',.852,.6)
    elif p=='flapRear':
        b.clear(red)
        bank(b,.502,.458,.868,.721,WHITE)
