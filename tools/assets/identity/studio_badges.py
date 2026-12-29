"""Small team insignia and hand-lettered partner signs.

The sign position and colours belong to the chassis recipe. New contours
are drawn in its local frame; the original artwork stays independently
reproducible for the pixel-level comparison and the unbranded backups.
"""
from contextlib import contextmanager
from functools import wraps
import inspect
from math import cos, sin, tau
import sys
from types import FunctionType, SimpleNamespace

import livery
from brands import alias
from paint.classic.marks import Patch

INK, PAPER = '#14171C', '#FAFAF5'
GOLD, ROSSO, GREEN = '#FBD024', '#DA1B24', '#168444'
RECIPES = {}


def signs(names):
    def register(f):
        for name in names.split():
            RECIPES['paint.'+name] = f
        return f
    return register


def replacement(state, original, key):
    if key == 'paint.classic.marks.gy':
        # Move the two words and their central device as one. Keep the
        # ordinary word hook responsible for the actual substitution.
        from studio_heritage import fit_pair
        @wraps(original)
        def winged(b, x, y, w, h, color):
            x, w, h = fit_pair(state, x, y, w, h)
            return original(b, x, y, w, h, color)
        return winged
    painter = RECIPES[key]
    signature = inspect.signature(original)

    @wraps(original)
    def paint(*args, **kw):
        if state.region.rstrip('+') in ('tyre','dash'):
            return original(*args, **kw)
        item = signature.bind(*args, **kw)
        item.apply_defaults()
        fields = item.arguments
        b = fields['b']
        # The RB nose wraps vector paths across two UV islands using the
        # Shoulder projector (x = station, y = mm). It is not a raster brush
        # and already handles direction, clipping and width along the seam.
        if key == 'paint.modern.charging.bull':
            q = SimpleNamespace(b=b,x=fields['x'],y=fields['y'],w=fields['w'],h=fields['h'])
        else:
            q = Patch(b,fields.get('x',.5),fields.get('y',.5),fields.get('w',1.),fields.get('h',1.))
            q.ground = b.sample(q.x,q.y)
        q.info = fields
        q.key = key
        q.original = original
        if key.endswith('.inscribe') and fields['label'] != 'HB':
            return original(*args, **kw)
        state.badge(key.removeprefix('paint.'))
        return painter(q)
    return paint


def references():
    for name,module in tuple(sys.modules.items()):
        if not (name.startswith('paint.') or name in ('showcase_pair','instruments98','mirrors98')):
            continue
        for binding, obj in tuple(vars(module).items()):
            if type(obj) is FunctionType:
                yield module,binding,obj


@contextmanager
def badges(state):
    # The unmodified pass has already loaded the relevant modules. Rebind
    # their local aliases too (many use "from ... import ... as ...").
    import studio_v10
    import studio_modern
    changed = {}
    try:
        for module,binding,obj in references():
            key = f'{obj.__module__}.{obj.__name__}'
            if key in RECIPES or (1976 <= state.d.year <= 1979 and key == 'paint.classic.marks.gy'):
                if obj not in changed:
                    changed[obj] = replacement(state,obj,key)
                setattr(module,binding,changed[obj])
        yield
    finally:
        reverse = {value:key for key,value in changed.items()}
        for module,binding,obj in references():
            if obj in reverse:
                setattr(module,binding,reverse[obj])


def team_tab(word,b,d,text,x,y,w,h,face='bold',*args,**kw):
    """An era-specific signwriter's finish, even on a privateer with no crest."""
    fg = livery.contrast(b.sample(x,y))
    accent = max(d.art['colors'], key=lambda c: abs(livery.luminosity(c)-livery.luminosity(b.sample(x,y))))
    if abs(livery.luminosity(accent)-livery.luminosity(b.sample(x,y))) < 70:
        accent = fg
    mark = Patch(b,x,y,w,h)
    if d.year < 1988:
        # Fine engraved rules and a single diamond, kept inside the label.
        for u in (.038,.962):
            mark.path([(u,.36),(u+.033,.5),(u,.64),(u-.033,.5)],accent)
            mark.rect(u-.022,.20,u+.022,.232,fg)
            mark.rect(u-.022,.768,u+.022,.80,fg)
        face='serif'
    else:
        # Double speed bars, with the rake of the lettering following the period.
        n = 2 if d.year < 1998 else 3 if d.year < 2014 else 1
        for i in range(n):
            u=.009+i*.024
            for sign in (-1,1):
                a = u if sign==-1 else 1-u-.031
                mark.path([(a,.77),(a+.027,.23),(a+.041,.23),(a+.014,.77)],
                          accent if i==0 else fg)
        face='fast' if 1988<=d.year<=2009 else 'bold'
    return word(b,text,x,y,w*.79,h,face,fg)


def stamped(q, points, edge, field, scale=.88):
    q.path(points,edge)
    q.path([(.5+(x-.5)*scale,.5+(y-.5)*scale) for x,y in points],field)


@signs('classic.marks.ferrari_shield v10.marks.scuderia modern.scuderia.badge')
def racing_shield(q):
    # Clipped shoulders, a high centre point and two fine national chevrons.
    edge = q.info.get('edge',INK)
    stamped(q,[(.048,.095),(.21,.045),(.5,.015),(.79,.045),(.952,.095),
               (.916,.476),(.807,.721),(.5,.99),(.193,.721),(.084,.476)],edge,GOLD,.921)
    for i,colour in enumerate((GREEN,PAPER,ROSSO)):
        u=.116+.256*i
        q.path([(u,.113),(u+.256,.113),(u+.237,.172),(u-.011,.172)],colour)
    # Retain raised forelegs, flowing tail and swept mane in the silhouette.
    q.path([(.417,.205),(.464,.233),(.508,.228),(.572,.266),(.529,.26),
            (.621,.327),(.553,.312),(.602,.396),(.704,.473),(.733,.586),
            (.661,.634),(.723,.698),(.672,.727),(.61,.634),(.526,.629),
            (.45,.703),(.371,.698),(.414,.662),(.461,.587),(.363,.475),
            (.243,.493),(.188,.574),(.157,.562),(.214,.432),(.371,.423),
            (.257,.392),(.199,.423),(.181,.397),(.264,.352),(.406,.377),
            (.431,.279),(.283,.334),(.242,.314),(.308,.276),(.41,.241)],INK)
    q.path([(.69,.521),(.785,.415),(.753,.334),(.803,.233),(.803,.326),
            (.854,.295),(.828,.454),(.754,.551),(.694,.57)],INK)
    q.type('S F',.5,.774,.27,.078,'serif',INK)


@signs('classic.partners.mclaren_crest')
def old_crest(q):
    q.path([(.088,.037),(.383,.037),(.78,.385),(.529,.401)],PAPER)
    q.path([(.917,.029),(.9,.269),(.48,.773),(.132,.773),(.673,.204)],PAPER)
    q.path([(.421,.657),(.679,.475),(.44,.8),(.29,.8)],'#F35324')
    q.type('McLAREN',.5,.914,.94,.13,'fast',PAPER)


@signs('classic.marks.minardi_badge classic.partners.lotus_disc classic.partners.ags_badge classic.partners.arrows_badge')
def historic(q):
    if q.key.endswith('minardi_badge'):
        stamped(q,[(.05,.123),(.5,.048),(.95,.123),(.834,.706),(.5,.981),
                   (.166,.706)],'#DEB72C',INK,.826)
        q.type('M',.5,.418,.522,.374,'serif',PAPER)
        q.type('MINARDI',.5,.691,.387,.098,'condensed','#FDE267')
    elif q.key.endswith('lotus_disc'):
        q.oval(.5,.5,.5,.5,'#155432')
        q.oval(.5,.5,.464,.463,'#E8CE4B')
        q.path([(.105,.61),(.432,.163),(.567,.163),(.895,.61),(.817,.73),(.183,.73)],'#144B34')
        q.type('L',.501,.387,.268,.318,'serif',PAPER)
        q.type('LOTUS',.5,.608,.607,.152,'bold',PAPER)
    elif q.key.endswith('ags_badge'):
        q.oval(.5,.501,.496,.486,PAPER)
        q.oval(.5,.502,.45,.431,'#173F76')
        q.path([(.147,.702),(.709,.816),(.845,.71),(.727,.882)],PAPER)
        q.type('AGS',.497,.486,.77,.42,'fast',PAPER)
    else:
        q.path([(.156,.089),(.919,.089),(.407,.937),(.156,.937)],'#1A3976')
        q.path([(.205,.067),(.548,.715),(.969,.619),(.899,.881),(.507,.881)],ROSSO)
        q.type('A',.512,.387,.41,.476,'black',PAPER)


@signs('classic.craft.diamond v10.marks.diamond modern.enstone.diamond')
def diamond(q):
    c=q.info.get('ink',q.info.get('color'))
    if q.info.get('interior'):
        q.path([(.5,.08),(.926,.5),(.5,.92),(.074,.5)],q.info['interior'])
    q.path([(.486,.012),(.011,.511),(.452,.982),(.566,.861),
            (.244,.513),(.572,.169),(.702,.259),(.727,.243)],c)
    q.path([(.56,.027),(.979,.476),(.496,.983),(.425,.821),
            (.752,.47),(.479,.186)],c)


@signs('classic.woking.mercedes v10.marks.star modern.brackley.star')
def star(q):
    c=q.info.get('light',q.info.get('ink'))
    shade=q.info.get('shade') or livery.blend(c,q.b.sample(q.x,q.y),.32)
    if q.info.get('ring',True):
        q.oval(.5,.5,.498,.498,c)
        fill=PAPER if q.key.endswith('v10.marks.star') else q.info.get('background')
        q.oval(.5,.5,.437,.437,fill or q.ground)
    def at(a,r):
        return .5+r*sin(a),.5-r*cos(a)
    for i in range(3):
        a=tau*i/3
        q.path([at(a-.86,.101),at(a,.481),at(a+.216,.225),at(a+.87,.121),(.5,.5)],c)
        q.path([(.5,.5),at(a,.464),at(a+.216,.234),at(a+.87,.118)],shade)
    q.path([at(tau*i/3,.045) for i in range(3)],q.ground)


@signs('classic.marks.camel_type classic.witney.carnival')
def arch(q):
    # Preserve the vintage continental arc while changing every glyph, including
    # the first one (a manually carved C in the source).
    ink=q.info.get('color',q.info.get('blue'))
    for i,char in enumerate(alias('CAMEL')):
        top=(.209,.09,.019,.09,.209)[i]
        q.type(char,.102+.199*i,.421+top,.203,.728,'serif',ink)
    q.path([(.198,.932),(.509,.805),(.837,.932),(.524,.877)],ink)


@signs('classic.silverstone.sasol classic.marks.rial classic.partners.tag classic.partners.xp')
def cut_type(q):
    labels={'sasol':'SASOL','rial':'RIAL','tag':'TAG','xp':'XP'}
    label=labels[q.key.split('.')[-1]]
    ink=q.info['ink']
    if label=='TAG':
        # The vintage McLaren already prints TOR below this device. Keep
        # the upper cartouche a symbol, including on the reflected flank.
        q.path([(.02,.21),(.96,.04),(.79,.30),(.585,.345),(.45,.865),
                (.318,.979),(.356,.385),(.163,.412)],ink)
        q.path([(.682,.413),(.874,.365),(.615,.68)],ink)
        return
    q.type(label,.5,.473,.97,.862,'fast',ink)
    if label=='RIAL':
        q.path([(.086,.95),(.97,.912),(.811,.992),(.041,.983)],ink)


@signs('heritage.marks.inscribe')
def hb(q):
    q.type('H',.237,.5,.471,1,'black',INK)
    q.type(alias('HB')[-1],.737,.5,.51,1,'black','#DF5834')


@signs('classic.partners.italiya')
def aozora(q):
    # 青空工房. Four independent, raked kanji plates on the BT59. Brush
    # coordinates are reflected by Patch to preserve the reading order.
    plate, ink = q.info['pink'], q.info['navy']
    for k in range(3):
        y = .084 + .289*k
        q.rect(.003, y, .123, y+.259, plate)
        q.rect(.874, y, .997, y+.259, plate)
    strokes = (
        (((.12,.12),(.88,.12)), ((.18,.27),(.82,.27)), ((.05,.42),(.95,.42)),
         ((.50,.03),(.50,.42)), ((.23,.96),(.23,.55),(.78,.55),(.78,.93),(.65,.93)),
         ((.23,.68),(.78,.68)), ((.23,.81),(.78,.81))),
        (((.44,.04),(.54,.18)), ((.11,.36),(.11,.18),(.90,.18),(.90,.35)),
         ((.37,.26),(.30,.39),(.09,.49)), ((.59,.26),(.59,.43),(.91,.43)),
         ((.17,.59),(.83,.59)), ((.50,.59),(.50,.90)), ((.06,.90),(.94,.90))),
        (((.14,.15),(.86,.15)), ((.50,.15),(.50,.86)), ((.05,.86),(.95,.86))),
        (((.08,.08),(.93,.08)), ((.07,.93),(.19,.62),(.19,.22),(.84,.22),(.84,.39),(.19,.39)),
         ((.49,.43),(.56,.55)), ((.19,.55),(.94,.55)), ((.46,.56),(.42,.78),(.24,.95)),
         ((.43,.69),(.82,.69),(.78,.91),(.63,.91))),
    )
    for index, glyph in enumerate(strokes):
        def raised(u, v):
            return .089 + .184*index + .176*u + .056*(1-v), .066 + .884*v
        q.path([raised(0,0), raised(1,0), raised(1,1), raised(0,1)], plate)
        for stroke in glyph:
            q.path([raised(*point) for point in stroke], ink, .071)
