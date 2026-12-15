"""FW42 (Kubica), FW43 (post-relaunch) and the graduated stripes of the FW43B."""
from livery import pin
from paint.modern.grove import rexona, tick, w_mark
from paint.modern.grove_22 import venture, versa, wings_name
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, row, supplier, wash
from paint.modern.projection import flank
from paint.modern.trim import nose_hardware, two_line

BLACK='#090D15'
CRIMSON='#EC1526'
SKY='#4BC7F6'
NAVY='#0E1F47'


def rokit(b,x,y,w,h,ink):
    direction=-1 if b.left else 1
    b.word('R',x-w*.405*direction,y,w*.201,h*.963,'black',ink,stretch=True)
    b.word('KiT',x+w*.272*direction,y,w*.501,h*.963,'black',ink,stretch=True)
    ox=x-w*.174*direction
    b.oval(ox,y,.115*w,.5*h,'#BC0E1F')
    b.oval(ox+.018*w*direction,y-.011*h,.087*w,.493*h,CRIMSON)
    icon(b,ox,y,w*.22,h,(((.417,.014),(.839,.089),(.992,.346),(.908,.656),(.684,.834),
         (.46,.647),(.403,.548),(.566,.483),(.645,.342)),),BLACK)
    b.oval(ox-.009*w*direction,y,.03*w,.104*h,CRIMSON)


def orlen(b,x,y,w,h,ink,block):
    s=-1 if b.left else 1
    b.rect(x-w*.5,y+h*.004,x+w*.497,y+h*.495,block)
    b.word('ORLEN',x,y+.252*h,w*.889,h*.349,'black',ink,stretch=True)
    icon(b,x,y-.248*h,w*.593,h*.51,(((.256,.569),(.492,.036),(.956,.042),(.956,.289),
        (.638,.297),(.868,.872),(.736,.982),(.473,.397),(.375,.579),(.541,.953),
        (.418,.964)),),block)
    b.oval(x-s*.151*w,y-h*.224,w*.016,h*.037,ink)


def sofina(b,x,y,w,h,ink):
    b.word('SOFINA',x,y,w,h,'serif',ink,stretch=True)


def seal(b,x,y,w,h,ink):
    outline=[(.019,.333),(.468,.099),(.53,.099),(.979,.333),(.979,.867),
             (.53,.986),(.468,.986),(.019,.867),(.019,.333)]
    pin(b,[(x+w*(u-.5),y+h*(v-.5)) for u,v in outline],ink,h*.036)
    sofina(b,x,y+h*.084,w*.872,h*.392,ink)
    b.word('S',x,y-h*.344,w*.097,h*.322,'black',ink,stretch=True)


def rainbow(b,x,y,w,h):
    for k,color in enumerate(('#DA2040','#EE7340','#EDCB34','#08A663','#1689BD','#764697')):
        r=1-.112*k
        pin(b,arc((x-.48*w*r,y+.159*h),(x-.45*w*r,y-.692*h*r),
                  (x+.445*w*r,y-.693*h*r),(x+.48*w*r,y+.159*h)),color,.066*h)
    b.word('#WeRaceAsOne',x,y+h*.316,w*.937,h*.177,'bold',BLACK,stretch=True)


def f42(b,d):
    white,blue,red,dark=d.art['colors']
    p=Spray(b,white)
    x,y,f=p.x,p.y,p.transition
    p.airbrush(blue,f(.297,.091,y)*f(.119,.378,x))
    p.airbrush(blue,f(.087,.394,y)*f(.515,.222,x))
    p.airbrush('#228FDE',f(.919,.319,x)*f(.25,.762,y))
    p.airbrush('#2DB9F7',f(.366,.572,y)*f(.919,.595,x))
    p.airbrush('#396ECA',f(.559,.636,y)*f(.75,1.,x))
    p.finish()
    if b.layer=='pod':
        y0=arc((0,.741),(.377,.545),(.627,1.017),(1,.686))
        b.path(y0+[(1,1),(0,1)],BLACK)
        rexona(b,.733,.664,.316,.132,BLACK)
        return
    b.path([(0,0),(.541,0),(.126,.5),(.064,.524),(0,.542)],BLACK)
    rokit(b,.50,.367,.308,.112,BLACK)
    b.word(d.number,.18,.31,.078,.147,'narrow',white,stretch=True)
    b.rect(.567,.1,.671,.142,BLACK)
    b.word('ORLEN',.619,.122,.091,.031,'black',white,stretch=True)


def f43(b,d):
    white,navy,light,dark=d.art['colors']
    b.clear(white)
    edge=arc((.026,.482),(.212,.362),(.456,.521),(.786,.412))
    lower=arc((.786,.412),(.538,.482),(.403,.601),(.322,.98))
    b.path(edge+lower+[(0,1)],navy)
    pin(b,edge,light,.012)
    b.path(arc((.768,.427),(.559,.496),(.401,.561),(.301,.981))+
           arc((.345,.984),(.424,.635),(.548,.513),(.768,.431)),'#1674B0')
    # Fine, directional blue chequered flecks fade toward the front shoulder.
    for i in range(14):
        for j in range(10):
            x=.093+.023*i
            y=.164+j*.063
            if (i-5)**2/71+(j-3)**2/36>1 or x<.259 and y<.416:
                continue
            r=(1-i*.039)*(.0038+.0009*(j%3))
            ink=navy if y<.407 else '#3B76BF'
            b.path([(x-r,y),(x+r*.411,y-r*1.22),(x+r,y+r*.73),(x,y+r*1.46)],ink)
    if b.layer=='pod':
        sofina(b,.684,.679,.385,.124,BLACK)
        return
    pin(b,[(.06,.273),(.444,.014),(.649,.006)],'#164A96',.026)
    b.word(d.number,.204,.328,.11,.13,'regular',white,navy,outline=8,stretch=True)
    b.word('LAVAZZA',.594,.097,.142,.054,'black',BLACK,stretch=True)
    b.word('Acronis',.526,.334,.247,.067,'regular',BLACK,stretch=True)


def f43b(b,d):
    blue,light,yellow,dark=d.art['colors']
    p=Spray(b,dark)
    x,y,f=p.x,p.y,p.transition
    p.airbrush(blue,f(.183,.486,x))
    p.airbrush('#2047C9',f(.309,.501,x)*f(.692,.101,y))
    p.airbrush('#060A14',f(.354,.747,y)*f(.619,.545,x))
    p.finish()
    for i in range(15):
        u=.269+.047*i
        v=.476 if i<4 else .946
        if i>11:
            v=.67
        w=.0425-.00262*i
        line=[(u,.006),(u+w,.006),(u+w+.169*v,v),(u+.169*v,v)]
        b.path(line,'#40BBF0' if i<4 else '#79DBFB' if i<10 else '#86BEF5')
    if b.layer=='pod':
        b.path([(0,.529),(.512,.605),(.58,.949),(.854,.959),(1,.832),(1,1),(0,1)],dark)
        venture(b,.49,.729,.126,.093)
        return
    for i in range(4):
        x=.177+.037*i
        pin(b,[(x,.067),(x+.073,.433)],yellow,.005)
    b.path([(0,0),(.322,.01),(.077,.39),(0,.501)],BLACK)
    b.word(d.number,.155,.331,.108,.124,'regular',PAPER,stretch=True)
    b.word('LAVAZZA',.429,.163,.126,.049,'black',PAPER,BLACK,outline=2,stretch=True)
    w_mark(b,.64,.246,.151,.208,PAPER)


def fw_nose(b,d):
    first=d.year==2019
    last=d.year==2021
    if first:
        a=Spray(b,SKY)
        x,y,f=a.x,a.y,a.transition
        a.airbrush('#257EE2',f(.023,.411,abs(x-.5))*f(.771,1,y))
        a.airbrush(PAPER,f(.539-.171*y,.167,abs(x-.5))*f(.822,.566,y))
        a.finish()
        b.word(d.number,.5,.284,.573,.112,'narrow',PAPER,BLACK,outline=7,stretch=True)
        rokit(b,.5,.384,.69,.044,BLACK)
        tick(b,.5,.454,.336,.079,BLACK)
        b.word('Rexona',.5,.517,.583,.028,'bold',BLACK,stretch=True)
        b.word('Acronis',.5,.577,.675,.029,'regular',BLACK,stretch=True)
        seal(b,.5,.645,.677,.053,BLACK)
        supplier(b,.5,.713,.691,.027,BLACK)
        orlen(b,.5,.79,.692,.079,SKY,BLACK)
        w_mark(b,.5,.968,.711,.024,PAPER)
    else:
        b.clear(PAPER)
        for s in (-1,1):
            a=.5+.5*s
            if last:
                b.path([(a,0),(.5+.287*s,0),(a,.21)],'#1480B7')
                b.path([(a,.125),(.5+.422*s,.125),(a,.205)],'#F6C726')
            else:
                edge=arc((.5+.39*s,.006),(.5+.445*s,.268),(.5+.446*s,.614),(.5+.412*s,.789))
                b.path(edge+[(a,.896),(a,0)],'#58B9E6')
                pin(b,edge[:13],NAVY,.009)
        b.path([(0,.759),(.5,.848),(1,.759),(1,1),(0,1)],SKY)
        if last:
            b.path([(0,.789),(.5,.859),(1,.789),(1,1),(0,1)],PAPER)
        b.rect(0,.896,1,1,BLACK)
        w_mark(b,.5,.827,.236,.031,BLACK if last else PAPER)
        b.word(d.number,.5,.307,.591,.123,'technical' if last else 'regular',
               BLACK if last else PAPER,None if last else NAVY,outline=6,stretch=True)
        b.word('LAVAZZA',.5,.55 if last else .539,.633,.023,'black',BLACK,stretch=True)
        seal(b,.5,.705 if last else .592,.699,.047,BLACK)
        supplier(b,.5,.602 if last else .688,.683,.024,BLACK)
        if not last:
            b.word('Acronis',.5,.647,.675,.021,'regular',BLACK,stretch=True)
            b.rect(.364,.723,.637,.783,NAVY)
            b.word('RBC',.5,.761,.231,.019,'serif',PAPER,stretch=True)
    nose_hardware(b,.407)


def transitional(b,part,d,c):
    first=d.year==2019
    last=d.year==2021
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,{2019:f42,2020:f43,2021:f43b}[d.year],split=True)
    elif part=='sill':
        b.clear(BLACK)
        if first:
            if not d.form.get('vaneGraphic'):
                rokit(b,.246,.413,.382,.181,PAPER)
        else:
            b.word('P O N O S',.384,.492,.572,.234,'black',PAPER,stretch=True)
    elif part=='nose':
        fw_nose(b,d)
    elif part=='cockpit':
        b.clear(d.art['colors'][0])
        if last:
            pin(b,arc((0,.184),(.355,.227),(.649,.301),(1,.118)),SKY,.041)
            b.path([(.81,.543),(.842,.563),(.843,1),(.811,1)],'#F1BB32')
        elif not first:
            b.path([(0,.339),(.748,.261),(.928,.157),(1,.161),(.712,.39),(0,.44)],NAVY)
            pin(b,[(0,.33),(.714,.247),(.893,.157)],SKY,.028)
    elif part=='tub':
        if first:
            wash(b,[(0,PAPER),(.149,SKY),(.317,'#3379D4'),(.359,BLACK),(1,BLACK)])
        elif last:
            b.clear('#0B1847')
            b.path([(0,0),(1,0),(1,.443),(.629,.186),(.409,.058),(.221,.106)],PAPER)
            b.path([(.098,0),(.257,0),(.357,.128),(.24,.188)],SKY)
            b.path([(.201,0),(.322,0),(.397,.123),(.319,.109)],'#EFB820')
        else:
            b.clear(PAPER)
            b.path([(0,.676),(.614,.471),(1,.733),(1,1),(0,1)],BLACK)
            pin(b,[(0,.079),(.321,.111),(.654,.127),(.932,.411)],NAVY,.058)
        if not first:
            b.path([(.896,0),(1,0),(1,1),(.943,1),(.917,.174)],BLACK)
    elif part=='frontEnd':
        b.clear(BLACK if first else NAVY if last else PAPER)
        if last:
            b.word('Acronis',.397,.374,.624,.227,'regular',PAPER,stretch=True)
            b.rect(.833,.773,1,1,'#F9BC32')
        elif not first:
            b.word('WILLIAMS RACING',.39,.373,.672,.11,'bold',NAVY,stretch=True)
    elif part=='rearEnd':
        b.clear(BLACK if first or last else PAPER)
        if last:
            versa(b,.416,.219,.644,.187)
        elif not first:
            rainbow(b,.544,.267,.339,.228)
            b.rect(0,0,1,.087,NAVY)
            b.rect(.036,.559,.946,.965,BLACK)
            sofina(b,.272,.662,.326,.086,PAPER)
    elif part=='frontWing':
        b.clear(BLACK if not last else '#101638')
        if not first:
            pin(b,arc((0,.561),(.436,.644),(.814,.554),(1,.389)),PAPER,.086)
        if last:
            b.rect(0,.821,.192,1,'#EBB428')
    elif part=='frontFlap':
        b.clear(BLACK)
        if first:
            b.rect(.065,0,1,.526,'#28B8F8')
        if last:
            b.rect(.063,0,.938,.91,PAPER)
            b.rect(.013,.127,.097,.411,'#F4B725')
    elif part=='rearWing':
        b.clear(BLACK)
    elif part=='flap':
        b.clear(BLACK)
        if first:
            rokit(b,.5,.509,.628,.689,PAPER)
        else:
            wings_name(b,.5,.495,.862,.58)
    elif part=='flapRear':
        b.clear(BLACK)
        if first:
            b.rect(.28,.136,.864,.913,PAPER)
            b.word('ORLEN',.574,.522,.527,.538,'black',BLACK,stretch=True)
            icon(b,.19,.5,.156,.777,(((.018,.523),(.454,.047),(.957,.049),(.997,.308),
                (.663,.309),(.93,.866),(.818,.98),(.416,.366),(.333,.478),(.61,.966),
                (.468,.967)),),PAPER)
        else:
            sofina(b,.5,.527,.833,.684,PAPER)
    else:
        return False
    return True
