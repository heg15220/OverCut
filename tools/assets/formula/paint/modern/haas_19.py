"""VF‑19 through VF‑22, four independent pre-MoneyGram graphics.

The raised, slit capitals are laid out on the flank first, then projected
through the sidepod cut line. The VF‑22 uses opposite red and white on
the forward and rear faces of the rear wing.
"""
from livery import pin
from paint.modern.kannapolis import crest, square, star
from paint.modern.marks import PAPER, Spray, arc, icon, row, supplier, usa, wash
from paint.modern.projection import flank
from paint.modern.trim import nose_hardware, two_line

RED='#D71920'
IONOS='#092E86'
GOLD='#D9B775'


def stencil(b,x,y,w,h,ink,border=None,pitch=0):
    """Stencil cut. Both A's have an open counter, clipped feet and a swept left stem."""
    # Local grid is 231 long, 55 high. The exit of the second A is also
    # the return stroke of the S. Keep this join intact even on small charts.
    strokes=[
        [(0,40),(7,29),(47,29),(64,0),(79,0),(45,55),(30,55),(40,40)],
        [(54,55),(65,36),(57,36),(64,25),(72,25),(87,0),(100,0),(68,55)],
        [(71,55),(105,0),(118,0),(84,55)],
        [(92,45),(99,34),(108,34),(108,23),(120,3),(121,39),(145,0),(158,0),(124,55),(108,55),(108,45)],
        [(133,45),(140,34),(149,34),(149,23),(161,3),(162,43),(179,43),
         (186,32),(168,32),(165,29),(166,24),(179,3),(183,0),(231,0),
         (224,12),(188,12),(183,21),(201,21),(205,23),(204,27),(189,52),
         (185,55),(149,55),(149,45)],
    ]
    s=-1 if b.left else 1
    shapes=[[(x+s*w*(u/231-.5),y+h*((v/55-.5)*(1-abs(pitch))+s*pitch*(.5-u/231)))
             for u,v in line] for line in strokes]
    if border:
        for shape in shapes:
            pin(b,shape+[shape[0]],border,.087*h)
    for shape in shapes:
        b.path(shape,ink)


def ionos(b,x,y,w,h):
    b.rect(x-w*.5,y-h*.5,x+w*.5,y+h*.5,IONOS)
    b.word('1&1',x,y,w*.842,h*.597,'bold',PAPER,stretch=True)


def uralkali(b,x,y,w,h,mono=None):
    s=-1 if b.left else 1
    b.word('URAL',x-w*.247*s,y,w*.484,h,'bold',mono or '#174992',stretch=True)
    b.word('KALI',x+w*.252*s,y,w*.494,h,'bold',mono or '#DE1724',stretch=True)


def rich_energy(b,x,y,w,h,head=False):
    """Geometric two-line signature and five-point antler on the VF-19."""
    s=-1 if b.left else 1
    if head:
        tx=x
        cy=y-h*.156
        ly=y+h*.248
        tw=w
        rw=w*.819
        rh=h*.594
        th=h*.415
        rx=x
    else:
        tx=x-w*.121*s
        cy=y
        ly=y
        tw=w*.741
        rw=w*.247
        rh=h
        th=h*.759
        rx=x+w*.368*s
    for direction in (-1,1):
        icon(b,rx,cy,rw,rh,([(.5+direction*u,v) for u,v in (
            (0,.501),(.092,.436),(.186,.305),(.168,.057),(.223,.227),
            (.392,.068),(.314,.244),(.496,.071),(.352,.339),(.203,.43),
            (.128,.561),(.095,.79),(0,1))],),GOLD)
    b.word('RICH',tx,ly-.266*th,tw,.399*th,'thin',GOLD,stretch=True)
    b.word('ENERGY',tx,ly+.252*th,tw,.317*th,'regular',GOLD,stretch=True)


def peak(b,x,y,w,h):
    """Ice peaks and the silver-edged incline on each of the two dark cars."""
    s=-1 if b.left else 1
    icon(b,x,y-h*.153,w*.799,h*.714,(
        ((.012,.795),(.184,.349),(.385,.247),(.553,.033),(.998,.881)),),'#125391')
    for u,v,size in ((.193,.365,.162),(.553,.034,.261),(.732,.385,.134)):
        icon(b,x+w*.799*s*(u-.5),y+h*(v-.5)*.714-h*.153+h*size*.482,w*size,h*size,(
            ((0,.899),(.5,0),(.98,.913),(.49,.456),(.537,.902),(.373,.7)),),'#B7DDF8')
    b.word('PEAK',x,y+h*.163,w,h*.48,'black',PAPER,'#B6C5CB',angle=7*s,stretch=True)


def tool(b,x,y,w,h,red=RED):
    for k in range(3):
        q=k*.053
        icon(b,x,y,w,h,(((.013+q,.634),(.077+q,.258),(.121+q,.258),(.057+q,.634)),),red)
    icon(b,x,y,w,h,(((.187,.821),(.331,.073),(.561,.073),(.524,.252),
         (.895,.252),(.92,.098),(1,.511),(.778,.958),(.809,.807),(.353,.807),
         (.389,.636),(.222,.636)),),red)
    s=-1 if b.left else 1
    stencil(b,x-s*.142*w,y-.147*h,.287*w,.285*h,PAPER)
    b.word('TOOLING.com',x+s*.131*w,y+.101*h,.403*w,.294*h,'fast',PAPER,stretch=True)


def side(b,d):
    y=d.year
    base,second,accent,dark=d.art['colors']
    cowl=b.layer=='cowl'
    if y==2019:
        field=Spray(b,'#0E1015')
        tx,ty,k=field.x,field.y,field.transition
        field.airbrush('#20232B',k(.787,.107,ty)*k(.132,.905,tx))
        field.airbrush('#191D24',k(.635,.51,ty)*k(.261,.56,ty))
        field.finish()
        if cowl:
            pin(b,[(.095,.287),(.338,.042),(.629,.04),(.836,.107)],GOLD,.009)
            rich_energy(b,.49,.179,.334,.171)
            b.word(d.number,.218,.314,.048,.161,'narrow',GOLD,stretch=True)
        else:
            stencil(b,.641,.672,.533,.269,accent,pitch=.061)
            b.path(arc((-.011,.714),(.183,.743),(.619,.916),(1,.796))+[(1,1),(0,1)],dark)
            row(b,'PIRELLI|ALPINESTARS|HAAS CNC',.503,.849,.902,.022)
    elif y==2020:
        b.clear(base)
        if cowl:
            cut=arc((.018,.464),(.349,.421),(.531,.16),(.729,.127))
            b.path(cut+[(1,.075),(1,0),(0,0)],second)
            for k in range(10):
                a=k*.048
                b.path([(a,.048),(a+.021,.048),(a-.062,.18),(a-.083,.18)],'#242429')
            b.word(d.number,.221,.294,.091,.143,'narrow',base,stretch=True)
            s=-1 if b.left else 1
            square(b,.516-s*.11,.31,.043,.09,accent)
            two_line(b,('HAAS AUTOMATION INC.','CNC MACHINE TOOLS'),.516+s*.025,.31,
                     .198,.077,second,'narrow','narrow',.46)
        else:
            b.path(arc((0,.63),(.339,.67),(.577,.871),(1,.706))+[(1,1),(0,1)],second)
            stencil(b,.638,.661,.533,.267,accent,base,pitch=.064)
            row(b,'PIRELLI|ALPINESTARS|HAAS CNC',.512,.857,.911,.022)
    elif y==2021:
        b.clear(base)
        if cowl:
            # Both coloured ribbons open into the fairing. An independent
            # hairline above the crest continues almost to the roll hoop.
            red=arc((.039,.241),(.222,.343),(.255,.448),(.432,.456))
            blue=arc((.138,.102),(.314,.283),(.363,.435),(.476,.443))
            b.path(red+[(.62,.447),(.332,.493),(.204,.496),(.036,.361)],accent)
            b.path(blue+[(.606,.442)]+red[::-1],second)
            pin(b,arc((.269,.036),(.414,.211),(.519,.399),(.716,.385)),accent,.012)
            b.oval(.229,.304,.062,.141,base)
            b.word(d.number,.229,.301,.083,.162,'narrow','#0C0D13',stretch=True)
            uralkali(b,.602,.238,.253,.057)
        else:
            b.path(arc((0,.69),(.211,.68),(.597,.862),(1,.764))+[(1,1),(0,1)],accent)
            b.path(arc((0,.746),(.315,.774),(.644,.941),(1,.84))+[(1,1),(0,1)],dark)
            stencil(b,.653,.667,.546,.269,accent,base,pitch=.053)
            row(b,'PIRELLI|ALPINESTARS|HAAS CNC',.512,.857,.909,.023)
    else:
        b.clear(base)
        # Both red edges join on the side of the spine. The tail sweep then
        # flows into the long initial stroke of the sidepod lettering.
        if cowl:
            high=arc((.04,.34),(.195,.288),(.331,.147),(.527,-.01))
            b.path(high+[(.523,-.033),(.02,-.041)],second)
            pin(b,high,'#13161B',.011)
            b.path([(.083,.337),(.211,.261),(.276,.655),(.19,.654)],second)
            b.word(d.number,.17,.351,.079,.151,'narrow',PAPER,second,outline=8,stretch=True)
            tool(b,.469,.223,.201,.106)
            b.oval(.598,.224,.022,.054,second)
            b.oval(.598,.224,.021,.049,base)
            b.word('E',.598,.222,.031,.067,'regular',second,stretch=True)
        else:
            edge=arc((.133,.399),(.251,.756),(.511,.768),(.793,.669))
            edge+=arc((.793,.669),(.884,.638),(.899,.589),(1,.574))
            b.path(edge+[(1,1),(0,1),(.009,.289)],second)
            edge=arc((.098,.486),(.206,.839),(.513,.877),(.786,.781))
            edge+=arc((.786,.781),(.875,.749),(.903,.711),(1,.703))
            b.path(edge+[(1,1),(0,1)],dark)
            pin(b,edge,base,.012)
            stencil(b,.626,.652,.543,.299,second,base,pitch=.054)
            ionos(b,.915,.501,.04,.087)
            row(b,'PIRELLI|ALPINESTARS|HAAS CNC',.512,.857,.902,.022)


def nose(b,d):
    base,second,accent,dark=d.art['colors']
    y=d.year
    b.clear(dark if y!=2022 else second)
    def u(x,end,ink):
        b.path([(x,-.011),(x,end-.056)]+arc((x,end-.056),(x,end),(1-x,end),(1-x,end-.056))+
               [(1-x,-.011)],ink)
    if y==2019:
        u(.079,.909,GOLD)
        u(.125,.82,base)
        rich_energy(b,.5,.293,.647,.13,True)
        b.word(d.number,.5,.426,.338,.119,'narrow',GOLD,stretch=True)
        supplier(b,.5,.555,.585,.035,PAPER)
        b.word('JACK & JONES',.5,.648,.531,.023,'black',PAPER,stretch=True)
        b.word('WINDSHEAR',.5,.731,.521,.02,'bold',PAPER,stretch=True)
        for x in (.334,.5,.666):
            icon(b,x,.842,.132,.029,(((.002,.133),(.998,.133),(.5,.998)),),base)
    elif y==2020:
        u(.103,.852,base)
        b.path([(.121,0),(.116,.186),(.501,.224),(.885,.186),(.887,0)],second)
        b.path([(.121,.197),(.5,.239),(.874,.197),(.874,.255),(.5,.295),(.121,.255)],accent)
        b.word(d.number,.5,.549,.55,.09,'black',accent,stretch=True)
        supplier(b,.5,.647,.586,.029,dark)
        b.word('JACK & JONES',.5,.694,.573,.021,'black',dark,stretch=True)
        b.word('WINDSHEAR',.5,.739,.535,.019,'bold',dark,stretch=True)
    elif y==2021:
        for x,end,col in ((.024,.918,second),(.056,.9,accent),(.091,.882,base)):
            u(x,end,col)
        ionos(b,.5,.279,.525,.079)
        b.word(d.number,.5,.399,.536,.085,'bold',accent,stretch=True)
        stencil(b,.5,.507,.645,.043,dark)
        uralkali(b,.5,.581,.585,.026,dark)
        supplier(b,.5,.66,.562,.037,dark)
    else:
        b.rect(0,.841,1,1,dark)
        u(.126,.804,base)
        square(b,.5,.174,.282,.051,second)
        ionos(b,.5,.273,.51,.064)
        b.word(d.number,.5,.389,.558,.09,'black',base,second,outline=15,stretch=True)
        stencil(b,.5,.492,.633,.041,dark)
        supplier(b,.5,.563,.521,.031,dark)
        tool(b,.5,.637,.589,.046)
        b.word('TransferMate',.5,.715,.486,.023,'bold',dark,stretch=True)
    nose_hardware(b,.11)
    nose_hardware(b,.767)
    crest(b,.5,.943,.182,.032,dark,PAPER)


def wings(b,part,d):
    base,second,accent,dark=d.art['colors']
    y=d.year
    red=second if y==2022 else RED
    if part=='frontEnd':
        if y==2019:
            b.clear(base)
            pin(b,[(.103,.092),(.761,.091),(.952,.134)],GOLD,.021)
            rich_energy(b,.51,.502,.782,.512)
        elif y==2020:
            b.clear(second)
            b.word('HaasCNC.com',.518,.528,.72,.258,'bold',PAPER,stretch=True)
        elif y==2021:
            b.clear(base)
            b.rect(0,0,1,.087,red)
            b.rect(0,.897,1,1,dark)
            uralkali(b,.476,.497,.766,.344)
        else:
            b.clear(base)
            b.path([(0,.786),(.199,.704),(.831,.707),(1,.749),(1,1),(0,1)],red)
            pin(b,[(0,.769),(.194,.675),(.812,.682),(.998,.705)],dark,.037)
            tool(b,.404,.304,.477,.324,red)
    elif part=='rearEnd':
        b.clear(dark)
        if y<2021:
            peak(b,.544,.276,.531,.287)
        elif y==2021:
            b.path([(.038,.055),(.876,.061),(.971,.322),(.863,.415),(.227,.428),(.152,.346)],base)
            ionos(b,.511,.24,.253,.284)
            for h in (.137,.328,.366):
                pin(b,[(.127,h),(.322,h+.027)],dark,.011)
        else:
            b.path([(.076,.124),(.967,.049),(.993,.556),(.753,.673),(.139,.648)],base)
            ionos(b,.443,.367,.411,.298)
    elif part=='frontFlap':
        b.clear(dark)
        if y==2020:
            b.clear(base)
            b.rect(0,0,1,.349,accent)
        elif y==2021:
            b.clear(second)
            b.rect(0,0,1,.198,base)
            b.rect(0,.639,1,1,accent)
        elif y==2022:
            wash(b,[(0,'#BC1722'),(.343,second),(.781,second),(1,'#BC131D')])
            b.rect(0,0,.062,1,dark)
            b.rect(.888,0,1,1,dark)
            stencil(b,.47,.534,.773,.609,base)
    elif part=='frontWing':
        b.clear(dark)
        if y in (2020,2021):
            b.rect(.028,0,1,.283,base)
        elif y==2022:
            # The rightmost strip of this tile is dedicated to the short
            # tape on the centre line. The rest is the bare first element.
            b.rect(.886,.564,.934,.998,'#8E939B')
    elif part=='rearWing':
        b.clear(dark if y<2021 else base)
    elif part=='flap':
        b.clear(dark if y==2019 else red if y==2020 else base)
        stencil(b,.493,.5,.893,.881,accent if y==2019 else base if y==2020 else red)
    elif part=='flapRear':
        b.clear(base if y==2021 else dark)
        if y<2021:
            b.word('JACK&JONES',.5,.479,.891,.618,'black',PAPER,stretch=True)
        elif y==2021:
            uralkali(b,.498,.509,.767,.641)
        else:
            stencil(b,.487,.459,.806,.726,base)
    else:
        return False
    return True


def rich(b,part,d,c):
    y=d.year
    base,second,accent,dark=d.art['colors']
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,side,split=True)
    elif part=='nose':
        nose(b,d)
    elif part=='tub':
        b.clear(base if y!=2020 else second)
        if y<2021:
            b.word('RICHARD MILLE',.247,.391,.211,.075,'bold',PAPER,stretch=True)
            star(b,.342,.734,.041,.134,PAPER)
        elif y==2021:
            path=arc((0,.594),(.184,.189),(.217,.219),(.644,.23))
            pin(b,path,accent,.027)
            b.path([(.029,.662),(.214,.309),(.379,.308),(.2,.794)],second)
            b.path([(.2,.794),(.379,.308),(.512,.307),(.209,.895)],accent)
            b.path(arc((0,.686),(.182,.729),(.347,.828),(1,.534))+[(1,1),(0,1)],dark)
            b.path([(.881,0),(1,0),(1,1),(.938,1),(.913,.103)],dark)
        else:
            path=arc((0,.462),(.284,.239),(.467,.217),(.981,.779))
            b.path(path+[(1,1),(0,1)],second)
            edge=arc((0,.682),(.291,.407),(.457,.434),(.976,.901))
            b.path(edge+[(1,1),(0,1)],dark)
            pin(b,edge,base,.016)
            usa(b,.177,.729,.075,.117)
            b.word('TransferMate',.617,.153,.104,.049,'bold',dark,stretch=True)
    elif part=='cockpit':
        b.clear(base)
        if y<2021:
            b.word('R. GROSJEAN' if y==2019 else 'K. Magnussen',.461,.352,
                   .172,.059,'bold',PAPER if y==2019 else dark,stretch=True)
        else:
            b.word('IONOS',.152,.376,.191,.102,'regular',IONOS,stretch=True)
    elif part=='sill':
        b.clear(dark if y==2019 else base)
        b.rect(0,.7,1,1,dark)
        if y!=2021:
            star(b,.543,.368,.463,.159,dark if y==2020 else PAPER)
    else:
        return wings(b,part,d)
    return True
