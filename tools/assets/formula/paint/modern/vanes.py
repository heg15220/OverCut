"""Livery of the outer turning vane ahead of the sidepod in 2017–21.

UV chart and its inverse are paired with wings.impact_fairings. The taller
face uses the otherwise idle second rear-wing chart, or the mirror chart
if the fixed plane carries its own lettering. The outer profile is wider
at the foot and turns in abruptly above the logo.
"""
from PIL import Image

from livery import Brush, pin
from paint.modern.marks import CARBON, PAPER, arc, wash


def star_boot(b,x,y,w,h,ink):
    """Five long points, tapered foot and sharp cut into the upper arm."""
    tips=[(.038,.866),(.256,.526),(.063,.366),(.435,.365),(.73,.071),
          (.689,.367),(.984,.316),(.67,.581),(.658,.748),(.493,.692),(.038,.866)]
    pin(b,[(x+(u-.5)*w,y+(v-.5)*h) for u,v in tips],ink,.014*h)


def mono_flag(b,x,y,w,h):
    dark='#36383A'
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,PAPER)
    for k in range(7):
        a=y-h*.5+h*k*2/13
        b.rect(x-w/2,a,x+w/2,a+h/13,dark)
    left=x-w/2
    b.rect(left,y-h/2,left+w*.402,y+h*.0385,dark)
    for j in range(9):
        for i in range(6-j%2):
            b.oval(left+w*(.034+.066*i+.033*(j%2)),y-h*(.466-.0576*j),w*.012,h*.018,PAPER)


def draw(b,d,c):
    if d.form.get('rearPlaneText') and (d.form.get('mirrorText') or d.form.get('innerPlateText')):
        raise ValueError(f'{d.id} overlapping fixed blade graphic')
    width=round(b.h*.75)
    glyph=Image.new('RGB',(width,b.w))
    # Chord at 2/3 of the panel and exposed vertical length.
    start,_,extra,_=d.form['shoulderFence']
    chord=.156-.049*.667+.263*start
    height=d.podTop+extra-d.floorZ-.013
    vane=Brush(glyph,False,chord/height)
    decorate(vane,d,c,d.form['vaneGraphic'])
    turn=glyph.transpose(Image.Transpose.ROTATE_90)
    b.img.paste(turn)
    # The inboard curve is deliberately unlettered. Continue the colour
    # right up to the seam instead of mirroring a reversed inscription.
    b.img.paste(turn.crop((0,0,b.w,1)).resize((b.w,b.h-width)),(0,width))


def decorate(b,d,c,kind):
    if kind=='USA':
        if d.year==2020:
            wash(b,[(0,'#ECEEF2'),(.42,'#F1F4F7'),(.603,'#E5E5E9'),(.612,CARBON)])
        else:
            wash(b,[(0,'#1D1D1F'),(.26,CARBON),(.48,'#292929'),(.86,'#131416')])
        mono_flag(b,.506,.29,.747,.111)
        star_boot(b,.512,.472,.597,.132,CARBON if d.year==2020 else PAPER)
    elif kind=='Alfa Romeo':
        from paint.modern.lettering import alfa
        from paint.modern.hinwil import crest
        b.clear(PAPER)
        if d.year==2021:
            crest(b,.485,.32,.678,.169)
            b.rect(0,.729,1,1,CARBON)
            b.rect(0,.031,1,.199,c['second'])
        else:
            alfa(b,.5,.257,.813,.066,CARBON)
            for k,tone in enumerate(('#008450',PAPER,'#B22236')):
                b.rect(.124+k*.251,.324,.124+(k+1)*.251,.33,tone)
            b.word('RACING',.5,.367,.467,.026,'bold','#9B1632',stretch=True)
            crest(b,.5,.561,.616,.18)
            b.path(arc((.98,.561),(.831,.793),(.036,.797),(0,.867))+
                   [(.027,.915),(.806,.783)],'#A9B2B7')
    elif kind=='Radiobook':
        wash(b,[(0,c['base']),(.633,c['base']),(.879,CARBON)])
        outer=[(.292,.197),(.704,.197),(.88,.259),(.88,.517),(.68,.574),
               (.281,.574),(.11,.514),(.11,.261),(.292,.197)]
        pin(b,outer,PAPER,.014)
        upper=arc((.298,.287),(.881,.23),(.801,.442),(.564,.418))
        pin(b,[(.306,.49),(.306,.29)]+upper+[(.313,.417)],PAPER,.022)
        pin(b,[(.515,.418),(.691,.492)],PAPER,.027)
        b.word('RADIOBOOK',.5,.603,.718,.034,'bold',PAPER,stretch=True)
    elif kind=='PETRONAS':
        from paint.modern.brackley import petronas
        if d.year==2021:
            wash(b,[(0,'#1B1F22'),(.208,CARBON),(.503,'#151921'),(.796,CARBON)])
            petronas(b,.5,.322,.809,.26,'#03CFC5',PAPER)
            b.path([(.04,.48),(.986,.528),(.992,.616),(.66,.612),
                    (.148,.624),(.308,.6),(.038,.594),(.305,.577),(.107,.566),
                    (.329,.551),(.033,.538),(.214,.517)],'#00D5C9')
        else:
            wash(b,[(0,'#B8C0C7'),(.25,'#4B5359'),(.437,'#20242B'),
                    (.547,'#058181'),(.596,'#40ECDD'),(.676,'#003437'),(.764,CARBON)])
            petronas(b,.503,.375,.748,.209,PAPER,'#00BBB4')
            b.path([(.129,.536),(.339,.535),(.89,.608),(.531,.579)],PAPER)
    elif kind=='JCB':
        from paint.modern.grove import jcb
        if d.year==2021:
            b.clear('#0C161D')
            jcb(b,.512,.347,.814,.099)
            b.word('EPOS',.511,.464,.636,.052,'regular',PAPER,stretch=True)
            b.word('BOMBARDIER',.507,.548,.798,.036,'condensed',PAPER,stretch=True)
        elif d.year==2020:
            wash(b,[(0,'#B1B9C1'),(.168,PAPER),(.596,PAPER),(.6,CARBON)])
            jcb(b,.495,.334,.817,.083)
            star_boot(b,.495,.47,.71,.111,CARBON)
        else:
            wash(b,[(0,'#585E69'),(.253,'#B5C0CA'),(.49,'#929CAB'),(.61,'#444D5C'),(.79,CARBON)])
            jcb(b,.495,.266,.807,.099)
            star_boot(b,.497,.424,.666,.139,'#172961')
            b.path([(0,.535),(.347,.559),(.998,.49),(1,.682),(.284,.703),(.007,.649)],c['base'])
            b.word('HACKETT',.483,.603,.873,.056,'serif','#252636',stretch=True)
    elif kind=='Renault Sport':
        from paint.modern.enstone import rs
        b.clear(CARBON)
        rs(b,.512,.294,.699,.061,'#F9D823')
        pin(b,[(.063,.37),(.953,.37)],'#DAC12D',.006)
    elif kind=='1&1':
        from paint.modern.haas_19 import ionos
        b.clear(PAPER)
        ionos(b,.492,.417,.712,.196)
        b.rect(0,.733,1,1,CARBON)
    elif kind=='ICM':
        wash(b,[(0,c['base']),(.38,'#151C28'),(.6,'#151620')])
        b.rect(.083,.216,.913,.264,PAPER)
        b.word('GASLY',.513,.241,.399,.037,'bold',CARBON,stretch=True)
        for i,col in enumerate(('#1D4495',PAPER,'#CA1E3D')):
            b.rect(.729+.045*i,.226,.774+.045*i,.256,col)
        b.word('ICM',.502,.589,.825,.088,'fast',PAPER,stretch=True)
    elif kind=='myWorld':
        b.clear('#121A2C')
        # Pale leaping silhouette above the two interlocked rings.
        edge=arc((.167,.237),(.07,.302),(.269,.282),(.521,.32))
        edge+=[(.713,.296),(.87,.317),(.827,.337),(.906,.387),(.807,.374),
               (.639,.342),(.359,.337),(.277,.359),(.205,.336),(.31,.304)]
        b.path(edge,PAPER)
        for x in (.384,.607):
            b.oval(x,.524,.179,.049,PAPER)
            b.oval(x,.524,.124,.033,CARBON)
        b.word('myWorld',.495,.605,.83,.052,'regular',PAPER,stretch=True)
    elif kind=='Kvyat':
        b.clear(c['base'])
        for i,colour in enumerate((PAPER,'#254FAB','#F4202D')):
            b.rect(.133,.239+i*.019,.313,.239+(i+1)*.019,colour)
        b.word('KVYAT',.608,.264,.51,.041,'bold',PAPER,stretch=True)
        b.word('myWorld',.496,.653,.651,.036,'regular',PAPER,stretch=True)
    elif kind=='W':
        wash(b,[(0,CARBON),(.218,CARBON),(.219,PAPER),(.459,PAPER),(.46,CARBON)])
        for r,tint in ((.236,'#276E94'),(.221,PAPER)):
            b.oval(.504,.342,r,r*b.aspect,tint)
        b.word('W',.503,.343,.315,.078,'bold','#1B75A5',stretch=True)
    elif kind=='Estrella':
        from paint.modern.woking import estrella
        wash(b,[(0,CARBON),(.45,'#373A42'),(.568,'#067CCF'),(.61,CARBON)])
        estrella(b,.484,.396,.769,.211)
    elif kind=='ROKiT':
        from paint.modern.grove_19 import rokit
        b.clear('#10141A')
        # White roundel above the red dot. The small counter and crest
        # details remain abstract at this size.
        for r,tint in ((.193,PAPER),(.158,CARBON),(.147,PAPER),(.122,CARBON)):
            b.oval(.503,.403,r,r*b.aspect,tint)
        for u in (-1,1):
            b.oval(.504+u*.113,.424,.078,.016,PAPER)
        rokit(b,.5,.594,.881,.051,PAPER)
    else:
        raise ValueError(f'{d.id} unrecognised vane {kind}')
