"""Hand-lettered partner signs and compact insignia for the hybrid era."""
from math import atan, degrees, cos, radians, sin, tau
from unittest.mock import patch

import livery
from brands import alias
from studio_badges import signs, INK, PAPER, GOLD, GREEN, ROSSO


def curve(a,b,c,d):
    return [tuple((1-t)**3*i+3*(1-t)**2*t*j+3*(1-t)*t*t*k+t**3*l
                  for i,j,k,l in zip(a,b,c,d)) for t in (n/18 for n in range(19))]


@signs('modern.marks.arrow modern.woking_22.swoosh')
def speedmark(q):
    leading=curve((.017,.697),(.364,.249),(.781,.004),(.957,.178))
    return_edge=curve((.956,.178),(.976,.302),(.883,.586),(.675,.874))
    throat=curve((.675,.874),(.749,.513),(.57,.446),(.029,.721))
    ink=q.info['ink']
    q.path(leading+return_edge+throat,ink)
    q.path([(.197,.75),(.561,.553),(.647,.603),(.599,.684),(.427,.645)],ink)


@signs('modern.faenza_20.alpha')
def summer_wind(q):
    """Draw the hairline prefix of ALTRAVENTI, including on the nose sheet.
    Preserve the local tangent of the second, heavyweight half of the name.
    """
    if alias('ALPHATAURI') != 'ALTRAVENTI':
        raise ValueError('Update the ALTRA stencil')
    angle,ink=q.info['angle'],q.info['ink']
    a=radians(angle)
    def point(u,v):
        x,y=(u-.5)*q.w,(v-.5)*q.h
        return (q.x+x*cos(a)+y*sin(a)/q.b.aspect,
                q.y+y*cos(a)-x*q.b.aspect*sin(a))
    def stroke(points):
        q.b.path([point(*p) for p in points],ink,q.h*.053)
    for x in (.002,.376):
        stroke([(x,1),(x+.046,.016),(x+.092,1)])
        stroke([(x+.02,.595),(x+.074,.595)])
    stroke([(.111,.003),(.111,.984),(.181,.984)])
    stroke([(.162,.016),(.25,.016)])
    stroke([(.206,.016),(.206,1.)])
    stroke([(.266,1.),(.266,.016),(.312,.016)] +
           curve((.312,.016),(.376,.016),(.376,.528),(.312,.528)) + [(.266,.528)])
    stroke([(.308,.528),(.361,1.)])
    q.b.word('TAURI',*point(.743,.507),.523*abs(q.w),q.h*1.028,'black',ink,
             angle=angle,stretch=True)


@signs('modern.faenza_20.orbit')
def interlocking_rings(q):
    # Keep the direction of the animal and the registration of the shoulder
    # across four charts. Split the ring and cut a tapered V in the crossbar.
    q.original(**q.info)
    def notch(points):
        q.b.path([(q.x+q.info['w']*(u-.5),q.y+q.h*(v-.5)) for u,v in points],q.info['bg'])
    notch([(.024,.68),(.242,.631),(.259,.656),(.042,.733)])
    notch([(.057,.77),(.281,.682),(.299,.701),(.089,.819)])
    notch([(.702,.001),(.796,.243),(.928,.001),(.879,.001),(.798,.134),(.756,.001)])


@signs('modern.faenza.torero')
def faenza_mascot(q):
    # The STR10/11 has a separate, hand-shaded animal. Use the same angular
    # ears as the later silver emblem, following the original cowl projection.
    q.original(**q.info)
    def path(points,ink,width=None):
        q.b.path([(q.x+q.info['w']*(u-.5),q.y+q.h*(v-.5)) for u,v in points],
                 ink,None if width is None else width*q.h)
    brow=[(.668,.405),(.686,.224),(.77,.344),(.853,.214),(.846,.429)]
    path(brow,PAPER,.022)
    path(brow+[(.816,.456),(.737,.403)],'#F1242C')
    path([(.693,.272),(.741,.369),(.687,.353)],'#9C071D')
    path([(.836,.273),(.83,.386),(.792,.355)],'#9C071D')
    path([(.715,.444),(.772,.464),(.817,.531)],'#FEB9AF',.014)


@signs('modern.y2015.e23')
def enstone_sponsor(q):
    """Keep the original E and N cuts, replacing the final two uprights
    with a compressed I and an open-centred italic O in both cowl charts.
    """
    if q.info['part'] not in ('cover','fin'):
        return q.original(**q.info)
    if alias('GENII') != 'GENIO':
        raise ValueError('Update the GENIO hand lettering')
    from paint.modern import y2015
    icon=y2015.icon
    def lettering(b,x,y,w,h,shapes,color):
        stems=(
            ((.795,.01),(.845,.01),(.824,.989),(.773,.989)),
            ((.891,.01),(.969,.01),(.998,.087),(.976,.904),(.945,.989),(.869,.989),
             (.844,.904),(.864,.087),(.891,.01),(.90,.173),(.886,.827),(.935,.827),
             (.951,.173),(.90,.173)),
        )
        return icon(b,x,y,w,h,(*shapes[:2],*stems),color)
    # Scope the borrowed drawing routine to the two panels. The driver's
    # flag and the three-pointed star on this very car also use icon().
    with patch.object(y2015,'icon',lettering):
        return q.original(**q.info)


@signs('modern.woking_22.team_name')
def papaya(q):
    # The compact leading monogram shares a baseline with the wordmark.
    q.path([(.008,.94),(.106,.06),(.143,.06),(.143,.583),(.21,.06),(.248,.06),
            (.235,.936),(.19,.936),(.196,.487),(.14,.936),(.097,.936),
            (.099,.488),(.047,.936)],q.info['ink'])
    name=alias('McLaren')
    q.type(name[1:],.633,.502,.731,.881,'fast',q.info['ink'])


@signs('modern.woking_22.trace_name')
def trace(q):
    q.type('DARKTRACE',.501,.494,.806,.671,'round',q.info['ink'])


@signs('modern.marks.alpine')
def summit(q):
    ink=q.info['color']
    q.path([(.035,.948),(.502,.04),(.638,.04),(.238,.948)],ink)
    q.path([(.566,.247),(.656,.096),(.888,.948),(.696,.948)],ink)
    q.path([(.008,.716),(.598,.524),(.977,.333),(.857,.66),(.146,.8)],ink)


@signs('modern.grove.w_mark')
def grove(q):
    ink=q.info['ink']
    q.path([(.019,.032),(.21,.032),(.312,.602),(.467,.21),(.554,.21),
            (.648,.614),(.828,.032),(.992,.032),(.696,.959),(.592,.959),
            (.494,.578),(.341,.959),(.233,.959)],ink)
    q.path([(.388,.017),(.732,.017),(.686,.134),(.432,.134)],ink)


@signs('modern.nosemarks22.badge')
def modern_star(q):
    # Keep a bright machined bezel, shorten each blade and leave a small
    # triangular aperture at the root. The centre shows the body colour.
    def at(a,r):
        return .5+r*sin(a),.5-r*cos(a)
    def ring(r,c,width):
        q.path([at(tau*i/96,r) for i in range(97)],c,width)
    ring(.474,'#16191F',.044)
    tones=('#1D272F','#DBE7F5','#626F79','#182129','#F5FCFF','#C1D1DC','#223747','#EEEEEE')
    for i in range(96):
        m,j=divmod(i,12)
        u,v=tau*i/96,tau*(i+1.12)/96
        q.path([at(u,.464),at(v,.464),at(v,.491),at(u,.491)],
               livery.blend(tones[m],tones[(m+1)%len(tones)],j/12))
    ring(.453,'#CFDEEC',.007)
    for k in range(3):
        a=k*tau/3
        tip,left,right=at(a,.455),at(a-.96,.105),at(a+.78,.095)
        start=at(a,.031)
        q.path([start,left,tip,right],INK)
        q.path([start,at(a-.96,.093),tip],('#353F4B','#C0C9D2','#6F7582')[k])
        q.path([start,tip,at(a+.08,.277),at(a+.73,.084)],('#FBFEFF','#414D59','#E1F1FA')[k])
        q.path([start,tip],PAPER,.006)


@signs('modern.nosemarks22.ferrari_emblem')
def plate(q):
    from paint.modern.scuderia import horse
    outline=[(.011,.042),(.989,.042),(.989,.866),(.875,.974),(.125,.974),(.011,.866)]
    q.path(outline,INK)
    q.path([(.5+.933*(u-.5),.5+.946*(v-.5)) for u,v in outline],GOLD)
    for i,c in enumerate((GREEN,PAPER,ROSSO)):
        q.rect(.035+.31*i,.031,.345+.31*i,.104,c)
    horse(q.b,q.x,q.y-.072*q.h,abs(q.w)*.757,q.h*.589)
    q.type('Ferrari',.5,.827,.792,.129,'serif',INK)


@signs('modern.marks.wings')
def wings(q):
    dark,metal=q.info['field'],q.info['stroke']
    for side in (-1,1):
        def at(u,v):
            return .5+.5*side*u,v
        shape=[(.0,.081),(.15,.081),(.225,.151),(.971,.151),(.809,.49),
               (.398,.676),(.25,.944),(.124,.861),(0,.927)]
        q.path([at(u,v) for u,v in shape],metal)
        for k in range(9):
            q.path([at(.117+.014*k,.812-.024*k),at(.191+.087*k,.187)],dark,.018)
        for t in (.23,.379,.532):
            q.path([at(.0,t+.061),at(max(.48,1.12-.93*t),t)],dark,.013)
    q.path([(.234,.124),(.766,.124),(.718,.474),(.282,.474)],dark)
    q.type('ASTON MARTIN',.5,.304,.427,.233,'bold',metal)


@signs('modern.marks.haas modern.haas_19.stencil')
def stencil(q):
    # HAYN. Maintain the leaning four-letter lock-up, the long H spur and
    # the pitch specified for each individual sidepod and endplate.
    if alias('HAAS')!='HAYN':
        raise ValueError('Update the hand-cut HAYN stencil')
    pitch=q.info.get('pitch',q.info.get('slope',0))*(-1 if q.b.left else 1)
    strokes=[
        [(0,.568),(.024,.382),(.074,.382),(.074,.018),(.132,.018),(.132,.382),
         (.193,.382),(.193,.018),(.251,.018),(.251,.978),(.193,.978),
         (.193,.587),(.132,.587),(.132,.978),(.074,.978),(.074,.568)],
        [(.269,.978),(.345,.018),(.414,.018),(.489,.978),(.427,.978),
         (.414,.763),(.347,.763),(.337,.587),(.399,.587),(.378,.264),(.326,.978)],
        [(.46,.018),(.523,.018),(.579,.427),(.632,.018),(.696,.018),
         (.611,.612),(.611,.978),(.55,.978),(.55,.612)],
        [(.706,.978),(.706,.018),(.764,.018),(.87,.628),(.87,.018),(.931,.018),
         (.931,.978),(.871,.978),(.763,.389),(.763,.978)],
    ]
    shapes=[[(.869*u+.184*(1-v),.5+(v-.5)*(1-abs(pitch))+pitch*(.5-u))
             for u,v in s] for s in strokes]
    if q.info.get('border'):
        for path in shapes:
            q.path(path+path[:1],q.info['border'],.065)
    for path in shapes:
        q.path(path,q.info['ink'])


@signs('modern.kannapolis.crest')
def banbury(q):
    ink=q.info['ink']
    q.oval(.5,.5,.49,.48,ink)
    q.oval(.5,.5,.421,.407,q.info['field'])
    q.path([(.177,.804),(.416,.2),(.552,.2),(.31,.804)],ink)
    q.path([(.443,.804),(.678,.2),(.821,.2),(.587,.804)],ink)
    q.path([(.025,.598),(.514,.422),(.83,.447),(.712,.554),(.375,.55)],ink)


@signs('modern.sauber_23.kick')
def kick(q):
    ink=q.info['ink']
    q.path([(.035,.049),(.345,.049),(.345,.396),(.514,.396),(.514,.223),
            (.684,.223),(.684,.049),(.979,.049),(.979,.338),(.792,.338),
            (.792,.447),(.649,.447),(.649,.556),(.807,.556),(.807,.674),
            (.979,.674),(.979,.952),(.684,.952),(.684,.787),(.532,.787),
            (.532,.624),(.345,.624),(.345,.951),(.035,.951)],ink)


@signs('modern.nosemarks22.pirelli')
def tyre_supplier(q):
    c=q.info['ink']
    q.path([(.016,.966),(.016,.042),(.932,.042),(.98,.092),(.98,.285),
            (.925,.36),(.115,.36),(.115,.966)],c)
    q.path([(.115,.145),(.857,.145),(.88,.205),(.837,.248),(.115,.248)],q.ground)
    q.type('IRELLI',.563,.706,.843,.521,'black',c)


@signs('modern.marks.okx')
def exchange(q):
    c=q.info['color']
    q.path([(.043,.047),(.245,.047),(.284,.174),(.284,.737),(.231,.885),
            (.049,.885),(.004,.759),(.004,.179)],c)
    q.rect(.091,.247,.199,.683,q.ground)
    q.path([(.156,.571),(.226,.571),(.322,.98),(.239,.98)],c)
    q.path([(.316,.047),(.41,.047),(.464,.653),(.539,.047),(.621,.047),
            (.52,.901),(.407,.901)],c)
    for side in (-1,1):
        q.path([(.814+side*(u-.814),v) for u,v in
                ((.65,.047),(.758,.047),(.957,.901),(.848,.901))],c)


@signs('modern.charging.oracle modern.lettering.stake modern.faenza_25.visa '
       'modern.maranello_20.ray_ban modern.y2011.script modern.lettering.alfa')
def signature(q):
    label,face={
        'oracle':('ORACLE','round'), 'stake':('Stake','elegant'),
        'visa':('VISA','fast'), 'ray_ban':('Ray-Ban','elegant'),
        'script':('Virgin','elegant'), 'alfa':('Alfa Romeo','elegant')
    }[q.key.split('.')[-1]]
    ink=q.info.get('ink',PAPER)
    slope=q.info.get('slope',0)
    if label=='VISA':
        angle=slope
    else:
        angle=degrees(atan(slope*q.h/max(.001,abs(q.w)*q.b.aspect)))
        if label=='ORACLE':
            angle=degrees(atan(-slope/max(.001,abs(q.w)*q.b.aspect)))
    if q.info.get('stacked'):
        q.type('Alfa',.341,.279,.578,.453,face,ink)
        q.type('Romeo',.573,.721,.826,.459,face,ink)
    else:
        q.b.word(label,q.x,q.y,abs(q.w)*.987,q.h*.929,face,ink,angle=angle,stretch=True)
    if label=='Virgin':
        q.path([(.037,.968),(.472,.857),(.989,.65),(.829,.781),(.432,.909)],ink)


@signs('modern.hinwil.serpent')
def serpent(q):
    # The winding serpent and the national cross are separate from the
    # circular inscription. The latter is typeset glyph by glyph.
    q.original(**q.info)
    for u in (.38,.62):
        q.path([(u-.045,.873),(u,.83),(u+.045,.865),(u,.906)],q.info['ink'])
