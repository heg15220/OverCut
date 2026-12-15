"""Early VF-23, Sakhir VF-24 and the dramatically different 2025 VF-25."""
from livery import pin
from paint.modern.haas_19 import tool
from paint.modern.kannapolis import crest, square
from paint.modern.marks import CARBON, PAPER, arc, haas, icon, playngo, usa, wash
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line

RED='#E01926'
DARK='#111319'


def transfer(b,x,y,w,h):
    """Circular arrow with two rounded terminals. Does not mirror across the car."""
    b.oval(x,y,w*.497,h*.5,RED)
    upper=arc((.184,.121),(-.012,.624),(.427,.638),(.659,.394))
    lower=arc((.624,.519),(.225,.885),(-.057,.603),(.081,.223))
    tip=[(.494,.413),(.45,.397),(.444,.357),(.473,.327),(.742,.302),(.79,.323),
         (.783,.384),(.687,.633),(.644,.664),(.603,.643),(.604,.608)]
    icon(b,x,y,w,h,(upper+tip+lower,),PAPER)


def vf_design(b,d):
    first=d.year==2023
    last=d.year==2025
    white,charcoal,red,dark=d.art['colors']
    if not last:
        white,charcoal=charcoal,white
    b.clear(charcoal)
    if b.layer=='cowl':
        if first:
            # Eight staggered strokes end the long white shoulder stripe.
            upper=arc((.43,.418),(.583,.343),(.819,.265),(1,.304))
            lower=arc((1,.379),(.77,.37),(.571,.406),(.398,.46))
            b.path(upper+lower,white)
            x=.427
            for i in range(7):
                w=.034-.0048*i
                z=.414+(.427-x)*.399
                b.path([(x,z),(x-w,z+w*.388),(x-w-.027,.494),(x-.026,.482)],white)
                x-=w+.011
            b.word(d.number,.184,.424,.079,.114,'fast',dark,white,outline=8,stretch=True)
            transfer(b,.455,.259,.143,.304)
            b.word('MoneyGram',.27,.259,.193,.068,'italic',white,stretch=True)
        else:
            if last:
                b.path([(.071,.33),(.283,.279),(.319,.444),(.076,.478)],white)
                pin(b,[(.107,.306),(.289,.273),(.325,.435)],red,.009)
            b.word(d.number,.219,.365,.122,.099,'fast',dark if last else white,stretch=True)
            transfer(b,.55,.149,.112,.233)
            # The physical disk belongs by the airbox on both sides.
            b.word('MoneyGram',.369,.198,.223,.072,'italic',white,angle=11,stretch=True)
            if not last:
                pin(b,arc((.13,.321),(.241,.279),(.417,.262),(.683,.257)),white,.0034)
        b.oval(.666,.19,.021,.045,red)
        b.oval(.666,.19,.018,.041,charcoal)
        b.word('E',.666,.19,.015,.045,'regular',white,stretch=True)
        return
    if first:
        a=arc((.308,.679),(.58,.627),(.72,.413),(1,.398))
        z=arc((1,.461),(.72,.49),(.568,.636),(.308,.683))
        b.path(a+z,white)
        pin(b,a,red,.009)
        haas(b,.683,.676,.474,.298,white,.202)
        pin(b,arc((.371,.889),(.576,.895),(.719,.883),(.831,.81)),white,.009)
    elif not last:
        a=arc((.347,.617),(.565,.417),(.827,.429),(.937,.392))
        top=arc((.414,.507),(.715,.281),(.924,.33),(1,.238))
        b.path(top+[(1,.163),(.896,.179),(.674,.234),(.45,.424)],white)
        pin(b,[(.672,.246),(.934,.176),(1,.146)],red,.012)
        pin(b,a,white,.006)
        haas(b,.661,.641,.482,.289,white,.251)
        pin(b,arc((.32,.865),(.597,.912),(.8,.752),(1,.756)),white,.013)
    else:
        shoulder=arc((.386,.704),(.581,.441),(.815,.335),(1,.294))
        bottom=arc((1,.722),(.826,.762),(.596,.894),(.433,.886))
        b.path(shoulder+bottom,white)
        pin(b,[(.379,.689),(.421,.882)]+bottom[::-1],red,.014)
        pin(b,arc((.476,.456),(.64,.328),(.837,.233),(1,.214)),red,.027)
        haas(b,.677,.627,.459,.335,charcoal,.314)
    b.word('alpinestars',.349,.538,.087,.024,'italic',white,stretch=True)


def orion(b,x,y,w,h):
    s=-1 if b.left else 1
    b.word('ORION',x-s*.18*w,y-.244*h,w*.614,h*.457,'fast',DARK,stretch=True)
    b.word('180',x+s*.318*w,y-.244*h,w*.348,h*.457,'fast',RED,stretch=True)
    b.word('I N S U R A N C E',x,y+.334*h,w*.934,h*.29,'bold',DARK,stretch=True)


def nose(b,d,white,red,dark):
    first=d.year==2023
    last=d.year==2025
    b.clear(white)
    for s in (-1,1):
        a=.5+.5*s
        ribbon=arc((.5+.424*s,0),(.5+.41*s,.157),(.5+.367*s,.658),(.5+.45*s,.968))
        b.path(ribbon+[(a,.99),(a,0)],red if first else white)
        if not first:
            pin(b,ribbon[:23 if last else 30],red,.0041)
    if first:
        b.path([(0,.824),(.5,.919),(1,.825),(1,1),(0,1)],red)
        transfer(b,.5,.246,.336,.067)
        square(b,.5,.363,.334,.064,red)
        b.word(d.number,.5,.49,.611,.099,'fast',dark,PAPER,outline=3,stretch=True)
        two_line(b,('HANTEC','MARKETS'),.5,.638,.615,.041,dark)
        b.word('PIRELLI',.5,.733,.49,.027,'black',dark,stretch=True)
        b.word('CHIPOTLE',.5,.801,.584,.019,'bold',dark,stretch=True)
        crest(b,.5,.935,.29,.052,red,white)
    else:
        end=.642 if last else .858
        panel=[(.17,.148),(.29,.181),(.71,.181),(.83,.148),(.907,end-.032),
               (.5,end),(.093,end-.032),(.17,.148)]
        b.path(panel,dark)
        pin(b,panel,red,.006)
        transfer(b,.5,.253,.336,.064)
        b.word(d.number,.5,.376 if last else .415,.628,.082,'fast',white,stretch=True)
        usa(b,.5,.451 if last else .534,.446,.033)
        square(b,.5,.52 if last else .604,.329,.064,red)
        b.word('Haas Automation',.5,.593 if last else .674,.558,.013,'italic',white,stretch=True)
        if last:
            b.word('ZOOMEX',.5,.676,.556,.023,'black',dark,stretch=True)
            orion(b,.5,.745,.558,.037)
            two_line(b,('HANTEC','MARKETS'),.5,.812,.532,.035,dark)
            transfer(b,.5,.912,.354,.058)
        else:
            b.word('PIRELLI',.5,.716,.509,.019,'black',white,stretch=True)
            b.word('HANTEC',.5,.767,.571,.018,'bold',white,stretch=True)
            crest(b,.5,.918,.339,.067,white,red)
    nose_hardware(b,.32)
    nose_hardware(b,.566 if first else .49 if last else .477)
    air_inlet(b,.5,.98,.202)


def gazoo(b):
    b.clear(PAPER)
    # Black junctions and a small GR block on the white insert.
    b.rect(0,0,.046,1,DARK)
    b.rect(.949,0,1,1,DARK)
    icon(b,.141,.49,.154,.715,(((.067,0),(.563,0),(.47,1),(-.023,1)),),DARK)
    icon(b,.141,.49,.154,.715,(((.563,0),(1.063,0),(.97,1),(.47,1)),),RED)
    b.word('GR',.141,.51,.127,.533,'fast',PAPER,stretch=True)
    b.word('TOYOTA',.374,.535,.243,.39,'fast',DARK,stretch=True)
    b.word('G',.527,.535,.042,.39,'fast',DARK,stretch=True)
    b.word('AZOO',.636,.535,.168,.39,'fast',DARK,stretch=True)
    b.word('R',.761,.535,.039,.386,'fast',RED,stretch=True)
    b.word('acing',.861,.578,.154,.308,'fast',DARK,stretch=True)


def money(b,part,d,c):
    first=d.year==2023
    last=d.year==2025
    white,charcoal,red,dark=d.art['colors']
    if not last:
        white,charcoal=charcoal,white
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,vf_design)
    elif part=='nose':
        nose(b,d,white,red,dark)
    elif part=='cockpit':
        b.clear(charcoal)
        b.path([(0,.091),(.24,.148),(.452,.228),(.84,.266),(1,.127),(1,1),
                (0,.986 if first else .293)],white if first or last else dark)
        if d.year==2024:
            b.rect(.051,.287,.322,.52,white)
            b.rect(.055,.302,.317,.506,'#A62127')
            b.word('CHIPOTLE',.186,.398,.224,.117,'bold',white,stretch=True)
        elif last:
            orion(b,.791,.387,.229,.137)
    elif part=='tub':
        b.clear(dark if first else white)
        if first:
            b.path([(0,0),(1,0),(1,.193),(.172,.092),(0,.149)],white)
            pin(b,[(0,.149),(.172,.092),(1,.193)],red,.029)
        else:
            line=arc((0,.441),(.342,.312),(.602,.561),(1,.763))
            b.path(line+[(1,1),(0,1)],charcoal)
            pin(b,line,red if last else dark,.053)
            pin(b,arc((0,.047),(.279,.11),(.511,.074),(.916,.065)),red,.019)
            if last:
                orion(b,.177,.201,.163,.119)
        b.oval(.748,.371,.038,.113,PAPER)
        b.word('FIA',.748,.37,.056,.099,'black',DARK,stretch=True)
    elif part=='frontEnd':
        b.clear(dark)
        if first:
            pin(b,[(0,.043),(.594,.035),(.772,.434),(.989,.962)],white,.046)
        elif last:
            b.path([(0,.024),(.493,.043),(.934,.936),(0,.818)],white)
            pin(b,[(0,.036),(.514,.049),(.954,.924)],red,.079)
        else:
            lip=arc((0,.602),(.287,.638),(.603,.934),(1,.821))
            b.path([(0,0),(1,0)]+lip[::-1],white)
            pin(b,lip,red,.071)
        tool(b,.307 if last else .358,.249 if last else .276,
             .465 if last else .543,.182 if last else .2,red)
    elif part=='rearEnd':
        b.clear(charcoal)
        if not first:
            edge=[(.028,.171),(.654,.148),(.812,.391),(.639,.531),(.047,.479)]
            b.path(edge,white)
            pin(b,edge[2:],red,.024)
            if last:
                playngo(b,.364,.266,.552,.093)
        else:
            pin(b,[(0,.287),(.338,.34),(.752,.322)],white,.024)
    elif part=='frontFlap':
        wash(b,[(0,'#AE141F'),(.128,red),(.84,red),(1,'#C21221')])
        # A single word across the car, with the nose between y and G.
        # The descender reaches further down the second element.
        inner=.891 if first else .915 if last else .867
        edge=.061 if first else .093 if last else .115
        b.rect(0,0,edge,1,dark)
        b.rect(inner,0,1,1,dark)
        b.word('Gram' if b.left else 'Money',.5*(inner+edge),
               .488 if b.left else .548,inner-edge-.029,.471 if b.left else .598,
               'bold',white,stretch=True)
    elif part=='frontWing':
        b.clear(dark)
        if last:
            # Two tapering wedges, separated by the visible carbon seam.
            b.path([(.026,.078),(.092,.565),(.753,.902),(.061,.731)],white)
            b.path([(.027,.691),(.074,.801),(.971,.979),(.048,.93)],red)
        else:
            if first:
                b.rect(0,.906,1,.946,white)
            transfer(b,.91,.703,.087,.372)
    elif part=='rearWing':
        b.clear(red)
        b.rect(0,.614,1,1,charcoal)
    elif part=='flap':
        b.clear(red)
        haas(b,.491,.504,.855,.868,white)
    elif part=='flapRear':
        if last:
            gazoo(b)
        else:
            b.clear(charcoal)
            if first:
                from paint.modern.haas_19 import stencil
                stencil(b,.49,.527,.853,.793,white)
            else:
                transfer(b,.146,.489,.09,.687)
                b.word('MoneyGram',.55,.489,.684,.718,'italic',white,stretch=True)
    else:
        return False
    return True
