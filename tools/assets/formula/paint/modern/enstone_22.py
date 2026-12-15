"""A522 in the standard blue scheme and the exposed carbon of the A524."""
from livery import pin
from paint.modern.enstone import castrol, windows
from paint.modern.marks import CARBON, PAPER, Spray, alpine, arc, bwt, icon, row, supplier, tricolour, wash
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line

BLUE='#122A92'
PINK='#F184BC'
FRENCH=('#173C9A',PAPER,'#E62634')


def mapfre(b,x,y,w,h):
    icon(b,x,y,w,h,(((.042,.006),(.999,.006),(.868,.982),(.045,.982)),),'#D42024')
    b.word('MAPFRE',x,y,w*.712,h*.637,'black',PAPER,stretch=True)


def change(b,x,y,w,h):
    b.oval(x,y-.273*h,w*.251,h*.206,'#E5A7D3')
    pin(b,arc((x-.125*w,y-.368*h),(x-.053*w,y-.158*h),
              (x+.114*w,y-.172*h),(x+.118*w,y-.339*h)),BLUE,.027*h)
    two_line(b,('CHANGE','THE WORLD'),x,y+.172*h,w*.961,h*.443,BLUE,'black')


def a522(b,d):
    blue,pink,navy,dark=d.art['colors']
    if b.layer=='pod':
        b.clear(dark)
        top=arc((.363,.663),(.606,.472),(.763,.354),(1,.437))
        lower=arc((.969,.549),(.815,.763),(.813,.844),(.681,.829))
        b.path(top+lower+[(.398,.807)],pink)
        b.path([(.367,.664),(.418,.674),(.471,.8),(.397,.806)],'#E581B5')
        pin(b,arc((.347,.673),(.651,.445),(.794,.373),(.959,.432)),'#343640',.025)
        bwt(b,.699,.676,.348,.198,BLUE,PAPER)
        change(b,.464,.716,.058,.086)
        b.word('BINANCE',.708,.844,.104,.029,'bold',PAPER,stretch=True)
        return
    wash(b,[(0,'#1A8AE1'),(.282,blue),(.477,'#279FE6'),(.58,dark),(.91,dark)])
    b.path([(.039,.27),(.228,.115),(.38,.103),(.201,.225)],PAPER)
    b.path([(.229,.141),(.388,.091),(.48,.059),(.312,.163)],'#D82437')
    for j in range(10):
        for i in range(14-j//2):
            x=.111+i*.018+.008*(j%2)
            y=.413+j*.022-.169*x
            w=(1-i*.045-j*.018)*.008
            ink=dark if j<4 else '#32A3E5'
            b.path([(x-w,y),(x-w*.5,y-w*2.03),(x+w,y),(x+w*.5,y+w*2.03)],ink)
    b.word(d.number,.188,.297,.098,.123,'fast',PAPER,CARBON,outline=4,stretch=True)
    castrol(b,.448,.278,.211,.085)
    two_line(b,('RENAULT','E-TECH'),.514,.148,.154,.068,PAPER,'regular','bold',.4)
    alpine(b,.638,.115,.07,.092,PAPER)
    b.word('A L P I N E',.281,.535,.146,.034,'regular',PAPER,stretch=True)


def a524(b,d):
    dark,blue,pink,black=d.art['colors']
    b.clear(dark)
    if b.layer=='pod':
        b.path([(.161,.518),(.375,.313),(.621,.521),(.528,.634),(.266,.888)],black)
        b.path([(.334,.551),(.516,.38),(.841,.519),(.933,.635),(.686,.85),
                (.441,.769),(.335,.685),(.437,.649)],'#A22971')
        b.path([(.346,.55),(.535,.403),(.75,.488),(.9,.588),(.739,.756),(.593,.708)],pink)
        b.path([(.297,.332),(.493,.503),(.366,.588),(.225,.432)],'#74C8F6')
        b.path([(.374,.581),(.583,.629),(.547,.741),(.435,.685)],'#EEBFE0')
        b.path([(.314,.777),(.593,.798),(.794,.798),(.451,.84)],'#71748D')
        bwt(b,.692,.668,.336,.198,BLUE,'#FFD6ED')
        b.word('ADA',.453,.731,.052,.041,'serif',PAPER,stretch=True)
        b.word('CHANGE',.873,.545,.057,.024,'regular',PAPER,stretch=True)
        row(b,'BINANCE|yahoo!|sprinklr',.473,.76,.856,.028,PAPER)
        return
    p=Spray(b,dark)
    x,y,f=p.x,p.y,p.transition
    p.airbrush('#132354',f(.501,.044,y))
    p.airbrush(blue,f(.482,.225,y)*f(.561,.377,x))
    p.finish()
    # Oblique cap stripes are independent of the forward-reading lettering.
    b.path([(.042,.232),(.232,.173),(.427,.316),(.15,.487)],pink)
    b.path([(.024,.367),(.189,.393),(.308,.51),(.14,.604)],'#364581')
    b.path([(.243,.133),(.353,.071),(.482,.164),(.317,.375),(.221,.309)],'#54AFF0')
    b.path([(.437,.023),(.601,.006),(.548,.28),(.427,.266)],BLUE)
    alpine(b,.313,.39,.229,.342,'#C6DAED',False)
    b.word(d.number,.163,.327,.099,.111,'fast',PAPER,black,outline=5,stretch=True)
    castrol(b,.512,.264,.153,.081)
    b.word('E-TECH',.528,.142,.126,.041,'bold',PAPER,stretch=True)
    b.word('BWT',.672,.149,.061,.044,'fast',PAPER,stretch=True)


def nose(b,d):
    light=d.year==2022
    blue='#51A4E8'
    if light:
        wash(b,[(0,'#2AA2E4'),(.312,'#379DE2'),(.862,'#247FD1'),(1,BLUE)])
        tricolour(b,.5,.096,.208,.107,FRENCH)
        b.word(d.number,.5,.32,.685,.097,'fast',PINK,PAPER,outline=6,stretch=True)
        bwt(b,.5,.47,.558,.034,PAPER,None)
        b.word('MANDIANT',.5,.562,.619,.023,'bold',PAPER,stretch=True)
        supplier(b,.5,.612,.683,.024)
        windows(b,.5,.687,.649,.024,PAPER)
        b.word('MAPFRE',.5,.731,.584,.021,'black',PAPER,stretch=True)
        b.word('Castrol',.5,.769,.614,.029,'italic',PAPER,stretch=True)
        alpine(b,.5,.838,.636,.059,PAPER)
        b.word('A522',.5,.886,.261,.014,'bold',PAPER,stretch=True)
        tricolour(b,.5,.905,.163,.063,FRENCH)
    else:
        wash(b,[(0,BLUE),(.347,CARBON),(.803,'#0E1419'),(1,CARBON)])
        for s in (-1,1):
            edge=arc((.5+.331*s,0),(.5+.466*s,.317),(.5+.473*s,.711),(.5+.412*s,.801))
            b.path(edge+[(.5+.5*s,.782),(.5+.5*s,0)],'#2569B8')
        b.word('A L P I N E',.5,.194,.987,.031,'bold',PAPER,angle=-90,stretch=True)
        b.word(d.number,.5,.38,.674,.103,'bold','#DECAE9',stretch=True)
        bwt(b,.5,.546,.61,.033,PAPER,None)
        two_line(b,('M O B I L I Z E','FINANCIAL SERVICES'),.5,.602,.623,.037)
        supplier(b,.5,.653,.644,.023)
        windows(b,.5,.701,.589,.025,PAPER)
        b.word('Castrol',.5,.757,.593,.026,'italic',PAPER,stretch=True)
        line=arc((.073,.778),(.066,.976),(.859,.989),(.921,.778))
        b.path(line+[(.5,.809)],blue)
        alpine(b,.5,.86,.493,.065,PAPER)
        b.word('A524',.5,.927,.262,.015,'bold',PAPER,stretch=True)
    nose_hardware(b,.426 if light else .472)
    air_inlet(b,.5,.973,.182)


def electric(b,part,d,c):
    early=d.year==2022
    blue,pink=(d.art['colors'][:2] if early else d.art['colors'][1:3])
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,a522 if early else a524)
    elif part=='nose':
        nose(b,d)
    elif part=='cockpit':
        b.clear(blue if early else CARBON)
        b.word('ultimate',.168,.348,.225,.1,'italic',PAPER,stretch=True)
        if early:
            b.word('ALPINE',.613,.29,.118,.053,'regular',PAPER)
        else:
            b.path([(.802,.051),(1,.03),(1,.227),(.721,.221)],'#BFD4E8')
            b.word('H. Moser & Cie.',.86,.124,.211,.057,'elegant',BLUE,stretch=True)
    elif part=='tub':
        b.clear(CARBON)
        edge=arc((0,.121),(.291,.095),(.57,.203),(1,.636))
        b.path([(0,0),(1,0)]+edge[::-1],blue if early else '#344156')
        if early:
            mapfre(b,.173,.239,.312,.194)
        else:
            b.word('A L P I N E',.174,.252,.229,.104,'regular',PAPER,stretch=True)
            tricolour(b,.168,.364,.169,.021,FRENCH)
    elif part=='frontEnd':
        b.clear(CARBON)
        if early:
            b.word('MANDIANT',.341,.534,.517,.142,'bold',PAPER,stretch=True)
        else:
            b.word('m n t n',.328,.576,.314,.087,'bold',PAPER,stretch=True)
            windows(b,.31,.234,.424,.129,PAPER)
    elif part=='rearEnd':
        b.clear(CARBON)
        castrol(b,.389,.221,.622,.124)
    elif part=='frontWing':
        b.clear(CARBON)
        if early:
            b.rect(.029,0,.988,.269,pink)
            b.rect(.049,.191,.837,.364,blue)
    elif part=='frontFlap':
        b.clear(pink if early else CARBON)
        if not early:
            b.path([(.03,.141),(.698,.077),(.955,.371),(.948,.734),(.701,.721),(.217,.892)],pink)
        bwt(b,.504,.481,.674,.673,BLUE,PAPER if early else '#FDD5ED')
    elif part=='rearWing':
        b.clear(pink if early else CARBON)
    elif part=='flap':
        b.clear(pink if early else CARBON)
        bwt(b,.5,.502,.784,.866,BLUE,PAPER if early else '#E4CBF3')
    elif part=='flapRear':
        b.clear(CARBON)
        # The geometric A has no horizontal bar on the last third of its span.
        pin(b,[(.099,.768),(.162,.168),(.174,.168),(.229,.768)],PAPER,.119)
        pin(b,[(.145,.584),(.196,.584)],PAPER,.099)
        b.word('L P I N E',.583,.455,.611,.633,'regular',PAPER,stretch=True)
    else:
        return False
    return True
