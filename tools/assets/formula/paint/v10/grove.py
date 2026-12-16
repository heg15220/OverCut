"""FW29 and FW31. Separate white/cyan masks and sponsor plans for both cars."""

from math import cos, sin, pi

from livery import pin

from .marks import (
    BLACK, RED, WHITE, bib, bridgestone, letter, panel_text, path, side,
)
from .projection import Sail
from .y2001 import att


def rbs(b,x,y,w,h,ink=WHITE):
    """Eight reflected arms of the daisy wheel."""
    u=side(b,x,-.365*w)
    for k in range(8):
        def at(a,z):
            t=k*pi/4
            return u+(a*cos(t)-z*sin(t))*w*.301,y+(a*sin(t)+z*cos(t))*h
        b.path([at(.117,-.004),at(.302,-.146),at(.462,-.113),at(.488,.0),
                at(.421,.118),at(.277,.124)],ink)
    letter(b,'RBS',side(b,x,.155*w),y,w*.688,h*.869,'bold',ink)


def oris(b,x,y,w,h,ink=WHITE,one=False):
    letter(b,'ORIS',x,y-h*.153,w,.567*h,'regular',ink)
    if one:
        letter(b,'SWISS WATCHES',x,y+h*.312,w*.925,.172*h,'regular',ink)
    else:
        for j,text in enumerate(('Swiss','Watches')):
            letter(b,text,side(b,x,-.153*w),y+h*(.269+j*.199),
                   (.359 if not j else .53)*w,.176*h,'regular',ink)


def airasia(b,x,y,w,h):
    letter(b,'airasia',x,y-h*.134,w,.688*h,'black',BLACK)
    letter(b,'.com',x,y+h*.382,w*.463,.309*h,'bold',BLACK)


def arrow(b,x,y,w,h,ink):
    """Counterweight above the narrow bulb on the FW31 nose."""
    b.oval(x,y,.481*w,.487*h,ink)
    b.oval(x,y,.448*w,.443*h,WHITE)
    letter(b,'W',x,y,.686*w,.583*h,'fast',ink)


def globe(b,x,y,w,h,ink):
    """Short ribbons on the white inboard end of the FW31's upper flap."""
    for row in range(-4,5):
        half=.5*w*(1-(row/4.61)**2)**.5
        top,foot=[],[]
        for i in range(29):
            u=(i-14)/14
            k=((1-u*u)*(.069+.008*row)+.022*u)
            point=side(b,x,u*half)
            height=y+h*(k+.102*row)
            top.append((point,height-h*(.021+.011*(1-u*u))))
            foot.append((point,height+h*.016))
        path(b,top+foot[::-1],ink)


def angola(b,ink,ground):
    """COCAN 2010. The striped ball sits under the energy drink panel."""
    u=side(b,.409,-.048)
    b.oval(u,.563,.107,.067,ink)
    for i in (-1,1):
        line=[]
        for k in range(22):
            t=(k-10.5)/10.5
            line.append((side(b,u,.11*t),.563+.038*t+.017*i+.014*(1-t*t)))
        pin(b,line,ground,.009)
    for dx,dy,r in ((.17,-.029,.026),(.208,.007,.013),(.17,.032,.016),(.222,-.021,.009)):
        b.oval(side(b,u,dx),.563+dy,r,r*.654,ink)
    letter(b,'COCAN2010',.413,.661,.389,.038,'bold',ink)
    letter(b,'ANGOLA',.414,.701,.233,.025,'regular',ink)


def panels(b,p,d,c):
    early=d.year==2007
    navy,white,sky=c['base'],c['second'],c['accent']
    b.clear(navy)
    if p=='pod':
        if early:
            path(b,[(.355,.0),(.998,.0),(.889,.081),
                    ((.722,.013),(.661,.157),(.501,.069))],sky)
            path(b,[(.49,.0),(.978,.0),(.669,.059),(.607,.103)],white)
            letter(b,'lenovo',.654,.418,.511,.32,'fast',white,angle=9)
        else:
            path(b,[(.318,.0),(.974,.0),(.813,.117),(.779,.132),(.651,.11)],sky)
            path(b,[(.379,.0),(.955,.0),(.832,.047),(.625,.089)],white)
            path(b,[(.044,.853),(.433,.867),(.932,.864),(.756,.979),(.186,.91)],'#253A61')
            letter(b,'PHILIPS',.696,.441,.453,.237,'black',white)
            bridgestone(b,.327,.704,.155,.066,white)
    elif p=='deck':
        if early:
            path(b,[(.317,.426),((.375,.075),(.815,.135),(.994,.823)),
                    ((.967,.258),(.524,.003),(.196,.209))],sky)
            path(b,[(.341,.0),(.999,.0),(.999,.683),
                    ((.673,.164),(.409,.321),(.241,.441))],white)
            rbs(b,.861,.713,.22,.186)
        else:
            path(b,[(.0,.0),(1,.0),(1,.812),((.827,.69),(.741,.181),(.104,.386))],sky)
            path(b,[(.0,.0),(1,.0),(1,.71),((.812,.601),(.739,.136),(.107,.347))],white)
            letter(b,'randstad',.767,.281,.191,.11,'regular',navy)
            # Green Flag is on the roll of the FW31's white brow.
            b.rect(.531,.799,1.,1.,white)
            letter(b,'Green Flag',side(b,.764,-.024),.905,.229,.101,'serif',navy)
            u=side(b,.764,.111)
            path(b,[(u,.85),(side(b,u,.052),.865),(side(b,u,.059),.926),
                    (side(b,u,.018),.931),(side(b,u,.009),.963),(u,.949)],navy)
    elif p in ('cover','fin'):
        if p=='fin':
            b=Sail(b,d)
        if early:
            line=[(.436,-.04),(.788,.312),(.892,.391),(1.029,.471)]
            path(b,line+[(1.038,-.049)],sky)
            path(b,[(.474,-.047),(.769,.247),(.904,.361),(1.041,.411),
                    (1.14,-.024)],white)
            rbs(b,.599,.465,.454,.326)
            path(b,[(.157,.792),(.281,.797),(.412,1.034),(.331,1.011)],'#263052')
        else:
            path(b,[(-.037,.812),(.124,.563),(.531,.042),(.998,.0),
                    (.495,.118),(.178,.643)],sky)
            path(b,[(.211,-.01),(1.17,-.03),(1.071,.379),
                    ((.807,.238),(.823,.194),(.747,.213)),(.56,.069)],white)
            path(b,[(.411,.089),(.57,.118),(.786,.258),(.549,.184)],sky)
            rbs(b,.592,.479,.423,.318)
            letter(b,'P O W E R E D   B Y   T O Y O T A',.516,.765,.401,.048,'bold',white)
        b.oval(.817,.703,.023,.056,RED)
        b.oval(.817,.703,.018,.046,navy)
        letter(b,'E',.817,.703,.021,.046,'bold',white)
    elif p=='cockpit':
        b.clear(white)
        if not early:
            path(b,[(.231,.984),(.424,.761),(.768,.337),(.991,.269),(1,1)],navy)
        text='REUTERS' if early else 'randstad'
        letter(b,text,.414,.491,.261,.119,'bold' if early else 'regular',navy)
        if early:
            b.oval(side(b,.414,.165),.49,.026,.072,navy)
            b.oval(side(b,.414,.165),.49,.017,.041,white)
        pin(b,[(.0,.903),(.589,.876),(.832,.718)],sky,.016)
    elif p=='tub':
        if early:
            path(b,[(.0,.0),(.991,.0),(.996,.694),(.911,.561),
                    ((.799,.013),(.173,.15),(.0,.105))],sky)
            path(b,[(.0,.0),(.99,.0),(.998,.604),(.883,.438),
                    ((.72,.026),(.183,.091),(.0,.062))],white)
            letter(b,'PETROBRAS',.121,.339,.208,.124,'fast',white)
            letter(b,'LUBRAX',.12,.493,.144,.097,'fast',white)
        else:
            path(b,[(.0,.0),(.998,.0),(.984,.59),
                    ((.912,.281),(.617,.082),(.0,.121))],sky)
            path(b,[(.0,.0),(.997,.0),(.99,.52),
                    ((.896,.215),(.739,.071),(.0,.101))],white)
    elif p=='sill':
        if early:
            b.clear(white)
            airasia(b,.705,.395,.399,.412)
        else:
            b.clear('#17191D')


def nose(b,d,c):
    early=d.year==2007
    navy,white,sky=c['base'],c['second'],c['accent']
    b.clear(white if early else navy)
    for s in (-1,1):
        a=.464 if early else .404
        pin(b,[(.5+s*a,-.014),(.5+s*.437,.414),(.5+s*.407,.84),
               (.5+s*.361,.917)],sky if early else white,.006)
    if early:
        letter(b,'PHILIPS',.495,.133,.672,.035,'black',navy)
        letter(b,'PETROBRAS',.496,.251,.643,.029,'fast',navy)
        letter(b,'LUBRAX',.495,.301,.47,.029,'fast',navy)
        letter(b,'REUTERS',.497,.428,.534,.03,'regular',navy)
        bridgestone(b,.497,.531,.674,.031,navy)
        bib(b,d,.507,.661,.456,.082,'regular',navy)
        bridgestone(b,.502,.819,.567,.057,BLACK)
        arrow(b,.499,.921,.391,.027,navy)
        letter(b,'WILLIAMS F1',.498,.941,.343,.006,'black',navy)
    else:
        path(b,[(0,0),(1,0),(.938,.151),(.497,.207),(.09,.144)],white)
        letter(b,'randstad',.495,.087,.614,.029,'regular',navy)
        bib(b,d,.501,.354,.431,.056,'regular',white)
        path(b,[(.178,.481),(.296,.467),(.479,.429),(.631,.451),(.797,.446),
                (.659,.471),(.537,.457),(.595,.481)],white)
        letter(b,'Ridge',.425,.501,.438,.032,'serif',white)
        letter(b,'Solutions',.737,.501,.167,.012,'regular',white)
        letter(b,'PHILIPS',.497,.578,.581,.026,'black',white)
        for k in range(3):
            for i in range(22):
                a=i*.285+.8*k
                x=.5+(.071+.013*k)*cos(a)
                y=.661+(.012+.002*k)*sin(a)
                b.oval(x,y,.006,.001,white)
        letter(b,'THOMSON',.502,.707,.536,.021,'bold',white)
        letter(b,'REUTERS',.502,.733,.53,.021,'bold',white)
        bridgestone(b,.501,.834,.335,.059,BLACK,white)
        arrow(b,.5,.939,.127,.022,white)


def williams(b,p,d,c,l,alt):
    early=d.year==2007
    navy,white,sky=c['base'],c['second'],c['accent']
    if p=='nose':
        nose(b,d,c)
    elif p=='coverTop' and not early:
        b.clear(navy)
        letter(b,'B',.509,.471,.517,.406,'fast',BLACK,white,outline=8)
        path(b,[(.276,.276),(.473,.276),(.245,.518)],RED)
    elif p=='frontEnd':
        b.clear(navy)
        if early:
            path(b,[(.421,.0),(.99,.0),(.913,.563),(.688,.314)],sky)
            oris(b,.405,.619,.572,.398,one=True)
        else:
            # The white roundel sits just forward of the cheek's notch.
            letter(b,'ORIS',.777,.306,.381,.258,'regular',white)
            pin(b,[(.696,.512),(.943,.511)],'#677C94',.015)
            letter(b,'Swiss',.848,.636,.146,.114,'regular',white)
            letter(b,'Watches',.818,.793,.206,.132,'regular',white)
    elif p=='frontWing':
        b.clear(navy if early else '#11131A')
        if not early:
            pin(b,[(.0,.889),(.553,.938),(.996,.946)],'#424755',.019)
    elif p=='rearLogo' and early:
        # The Monza package carries the globe on both ears of the bridge.
        b.clear(navy)
        att(b,.494,.533,.787,.526,company='at&t')
    elif p=='rearLogo':
        # Non-rotating front brake shroud. The mark follows the negative
        # space in the slit, not the central locknut or the spokes.
        b.clear('#17191D')
        path(b,[(.475,.148),(.5,.041),(.525,.148)],white)
        letter(b,'RAYS',.499,.316,.291,.153,'fast',white)
    elif p=='frontFlap' and not early:
        b.clear(white)
        globe(b,.777,.219,.157,.381,navy)
        pin(b,[(0,.571),(.626,.529),(1,.51)],'#1B2032',.064)
        letter(b,'at&t',.712,.775,.246,.197,'regular',navy)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        if early:
            att(b,.456,.231,.847,.159,company='at&t')
            letter(b,'AirAsia',.364,.493,.597,.152,'elegant',white)
            path(b,[(.003,.846),(.616,.786),(.187,.954)],sky)
        else:
            letter(b,'HELL',side(b,.444,-.092),.27,.593,.147,'serif',white)
            u=side(b,.444,.318)
            b.oval(u,.269,.092,.057,white)
            path(b,[(u-.09,.206),(u-.011,.255),(u-.119,.267)],white)
            letter(b,'ENERGY DRINK',.46,.394,.791,.048,'bold',white)
            angola(b,white,navy)
    elif p=='flap':
        panel_text(b,'lenovo' if early else 'PHILIPS',navy,white,
                   'fast' if early else 'black',.83,.632)
    elif p=='flapRear':
        if early:
            panel_text(b,'attwilliams.com',navy,white,'regular',.842,.574)
        else:
            b.clear(navy)
            letter(b,'AirAsia',side(b,.505,-.103),.514,.652,.698,'elegant',white,
                   '#C82F3A',angle=4,outline=3)
            letter(b,'.com',side(b,.505,.313),.514,.214,.331,'italic',white,
                   '#C82F3A',angle=4,outline=3)
    else:
        panels(b,p,d,c)
