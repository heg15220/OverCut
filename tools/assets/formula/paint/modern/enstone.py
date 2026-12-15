"""Enstone works cars. Badges, shoulder stripes and the changing treatment of the fin."""
from livery import pin
from paint.modern.charging import infinity
from paint.modern.dorsal import Fin
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, tricolour


def diamond(b, x, y, w, h, ink):
    left=((.393,.017),(.493,.023),(.222,.501),(.492,.982),(.387,.981),(.029,.511))
    for sign in (-1,1):
        icon(b,x,y,w*sign,h,(left,),ink)
        icon(b,x,y,w*sign,h,(((.437,.018),(.561,.018),(.328,.508),(.562,.982),(.431,.982),
                              (.182,.497)),),ink)


def rhombus_type(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    diamond(b,x-s*.413*w,y,w*.155,h,ink)
    b.word('RENAULT',x+s*.093*w,y,.804*w,.588*h,'bold',ink,stretch=True)


def windows(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    a=x-s*.403*w
    for i in (-1,1):
        for j in (-1,1):
            u,v=a+w*.051*i,y+h*.275*j
            b.rect(u-w*.046,v-h*.236,u+w*.046,v+h*.236,ink)
    b.word('Microsoft',x+s*.127*w,y,w*.715,h*.804,'regular',ink,stretch=True)


def castrol(b, x, y, w, h, colour=True):
    s=-1 if b.left else 1
    field='#F5F7F1' if colour else '#FDC928'
    ink='#D51B2F' if colour else CARBON
    teal='#086C45' if colour else CARBON
    if colour:
        b.path([(x-.444*w,y-h*.5),(x+.5*w,y-h*.5),(x+.467*w,y+h*.5),(x-.476*w,y+h*.5)],field)
    u=x-s*.379*w
    b.oval(u,y,w*.137,h*.496,field)
    b.oval(u,y,w*.118,h*.45,teal)
    b.path([(u-.121*w,y-.117*h),(u+.104*w,y-.167*h),(u+.114*w,y+.027*h),
            (u-.082*w,y+.283*h)],field)
    pin(b,[(u-s*.107*w,y-.065*h),(u+s*.058*w,y-.062*h)],ink,.058*h)
    b.word('Castrol',x+s*.127*w,y,w*.676,h*.683,'fast',ink,stretch=True)


def edge(b, x, y, w, h):
    s=-1 if b.left else 1
    castrol(b,x-s*.258*w,y,w*.458,h)
    b.word('EDGE',x+s*.237*w,y,w*.493,.95*h,'fast',PAPER,stretch=True)


def rs(b, x, y, w, h, yellow):
    s=-1 if b.left else 1
    for side in (-1,1):
        icon(b,x-s*w*.278,y+side*.232*h,w*.388,h*.401,(((0,.497),(.465,.004),
             (1,.462),(.541,.986)),),yellow)
    b.word('R.S.',x+s*w*.191,y,w*.574,.89*h,'fast',PAPER,stretch=True)


def rci(b, x, y, w, h):
    s=-1 if b.left else 1
    u=x-s*.228*w
    b.oval(u,y,.255*w,.494*h,'#E7ECEF')
    b.word('RCI',u,y,.351*w,.218*h,'black',CARBON,stretch=True)
    for j,label in enumerate(('BANK','AND','SERVICES')):
        width=(.266,.193,.415)[j]
        b.word(label,x+s*w*(.087+width*.5),y+h*(j-1)*.201,width*w,.143*h,'bold',PAPER,stretch=True)


def rear(b, part, d, dark, yellow):
    y=d.year
    b.clear(dark)
    if y==2016:
        if part!='rearWing':
            b.word('RENAULT',.5,.466,.893,.58,'bold',PAPER,stretch=True)
    elif y in (2017,2019):
        if part!='rearWing':
            b.clear(yellow)
            b.word('RENAULT',.5,.467,.873,.575,'bold',dark,stretch=True)
    elif part=='rearWing':
        b.word('DP WORLD',.5,.308,.826,.537,'bold',PAPER,stretch=True)
    else:
        b.word('RENAULT',.5,.485,.816,.558,'bold',PAPER,stretch=True)


def rs16(b, part, d, c):
    yellow,grey,white,dark=d.art['colors']
    if part in ('fin','cover'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(yellow)
        b.path(arc((.286,-.069),(.311,.427),(.282,.744),(.179,1))+[(0,1),(-.169,1),(-.214,0)],grey)
        b.word('G3MII',.106,.812,.126,.069,'bold',white)
        b.word('TOTAL',.337,.889,.133,.079,'serif',dark,stretch=True)
        b.word('EMC²',.866,.486,.102,.107,'serif',dark,stretch=True)
        infinity(b,.613,.459,.137,.216,yellow,dark)
        b.word('I N F I N I T I',.612,.703,.284,.082,'regular',dark,stretch=True)
        if part=='fin':
            b.path([(-.153,0),(.439,0),(.409,.337),(.036,.743),(-.161,.787)],grey)
    elif part=='deck':
        b.clear(yellow)
        for k in range(3):
            u=.216+k*.034
            pin(b,[(u,.512),(u+.012,.471),(u+.033,.531),(u+.033,.683)],'#A76A16',.004)
        b.path([(.083,-.03),(.005,.492),(0,.438),(0,0)],dark)
    elif part=='pod':
        b.clear(yellow)
        b.path(arc((-.02,.55),(.393,.734),(.519,.908),(1.02,.755))+[(1,1),(0,1)],dark)
        rhombus_type(b,.614,.393,.49,.263,dark)
        row(b,'Office 365|ELYSIUM|DigiPen|DEVIALET',.309,.793,.879,.06)
        b.path([(.897,-.04),(1,-.04),(1,1),(.932,.864)],dark)
        b.word(d.number,.949,.137,.073,.106,'fast',white,stretch=True)
        b.word('JACK',.939,.459,.113,.055,'black',white,angle=90,stretch=True)
        b.word('JONES',.967,.477,.123,.051,'black',white,angle=90,stretch=True)
    elif part=='tub':
        b.clear(yellow)
        b.path(arc((.008,.689),(.501,.727),(.54,.87),(1,1))+[(0,1)],dark)
        b.word('Computacenter',.157,.459,.205,.157,'regular',dark,stretch=True)
        b.word('(( • ))',.154,.248,.085,.134,'bold',dark,stretch=True)
        b.word('RICHARD MILLE',.794,.373,.161,.072,'bold',dark,stretch=True)
    elif part=='cockpit':
        b.clear(yellow)
        b.path([(0,.185),(.623,.146),(1,.236),(1,0),(0,0)],dark)
        b.word('K. MAGNUSSEN',.627,.25,.175,.064,'bold',dark)
    elif part=='nose':
        b.clear(yellow)
        b.word('RENAULT',.5,.196,1.623,.056,'bold',dark,angle=-90,stretch=True)
        panel_seams(b,(.383,.481))
        b.word(d.number,.5,.433,.622,.067,'fast',dark,stretch=True)
        b.word('TOTAL',.5,.531,.529,.042,'bold',dark,stretch=True)
        supplier(b,.5,.597,.616,.039,dark)
        b.word('EMC²',.5,.657,.603,.041,'bold',dark,stretch=True)
        diamond(b,.5,.85,.569,.086,dark)
        b.word('R.S.16',.5,.921,.264,.017,'fast',dark,stretch=True)
    elif part=='frontEnd':
        b.clear(dark)
        b.word('RENAULT',.457,.413,.721,.235,'bold',white,stretch=True)
    elif part in ('frontWing','frontFlap'):
        b.clear(CARBON)
    elif part=='rearEnd':
        b.clear(dark)
        b.word('Microsoft',.482,.403,.564,.113,'regular',white,stretch=True)
        b.word('Dynamics',.482,.541,.557,.113,'regular',white,stretch=True)
    elif part in ('flap','flapRear','rearWing'):
        rear(b,part,d,dark,yellow)
    else:
        return False
    return True


def works(b, part, d, c):
    early=d.year==2017
    latest=d.year==2020
    grey,yellow,white,dark=d.art['colors']
    if early:
        grey,yellow=yellow,grey
    if part in ('fin','cover'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(grey)
        if early:
            if part=='fin':
                b.clear(dark)
                b.path([(-.32,.077),(.806,.062),(.583,.204),(-.32,.129)],yellow)
                rs(b,.015,.427,.192,.128,yellow)
            b.word('MAPFRE',.883,.229,.186,.087,'black',white,stretch=True)
            tricolour(b,.879,.569,.058,.044,('#1D4793',white,'#DC1D31'))
        else:
            top=[(-.213,.701),(.167,.362),(.426,.16),(.913,.163)]
            pin(b,top,yellow,.054)
            if latest:
                pin(b,[(.561,.153),(.944,.16)],'#287BC2',.061)
            b.word(d.number,.224,.651,.151,.296,'fast',yellow,grey,outline=8,stretch=True)
        infinity(b,.661,.398,.156,.223,grey)
        b.word('I N F I N I T I',.656,.646,.299,.092,'regular',white,stretch=True)
        b.word('G3MII',.086,.824,.115,.071,'bold',white)
        if latest:
            b.word('RENAULT',.147,.943,.217,.071,'bold',dark,yellow,outline=19,stretch=True)
        if not early:
            b.word('ultimate',.886,.824,.137,.066,'fast',white,stretch=True)
    elif part=='deck':
        b.clear(grey)
        if early:
            b.path(arc((-.02,.041),(.359,.14),(.825,.108),(1,.157))+
                   [(1,.341),(.603,.269),(.292,.154)],yellow)
            edge(b,.361,.081,.294,.13)
            b.word('Bell & Ross',.943,.743,.108,.103,'regular',white)
        else:
            b.path([(-.024,.016),(.337,.023),(.342,.13),(.11,.223),(-.024,.146)],yellow)
            b.path([(.614,.056),(.749,.049),(.984,.022),(1,.224),(.621,.204)],yellow)
            if latest:
                b.path([(.876,.059),(1.02,.051),(1.02,1.03),(.933,1.02),(.904,.421)],yellow)
                b.word('Bell & Ross',.944,.565,.163,.107,'regular',dark,angle=-64,stretch=True)
                b.word('RENAULT',.192,.093,.162,.083,'bold',dark,stretch=True)
            edge(b,.477,.116,.257,.131)
        for i in range(6):
            u=.713+i*.024
            pin(b,[(u,.052),(u-.004,.197)],dark,.04)
    elif part=='pod':
        b.clear(grey)
        b.path(arc((0,.681),(.241,.917),(.623,.842),(1,.761))+[(1,1),(0,1)],dark)
        if early:
            b.path(arc((-.016,.516),(.431,.412),(.658,.14),(.96,.0))+
                   arc((.96,.0),(.715,.068),(.524,.328),(-.016,.428)),yellow)
            rhombus_type(b,.676,.458,.422,.224,white)
            b.path([(.913,0),(1,.027),(1,.966),(.958,.954),(.934,.65),(.88,.319)],yellow)
            b.word(d.number,.943,.172,.078,.099,'fast',dark,stretch=True)
            b.word('Computacenter',.946,.417,.088,.037,'regular',dark,stretch=True)
        else:
            if not latest:
                b.path(arc((0,.654),(.382,.771),(.592,.793),(.982,.762))+
                       [(.981,.829),(.61,.852),(.132,.689)],yellow)
                rhombus_type(b,.353,.437,.242,.105,white)
            else:
                b.path([(.828,0),(.957,0),(.952,.196),(.883,.242)],yellow)
                b.word('E-TECH',.326,.377,.223,.126,'black','#5B9AC1',stretch=True)
                b.word('HYBRID',.322,.484,.194,.072,'bold',white,stretch=True)
            rci(b,.718,.481,.296,.302)
            rs(b,.938,.319,.086,.053,yellow)
        if early:
            row(b,'SIEMENS|ELYSIUM|DigiPen',.43,.719,.901,.039)
        else:
            b.word('ELYSIUM',.567,.899,.079,.032,'bold',white,stretch=True)
    elif part=='cockpit':
        b.clear(grey)
        if early:
            b.word('ultimate',.383,.416,.231,.108,'fast',white,stretch=True)
            b.path([(.71,.99),(.967,.081),(1,.034),(1,1)],yellow)
        else:
            b.path([(0,.372),(.4,.414),(.743,.318),(1,0),(1,.318),(.327,.467),(0,.489)],yellow)
            b.word('ultimate',.234,.261,.195,.114,'fast',white,stretch=True)
    elif part=='tub':
        b.clear(yellow if early else dark)
        if early:
            b.path(arc((0,.778),(.429,.741),(.61,.968),(1,.924))+[(1,1),(0,1)],dark)
        else:
            b.path(arc((0,.226),(.198,.027),(.756,.146),(1,.839))+[(1,0),(0,0)],yellow)
            b.word('MAPFRE',.159,.367,.247,.199,'black',white,stretch=True)
            if latest:
                b.word('DUPONT',.087,.829,.127,.097,'bold',white,stretch=True)
    elif part=='sill':
        b.clear(dark)
        if early:
            b.word('SMP RACING',.48,.643,.716,.227,'fast',white,stretch=True)
        else:
            windows(b,.53,.618,.673,.208,white)
    elif part=='nose':
        b.clear(yellow)
        b.word('RENAULT',.5,.205,1.54,.052,'bold',dark,angle=-90,stretch=True)
        panel_seams(b,(.387,.483 if early else .511))
        b.word(d.number,.5,.538 if early else .451,.645,.067 if early else .078,
               'fast',dark,yellow,outline=5,stretch=True)
        if latest:
            b.word('DP WORLD',.5,.552,.572,.025,'black',dark,stretch=True)
        elif not early:
            b.word('RCI',.5,.552,.345,.034,'bold',dark,stretch=True)
        else:
            b.word('MAPFRE',.5,.598,.561,.021,'black',dark,stretch=True)
        windows(b,.5,.638 if early else .63,.577,.026,dark)
        supplier(b,.5,.681 if early else .594,.583,.031,dark)
        if not early:
            b.word('MAPFRE',.5,.682,.598,.024,'black',dark,stretch=True)
        castrol(b,.5,.747,.552,.039,False)
        diamond(b,.5,.85,.564 if latest else .58,.072 if latest else .088,dark)
        b.word('R.S.'+str(d.year)[2:],.5,.941,.24,.016,'fast',dark,stretch=True)
        if not early:
            tricolour(b,.5,.955,.149,.046,('#1553A5',white,'#EC2639'))
    elif part=='rearEnd':
        b.clear(grey)
        if not early:
            b.path([(.111,.004),(.957,0),(.869,.195),(.779,.218),(.714,.149),(.109,.123)],yellow)
        castrol(b,.477,.326,.716,.172)
        if latest:
            b.word('yahoo!',.592,.617,.459,.083,'bold',white)
    elif part=='frontEnd':
        b.clear(dark)
        if early:
            castrol(b,.444,.453,.648,.483)
        else:
            b.word('RENAULT' if latest else 'I N F I N I T I',.456,.445,.806,.227,'bold',white,stretch=True)
            b.path([(0,.831),(1,.777),(1,.978),(0,.928)],yellow)
    elif part in ('frontWing','frontFlap'):
        b.clear(CARBON)
        if latest and part=='frontFlap':
            b.word('DP WORLD',.509,.481,.781,.632,'bold',white,stretch=True)
    elif part in ('flap','flapRear','rearWing'):
        rear(b,part,d,dark,yellow)
    else:
        return False
    return True
