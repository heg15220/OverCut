"""Toyota TF104–TF109. Hand-shaped brush strokes follow each sidepod shoulder.

The TF104B, TF105B and TF106B are race evolutions. The blade trims, graphics
and brushwork are keyed to the selected variant rather than a base year skin.
"""
from livery import pin

from .marks import BLACK, WHITE, bib, bridgestone, container, letter, michelin, path, side
from .toyota import avex, bristles, denso, esso, karcher, panasonic
from .projection import Sail


# Edge of Panasonic field and lettering centre, width, height. Each value refers
# to the visible side view, with room at the top for the tapered deck cooling air.
PODS = {
    '2004-toyota-tf104':  (.395, .694, .561, .539, .309),
    '2004-toyota-tf104b': (.356, .671, .551, .559, .303),
    '2005-toyota-tf105b': (.27,  .667, .603, .522, .288),
    '2006-toyota-tf106b': (.346, .647, .628, .537, .292),
    '2007-toyota-tf107':  (.339, .658, .579, .574, .312),
    '2008-toyota-tf108':  (.223, .623, .541, .604, .299),
    '2009-toyota-tf109':  (.209, .627, .571, .576, .296),
}


def kddi(b,x,y,w,h,ink):
    letter(b,'KDDI',x,y,w,h,'black',ink)
    path(b,[(side(b,x,-.237*w),y+.61*h),(x,y-.012*h),(side(b,x,.131*w),y-.012*h)],'#EF8E24')


def bmc(b,x,y,w,h,ink):
    """Split diamond and joined lowercase bmcsoftware lettering."""
    for k in (-1,1):
        x1=side(b,x,-.478*w)
        path(b,[(x1,y),(side(b,x,-.38*w),y+k*.54*h),
                (side(b,x,-.39*w),y+k*.21*h)],ink)
    letter(b,'bmc',side(b,x,-.212*w),y,.313*w,.906*h,'bold',ink)
    letter(b,'software',side(b,x,.209*w),y,.532*w,.869*h,'thin',ink)


def twing(b,x,y,w,h,red):
    for k in (-1,1):
        path(b,[(x,y+.19*h),(x+.174*w*k,y-.179*h),(x+k*w*.49,y-.323*h),
                (x+k*.184*w,y-.033*h),(x,y+.471*h)],red)
    pin(b,[(x-.461*w,y-.481*h),(x-.147*w,y-.373*h),(x,y-.132*h),
           (x+.147*w,y-.373*h),(x+.461*w,y-.481*h)],red,.061*h)


def kingfisher(b,x,y,w,h,ink):
    letter(b,'FLY',x,y-h*.33,w*.218,h*.35,'serif',ink)
    letter(b,'KINGFISHER',x,y+h*.147,w,h*.548,'serif',ink)


def upper(b,p,d,c):
    year=d.year
    tf104=d.id.endswith('tf104')
    white,red,blue,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='fin' and year>2004 and 'finTrace' in d.form:
        b.clear(white)
        p,b='cover',Sail(b,d)
    if p=='pod':
        # The TF104 waist has red strokes on white above the lettering. On the
        # B-chassis the painted line is higher and meets the tighter undercut.
        a,x,y,w,h=PODS[d.id]
        b.clear(white)
        if year<=2005:
            path(b,[(0,0),(a+.072,0),(a-.053,.693),(0,.883)],red)
            bristles(b,(a+.08,.006),(a-.042,.721),(.127,.081),red,.012,21)
            bristles(b,(a+.05,.011),(a-.041,.711),(-.082,-.113),white,.012,22)
        if year==2004:
            edge=.888 if tf104 else .823
            path(b,[(edge-.376,.011),(edge-.05,.054),(edge-.101,.196),
                    (edge-.382,.214)],red)
            bristles(b,(edge-.092,.06),(edge-.106,.199),(.147,.022),red,.009,23)
            bristles(b,(edge-.368,.041),(edge-.356,.217),(-.124,-.031),red,.008,24)
        if year in (2005,2006,2007):
            drop={2005:.364,2006:.464,2007:.429}[year]
            path(b,[(0,0),(.999,.0),(.995,drop),(.744,drop-.122),
                    ((.483,drop-.123),(.24,drop+.041),(.0,drop-.049))],red)
            bristles(b,(.862,.087),(.734,drop-.139),(-.289,-.051),white,.012,27)
            if year==2005:
                denso(b,.872,.133,.179,.104,white)
        if year==2008:
            path(b,[(.412,.041),(.994,.012),(.938,.327),(.623,.269)],red)
            bristles(b,(.644,.051),(.709,.263),(-.28,-.056),red,.01,28)
        if year==2009:
            path(b,[(.297,.0),(1,.0),(1,.049),(.652,.173)],red)
            bristles(b,(.646,.014),(.604,.119),(-.252,.068),red,.009,30)
            path(b,[(.224,.0),(.734,.024),(.481,.068),(.266,.196),(.313,.114)],red)
            bristles(b,(.407,.029),(.411,.106),(-.167,.165),red,.014,33)
        panasonic(b,x,y,w,h,blue)
        if year<=2005:
            b.rect(0,.884,1,1,ink)
            letter(b,'www.toyota-f1.com',side(b,.668,-.141),.942,.238,.063,'regular',white)
            letter(b,'team  TOYOTA' if year==2004 else 'One Aim',side(b,.668,.065),.94,.131,.066,'italic',white)
            michelin(b,side(b,.668,.221),.941,.175,.064)
        if year in (2006,2007):
            b.rect(.001,.936,1,1,ink)
            letter(b,'www.toyota-f1.com',.634,.967,.204,.047,'regular',white)
    elif p=='deck':
        b.clear(white)
        if year==2004:
            i=.355 if tf104 else .412
            path(b,[(0,.0),(.957,.0),(.973,.424),(.641,.301),
                    (i,.348),(i-.105,.936),(.0,.992)],red)
            bristles(b,(i,.351),(i-.097,.943),(.141,-.021),red,.012,31)
            bristles(b,(.925,.226),(.919,.467),(-.408,-.039),red,.008,32)
            avex(b,.717,.149,.155,.132)
        else:
            edge={2005:.267,2006:.341,2007:.369,2008:.424,2009:.421}[year]
            path(b,[(edge,.0),(.866,.007),(1,.0),(1,.928),
                    ((.736,.874),(.48,.974),(edge,.72))],red)
            bristles(b,(edge,.0),(edge,.719),(-.273,.004),red,.008,year)
            bristles(b,(edge,.121),(edge+.004,.699),(.119,.132),white,.016,year+1)
            if year==2005:
                letter(b,'intel',.698,.623,.241,.179,'bold',white)
            if year==2007:
                kingfisher(b,.636,.646,.348,.179,white)
            if year==2009:
                for i in range(3):
                    path(b,[(.26,.444-.197*i),(.889,.452-.161*i),
                            (.597,.503-.176*i),(.73,.609-.194*i)],white)
        if year not in (2006,2007):
            denso(b,.909,.621,.156,.113,white if year>=2005 else red)
    elif p=='cover':
        b.clear(white)
        if year==2004:
            esso(b,.853,.232,.149,.17)
            denso(b,.606,.464,.353,.145,red)
            letter(b,'TOYOTA',.399,.733,.292,.106,'bold',red)
            path(b,[(.211,.894),(.683,.843),(.888,.823),(.961,1),(.1,1)],red)
            bristles(b,(.293,.921),(.374,.961),(.382,-.136),red,.039,37)
        elif year<2009:
            if year<2008:
                end={2005:.71,2006:.77,2007:.829}[year]
                path(b,[(end,0),(1,0),(1,.339),(end,.22)],red)
                bristles(b,(end,.0),(end+.023,.213),(-.134,-.076),red,.013,38)
            denso(b,.688,.429 if year<2008 else .299,.344,.165,red)
            tx=.418 if year<2007 else .476 if year==2007 else .569
            letter(b,'TOYOTA',tx,.654 if year<2008 else .617,.303,.139,'bold',red)
            path(b,[(.257,1),(.376,.826),(.824,.997)],red)
            bristles(b,(.372,.828),(.258,.994),(.327,-.02),red,.012,39)
        else:
            denso(b,.694,.301,.359,.176,red)
            letter(b,'TOYOTA',.502,.567,.341,.141,'bold',red)
            path(b,[(.0,.934),(.543,.95),(.813,.904),(.933,1),(.0,1)],red)
            bristles(b,(.777,.907),(.764,.983),(-.318,-.148),red,.013,42)
    elif p=='fin':
        b.clear(white)
        if year==2009:
            for j in range(3):
                path(b,[(.0,.77-.18*j),(.484,.867-.117*j),(.173,.839-.141*j)],red)
        elif year>=2005:
            path(b,[(.814,.0),(1,.0),(1,.403),(.905,.223)],red)


def forward(b,p,d,c):
    white,red,blue,ink=c['base'],c['second'],c['accent'],c['dark']
    year=d.year
    if p=='cockpit':
        b.clear(white)
        if year==2009:
            path(b,[(.61,1),(.812,.529),(.893,.112),(1.05,.072),(1,1)],red)
            bristles(b,(.819,.349),(.709,.87),(.169,.146),red,.008,46)
        if year<2009:
            path(b,[(0,.176),(.273,.321),(.769,1),(.0,1)],red)
            bristles(b,(.244,.284),(.751,.96),(.123,.045),red,.008,47)
            if year<=2005:
                avex(b,.233,.63,.184,.146)
            elif year<2008:
                letter(b,'EMC²',.632,.459,.139,.129,'serif',ink)
        else:
            letter(b,'toyota-f1.com',.438,.302,.288,.131,'regular',ink)
            twing(b,.153,.401,.12,.143,red)
    elif p=='sill':
        b.clear(white)
        if year==2004:
            path(b,[(0,.0),(.592,.0),(.492,.242),(.292,.421),(.3,.918),(.0,.949)],red)
            bristles(b,(.534,.088),(.309,.863),(.247,-.155),red,.008,94)
        elif year==2005:
            b.clear(red)
            path(b,[(0,.819),(1,.236),(1,1),(0,1)],ink)
        if year in (2006,2007):
            bridgestone(b,.449,.539,.529,.285,ink,white)
        if year>=2008:
            b.clear(ink)
    elif p=='tub':
        b.clear(white)
        if 2005<=year<=2006:
            # Red spray crosses the monocoque at Shanghai in 2005. The
            # revised TF106B wears the inverse, white-edged brush stroke.
            b.clear(white)
            a=.21 if year==2005 else .112
            path(b,[(0,.18),(.099,.31),(a,.61),(.341,.887),(.334,1),(.0,1)],red)
            bristles(b,(.032,.22),(a,.633),(.103,.107),red,.007,39)
            if year==2006: path(b,[(0,.748),(.239,.793),(.291,1),(0,1)],white)
        elif year<=2007:
            path(b,[(0,.422),(.194,.807),(.26,1),(0,1)],red)
            bristles(b,(.041,.51),(.218,.928),(.097,.119),red,.019,51)
        elif year==2009:
            path(b,[(0,.0),(.119,.014),(.371,.398),(.573,.902),(.0,1)],red)
            bristles(b,(.186,.175),(.273,.618),(-.259,-.228),white,.006,54,9)
            bristles(b,(.027,.049),(.037,.493),(.179,.127),white,.008,56)
        if year<2006:
            karcher(b,.147,.179,.176,.129,ink)
        line={2004:.487,2005:.519,2006:.492,2007:.415,2008:.529,2009:.471}[year]
        if year==2006:
            # At Interlagos the starboard stroke reaches beyond the
            # lower fin. On the other side it ends in front of the axle.
            end=.674 if b.left else .899
            path(b,[(line,.0),(end,.0),(end+.043,.932),(line+.082,1)],red)
            bristles(b,(line,.006),(line+.088,.903),(-.168,-.072),red,.012,105)
            bristles(b,(end+.002,.011),(end+.042,.861),(-.052,-.023),white,.009,106)
            esso(b,.892,.464,.065,.745)
            return
        path(b,[(line,.0),(.907,.0),(.859,.602),(.782,.944),(line+.12,1)],red)
        bristles(b,(line,.017),(line+.133,.94),(-.169,-.044),red,.011,55)
        bristles(b,(.912,0),(.843,.708),(-.138,-.041),white,.013,57)
        if year==2007: kingfisher(b,.727,.371,.12,.128,white)
    elif p=='nose':
        # Brush edge migrates towards the front axle between TF104 and TF109.
        near={2004:.336,2005:.373,2006:.511,2007:.425,2008:.519,2009:.452}[year]
        if year==2006:
            from .hinwil import intel
            b.clear(white)
            path(b,[(0,.49),(1,.468),(1,.681),(.166,.777),(.0,.906)],red)
            bristles(b,(0,.495),(1,.476),(.191,.048),white,.008,61)
            bristles(b,(.174,.775),(1,.681),(-.076,-.023),white,.007,67)
            panasonic(b,.501,.13,.714,.04,blue)
            letter(b,'TOYOTA',.501,.211,.645,.043,'bold',red)
            bib(b,d,.501,.537,.363,.045,'fast',white)
            letter(b,'MAGNETI',.498,.593,.426,.022,'fast',white)
            letter(b,'MARELLI',.499,.617,.426,.022,'fast',white)
            bridgestone(b,.501,.677,.339,.067,ink,white)
            intel(b,.504,.823,.622,.067,ink,white)
            esso(b,.501,.893,.571,.054)
            twing(b,.498,.946,.283,.025,red)
            letter(b,'TOYOTA',.498,.969,.316,.012,'bold',red)
            return
        far={2004:.885,2005:.851,2007:.864,2008:.819,2009:.864}[year]
        b.clear(white)
        path(b,[(0,near+.022),(1,near-.043),(1,far-.032),(0,far+.05)],red)
        bristles(b,(0,near+.037),(1,near-.018),(.32,.021),white,.009,61)
        bristles(b,(0,far+.048),(1,far-.037),(-.241,-.056),white,.012,67)
        panasonic(b,.501,.13,.714,.04,blue)
        letter(b,'TOYOTA',.501,.211,.645,.043,'bold',red)
        if year==2007:
            bib(b,d,.501,.516,.307,.045,'bold',white)
        elif year!=2008:
            bib(b,d,.501,near+.101,.572,.079,'fast',white)
        if year<2006:
            letter(b,'MAGNETI',.498,.551,.39,.021,'fast',white)
            letter(b,'MARELLI',.499,.574,.39,.02,'fast',white)
            letter(b,'intel',.5,.647,.471,.042,'bold',white)
            esso(b,.501,.754,.358,.049)
        elif year==2007:
            b.oval(.497,.611,.271,.049,white)
            b.oval(.497,.611,.244,.041,red)
            letter(b,'MAGNETI',.498,.593,.367,.022,'fast',white)
            letter(b,'MARELLI',.499,.624,.37,.021,'fast',white)
            letter(b,'B',.503,.756,.335,.072,'fast',ink,white)
            path(b,[(.352,.72),(.491,.72),(.32,.781)],white)
        elif year==2008:
            # Barcelona winter test, before the race number was applied.
            kddi(b,.497,.618,.611,.032,white)
            bridgestone(b,.498,.704,.395,.058,ink,white)
            bristles(b,(0,far+.041),(1,far-.038),(-.077,.058),red,.007,68,31)
        else:
            denso(b,.497,.315,.571,.037,red)
            kddi(b,.499,.638,.532,.035,white)
            bridgestone(b,.498,far-.106,.416,.059,ink,white)
        twing(b,.498,.93,.271,.029,red)
        letter(b,'TOYOTA',.498,.959,.294,.014,'bold',red)


def wings(b,p,d,c):
    white,red,blue,ink=c['base'],c['second'],c['accent'],c['dark']
    year=d.year
    if p=='frontWing':
        if year<=2007:
            b.clear(red)
            if year<=2005:
                u=side(b,.5,-.233)
                b.oval(u,.692,.084,.173,white)
                letter(b,'e',u,.692,.112,.216,'italic',red)
                letter(b,'EBBON',side(b,.5,.097),.611,.428,.134,'thin',white)
                letter(b,'DACS',side(b,.5,.07),.772,.366,.124,'thin',white)
            elif year==2007:
                letter(b,'EBBON-DACS',.461,.57,.72,.193,'bold',white)
            else:
                # TF106B. The central red keel is continuous under the
                # pair of white TF logos on the upper surface.
                pin(b,[(.012,.887),(.981,.879)],'#A41223',.043)
        else:
            b.clear(white)
            b.rect(0,.944,1,1,ink)
            if year==2009:
                # The red recessed section is on the car's right. The
                # left entry retains the bright lower skin in top view.
                if not b.left:
                    path(b,[(.0,.102),(.563,.139),(.959,.746),
                            (.996,.966),(.0,.966)],red)
                else:
                    pin(b,[(.119,.356),(.624,.45),(.997,.832)],red,.051)
    elif p=='rearLogo' and year in (2006,2007):
        # The TF106B and TF107 carry Denso on the red brow of the duct.
        b.clear(red)
        denso(b,.456,.504,.588,.689,white)
    elif p=='rearLogo' and year==2008:
        # Lettering follows the upper blade and stops at both ends of its
        # free-standing centre span. The mainplane stays plain white.
        b.clear(white)
        letter(b,'EBBON-DACS',.481,.777,.728,.173,'bold','#989EA5')
    elif p=='frontFlap':
        b.clear(white)
        if year==2007:
            panasonic(b,.498,.267,.778,.283,blue)
            letter(b,'TOYOTA',.482,.758,.677,.231,'bold',red)
        elif year==2006:
            letter(b,'TOYOTA',.425,.773,.575,.236,'bold',red)
        elif year<2008:
            if year==2004:
                kddi(b,.384,.295,.468,.378,ink)
            else:
                kddi(b,.495,.293,.483,.394,ink)
            letter(b,'TOYOTA',.499,.78,.653,.306,'bold',red)
        elif year==2008:
            panasonic(b,.492,.293,.719,.268,blue)
            letter(b,'TOYOTA',.486,.697,.664,.238,'bold',red)
        else:
            panasonic(b,.542,.26,.735,.317,blue)
            letter(b,'TOYOTA',.574,.741,.561,.244,'bold',red)
        return True
    elif p=='frontEnd':
        if year==2004:
            coat,font=(white,ink) if b.left else (red,white)
            b.clear(coat)
            if d.id.endswith('tf104b'):
                bmc(b,.446,.605,.535,.108,font)
            letter(b,'Time Inc.',.476,.787,.543,.18,'serif',font)
        elif year in (2005,2006):
            coat,font=(white,ink) if b.left else (red,white)
            b.clear(coat)
            bmc(b,.429,.579,.542,.103,font)
            letter(b,'Time Inc.',.445,.763,.576,.17,'serif',font)
        else:
            b.clear(white)
            panasonic(b,.423,.712,.684,.242,blue)
            if year==2007:
                letter(b,'Time Inc.',.271,.434,.359,.147,'serif',ink)
    elif p=='rearEnd':
        if year<=2005:
            b.clear(white)
            if year==2004:
                container(b,.462,.316,.439,.323,white,ink,.021)
                b.oval(.463,.248,.178,.068,ink)
                letter(b,'intel',.462,.251,.226,.083,'bold',white)
                letter(b,'inside',.464,.356,.261,.067,'thin',ink)
                letter(b,'PENTIUM 4',.462,.421,.319,.032,'narrow',ink)
            else:
                letter(b,'intel',.45,.306,.689,.198,'bold',ink)
            b.rect(0,.513,1,1,red)
            letter(b,'EMC²',.423,.671,.539,.111,'serif',white)
        if year in (2006,2007):
            b.clear(red)
            path(b,[(0,.207),(1,.062),(1,.489),(0,.655)],white)
            if year==2006:
                b.oval(.453,.331,.337,.165,ink)
                b.oval(.453,.331,.304,.144,white)
                letter(b,'intel',.461,.349,.441,.132,'bold',ink)
            else:
                kddi(b,.453,.336,.631,.118,ink)
            letter(b,'Time Inc.' if year==2007 else 'KDDI',.443,.093,.414,.061,'serif',white)
            letter(b,'EMC²',.433,.659,.56,.111,'serif',white)
        elif year>=2008:
            b.clear(white)
            letter(b,'TOYOTA',.471,.283,.789,.107,'bold',red)
            if year==2009:
                letter(b,'Today Tomorrow',.472,.398,.656,.049,'bold',ink)
            bristles(b,(.431,.742),(.36,.991),(.453,-.123),red,.017,79)
            path(b,[(0,.948),(.558,.822),(.432,1),(0,1)],red)
    elif p in ('flap','flapRear'):
        b.clear(white)
        panasonic(b,.5,.477,.924,.728,blue)


def toyota(b,p,d,c,l,alt):
    if p=='coverTop' and d.year in (2007,2008):
        b.clear(c['second'])
        if d.year==2007:
            kingfisher(b,.534,.474,.777,.478,c['base'])
    elif p=='coverTop' and d.year==2009:
        b.clear(c['base'])
        path(b,[(0,0),(1,0),(1,.277),(.681,.244),(.934,.314),(.367,.295),
                (.614,.252),(.009,.294)],c['second'])
        path(b,[(0,.507),(1,.536),(1,1),(0,1)],c['dark'])
        path(b,[(0,.654),(.498,.763),(.96,.961),(.27,.887)],c['second'])
    elif p in ('cover','fin','deck','pod'):
        upper(b,p,d,c)
    elif p in ('cockpit','sill','tub','nose'):
        forward(b,p,d,c)
    else:
        return wings(b,p,d,c)
