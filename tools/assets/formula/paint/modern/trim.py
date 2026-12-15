"""Additional UV charts for the mirrors, halo and sculpted floor vanes."""
from livery import contrast, pin
from paint.modern.marks import CARBON, PAPER, arc


def trim(b, part, d, c):
    vane_chart='coverTop' if d.form.get('rearPlaneText') else 'rearLogo'
    if part==vane_chart and d.form.get('vaneGraphic'):
        from paint.modern.vanes import draw
        draw(b,d,c)
    elif part=='rearLogo' and 2022<=d.year<=2025:
        # The shared fixed plane is normally bare carbon on the camera
        # side, even when its upper skin carries colour. Split inscriptions
        # and the C44 green lower skin are handled separately.
        if d.form.get('rearProjection')=='both':
            return False
        b.clear(c['accent'] if d.id=='2024-kick-sauber-c44' else CARBON)
    elif part=='coverTop' and d.form.get('innerPlateText')=='aws':
        from paint.modern.maranello_20 import aws
        b.aspect=4.38
        b.clear(CARBON)
        for x in (.184,.816):
            aws(b,x,.401,.233,.337)
    elif part=='coverTop' and d.form.get('innerPlateText')=='HUSKI':
        b.aspect=2.19
        b.clear('#C81324')
        b.word('HUSKI',.5,.331,.646,.347,'black',PAPER,stretch=True)
        b.word('CHOCOLATE',.5,.619,.636,.144,'bold',PAPER,stretch=True)
    elif part=='coverTop' and d.form.get('innerPlateText')=='INEOS':
        from paint.modern.arrow_19 import ineos
        b.aspect=2.19
        b.clear('#861B2E')
        if d.year==2022:
            b.aspect=4.38
            for x in (.176,.824):
                ineos(b,x,.314,.244,.234)
        elif d.year==2021:
            from paint.modern.arrow_19 import hygienics
            b.clear(CARBON)
            b.path([(.05,.022),(.882,.022),(.737,.637),(.052,.674)],'#A21529')
            hygienics(b,.214,.342,.179,.429,'#A21529')
            ineos(b,.535,.244,.348,.172)
            b.word('Hygienics',.535,.453,.268,.093,'regular',PAPER,stretch=True)
        else:
            ineos(b,.531,.374,.621,.28)
    elif part=='coverTop' and d.form.get('innerPlateText')=='Claro':
        from paint.modern.silverstone import claro
        b.aspect=4.38
        b.clear(CARBON)
        for x in (.179,.821):
            claro(b,x,.303,.263,.256,PAPER)
    elif part=='coverTop' and d.form.get('mirrorText'):
        b.aspect=(.214 if d.year>=2023 else .161)/.057
        dark=c['mirror']
        b.clear(dark)
        if d.team=='mercedes':
            b.rect(0,0,1,.265,c['accent'])
            b.rect(0,.84,1,1,'#667579')
        if d.form['mirrorText']=='A Better Tomorrow':
            from paint.modern.woking import tomorrow
            tomorrow(b,.476,.513,.685,.649,PAPER)
        elif d.form['mirrorText']=='Mission Winnow':
            two_line(b,('MISSION','WINNOW'),.5,.498,.743,.722,CARBON,'fast','fast',.5)
        elif d.form['mirrorText']=='Stake':
            from paint.modern.lettering import stake
            stake(b,.5,.5,.389,.681,PAPER)
        elif d.form['mirrorText']=='Castrol':
            from paint.modern.enstone import castrol
            castrol(b,.5,.5,.688,.469)
        else:
            b.word(d.form['mirrorText'],.5,.51,.73,.339,'bold',contrast(dark),stretch=True)
    elif part=='floor' and d.form.get('rainbowCrest'):
        from math import sin, pi
        b.aspect=11.4
        b.clear(c['halo'])
        # Seven longitudinal stripes converge beside the mirror supports.
        # Keep the ink inside the upper half of the tube.
        spectrum=('#E52429','#FF8122','#FFE728','#1CAF61','#007ADE','#68338F','#DB149B')
        def edge(i):
            return [(.241+.518*n/64,.467+.443*(i/len(spectrum)-.5)*
                     (.219+.781*sin(pi*n/64)**.74)) for n in range(65)]
        for k,rgb in enumerate(spectrum):
            b.path(edge(k)+edge(k+1)[::-1],rgb)
        for s in (-1,1):
            b.word('FxPro',.5+.349*s,.229,.077,.113,'serif',CARBON,stretch=True)
            b.word('splunk>',.5+.347*s,.492,.102,.136,'bold',CARBON,stretch=True)
            b.word('Estrella Galicia 0,0',.5+.205*s,.235,.114,.078,'serif',CARBON,stretch=True)
    elif part=='floor' and d.form.get('haloText'):
        b.aspect=.629/.045
        b.clear(c['halo'])
        if d.team=='mercedes' and d.year in (2021,2022):
            b.rect(.016,.047,.984,.185,c['accent'])
            if d.year==2022:
                b.rect(.016,.878,.984,.999,CARBON)
        if d.form['haloText']=='RAY-BAN':
            from paint.modern.maranello_20 import ray_ban
            ray_ban(b,.498,.469,.262,.758,PAPER)
        else:
            b.word(d.form['haloText'],.5,.5,.49,.606,
                   'condensed',contrast(c['halo']),stretch=True)
    elif part=='sill' and d.form.get('board26'):
        # 2026 uses a separate floor board aft of the front wheel. Its
        # triangular exit clips the upper left corner of this chart.
        front,back,lead,_,_,seams=d.form['board26']
        b.aspect=(back-front)/(lead-.077)
        b.clear('#101316')
        for i in range(24):
            x=i/19-.13
            pin(b,[(x,0),(x+.174,1)],'#16181A',.0043)
        for a in seams:
            x=(back-a)/(back-front)
            pin(b,[(x+.012,0),(x,.947)],'#080B0E',.007)
        pin(b,[(0,.91),(.497,.882),(.867,.861),(1,.842)],'#35383B',.011)
        if d.team=='haas':
            b.word('ZOOMEX',.589,.486,.481,.173,'black',PAPER,stretch=True)
            b.oval(.652,.484,.033,.077,'#171A1E')
            b.oval(.652,.484,.029,.065,PAPER)
            b.oval(.652,.484,.016,.038,CARBON)
        elif d.team=='aston-martin':
            b.word('Circle8',.796,.264,.216,.074,'bold',PAPER,stretch=True)
            b.word('cognizant',.578,.494,.515,.144,'regular',PAPER,stretch=True)
            pin(b,[(.048,.599),(.202,.561),(.329,.682),(.669,.818)],'#758431',.009)
        elif d.team=='mclaren':
            from paint.modern.marks import arrow
            arrow(b,.554,.501,.262,.315,d.art['colors'][0])
        elif d.team=='racing-bulls':
            b.oval(.871,.478,.071,.129,PAPER)
            b.word('WPP',.871,.474,.094,.069,'bold',CARBON)
            b.oval(.614,.459,.038,.071,PAPER)
            b.oval(.614,.459,.031,.059,CARBON)
            b.word('OCTAVE',.51,.497,.176,.061,'regular',PAPER)
        elif d.team=='williams':
            dsign=-1 if b.left else 1
            x=.543-.227*dsign
            for h,col in ((.046,'#FDD358'),(.04,CARBON),(.034,'#FDD358'),(.03,CARBON)):
                b.oval(x,.593,h,h*b.aspect,col)
            b.word('K',x,.593,.038,.099,'regular','#FFDC5F')
            b.word('KEEPER',.543+.059*dsign,.593,.407,.128,'regular','#C3CBD4',stretch=True)
    elif part=='sill' and d.form.get('fence'):
        x,width,height,curve,_=d.form['fence']
        b.aspect=width/height
        b.clear('#11141A')
        # A low-intensity carbon edge with an exposed laminated flange.
        pin(b,arc((0,.91),(.491,.91),(.88,.52),(1,.48)),'#282A2E',.013)
        pin(b,arc((0,.93),(.491,.93),(.88,.54),(1,.5)),'#090A0E',.011)
        if d.form.get('fenceText')=='DEWALT':
            b.word('DEWALT',.644,.393,.392,.172,'black','#EDBD29',stretch=True)
            for y in (.238,.53):
                b.rect(.437,y,.851,y+.027,'#EDBD29')
        elif d.form.get('fenceText')=='MASCOT':
            b.word('MASCOT',.652,.289,.333,.162,'black',PAPER,stretch=True)
            b.word('WORKWEAR',.652,.422,.34,.087,'bold',PAPER,stretch=True)
        elif d.form.get('fenceText'):
            name=d.form['fenceText']
            b.word(name,.654,.382,.427,.233,'serif' if name=='Palm Angels' else 'bold',
                   c['accent'] if name=='ASTON MARTIN' else PAPER)
            if name=='signify':
                direction=-1 if b.left else 1
                x=.652-.219*direction
                b.oval(x,.379,.051,.157,PAPER)
                b.oval(x,.379,.043,.134,CARBON)
                b.word('S',x,.379,.066,.187,'regular',PAPER)
    else:
        return False
    return True


def nose_hardware(b, seam, screws=True):
    """Dark break line and paired fasteners. Pairs sit on the nose flats."""
    pin(b,arc((0,seam+.008),(.25,seam-.005),(.75,seam-.005),(1,seam+.008)),
        '#252933',.0009)
    if screws:
        for x in (.121,.879):
            b.oval(x,seam-.008,.009,.0018,'#24272E')
            b.oval(x,seam-.008,.005,.001,'#CBD0CD')


def air_inlet(b, x=.5, y=.96, w=.24):
    """Shadow inside the small duct in the nose tip."""
    b.oval(x,y+.002,w*.5,.014,'#505158')
    b.oval(x,y,w*.473,.011,'#050506')
    for k in range(-2,3):
        q=x+.139*w*k
        pin(b,[(q,y-.008),(q,y+.008)],'#25272A',.00095)


def two_line(b, words, x, y, w, h, ink=PAPER, face='bold', sub='regular', split=.618):
    top,tail=words
    b.word(top,x,y-h*(1-split)*.53,w,h*split*.927,face,ink,stretch=True)
    b.word(tail,x,y+h*split*.53,w*.938,h*(1-split)*.823,sub,ink,stretch=True)
