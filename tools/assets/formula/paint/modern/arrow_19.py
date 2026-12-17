"""Hamilton's three longitudinal liveries between the W09 and the W15.

2019 uses the second Barcelona test scheme. The extreme sidepod package
and the yellow number belong to the 2022 race specification. In particular
the white anniversary roundel from Spa is not part of this Imola trim.
"""
from livery import pin
from paint.modern.arrow_24 import crowdstrike
from paint.modern.brackley import amg, flag, flap_oil, petronas, primax, star
from paint.modern.marks import PAPER, Spray, arc, icon, supplier, wash
from paint.modern.projection import flank
from paint.modern.trim import nose_hardware

CLARET='#8D1931'
DARK='#0A0C10'
ACID='#E4FE26'


def ineos(b,x,y,w,h,ink=PAPER,*,fence=False):
    """Thin IN, geometric ES and two opposing crescents in the O."""
    s=-1 if b.left else 1
    b.word('IN',x-s*.321*w,y,w*.336,h,'serif',ink,stretch=True)
    b.word('E',x-s*.048*w,y,w*.183,h,'bold',ink,stretch=True)
    b.word('S',x+s*.409*w,y,w*.175,h,'bold',ink,stretch=True)
    outer=arc((.021,.509),(.023,-.163),(.975,-.153),(.979,.509))
    inner=arc((.979,.509),(.786,.129),(.217,.116),(.021,.509))
    if fence:
        # Separated crescents inside a thin outline on the small wing marks.
        outer=arc((.151,.477),(.237,.06),(.745,.096),(.853,.477))
        inner=arc((.853,.477),(.69,.245),(.308,.232),(.151,.477))
    upper=outer+inner
    hoop=arc((.05,.494),(.04,1.084),(.961,1.15),(.952,.494))
    hoop+=arc((.952,.494),(.959,-.128),(.05,-.077),(.05,.494))
    cx=x+s*.178*w
    icon(b,cx,y,w*.257,h,[upper,[(u,1-v) for u,v in upper]],ink)
    pin(b,[(cx+(u-.5)*w*.257,y+(v-.5)*h) for u,v in hoop],ink,.031*h)


def hygienics(b,x,y,w,h,field=DARK):
    b.oval(x,y,w*.487,h*.48,PAPER)
    b.oval(x,y,w*.455,h*.444,field)
    b.oval(x,y,w*.357,h*.373,PAPER)
    b.oval(x,y,w*.298,h*.314,field)
    b.rect(x-w*.111,y-h*.33,x+w*.111,y+h*.33,PAPER)
    b.rect(x-w*.32,y-h*.101,x+w*.32,y+h*.101,PAPER)


def tv(b,x,y,w,h,ink=PAPER,ground=DARK):
    s=-1 if b.left else 1
    ax=x-s*w*.443
    b.rect(ax-w*.057,y-h*.473,ax+w*.057,y+h*.473,ink)
    b.oval(ax,y,w*.049,h*.4,ground)
    icon(b,ax,y,w*.085,h*.455,(
        ((.006,.5),(.321,.039),(.315,.387),(.695,.387),(.688,.039),(.995,.5),
         (.688,.963),(.695,.611),(.315,.611),(.321,.963)),),ink)
    b.word('TeamViewer',x+s*w*.068,y,w*.82,h*.663,'bold',ink,stretch=True)


def ftx(b,x,y,w,h,ink):
    s=-1 if b.left else 1
    b.word('FTX',x+s*w*.124,y,w*.712,h*.843,'bold',ink,stretch=True)
    for u,v,L in ((.129,.176,.208),(.068,.476,.083),
                                (.21,.476,.157),(.179,.796,.064)):
        cx=x+w*s*(u-.5)
        b.rect(cx-w*L/2,y+h*(v-.62),cx+w*L/2,y+h*(v-.396),ink)


def four(b,x,y,w,h,ink,outline=None,italic=.209,stroke=.071):
    """The Hamilton block number. An interrupted bar leaves the high triangular counter."""
    sign=-1 if b.left else 1
    shapes=[]
    for i in range(2):
        shift=.402*i
        points=[(.223,.019),(.354,.019),(.089,.624),(.204,.624),(.204,.453),
                (.354,.106),(.354,.624),(.412,.624),(.412,.794),(.354,.794),
                (.354,.986),(.207,.986),(.207,.794),(0,.794),(0,.621)]
        shapes.append([(x+sign*w*((u+shift+italic*(1-v))/(.81+italic)-.5),y+h*(v-.5))
                       for u,v in points])
    if outline:
        for shape in shapes:
            pin(b,shape+[shape[0]],outline,stroke*h)
    for shape in shapes:
        b.path(shape,ink)


def star_field(b,year):
    if year==2019:
        # The W10 stars are much smaller and more numerous than the later set.
        for j in range(13):
            for i in range(17):
                x=.158+i*.024+.012*(j%2)
                y=.043+j*.037+.014*i/17
                if x<.235 and y<.441 or y>.461 or x>.498+.154*(y-.421):
                    continue
                h=.032*(1-.584*i/17)
                star(b,x,y,h/b.aspect,h,'#7A8692','#52616D',False)
    elif year==2021:
        # A long camouflage of staggered silver AMG marks. The leading
        # row follows the diagonal paint split rather than the fin edge.
        for j,(end,ink) in enumerate(((.412,'#E7E8E7'),(.407,'#FBFDFC'),
                          (.436,'#F3F4F5'),(.481,'#F4F6F5'),(.442,'#D5D6D6'),
                          (.407,'#9CA3A7'),(.338,'#757B80'))):
            for i in range(3):
                x=end-i*.159
                y=.063+j*.066-.021*(x-.3)
                if x<.095:
                    continue
                amg(b,x,y,.153,.035,ink,False)
        star(b,.677,.288,.026,.057,'#F13447','#A70A28',False)
        b.oval(.623,.289,.022,.035,'#B7BEC5')
        b.oval(.623,.289,.021,.033,'#12161C')
        b.oval(.623,.289,.017,.027,'#820D21')
        b.word('E',.623,.289,.013,.043,'bold','#EF2435',stretch=True)
    else:
        for j in range(4):
            for i in range(5):
                x=.18+.081*i+.041*(j%2)
                y=.204+.128*j
                if y>.577 or x>.506 or x<.279 and y<.41:
                    continue
                h=.172
                star(b,x,y,h/b.aspect,h,'#E1E5E8','#BCC2C4',False)


def main_body(b,d):
    y=d.year
    base,second,cyan,dark=d.art['colors']
    spray=Spray(b,base)
    x,v,t=spray.x,spray.y,spray.transition
    if y==2019:
        spray.airbrush('#8795A7',t(.813,.272,x))
        spray.airbrush('#46566B',t(.696,.447,x))
        spray.airbrush('#1C222C',t(.584,.193,x))
        spray.airbrush('#11161F',t(.409,.128,x))
        spray.airbrush('#D1D8DF',t(.403,.827,x)*t(.781,.365,v))
        sweep=.729-.284*(x-.666)**2-.091*(1-x)
        spray.airbrush('#222D39',t(sweep-.053,sweep+.047,v))
        spray.airbrush(dark,t(sweep+.039,sweep+.142,v))
    elif y==2021:
        edge=.476-.233*(x-.411)
        spray.airbrush('#505861',t(edge+.146,edge-.099,v))
        spray.airbrush('#BAC0C3',t(edge+.065,edge-.177,v)*t(.652,.182,x))
        spray.airbrush('#0B0D11',t(edge+.04,edge+.193,v))
        spray.airbrush('#AAADB0',t(.011,.248,x)*t(.523,.337,x)*t(.312,.08,v))
        spray.airbrush('#06080B',t(.417,.923,x)*t(.226,.487,v))
    else:
        spray.airbrush('#E3E5E9',t(.087,.494,x)*t(.817,.678,v))
        spray.airbrush('#B5BBC1',t(.303,.151,x))
        band=.742-.432*(x-.712)**2
        spray.airbrush('#2D3138',t(band-.049,band+.031,v))
        spray.airbrush(dark,t(band+.017,band+.152,v))
    spray.finish()
    if b.layer=='pod':
        if y==2019:
            high=arc((.328,.716),(.576,.79),(.758,.824),(1.016,.624))
            low=arc((1.016,.693),(.786,.858),(.546,.838),(.328,.716))
            b.path(high+low,'#09BDB5')
            pin(b,high,'#067679',.011)
            b.word('PETRONAS',.692,.633,.336,.102,'bold',DARK,stretch=True)
        elif y==2021:
            edge=arc((.311,.821),(.563,.762),(.845,.793),(1.011,.661))
            under=arc((1.011,.714),(.847,.819),(.568,.827),(.311,.836))
            b.path(edge+under,'#00CEC6')
            pin(b,[(u,v-.018) for u,v in edge],'#A2AEAF',.009)
            b.word('PETRONAS',.748,.605,.316,.104,'bold',PAPER,angle=4.5,stretch=True)
        else:
            edge=arc((.287,.716),(.562,.798),(.794,.85),(1.014,.686))
            under=arc((1.014,.737),(.791,.906),(.525,.819),(.287,.716))
            b.path(edge+under,'#00ACA8')
            pin(b,edge,'#0E161F',.009)
            petronas(b,.921,.612,.059,.136,'#00B1AC',PAPER)
            b.word('PETRONAS',.701,.648,.345,.098,'bold',DARK,stretch=True)
        return
    star_field(b,y)
    if y!=2019:
        if y==2021:
            edge=arc((.381,-.023),(.408,.041),(.454,.171),(.511,.207))
            edge+=arc((.511,.207),(.611,.229),(.749,.192),(.856,.185))
        else:
            edge=arc((.451,-.023),(.51,.103),(.505,.191),(.559,.213))
            edge+=arc((.559,.213),(.622,.23),(.716,.236),(.856,.212))
        b.path(edge+[(.88,-.02)],CLARET)
        pin(b,edge,'#4A1520',.011)
        if y==2021:
            ineos(b,.591,.113,.208,.089)
        else:
            ineos(b,.626,.125,.186,.088)
            tv(b,.694,.346,.229,.077,DARK,PAPER)
    else:
        b.word('Qualcomm',.626,.118,.123,.032,'regular',DARK,stretch=True)
        b.word('snapdragon',.624,.148,.099,.018,'regular',DARK,stretch=True)
        b.oval(.629,.283,.021,.047,'#DB3943')
        b.oval(.629,.283,.019,.042,'#A9B6C5')
        b.word('E',.629,.28,.026,.057,'regular','#E11A3B',stretch=True)
    if y==2019:
        four(b,.181,.339,.149,.174,PAPER,italic=.023)
        primax(b,.291,.536,.122,.068,PAPER)
    elif y==2021:
        four(b,.166,.273,.169,.158,'#C6C9C9','#AD1628',italic=.165,stroke=.137)
        primax(b,.202,.637,.115,.069,PAPER)
    else:
        four(b,.206,.332,.181,.129,ACID,DARK,italic=.244)
        primax(b,.202,.193,.111,.062,DARK)


def nose(b,d):
    y=d.year
    metal,_,cyan,dark=d.art['colors']
    ink=dark if y!=2021 else PAPER
    if y==2021:
        wash(b,[(0,'#1C242E'),(.501,'#101722'),(1,dark)])
    else:
        wash(b,[(0,metal),(.519,'#D6DCE1'),(.833,'#D8DCDF'),(1,'#B3BAC1')])
        for s in (-1,1):
            p=.5+s*.5
            edge=arc((p,.073),(.5+s*.386,.209),(.5+s*.371,.437),(p,.784))
            b.path(edge+[(p,.807),(p,.012)],'#8E969F')
            if y==2019:
                pin(b,edge,cyan,.005)
    nose_hardware(b,.407)
    nose_hardware(b,.733)
    if y==2022:
        primax(b,.5,.123,.565,.046,DARK,True)
        four(b,.5,.291,.684,.085,ACID,DARK,.229)
        petronas(b,.5,.467,.478,.094,'#04B9B2')
        ftx(b,.5,.606,.57,.031,DARK)
        b.word('AKKODIS',.5,.659,.504,.023,'bold',DARK,stretch=True)
        crowdstrike(b,.5,.72,.612,.047,DARK)
        star(b,.5,.872,.494,.081,ink,'#71777C')
    else:
        primax(b,.5,.11,.61,.056,ink,True)
        if y==2019:
            four(b,.5,.36,.698,.098,DARK,italic=.026)
            petronas(b,.5,.705,.637,.086,'#00B5B1')
        else:
            four(b,.5,.371,.715,.097,dark,PAPER,.153)
            petronas(b,.5,.639,.611,.084,'#00B5B1')
            crowdstrike(b,.5,.723,.624,.03,PAPER)
        flag(b,.5,.795,.716,.036)
        b.word('TOMMY HILFIGER',.5,.763,.672,.012,'bold',ink,stretch=True)
        supplier(b,.5,.857,.689,.022,ink)
        if y==2021:
            star(b,.5,.931,.656,.065,ink,'#ADB7C4')
        else:
            star(b,.5,.931,.715,.062,ink,'#71777C')


def wings(b,part,d):
    y=d.year
    metal,_,cyan,dark=d.art['colors']
    if part=='frontEnd':
        b.clear(DARK)
        x=.296 if y==2022 else .496
        z=.194 if y==2022 else .465 if y==2021 else .414
        b.word('IWC',x,z,.484,.237 if y==2022 else .328,'serif',PAPER,stretch=True)
        if y==2019:
            b.word('SCHAFFHAUSEN',x,z+.27,.535,.088,'regular',PAPER,stretch=True)
    elif part=='rearEnd':
        b.clear(DARK)
        if y==2022:
            ftx(b,.468,.282,.457,.087,PAPER)
            b.word('BOSS',.217,.695,.149,.031,'bold',PAPER,stretch=True)
        else:
            b.word('EPSON',.494 if y==2021 else .552,.222,.512,.119,'bold',PAPER,stretch=True)
            if y==2019:
                crowdstrike(b,.534,.369,.596,.071,PAPER)
    elif part=='frontWing':
        b.clear(DARK)
        if y==2019:
            wash(b,[(0,DARK),(.152,'#273034'),(.204,cyan),(.31,metal),
                    (.721,'#B2B7BD'),(1,metal)],horizontal=True)
            b.path([(.162,.747),(.727,.831),(1,.964),(1,1),(0,1),(0,.35)],DARK)
        elif y==2022:
            # Imola. The silver leaf rolls back into raw carbon by the plate.
            rim=arc((.039,.019),(.148,.246),(.111,.79),(.255,.871))
            root=arc((.255,.871),(.56,.928),(.947,.895),(1,.788))
            b.path([(x,.38+.62*y) for x,y in rim+root+[(1,.014)]],metal)
            tv(b,.514,.754,.519,.194,DARK,metal)
            b.rect(0,0,1,.277,CLARET)
            ineos(b,.361,.182,.621,.079,fence=True)
    elif part=='frontFlap':
        b.clear(DARK)
        if y==2019:
            wash(b,[(0,DARK),(.171,'#2E363A'),(.222,cyan),(.302,metal),
                    (.684,'#CED8DC'),(.858,metal),(1,'#C6CED7')],horizontal=True)
            flap_oil(b,d,.544,.384,DARK)
        elif y==2021:
            # The turquoise field wraps two independent vanes. Curve the
            # inner border and leave the outer carbon and adjuster exposed.
            field=arc((.279,.0),(.205,.021),(.187,.32),(.161,.5))
            field+=arc((.161,.5),(.127,.77),(.085,.995),(.141,.993))
            field+=arc((.141,.993),(.412,.998),(.654,.932),(.733,.86))
            b.path([(1-u,v) for u,v in field+[(.73,.5),(.713,0)]],cyan)
            b.word('PETRONAS',.555,.252,.304,.248,'bold',PAPER,stretch=True)
            b.word('SYNTIUM',.571,.713,.281,.312,'fast',PAPER,stretch=True)
        else:
            blade=arc((.057,.689),(.307,.753),(.676,.629),(.923,.946))
            b.path(blade+[(.175,.982),(.081,.909)],cyan)
            b.path([(.052,.669),(.535,.669),(.567,.309),(.092,.309)],cyan)
            b.path([(.094,.309),(.554,.309),(.536,.036),(.167,.051)],cyan)
            b.word('PETRONAS',.341,.208,.332,.123,'bold',DARK,stretch=True)
            b.word('Syntium',.334,.462,.354,.222,'italic',DARK,stretch=True)
    elif part=='rearWing':
        b.clear(DARK)
        if y!=2022:
            b.rect(.029,0,.965,.241,cyan)
    elif part=='flap':
        wash(b,[(0,DARK),(.112,cyan),(.343,'#02A5A8'),(.806,'#00B9B5'),(1,DARK)],True)
        b.word('PETRONAS',.499,.502,.782,.696,'black',DARK if y==2022 else PAPER,stretch=True)
    elif part=='flapRear':
        if y==2022:
            wash(b,[(0,'#A62134'),(.391,CLARET),(.721,'#891831'),(1,'#991E36')])
            ineos(b,.493,.364,.721,.594)
        else:
            b.clear(DARK)
            if y==2021:
                ineos(b,.499,.322,.454,.373)
                b.word('Hygienics',.5,.744,.324,.144,'bold',PAPER,stretch=True)
                for x in (.168,.826):
                    hygienics(b,x,.447,.172,.687)
    else:
        return False
    return True


def silverarrows(b,part,d,c):
    year=d.year
    base,_,cyan,dark=d.art['colors']
    if part in ('pod','cover','fin','deck'):
        flank(b,part,d,main_body,split=True)
    elif part=='nose':
        nose(b,d)
    elif part=='tub':
        b.clear(dark if year<2022 else base)
        if year==2019:
            upper=arc((0,.319),(.356,.126),(.53,.204),(1,.683))
            b.path(upper+[(1,0),(0,0)],base)
            pin(b,upper,cyan,.049)
            pin(b,[(u,v-.017) for u,v in upper],'#9CF5E8',.008)
        elif year==2021:
            upper=arc((0,.588),(.141,.299),(.194,.377),(.388,.514))
            upper+=arc((.388,.514),(.531,.607),(.673,.551),(.826,.558))
            lower=arc((.826,.568),(.671,.614),(.53,.683),(.388,.595))
            lower+=arc((.388,.595),(.189,.463),(.143,.393),(0,.683))
            b.path(upper+lower,'#00CFC9')
            pin(b,[(u,v-.040) for u,v in upper],'#BBC1C1',.032)
            amg(b,.142,.245,.197,.112,PAPER,False)
        else:
            upper=arc((0,.641),(.145,.327),(.237,.396),(.841,.532))
            lower=arc((.841,.542),(.253,.429),(.151,.379),(0,.731))
            if year==2022:
                b.path(upper+[(1,.613),(1,1),(0,1)],dark)
                b.rect(.069,.198,.232,.375,DARK)
            b.path(upper+lower,'#00B3AC')
            amg(b,.157,.277,.137,.085,PAPER,False)
    elif part=='cockpit':
        wash(b,[(0,base),(.521,base),(.913,dark),(1,dark)])
        if year!=2019:
            b.word('AMD',.217,.293,.156,.113,'bold',PAPER if year==2021 else DARK,stretch=True)
            icon(b,.326,.293,.057,.118,(((.002,.029),(.961,.029),(.961,.983),
                  (.708,.731),(.714,.31),(.263,.31)),),PAPER if year==2021 else DARK)
        else:
            amg(b,.293,.358,.207,.142,DARK,True)
    elif part=='sill':
        b.clear(DARK)
        if year==2021:
            for i in range(13):
                x=i*.076
                pin(b,[(x,0),(x+.165,1)],'#181C23',.007)
        else:
            b.path([(0,.347),(.532,.384),(1,.037),(1,.151),(.624,.45),(0,.369)],cyan)
    else:
        return wings(b,part,d)
    return True
