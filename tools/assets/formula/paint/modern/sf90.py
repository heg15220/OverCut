"""Ferrari SF90, Sebastian Vettel, Barcelona winter testing, February 2019.

Coordinates on the body use the rear axle as origin. Black is printed ink
except the halo and exposed lower laminates. All marks use atlas primitives.
"""
from livery import pin
from paint.modern.maranello_20 import INK, mark, mission, ray_ban, vpower
from paint.modern.marks import CARBON, PAPER, arc, icon, row
from paint.modern.projection import flank
from paint.modern.scuderia import GIALLO, VERDE, badge, nose_tip, parcel, pzero, scallop
from paint.modern.trim import nose_hardware, two_line


def five(b,x,y,w,h,outlined=False):
    """The squared stencil tilts forward, with the short German tricolour above."""
    path=[(.124,.051),(.997,.051),(.957,.24),(.321,.24),(.298,.411),
          (.832,.411),(.913,.476),(.813,.904),(.703,.985),(.003,.985),
          (.034,.791),(.581,.791),(.627,.764),(.655,.607),(.052,.607)]
    if outlined:
        icon(b,x,y,w*1.065,h*1.093,[path],INK)
    icon(b,x,y,w,h,[path],PAPER)
    for k,color in enumerate((INK,'#D80C18',GIALLO)):
        y0=.001+.017*k
        icon(b,x,y,w,h,[[(.132,y0),(1,y0),(.996,y0+.017),(.129,y0+.017)]],color)


def winnow(b,x,y,w,h,ink):
    two_line(b,('MISSION','WINNOW'),x,y,w,h,ink,'fast','fast',.5)


def flank_art(b,d):
    red=d.art['colors'][0]
    b.clear(red)
    if b.layer=='pod':
        # The matte black lower strip widens as it reaches the floor slots.
        base=arc((0,.597),(.245,.805),(.692,.851),(.984,.813))
        b.path(base+[(1,.819),(1,1),(0,1)],CARBON)
        scallop(b,.763,.609,.154,.299,field='#FFD13A',rim='#D11B23')
        parcel(b,.601,.622,.084,.195)
        row(b,'Palantir|brembo|NGK|MAGNETI MARELLI|SKF|Experis|Laszmoe|infor',
            .314,.817,.845,.027)
        winnow(b,.827,.414,.114,.063,INK)
        return
    # The number sits on the black return of the engine fin, not the sidepod.
    top=arc((.06,.049),(.169,.067),(.242,.418),(.466,.3))
    bottom=arc((.466,.3),(.349,.402),(.144,.598),(.031,.641))
    b.path(top+bottom,INK)
    for k,colour in enumerate((VERDE,PAPER,red)):
        x0=.242+.034*k
        pin(b,[(x0,.179-.034*k),(x0+.035,.144-.034*k)],colour,.016)
    five(b,.221,.348,.076,.154)
    mission(b,.555,.175,.235,.364,INK)
    ray_ban(b,.392,.573,.222,.21,slope=.361)
    b.oval(.682,.236,.024,.051,PAPER)
    b.oval(.682,.236,.022,.047,red)
    scallop(b,.724,.176,.039,.079)
    b.oval(.758,.222,.008,.036,INK)
    b.word('HUBLOT',.692,.343,.109,.045,'bold',PAPER,stretch=True)


def bonnet(b,red):
    b.clear(red)
    winnow(b,.5,.163,.489,.059,PAPER)
    nose_hardware(b,.258)
    # The emblem is rotated on the horizontal spine.
    def turn(p):
        return [(.5+(v-.5)*.695,.349-(u-.5)*.166) for u,v in p]
    for off in (0.,.642):
        b.path(turn([(.003+off,.946),(.168+off,.946),(.339+off,.517),
                     (.214+off,.047),(.067+off,.047),(.196+off,.52)]),INK)
    b.path(turn([(.326,.784),(.483,.52),(.361,.217),(.506,.416),(.599,.416),
                 (.628,.184),(.699,.529),(.614,.751),(.592,.601),(.465,.601)]),INK)
    nose_hardware(b,.479)
    b.word('90',.283,.525,.186,.021,'fast',INK,stretch=True)
    b.word('SCUDERIA FERRARI',.609,.524,.43,.009,'fast',INK,stretch=True)
    five(b,.5,.602,.623,.094,True)
    scallop(b,.5,.713,.73,.106)
    b.word('AMD',.5,.783,.621,.024,'bold',PAPER,stretch=True)
    b.word('KASPERSKY',.5,.819,.661,.021,'regular',PAPER,stretch=True)
    pzero(b,.5,.855,.61,.025)
    b.word('MAHLE',.5,.886,.645,.021,'black',PAPER,stretch=True)
    nose_tip(b,.926,.989,.916)


def sf90(b,part,d,c):
    red=d.art['colors'][0]
    if part in ('pod','cover','fin','deck'):
        flank(b,part,d,flank_art,split=True)
    elif part=='nose':
        bonnet(b,red)
    elif part=='tub':
        b.clear(red)
        seam=arc((0,.429),(.294,.363),(.585,.516),(.848,.786))
        b.path(seam+[(.906,.975),(.874,1),(0,1)],CARBON)
        badge(b,.081,.251,.069,.317)
        mark(b,.208,.329,.099,.111)
        winnow(b,.284,.191,.126,.133,INK)
        b.word('KASPERSKY',.764,.274,.185,.126,'regular',PAPER,stretch=True)
    elif part=='cockpit':
        b.clear(red)
        ray_ban(b,.454,.315,.135,.107)
    elif part=='sill':
        b.clear(CARBON)
        mission(b,.794,.474,.211,.54,PAPER)
    elif part=='rearLogo':
        # Side deflector, using the spare chart on the fixed plane.
        b.clear(red)
        b.rect(0,.866,1,1,CARBON)
        b.word('Lenovo',.5,.771,.837,.094,'bold',PAPER,stretch=True)
    elif part=='frontEnd':
        b.clear(red)
        b.rect(0,.914,1,1,CARBON)
        b.word('MISSIONWINNOW.COM',.49,.446,.866,.119,'fast',INK,stretch=True)
    elif part=='frontWing':
        b.clear(red)
        vpower(b,.453,.45,.42,.49)
    elif part=='frontFlap':
        b.clear(CARBON)
        winnow(b,.428,.481,.467,.768,PAPER)
    elif part=='rearEnd':
        b.clear(CARBON)
        b.path([(0,0),(.741,0),(.909,.383),(.81,.641),(.006,.637)],red)
        vpower(b,.469,.174,.538,.117)
        winnow(b,.446,.347,.584,.185,INK)
        b.word('MAHLE',.456,.536,.302,.069,'black',PAPER,stretch=True)
    elif part=='rearWing':
        b.clear(red)
        b.word('WINNOW',.5,.414,.723,.497,'fast',INK,stretch=True)
    elif part=='flap':
        b.clear(red)
        b.word('MISSION',.5,.551,.775,.731,'fast',INK,stretch=True)
    elif part=='flapRear':
        b.clear(CARBON)
        b.word('MISSIONWINNOW',.5,.493,.862,.563,'fast',PAPER,stretch=True)
    else:
        return False
    return True
