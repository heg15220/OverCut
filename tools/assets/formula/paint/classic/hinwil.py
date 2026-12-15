"""Sauber C12-C14. Grafito, trama de puntos Tissot y patrocinio de 1995."""
from math import exp, sin, pi
from paint.classic.craft import text, circle_e
from paint.classic.marks import Patch, IVORY, BLUE, gy, ford, number, box
from paint.classic.partners import elf


def liqui(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    q.rect(.026,.04,.974,.498,BLUE)
    q.rect(.026,.5,.974,.963,'#CF2434')
    q.type('LIQUI',.498,.266,.871,.369,'narrow',IVORY)
    q.type('MOLY',.5,.743,.864,.348,'narrow',IVORY)


def c12(b,p,d,c):
    body,white,red,coal=d.art['colors']
    if p=='pod':
        b.clear(body)
        gy(b,.515,.828,.203,.067,white)
    elif p=='cover':
        b.clear(body)
        q=Patch(b,.583,.687,.603,.116)
        q.oval(.039,.482,.033,.404,white)
        q.oval(.039,.482,.028,.332,body)
        for x,y in ((.039,.109),(.014,.664),(.064,.664)):
            q.path([(.039,.489),(x,y)],white,.06)
        q.type('concept by Mercedes-Benz',.546,.485,.891,.722,'serif',white)
        circle_e(b,.847,.371,.038,.079)
    elif p=='nose':
        b.clear(body)
        text(b,'SAUBER',.501,.251,.517,.049,white)
        number(b,d.number,.495,.529,.787,.158,white)
        elf(b,.493,.736,.5,.071,white)
        b.oval(.504,.91,.142,.03,white)
    elif p=='frontEnd':
        b.clear(coal)
        gy(b,.414,.744,.651,.133,white)
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        if p=='frontWing':
            b.rect(0,.923,1,1,coal)
        else:
            liqui(b,.243,.539,.283,.601)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        liqui(b,.477,.254,.701,.312)
        number(b,d.number,.43,.603,.527,.273,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(white)
        b.rect(.02,.878,.984,.92,'#939AA6')


def tissot(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.rect(.016,.047,.18,.95,'#CF1C33')
    q.rect(.082,.216,.121,.77,IVORY)
    q.rect(.053,.396,.155,.586,IVORY)
    q.type('TISSOT',.598,.529,.741,.788,'bold',ink)


def gradient_dots(b,side):
    # La densidad cambia detrás de la cartela roja y reaparece en los
    # deflectores. La malla permanece oblicua bajo la variación de tamaño.
    rows=7 if side else 8
    for j in range(1,rows):
        step=1/rows/b.aspect
        for i in range(round(1/step)+1):
            u,v=(i+(j%2)*.5)*step,j/rows
            f=exp(-((u-.718)/.344)**2) if side else .219+.532*u
            r=.41*f*(.35+.65*sin(pi*v))
            b.oval(u,v,step*r,r/rows,'#B3BAC4')


def c13(b,p,d,c):
    body,white,red,coal=d.art['colors']
    if p in ('pod','sill'):
        b.clear(body)
        gradient_dots(b,p=='pod')
        if p=='pod':
            b.rect(.663,.183,.776,.71,'#72262E')
            b.rect(0,.871,1,1,coal)
            gy(b,.347,.917,.192,.066,white)
    elif p=='cover':
        b.clear(body)
        b.path([(.197,.687),(.382,.448),(.592,.368),(1,.361),(1,.663)],white)
        tissot(b,.655,.508,.47,.141,body)
        text(b,'Mercedes-Benz',.626,.79,.335,.068,white,'serif')
        text(b,'Castrol',.376,.787,.129,.067,white,'fast')
        text(b,'HENKELL',.783,.163,.167,.061,white,'serif')
        text(b,'TROCKEN',.784,.233,.158,.057,white,'serif')
    elif p=='cockpit':
        b.clear(body)
        text(b,'SONAX',.571,.368,.343,.142,white)
    elif p=='nose':
        b.clear(body)
        text(b,'Mercedes-Benz',.498,.296,.664,.046,white,'serif')
        number(b,d.number,.502,.522,.774,.148,white)
        text(b,'SAUBER',.5,.683,.561,.034,white)
        b.oval(.501,.861,.151,.031,white)
    elif p=='frontEnd':
        b.clear(white)
        text(b,'HARVARD',.449,.647,.689,.143,body,'serif')
    elif p in ('frontWing','frontFlap'):
        b.clear(coal if p=='frontFlap' else white)
        if p=='frontWing':
            text(b,'Castrol',.366,.678,.509,.196,red,'fast')
            b.rect(0,.931,1,1,coal)
        return True
    elif p=='rearEnd':
        b.clear(white)
        text(b,'HARVARD',.507,.171,.789,.117,body,'serif')
        text(b,'COMPANIE',.495,.313,.692,.074,body)
        number(b,d.number,.427,.534,.573,.246,body,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(white)
        tissot(b,.5,.462,.736,.654,body)


def bull(b,x,y,w,h,red,gold):
    # Silueta de perfil. El círculo y la figura se orientan hacia la entrada
    # de aire, no hacia un lado fijo de la pantalla.
    q=Patch(b,x,y,w,h,reflect=True)
    q.oval(.754,.464,.224,.438,gold)
    outline=[(.102,.399),(.217,.386),(.332,.251),(.595,.184),(.663,.212),
             (.721,.293),(.746,.429),(.831,.532),(.781,.522),(.767,.594),
             (.857,.682),(.798,.692),(.694,.652),(.612,.734),(.543,.679),
             (.592,.594),(.509,.659),(.366,.572),(.298,.616),(.208,.571),
             (.152,.691),(.051,.816),(.016,.8),(.064,.657),(.135,.536),
             (.072,.469),(.084,.377),(.014,.336),(.053,.253),(.099,.329)]
    q.path(outline,red)
    q.path(outline+outline[:1],IVORY,.018)
    q.path([(.646,.673),(.467,.758),(.33,.904),(.254,.907),(.301,.847),
            (.358,.829),(.422,.711),(.559,.615)],red)
    q.path([(.507,.584),(.421,.663),(.348,.669),(.256,.723),(.273,.762),
            (.358,.721),(.473,.736),(.569,.601)],red)
    q.oval(.713,.597,.013,.018,IVORY)


def redbull(b,x,y,w,h):
    text(b,'RedBull',x,y,w,h,'#B51C2F','bold',0,IVORY,13)


def petronas(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.014,.733),(.039,.402),(.133,0),(.163,.443),(.131,.951),(.059,.937)],'#059898')
    q.oval(.084,.681,.03,.172,IVORY)
    q.type('PETRONAS',.585,.546,.803,.697,'bold','#172333')


def c14(b,p,d,c):
    blue,white,red,gold=d.art['colors']
    if p=='pod':
        b.clear(blue)
        redbull(b,.647,.451,.557,.483)
        gy(b,.626,.831,.209,.057,white)
        text(b,'PETRONAS',.819,.83,.114,.044,white)
    elif p=='cover':
        b.clear(blue)
        bull(b,.677,.343,.524,.644,red,gold)
        text(b,'powered by',.344,.731,.157,.045,white,'italic')
        ford(b,.55,.749,.211,.144)
        circle_e(b,.874,.739,.038,.081)
    elif p=='cockpit':
        b.clear(blue)
        text(b,'SAUBER',.688,.431,.229,.059,white)
    elif p=='nose':
        b.clear(blue)
        number(b,d.number,.497,.26,.759,.109,white)
        ford(b,.5,.481,.497,.067)
        redbull(b,.502,.644,.754,.067)
        text(b,'SAUBER',.502,.801,.476,.033,white)
    elif p=='frontEnd':
        b.clear(blue)
        b.rect(.018,.747,.736,.919,white)
        redbull(b,.394,.836,.516,.084)
    elif p in ('frontWing','frontFlap'):
        b.clear(white if p=='frontFlap' else blue)
        if p=='frontFlap':
            redbull(b,.389,.464,.587,.352)
        return True
    elif p=='rearEnd':
        b.clear(white)
        petronas(b,.518,.188,.769,.127)
        number(b,d.number,.477,.528,.501,.242,blue)
    elif p in ('flap','flapRear'):
        b.clear(white)
        petronas(b,.493,.463,.815,.698)
