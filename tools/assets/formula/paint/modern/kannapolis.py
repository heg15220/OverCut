"""Haas chassis and wing panels, from the VF-16's silver shoulders onwards."""
from livery import pin
from paint.modern.dorsal import Fin
from paint.modern.marks import CARBON, PAPER, arc, icon, haas, panel_seams, row, supplier, usa, wash


def crest(b, x, y, w, h, field, ink):
    b.oval(x,y,w*.497,h*.489,ink)
    b.oval(x,y,w*.421,h*.413,field)
    icon(b,x,y,w*.669,h*.72,(((0,.968),(.331,0),(.548,.014),(.217,.983)),
          ((.44,.978),(.776,.014),(.976,.008),(.643,.978)),((-.257,.381),(.752,.381),
          (.723,.563),(-.319,.561))),ink)


def square(b, x, y, w, h, bright):
    b.rect(x-.5*w,y-.5*h,x+.5*w,y+.5*h,bright)
    icon(b,x,y-h*.122,.863*w,.696*h,(((0,.964),(.331,0),(.552,.014),(.217,.983)),
          ((.42,.978),(.776,.014),(.976,.008),(.643,.978)),((-.102,.381),(.752,.381),
          (.723,.535),(-.162,.535))),PAPER)
    haas(b,x,y+.347*h,w*.818,h*.209,PAPER)


def star(b, x, y, w, h, color):
    outline=[(.04,.319),(.467,.376),(.771,.033),(.695,.382),(.982,.514),
             (.663,.539),(.813,.796),(.491,.621),(.083,.935),(.362,.502),(.04,.319)]
    pin(b,[(x+w*(u-.5),y+h*(v-.5)) for u,v in outline],color,.043*h)


def windshear(b, red, dark):
    b.clear(dark)
    b.path([(.053,.133),(.932,.121),(.892,.846),(.17,.79)],red)
    b.word('Windshear',.469,.309,.591,.176,'bold',PAPER,stretch=True)
    b.word('ROLLING ROAD WIND TUNNEL',.479,.724,.577,.064,'regular',PAPER,stretch=True)
    pin(b,arc((.208,.506),(.548,.623),(.589,.475),(.766,.527)),PAPER,.031)
    pin(b,arc((.244,.614),(.531,.706),(.644,.585),(.766,.604)),PAPER,.018)


def ticket(b, x, y, w, h, ink=PAPER, emblem='#CE172C'):
    s=-1 if b.left else 1
    square(b,x-s*.446*w,y,w*.101,h,emblem)
    b.word('Haas Automation Inc.',x+s*.061*w,y,.856*w,.578*h,'bold',ink,stretch=True)


def first(b, part, d, c):
    silver,grey,red,dark=d.art['colors']
    y=d.year
    alloy='#ADB4BB'
    if part in ('fin','cover'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(silver)
        if y==2017 and part=='fin':
            b.clear('#D6D9DC')
            b.path([(-.3,.227),(.84,.192),(1,.598),(.359,.731),(.144,.662),
                    (.171,.589),(.115,.589),(.137,.518),(.041,.518),(.079,.44),
                    (-.023,.44),(.006,.363),(-.089,.363),(-.059,.234)],grey)
            b.path([(-.22,.325),(.427,.325),(.407,.385),(-.19,.385)],dark)
            b.path([(-.012,-.08),(.81,.021),(.483,.25),(.026,.25)],red)
            b.path([(.724,-.018),(1,-.016),(1,1),(.112,.852)],silver)
        if y==2018:
            trim=arc((-.16,.977),(.413,.948),(.426,-.019),(.971,.008))
            b.path([(-.26,-.07),(.989,-.07)]+trim[::-1],dark)
            b.word(d.number,.166,.529,.071,.263,'narrow',PAPER,stretch=True)
            b.word('HaasCNC.com',.638,.629,.295,.116,'bold',dark,stretch=True)
            square(b,.801,.629,.024,.083,red)
        else:
            cut=arc((.082,-.098),(.082,.174),(.173,.656),(.261,1.01))
            if part=='cover' or y==2016:
                b.path(cut+[(0,1.02),(-.169,1.06),(-.159,0)],dark)
                pin(b,[(u-.021,v) for u,v in cut],red,.043)
                b.oval(.855,.496,.034,.106,red)
                b.oval(.855,.496,.032,.099,silver)
                b.word('E',.855,.496,.046,.128,'bold',red)
                if y==2016:
                    ticket(b,.592,.687,.419,.142,dark)
            if y==2017:
                ticket(b,.572,.518,.379,.114,PAPER)
                b.word('The American Machine Tool',.573,.603,.335,.04,'bold',PAPER,stretch=True)
    elif part=='pod':
        if y==2018:
            b.clear(silver)
            b.path(arc((-.02,.71),(.356,.713),(.622,.782),(1.02,.531))+[(1,1),(0,1)],dark)
            haas(b,.605,.482,.633,.532,red,slope=.099)
        else:
            wash(b,[(0,silver),(.407,silver),(.62,grey),(.803,dark)])
            b.path(arc((-.02,.157),(.223,.785),(.484,.583),(1.03,.638))+[(1,1),(0,1)],dark)
            b.path([(.187,-.01),(.208,-.01),(.239,.404),(.23,.268)],red)
            haas(b,.601,.477,.575,.44,dark)
            haas(b,.601,.477,.561,.404,red)
        if y>=2017:
            b.path([(.873,.089),(.987,.214),(1,.879),(.967,.661)],'#626772')
        if y==2016:
            usa(b,.941,.194,.073,.11)
    elif part=='deck':
        b.clear(silver)
        if y<=2017:
            cut=arc((.072,-.02),(.088,.552),(.187,.678),(.201,1.02))
            b.path(cut+[(0,1),(0,0)],dark)
            pin(b,[(u-.024,v) for u,v in cut],red,.034)
        if y!=2017:
            b.rect(.674,.061,.828,.188,grey)
            for k in range(10):
                u=.679+k*.016
                pin(b,[(u,.061),(u-.004,.19)],dark,.016)
    elif part=='cockpit':
        b.clear(silver)
        b.path([(0,0),(1,0),(1,.164),(.36,.129),(.22,.326),(0,.393)],grey)
        b.word('R. GROSJEAN',.607,.444,.237,.086,'bold',dark if y!=2017 else PAPER)
        for k,tint in enumerate(('#1D4793',PAPER,red)):
            b.rect(.399+.022*k,.401,.421+.022*k,.477,tint)
        if y==2016:
            b.word('telcel',.243,.6,.158,.102,'italic',grey)
    elif part=='tub':
        b.clear(silver)
        b.path([(0,.661),(.223,.644),(.651,.737),(.92,.66),(1,.8),(1,1),(0,1)],dark)
        if y!=2017:
            b.path([(.078,.052),(.159,.066),(.238,.522),(.167,.638)],'#66696D')
        if y==2016:
            b.word(d.number,.109,.451,.052,.247,'fast',dark,stretch=True)
        if y==2018:
            b.word('RICHARD MILLE',.186,.402,.163,.072,'bold',dark,stretch=True)
            star(b,.298,.395,.041,.191,dark)
        b.path([(.37,-.05),(.481,.055),(.61,.278),(.804,.437),(1,.612),(1,0)],dark)
        b.path([(.444,-.02),(.617,.197),(.779,.377),(.982,.748),(1,.781),(1,-.02)],red)
        if y!=2018:
            b.word('RICHARD MILLE',.804,.221,.196,.106,'bold',PAPER,angle=-5,stretch=True)
    elif part=='nose':
        b.clear(red)
        if y==2016:
            b.path([(0,0),(1,0),(1,.485),(.886,.559),(.129,.559),(0,.5)],silver)
        for u,ink in ((.092,'#827D84' if y==2017 else PAPER),(.137,grey)):
            b.path([(u,-.02),(u,.741)]+arc((u,.741),(u,.854),(1-u,.854),(1-u,.741))+
                   [(1-u,-.02)],ink)
        if y==2016:
            b.word('HAAS',.5,.201,1.115,.071,'fast',PAPER,angle=-90,stretch=True)
        else:
            square(b,.5,.136,.546,.102,red)
        if y==2018:
            b.path([(.137,.409),(.5,.444),(.863,.409),(.863,.423),(.5,.461),(.137,.423)],PAPER)
            b.word(d.number,.5,.527,.366,.083,'narrow',PAPER,stretch=True)
        supplier(b,.5,.622,.489,.028)
        crest(b,.5,.893,.213,.043,red,PAPER)
    elif part=='frontEnd':
        if y==2016:
            b.clear(CARBON)
            b.path([(.312,.069),(1,.03),(1,.888),(.132,.811)],red)
        else:
            windshear(b,red,dark)
    elif part in ('frontWing','frontFlap'):
        b.clear(CARBON)
    elif part=='rearEnd':
        b.clear(CARBON)
        if y==2016:
            b.path([(.041,.157),(.985,.157),(.99,.677),(.256,.78),(.042,.444)],red)
        else:
            b.path([(0,.113),(.358,.136),(.446,.276),(.69,.276),(.798,.48),(.103,.48)],red)
            pin(b,[(.108,.484),(.803,.484),(.711,.269)],'#A0151E',.011)
    elif part in ('flap','rearWing'):
        b.clear(red if y==2016 and part=='flap' else dark)
        if part=='flap':
            if y==2017:
                # The thin flash runs behind the outlined logotype, with
                # carbon visible above and below it on the launch wing.
                b.rect(0,.325,1,.565,red)
            if y!=2018:
                haas(b,.5,.472,.922,.963,dark)
            haas(b,.5,.472,.894,.888,PAPER)
        else:
            b.rect(0,.815,1,1,dark)
    elif part=='flapRear':
        b.clear(dark)
        if y==2018:
            b.word('JACK & JONES',.5,.533,.871,.645,'black',PAPER,stretch=True)
        else:
            b.rect(0,.93,1,.969,red)
    else:
        return False
    return True
