"""Super Aguri, from the A23 conversion to the SA07.

The SA05 side inscription is drawn as strokes. The SA07 emblem is laid out
with two opposed dragons and a circular lettering band. No Japanese font or
third-party decal files are needed on the Blender host.
"""

from math import cos, pi, radians, sin

from livery import pin

from .marks import (
    BLACK, RED, WHITE, bib, bridgestone, container, letter, panel_text, path, side,
)
from .projection import Sail


def flame(b,x,y,w,h,ink):
    def at(a,z):
        return side(b,x,(a-.5)*w),y+(z-.5)*h
    path(b,[at(.014,.696),(at(.034,.49),at(.118,.287),at(.36,.149)),
            (at(.232,.28),at(.143,.641),at(.483,.448)),
            (at(.212,.301),at(.598,.087),at(.858,.011)),
            (at(.693,.121),at(.603,.306),at(.999,.129)),at(.742,.471),
            (at(.924,.408),at(.982,.577),at(.656,.876)),at(.396,.98),
            (at(.779,.67),at(.669,.598),at(.433,.76)),
            (at(.209,.918),at(.027,.897),at(.014,.696))],ink)


def aguri(b,x,y,w,h,ink):
    flame(b,side(b,x,.257*w),y,.448*w,.964*h,ink)
    for k,text in enumerate(('SUPER','AGURI','F1 Team')):
        letter(b,text,side(b,x,-.246*w),y+h*(k-1)*.274,w*.417,h*.192,
               'bold' if k<2 else 'regular',ink)


def aderans(b,x,y,w,h,ink):
    # アデランス, five independent kana, including the dakuten.
    kana=(
        (((1,2),(19,2),(17,8),(13,11)),((10,5),(10,9),(9,14),(6,17),(3,18))),
        (((2,3),(13,3)),((1,9),(18,9)),((11,9),(11,12),(9,16),(4,18)),
         ((14,.1),(16,4)),((17,.1),(19,4))),
        (((3,3),(17,3)),((1.5,8),(18,8),(17,12),(14,16),(10,18),(4,18))),
        (((1,3),(8,6)),((2,18),(8,17),(13,14),(16,9),(18,4))),
        (((2,3),(16,3),(14,8),(11,12),(6,16),(1,18)),((11,11),(18,18))),
    )
    for k,letterform in enumerate(kana):
        for line in letterform:
            pin(b,[(side(b,x,((k+a/20)/5-.5)*w),y+(v/20-.5)*h) for a,v in line],ink,.166*h)


def asahi(b,x,y,w,h):
    """朝日ソーラー, as on the early SA05 turning vane."""
    container(b,x,y,w,h,'#8C1830')
    glyphs=(
        (((1,3),(10,3)),((5,1),(5,5)),((1,6),(10,6),(10,13),(1,13),(1,6)),
         ((1,9),(10,9)),((1,16),(10,16)),((5,13),(5,19)),
         ((10,19),(13,14),(13,2),(19,2),(19,19),(16,19)),((13,7),(19,7)),((13,12),(19,12))),
        (((3,19),(3,2),(17,2),(17,19)),((3,10),(17,10)),((3,17),(17,17))),
        (((2,3),(6,10)),((17,2),(16,8),(13,14),(8,17),(4,18))),
        (((1,10),(19,10)),),
        (((3,3),(17,3)),((1,8),(18,8),(16,13),(12,17),(5,19))),
        (((1,10),(19,10)),),
    )
    for k,glyph in enumerate(glyphs):
        for stroke in glyph:
            pin(b,[(side(b,x,((k+a/20)/6-.5)*w*.879),y+(v/20-.5)*h*.79)
                   for a,v in stroke],WHITE,.101*h)


def united(b,x,y,w,h,red):
    b.oval(x,y,.505*w,.505*h,red)
    b.oval(x,y,.475*w,.475*h,WHITE)
    b.oval(x,y,.209*w,.209*h,red)
    b.oval(x,y,.198*w,.198*h,WHITE)
    for sign in (-1,1):
        def at(a,z):
            return side(b,x,a*sign*w),y+z*h
        # The two dragon silhouettes and their serrated dorsal scales.
        path(b,[at(.01,-.432),(at(.211,-.444),at(.458,-.277),at(.424,.071)),
                (at(.396,.496),at(.002,.471),at(.024,.319)),
                (at(.051,.265),at(.116,.271),at(.198,.293)),at(.133,.306),
                at(.196,.327),(at(.092,.358),at(.136,.41),at(.284,.245)),
                (at(.385,.111),at(.405,-.265),at(.176,-.266)),at(.19,-.242),
                at(.099,-.278),at(.112,-.304),at(.035,-.349),at(.14,-.342)],red)
        b.oval(*at(.119,-.314),.02*w,.009*h,WHITE)
        for k in range(19):
            a=pi*(k-10)*.024
            u=.452*cos(a)
            v=.451*sin(a)
            b.path([at(.87*u,.946*v),at(u,v-.012),at(.892*u,.897*v+.028)],red)
        def rotate(a,z):
            return side(b,x,sign*a*w),y+sign*z*h
        path(b,[rotate(0,.0),(rotate(.094,-.119),rotate(.207,-.093),rotate(.182,.063)),
                rotate(.159,.113),(rotate(.083,.068),rotate(.036,.122),rotate(0,0))],red)
    if w*b.w<100:
        return
    line='SS UNITED GROUP OIL GAS CO. LTD.'
    n=len(line)
    for k,ch in enumerate(line):
        if ch==' ':
            continue
        a=radians(-84+338*k/n)
        u=side(b,x,.244*w*sin(a))
        v=y-.244*h*cos(a)
        letter(b,ch,u,v,.039*w,.058*h,'serif',red,angle=a*180/pi if b.left else -a*180/pi)


def kingz(b,x,y,w,h):
    letter(b,'SAMANTHA KINGZ',x,y-.171*h,w,.581*h,'black','#1C2840')
    letter(b,'by Samantha Thavasa',x,y+.319*h,w*.721,h*.198,'regular','#4694BC')


def sa05(b,p,d,c,l,alt):
    white,red,ink=c['base'],c['second'],c['dark']
    if p=='pod':
        b.clear(white)
        path(b,[(.521,-.05),(.637,-.021),((.91,.191),(.832,.83),(.546,.829)),
                ((.664,.803),(.765,.274),(.521,-.05))],ink)
        path(b,[(.5,-.05),(.665,-.021),((.876,.188),(.788,.79),(.568,.817)),
                ((.694,.682),(.716,.236),(.5,-.05))],red)
        path(b,[(.0,.759),(.397,.84),(.911,.948),(.0,.926)],'#B9B8B8')
        letter(b,'NGK',.479,.873,.093,.063,'bold',red)
        bridgestone(b,.716,.873,.229,.064,ink)
    elif p=='deck':
        b.clear(white)
        path(b,[(.502,1),((.714,.711),(.631,.213),(.435,.034)),
                ((.664,.066),(.897,.542),(.651,1))],red)
        path(b,[(.512,.995),(.56,.772),(.591,.954)],ink)
        pin(b,[(.008,.1),(.411,.182),(.667,.377)],'#BFBCC3',.014)
    elif p in ('cover','fin'):
        b.clear(white)
        if p=='fin':
            b=Sail(b,d)
        path(b,[(.628,.412),((.879,.342),(.819,.677),(.45,.658)),
                ((.902,.814),(.916,.306),(.665,.121)),(.492,.136)],ink)
        path(b,[(.624,.414),((.836,.303),(.829,.62),(.478,.665)),
                ((.873,.776),(.925,.259),(.646,.121)),(.412,.173)],red)
        kingz(b,.603,.497,.381,.139)
        letter(b,'HONDA',.362,.738,.279,.119,'serif','#A0212C')
        b.oval(.827,.654,.024,.049,red)
        b.oval(.827,.654,.02,.042,white)
        letter(b,'E',.827,.654,.021,.054,'bold',red)
    elif p=='cockpit':
        b.clear(white)
        path(b,[(.0,.056),(.857,.456),(.994,.163),(1,.384),
                (.331,.516),(.0,.223)],red)
    elif p=='tub':
        b.clear(white)
        path(b,[(.0,.0),(.716,.0),(.91,.068),(.955,.249),(.625,.124),(.005,.159)],red)
        path(b,[(.015,.818),((.331,.32),(.664,.18),(.911,.588)),
                ((.497,.387),(.389,.237),(.015,.818))],ink)
        path(b,[(.116,.617),((.461,.148),(.796,.188),(.931,.531)),
                ((.654,.375),(.412,.303),(.116,.617))],red)
        aderans(b,.126,.284,.188,.14,'#B22526')
    elif p=='sill':
        b.clear(white)
        asahi(b,.688,.259,.446,.202)
        letter(b,'TAKATA',.524,.563,.361,.134,'bold','#11492C')
        pin(b,[(.012,.81),(.933,.853)],'#A9A9AA',.023)
    elif p=='nose':
        b.clear(white)
        for e,ink1 in ((.443,ink),(.419,red)):
            path(b,[(.5-e,-.02),(.5-.354,.486),(.5-.342,.889),
                    ((.178,.997),(.841,.997),(.837,.889)),(.85,.486),(.5+e,-.02)],ink1)
        path(b,[(.139,-.04),(.197,.516),(.221,.795),
                ((.232,.877),(.768,.877),(.785,.795)),(.793,.535),(.862,-.04)],white)
        aguri(b,.5,.122,.558,.073,red)
        bib(b,d,.49,.347,.527,.077,'bold',red)
        letter(b,'B',.497,.688,.422,.079,'fast',ink)
        path(b,[(.31,.648),(.477,.648),(.273,.692)],red)
        flame(b,.499,.793,.239,.038,red)
    elif p=='frontWing':
        b.clear(white)
        aguri(b,.685,.767,.447,.228,ink)
    elif p=='frontFlap':
        # On the race wing the red treatment is a separate upper foil
        # carrying the flame and the name above the white flap.
        b.clear(red)
        flame(b,side(b,.492,-.183),.575,.363,.469,white)
        for k,name in enumerate(('SUPER','AGURI','F1 Team')):
            letter(b,name,side(b,.492,.185),.575+.122*(k-1),.341,.091,
                   'bold' if k<2 else 'regular',white)
        return True
    elif p=='rearEnd':
        b.clear(red)
        path(b,[(.0,.016),(.913,.076),(.812,.024),(.0,.0)],ink)
        bridgestone(b,.46,.213,.788,.094,ink,white)
        path(b,[(.0,.431),(.319,.603),(.438,.784),(.0,.919)],white)
        path(b,[(.0,.508),(.271,.64),(.328,.724),(.0,.778)],red)
    else:
        return tail(b,p,d,c)


def sa07(b,p,d,c,l,alt):
    white,red,deep,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(white)
        path(b,[(.0,.0),(.881,-.029),(.622,.116),(.537,.181),
                (.377,.233),(.0,.133)],red)
        path(b,[(.0,.023),(.517,.166),(.621,.45),(.363,.218),(.0,.192)],ink)
        path(b,[(.032,.591),(.486,.508),(.941,.294),(.617,.435)],red)
        # Roundel is moved just aft of the curved blade to keep the fine details visible.
        united(b,.798,.389,.211,.667,deep)
        letter(b,'S S   U N I T E D',.532,.751,.388,.115,'serif',deep)
        pin(b,[(.053,.832),(.416,.938),(.981,.963)],red,.011)
        bridgestone(b,.591,.876,.214,.058,ink)
    elif p=='deck':
        b.clear(white)
        path(b,[(0,0),(.642,.213),(.813,.862),(.0,.891)],red)
        path(b,[(.0,.631),(.709,.57),(.812,.632),(.0,.789)],ink)
        path(b,[(.081,.0),(.668,.188),(.573,.451),(.0,.057)],white)
        pin(b,[(.291,.946),(.76,.797),(.996,.787)],red,.014)
    elif p in ('cover','fin'):
        b.clear(white)
        if p=='fin':
            b=Sail(b,d)
        path(b,[(.201,.071),(1.143,-.03),(1.12,.41),(.42,.362)],ink)
        path(b,[(.237,.071),(1.143,-.03),(1.12,.377),(.419,.337)],red)
        letter(b,'SS UNITED',.743,.259,.346,.107,'serif',white)
        kingz(b,.645,.517,.352,.173)
        letter(b,'HONDA',.397,.727,.296,.127,'serif',deep)
        b.oval(.869,.629,.028,.058,red)
        b.oval(.869,.629,.023,.052,white)
        letter(b,'E',.869,.629,.027,.063,'bold',red)
    elif p=='coverTop':
        b.clear(red)
        path(b,[(.001,.0),(.429,.0),((.139,.258),(.144,.811),(.378,1)),(.0,1)],white)
        aguri(b,.593,.503,.601,.29,white)
    elif p=='cockpit':
        b.clear(white)
        path(b,[(.0,.434),(.529,.392),(.94,.081),(1,.051),(1,.179),
                (.426,.548),(.0,.58)],red)
        container(b,.435,.301,.178,.085,white,ink,.007)
        b.oval(.378,.305,.012,.026,red)
    elif p=='tub':
        b.clear(white)
        path(b,[(.0,.0),(.87,.0),(.871,.086),(.7,.058),(.0,.063)],red)
        path(b,[(.0,.476),(.41,.345),(.731,.031),(.878,.0),(.907,.521),
                (.612,.436),(.186,.619),(.0,.782)],ink)
        path(b,[(.0,.521),(.442,.358),(.744,.109),(.89,.07),(.896,.487),
                (.629,.379),(.166,.598),(.0,.767)],red)
        path(b,[(.85,.0),(1,.0),(1,1),(.921,1),(.853,.312)],red)
    elif p=='sill':
        b.clear(white)
        path(b,[(0,.192),(.981,.046),(.281,.285),(.0,.364)],ink)
        path(b,[(.0,.261),(.88,.09),(.341,.319),(.0,.428)],red)
        letter(b,'superaguri-f1.com',.521,.445,.618,.117,'regular',deep)
    elif p=='nose':
        b.clear(white)
        path(b,[(0,.0),(1,.0),(.87,.693),
                ((.824,.736),(.176,.736),(.13,.693))],red)
        path(b,[(0,.841),((.357,.863),(.643,.863),(1,.841)),(1,1),(0,1)],ink)
        path(b,[(0,.851),((.357,.875),(.643,.875),(1,.851)),(1,1),(0,1)],red)
        aguri(b,.495,.179,.623,.059,white)
        bib(b,d,.499,.553,.581,.063,'bold',white)
        bridgestone(b,.5,.789,.445,.051,ink)
        flame(b,.495,.902,.273,.026,white)
        letter(b,'SUPER AGURI',.499,.928,.427,.011,'bold',white)
    elif p=='frontWing':
        b.clear(white)
        pin(b,[(.004,.929),(.457,.838),(.999,.885)],red,.017)
        letter(b,'SS UNITED',.417,.75,.637,.116,'serif',red)
    elif p=='frontFlap':
        b.clear(white)
        pin(b,[(.001,.099),(.872,.048)],red,.032)
        united(b,.375,.541,.312,.712,deep)
        return True
    elif p=='rearEnd':
        b.clear(red)
        path(b,[(0,.0),(1,.0),(1,.219),(.477,.124),(.0,.179)],ink)
        bridgestone(b,.416,.31,.733,.081,ink,white)
        flame(b,.293,.573,.526,.197,white)
    elif p=='flap':
        panel_text(b,'SS UNITED',red,white,'serif',.819,.574)
    else:
        return tail(b,p,d,c)


def tail(b,p,d,c):
    if p=='frontEnd':
        b.clear(c['second'])
        if d.year==2006:
            aguri(b,.421,.612,.673,.379,WHITE)
        else:
            flame(b,.341,.589,.533,.492,WHITE)
    elif p in ('flap','flapRear'):
        b.clear(BLACK)
        letter(b,'HONDA',.498,.496,.861,.667,'serif',WHITE)
    elif p=='rearWing':
        b.clear(BLACK)
        pin(b,[(.112,.799),(.931,.842)],RED,.014)
