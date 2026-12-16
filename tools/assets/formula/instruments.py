"""Visible controls and gauge artwork for the GLB and editable scene.
The same board layout drives the switches, labelling and screen anchor.
Sources and unconfirmed transitions are listed in README.md.
"""
from math import cos, sin, tau

# Position of the switch legends on the face. Units on the wheel are metres.
def layout(d):
    y=d.year
    t=d.team
    if y<=1995:
        return 'round'
    if t=='mclaren' and y<=2008:
        return 'bridge' if y>=2001 else 'arch'
    if t=='williams' and 2014<=y<=2023:
        return 'butterfly'
    if y<=1998 and t!='ferrari':
        return 'arch'
    return 'colour' if y>=2014 else 'segment'


def external(d):
    if 1998<=d.year<=2009:
        from instruments98 import external as fixed
        return fixed(d)
    return layout(d) in ('round','arch','bridge','butterfly')


def switches(d):
    # Early yokes had a sparse face. Taller faces now have two rows of
    # toggles outside the display as well as a bank of rotary selectors.
    kind=layout(d)
    row=[(.069,.048),(.093,.042),(.074,.019),(.074,-.006),(.068,-.031),(.087,-.049)]
    if kind=='arch':
        row=[(.085,.012),(.087,-.016),(.06,-.015)]
    elif kind=='butterfly':
        row=[(.069,.013),(.093,.027),(.076,-.012),(.067,-.041),(.093,-.035)]
    elif kind=='bridge':
        row=[(.071,.021),(.092,.014),(.073,-.005),(.061,-.032),(.088,-.043)]
    elif d.year<2005:
        row=row[:4]
    elif d.team in ('ferrari','sauber','alfa-romeo','kick-sauber'):
        row=[(.071,.045),(.094,.052),(.077,.021),(.084,-.005),(.072,-.031),(.093,-.049)]
    elif d.team in ('mclaren','mercedes','racing-point'):
        row=[(.069,.046),(.094,.04),(.069,.017),(.069,-.01),(.068,-.038),(.094,-.052)]
    return row


def digital(b,d):
    if 1998<=d.year<=2009:
        from instruments98 import digital as panel
        return panel(b,d)
    kind=layout(d)
    b.rect(0,0,1,1,'#0c1012')
    if kind in ('round','arch','bridge','segment'):
        # Horizontal red/amber segment display before the taller colour
        # panel. This idle readout is replaced by live data in a session.
        lit='#f7b348' if d.year<1997 else '#ff5037'
        b.rect(.342,.052,.658,.947,'#1b1210')
        b.word('N',.5,.51,.245,.762,'technical',lit)
        b.word('000',.161,.49,.263,.421,'technical',lit,stretch=True)
        b.word('L 0',.841,.49,.263,.421,'technical',lit,stretch=True)
        return
    b.rect(.066,.06,.925,.133,'#34414a')
    b.word('PIT',.172,.108,.186,.078,'bold','#e7c96a')
    b.word('LAP 01',.755,.106,.251,.075,'technical','#f2efe9')
    b.rect(.314,.18,.671,.841,'#061a19')
    b.word('N',.5,.50,.276,.523,'technical','#9ad490')
    b.word('000',.164,.331,.222,.21,'technical','#eeeef2')
    b.word('km/h',.164,.521,.201,.103,'technical','#b6c0c6')
    b.word('0.00',.161,.739,.205,.152,'technical','#eeeeee')
    b.word('BAL',.811,.269,.183,.105,'technical','#93c2cd')
    b.word('56.0',.811,.462,.197,.133,'technical','#eeeef2')
    b.word('ERS',.817,.668,.184,.097,'technical','#7fcbba')
    for k in range(8):
        b.rect(.708+k*.03,.769,.731+k*.03,.833,'#73bc91' if k<5 else '#333b41')
    b.rect(.066,.883,.925,.954,'#33414b')
    b.word('00000',.483,.922,.273,.067,'technical','#e9ede9')


def legends(b,d):
    if 1998<=d.year<=2009:
        from instruments98 import legends as panel
        return panel(b,d)
    # Face, chamfered bezel, marked rotary dials and tactile switches are
    # separate surfaces. The carbon is baked once in an existing UV tile.
    b.rect(0,0,1,1,'#16191d')
    kind=layout(d)
    if kind=='round':
        b.rect(.007,.031,.993,.969,'#1c1e23')
        b.word(d.row['chassis'],.50,.50,.895,.551,'technical','#dadae0')
        return
    for i in range(-23,46):
        b.path([(i/38,0),((i+18)/38,1)],'#1e2228',.012)
    fixed=external(d)
    def mapxy(x,z):
        return .5+x/.216,(.072-z)/.144
    l=['RAD','PIT','REV','ACK','N','FUEL']
    r=['N','OIL','BB','DIFF','MAP','RPM']
    if d.year>=2009:
        l[0]='KERS' if d.year<=2013 else 'OT' if d.year<2026 else 'OVT'
        r[1]='DRS' if 2011<=d.year<2026 else 'AERO' if d.year>=2026 else 'PIT'
        r[-1]='+1'
        l[-1]='-1'
    for s,legends in ((-1,l),(1,r)):
        for (x,z),key in zip(switches(d),legends):
            xx,zz=mapxy(s*x,z)
            b.oval(xx,zz,.049,.074,'#393b41')
            b.oval(xx,zz,.046,.069,'#070a0d')
            b.word(key,xx,zz+.093,.086,.036,'technical','#f5f2e8')
    for i,label in enumerate(('DIFF','MAP' if d.year<2014 else 'STRAT','BAL')):
        x=(i-1)*.037
        z=-.042 if i==1 else -.031
        u,v=mapxy(x,z)
        b.oval(u,v,.078,.117,'#0d1218')
        for n in range(12):
            angle=tau*n/12
            a,c=mapxy(x+.0181*cos(angle),z+.0181*sin(angle))
            b.word(str(n+1),a,c,.021,.021,'technical','#e1e3d6')
        b.word(label,u,v+.153,.113,.034,'bold','#efefeb')
    if fixed:
        b.word(d.row['chassis'],.5,.409,.394,.083,'fast','#d3d5da')
        b.rect(.327,.467,.673,.482,'#646871')
        b.word(str(d.number),.5,.536,.085,.07,'technical','#f3e7c3')
    elif d.year<=2013:
        b.word(d.row['chassis'],.5,.486,.396,.061,'fast','#c2c8ce')
