"""Shared masks, with separate identities for the Martini, JPS and TAG cars."""
from paint.heritage.marks import panel, inscribe
from paint.heritage.y1976 import graphics as seventies
from paint.heritage.y1986 import graphics as turbos
from paint.classic.marks import number
from livery import pattern_side, pin


def graphics(b,p,d,c,l):
    t=d.team
    if t=='ferrari':
        return (seventies if d.year<1982 else turbos)(b,p,d,c,l)
    if t=='mclaren':
        return (seventies if d.year<1980 else turbos)(b,p,d,c,l)
    if t=='williams' and d.year>=1984:
        return turbos(b,p,d,c,l)
    if t in ('osella','minardi','zakspeed','lola') and d.year==1985:
        return turbos(b,p,d,c,l)
    if t=='brabham' and d.year==1977:
        return seventies(b,p,d,c,l)
    if t in ('boro','hesketh','penske','surtees','brm') and d.year==1977:
        return seventies(b,p,d,c,l)
    a,v,q,_=d.art['colors']
    pat=d.art['pattern']
    if t in ('wolf','lotus') and pat=='pinstripe':
        if p in ('pod','cover','frontWing','rearEnd','tub','deck','flap'):
            for y in (.044,.941):
                b.rect(.017,y,.983,y+.013,v)
            for x in (.017,.976):
                b.rect(x,.05,x+.006,.943,v)
            if p=='pod':
                inscribe(b,l['side'],.498,.52,.844,.27,v)
                return True
        if p=='nose':
            for x in (.12,.88):
                b.rect(x,.04,x+.014,.951,v)
            inscribe(b,l['nose'],.5,.367,.554,.165,v)
            number(b,d.number,.50,.647,.433,.173,v,'narrow')
            inscribe(b,d.tyre.title(),.5,.844,.594,.031,v)
            return True
    elif p in ('pod','cover','deck','tub','fin','coverTop','cockpit'):
        if t=='renault':
            b.rect(0,.098,1,.792,v)
            b.rect(0,.799,1,.87,q)
        elif t=='brabham' and d.year>=1983:
            b.path([(0,0),(1,0),(1,.107),(0,.32)],v)
            b.path([(0,.99),(1,.708),(1,1),(0,1)],v)
        elif t=='williams':
            b.path([(0,0),(1,0),(1,.24),(.48,.186),(0,.29)],v)
            b.rect(0,.819,1,.903,v)
            b.rect(0,.919,1,.94,q)
        elif t=='alfa-romeo' and d.year in range(1980,1984):
            b.path([(0,0),(.38,0),(.19,.835),(0,.57)],v)
        elif t=='tyrrell' and d.year==1977:
            b.rect(0,.744,1,.949,v)
            b.rect(0,.698,1,.725,q)
        else:
            pattern_side(b,p,d,pat,c)
        if p=='pod' and t in ('ligier','renault','tyrrell','alfa-romeo','brabham'):
            inscribe(b,l['side'],.498,.48,.75,.30)
            inscribe(b,l['cover'],.721,.693,.28,.085)
            return True
    elif p=='nose':
        if t=='brabham' and d.year>=1983:
            b.path([(0,0),(.122,0),(.94,1),(0,1)],v)
        elif t=='renault':
            b.path([(.17,0),(.83,0),(.68,.77),(.5,.91),(.32,.77)],v)
            for x in (.092,.885):
                b.rect(x,.03,x+.023,.967,q)
        elif t=='alfa-romeo' and d.year in range(1980,1984):
            b.path([(0,0),(1,0),(1,.31),(.5,.145),(0,.31)],v)
        elif pat=='wedge':
            b.path([(.16,0),(.84,0),(.5,.528)],v)
        else:
            for x,s in [(.09,1),(.91,-1)]:
                w=.031 if pat=='pinstripe' else .082
                pin(b,[(x,0),(x+s*.021,.78),(x+s*.148,1)],v,w)
                pin(b,[(x+s*w,0),(x+s*(w+.021),.78),(x+s*(w+.148),1)],q,.016)
    return False


def draw(b,p,d,c,l,alternate):
    return panel(b,p,d,c,l,alternate,graphics)
