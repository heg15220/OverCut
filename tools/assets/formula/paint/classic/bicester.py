"""CG911. El CG911C es un estudio de las modificaciones sobre el B de 1992."""
from paint.classic.craft import text, field, hardware, circle_e, flag_name
from paint.classic.marks import IVORY, RED, gy, bp, leyton, number


def house(b,p,d,c):
    mint,green,yellow,black=d.art['colors']
    if p=='pod':
        b.clear(mint)
        leyton(b,.367,.544,.338,.406)
        b.rect(.016,.966,.998,1,black)
    elif p=='cover':
        b.clear(mint)
        field(b,[(0,.582),(.294,.685),(.7,.718),(1,.728)],green,True)
        bp(b,.819,.37,.172,.315)
    elif p=='tub':
        b.clear(mint)
        gy(b,.183,.73,.208,.082,black)
        text(b,'BBS',.159,.591,.11,.053,black,'fast')
        b.path([(.795,.039),(1,0),(1,1),(.746,.978)],green)
    elif p=='cockpit':
        b.clear(mint)
        flag_name(b,'M. GUGELMIN',('#109C5D',yellow,'#134087'),.627,.489,.257,.061,black)
    elif p=='nose':
        b.clear(mint)
        text(b,'LEYTON HOUSE',.502,.39,2.194,.114,black,'narrow',90,IVORY,3)
        b.path([(0,.623),(.501,.588),(1,.621),(1,1),(0,1)],green)
        bp(b,.501,.744,.712,.159)
        b.oval(.501,.944,.101,.017,IVORY)
    elif p=='frontWing':
        b.clear(black)
        number(b,d.number,.119,.69,.204,.343,black,'narrow',IVORY,5)
    elif p=='frontEnd':
        b.clear(mint)
        b.rect(0,.886,1,.957,black)
        text(b,'PERDIGÃO',.416,.63,.604,.139,black,'bold')
    elif p=='rearEnd':
        b.clear(mint)
        b.rect(0,0,1,.349,green)
        bp(b,.287,.178,.282,.192)
        number(b,d.number,.446,.641,.416,.234,black,'narrow',IVORY,3)
    elif p in ('flap','flapRear'):
        b.clear(black)
        text(b,'L E Y T O N   H O U S E',.5,.498,.752,.526,IVORY,'fast')
        for x in (.064,.936):
            b.rect(x-.054,0,x+.054,1,green)
            bp(b,x,.481,.083,.614)


def march(b,p,d,c):
    aqua,blue,white,black=d.art['colors']
    study=d.year==1993
    if p in ('pod','cover','cockpit','deck','tub','nose','rearEnd'):
        b.clear(aqua)
    if p=='pod':
        b.rect(.005,.94,.984,1,black)
        for t in (.201,.319,.375,.652,.736,.801,.897):
            hardware(b,t,.879,.008,.024)
    elif p=='deck':
        for x in (.196,.441,.686,.846):
            hardware(b,x,.886,.009,.023)
    elif p=='cover':
        if not study:
            for x in (.713,.792,.871):
                b.rect(x,0,x+.031,.035,black)
            text(b,'IBA',.757,.342,.254,.123,blue,'fast')
            circle_e(b,.929,.452,.036,.083)
        for x,y in ((.253,.739),(.459,.688),(.677,.804)):
            hardware(b,x,y,.01,.021)
    elif p=='cockpit' and not study:
        flag_name(b,'P. BELMONDO',('#1B3E8D',white,RED),.686,.381,.251,.061,black,True)
    elif p=='tub' and not study:
        text(b,'I L M O R',.171,.586,.187,.055,black,'fast')
        gy(b,.164,.71,.143,.06,black)
        bp(b,.272,.683,.053,.126)
    elif p=='nose':
        for x in (.182,.818):
            hardware(b,x,.227,.034,.007)
            hardware(b,x,.589,.041,.009)
        hardware(b,.5,.884,.043,.01)
    elif p=='frontWing':
        b.clear(black)
        if not study:
            number(b,d.number,.14,.574,.229,.408,white,'bold')
    elif p=='rearEnd' and not study:
        text(b,'March',.535,.254,.637,.123,blue,'fast')
        number(b,d.number,.394,.596,.448,.238,black,'narrow')
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(black)
