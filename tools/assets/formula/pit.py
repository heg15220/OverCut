"""Cockpit, mechanical steering and mirrors. The seated driver belongs to the game."""
from math import cos, sin, pi, tau
from surface import SIDES, arc, signed, spline, mix
from instruments import layout, switches, external


def bucket(d):
    p=d.part('Cockpit • seat and head pads')
    c=d.headY
    # Inclined seat shell. Taper the top so that a separate helmet fits between the pads.
    rows=[]
    for z,dy,width,depth in spline([(.151,.342,.148,.107),(.182,.138,.152,.092),
            (.236,.027,.161,.078),(.382,-.071,.177,.066),
            (.52,-.122,.179,.062),(d.rimZ-.041,-.151,.159,.044),
            (d.rimZ-.018,-.154,.128,.021)],d.level(3,2,1)):
        rows.append([(width*u,c+dy+depth*abs(u)**3,z) for u in arc(d.level(16,10,5),-1,1)])
    seat=d.form.get('seatTone','velvet')
    p.grid(seat,rows,flip=True,shade=lambda p,u,v:.51+.42*v,tile=(3,5))
    p.hose('foam',rows[-1],.011)
    padZ=d.rimZ+.040 if d.old else d.rimZ-.058
    p.box('foam',(0,c-.168,padZ),(.265,.055,.145),.025)
    if d.lod==2:
        return
    p.poly('@headrest',[(-.106,c-.139,padZ-.026),(.106,c-.139,padZ-.026),
           (.106,c-.139,padZ+.029),(-.106,c-.139,padZ+.029)],True,
           [(1,0),(0,0),(0,1),(1,1)])
    for s in SIDES:
        edge=[row[0 if s<0 else -1] for row in rows]
        p.hose('foam',edge,.009,steps=6)
        if not d.old:
            path=[(s*x,c+dy,d.rimZ-dz) for x,dy,dz in [
                   (.123,-.159,.046),(.151,-.087,.044),(.161,.003,.045),
                   (.167,.129,.054),(.175,.20,.073),(.187,.244,.117)]]
            p.hose('velvet',path,[.023,.022,.021,.022,.019,.012],steps=12,oval=2.04,hint=(0,0,1))
        if not d.lod:
            # Webbing, folded edge, adjusters, lap belt, quick-release buckle.
            belt=[(s*x,c+dy,z) for x,dy,z in ((.091,-.141,d.rimZ-.08),(.092,-.088,.485),
                   (.067,-.023,.326),(.045,.127,.208),(.020,.221,.199))]
            p.grid(d.form.get('harness','raw'), [[(x-.023,y,z),(x+.023,y,z)] for x,y,z in belt])
            for side in SIDES:
                p.hose('velvet',[(x+side*.022,y,z) for x,y,z in belt],.0023,steps=6)
            p.box('brushed',(s*.085,c-.068,.425),(.056,.013,.047),.006)
            p.box('matte',(s*.085,c-.057,.421),(.041,.017,.024),.003)
            p.rod('raw',(s*.153,c+.221,.216),(s*.007,c+.225,.19),.022,oval=.25)
    if d.lod==0:
        p.rod('brushed',(0,c+.228,.18),(0,c+.228,.212),.029,steps=22)
        p.rod('brake',(0,c+.228,.212),(0,c+.228,.22),.023,steps=22)
        if not d.paddles:
            p.rod('brushed',(.156,c+.294,.183),(.148,c+.266,.464),.007,.005)
            p.bulb('matte',(.148,c+.266,.472),(.019,.019,.026))


def wheel(d):
    """Model the whole rim in its own local frame. The runtime turns it around glTF Z."""
    X,Y,Z=0,d.steerY,d.steerZ
    design=layout(d)
    circular=design=='round'
    horseshoe=design=='arch' or design=='segment' and d.year<=2000
    dashboard=external(d)
    oled=d.year>=2014
    tilt=.222 if circular else .144 if horseshoe else .103
    pivot=(X,Y,Z)
    p=d.part('steering_wheel',pivot)
    p.tilt=tilt
    fixed=d.part('Cockpit • dashboard and column')
    def at(x,z,protrusion=0.):
        return (x,Y-protrusion,Z+z)
    def world(x,z,pr=0.):
        return (x,Y+sin(tilt)*z-cos(tilt)*pr,Z+cos(tilt)*z+sin(tilt)*pr)
    def panel(mat,points,bottom,top,sides='raw',uv=None):
        p.slab(mat,[at(x,z,bottom) for x,z in points],(0,bottom-top,0),sides,uv)
    def pad(mat,x,z,w,h,top,bevel=.004,base=0):
        b=min(w*.4,h*.4,bevel)
        pts=[(x+xx,z+zz) for xx,zz in ((b-w/2,-h/2),(w/2-b,-h/2),(w/2,b-h/2),
             (w/2,h/2-b),(w/2-b,h/2),(b-w/2,h/2),(-w/2,h/2-b),(-w/2,b-h/2))]
        panel(mat,pts,base,top)
    def stud(mat,x,z,back,height,rad,steps=14,r2=None):
        p.rod(mat,at(x,z,back),at(x,z,back+height),rad,r2,steps)
    def hexes(x,z,rr,number,h):
        for a in arc(number)[:-1]:
            stud('alloy',x+rr*cos(a),z+rr*sin(a),h,.0024,.00225,6)
    fixed.rod('carbon',world(0,0,-.128),world(0,0,-.029),.034,.025)
    fixed.rod('graphite',world(0,0,-.117),world(0,0,-.089),.048,.041)
    stud('brushed',0,0,-.088,.041,.028,24)
    stud('gold',0,0,-.066,.018,.032,20)
    stud('raw',0,0,-.046,.043,.039,20)
    if circular:
        rimM=[.278,.278]
        height=.008
        # A three-spoke dished wheel with a stitched suede grip.
        p.torus('velvet',pivot,.121,.0177,d.level(64,36,16),d.level(14,8,5),'y')
        for a in (0,-pi/2,pi):
            outline=[(.01,-.018),(.112,-.013),(.12,.012),(.011,.026)]
            panel('graphite',[(x*cos(a)-z*sin(a),x*sin(a)+z*cos(a)) for x,z in outline],-.011,.001)
            if not d.lod:
                for r in (.057,.079,.094):
                    stud('shadow',r*cos(a),r*sin(a),.001,.0008,.0058 if r<.07 else .004)
        stud('matte',0,0,-.011,.019,.035,22)
        stud('graphite',0,0,.008,.003,.018,22)
        if not d.lod:
            hexes(0,0,.026,6,.007)
            for s in SIDES:
                stud('rubber',s*.093,.012,.001,.005,.012)
                stud('red' if s<0 else 'green',s*.093,.012,.006,.007,.0085)
            p.hose('amber',[at(.121*cos(a),.121*sin(a)) for a in arc(3,1.525,1.616)],.018,steps=14)
            for a in arc(86)[:-1]:
                start=at(.114*cos(a),.114*sin(a),.0163)
                end=at(.111*cos(a+.041),.111*sin(a+.041),.0154)
                p.rod('graphite',start,end,.00085,steps=5)
        if d.paddles and d.lod<2:
            for s in SIDES:
                pad('carbon',s*.101,.01,.03,.107,-.031,.008,-.038)
                p.rod('brushed',at(0,0,-.045),at(s*.098,.017,-.036),.009,.013,steps=8,oval=.41)
                for t in (-1,1):
                    stud('brushed',.099*s,.032*t,-.033,.004,.003,8)
        # Recessed instrument binnacle behind the removable wheel.
        fixed.box('weave',(0,d.dashY-.055,Z+.012),(.273,.061,.128),.022)
        if d.year>=1992 or d.paddles:
            # A compact bank of lamps above a recessed digital tachometer.
            loc=d.dashY-.093
            fixed.box('graphite',(0,loc,Z+.038),(.207,.018,.062),.006)
            fixed.box('lcd',(0,loc-.009,Z+.037),(.181,.005,.046),.002)
            for k in range(-5,6):
                x=k*.0135
                fixed.rod('red' if k>=3 else 'amber' if k>=0 else 'green',
                          (x,loc-.01,Z+.061),(x,loc-.014,Z+.061),.0035,steps=8)
            if not d.lod:
                digits=('abcefg','cf','acdeg','acdfg','bcdf','abdfg','abdefg','acf','abcdefg','abcdfg')
                for offset,readout in ((-.066,'0000'),(.043,'100')):
                    for i,val in enumerate(readout):
                        x=offset+.012*i
                        for k,(dx,dz) in enumerate(((0,2),(-1,1),(1,1),(0,0),(-1,-1),(1,-1),(0,-2))):
                            if 'abcdefg'[k] in digits[int(val)]:
                                size=(.0013,.0015,.007) if dx else (.007,.0015,.0013)
                                fixed.box('amber',(x+.0035*dx,loc-.012,Z+.038+.0045*dz),size)
        for k,r in (((-1,.028),(0,.047),(1,.028)) if d.year<1992 and not d.paddles else ()):
            x=k*.088
            z=Z+.013
            y=d.dashY-.085
            fixed.rod('steel',(x,y+.014,z),(x,y-.012,z),r,steps=24)
            fixed.rod('shadow',(x,y-.012,z),(x,y-.014,z),r-.003,steps=24)
            if not d.lod:
                for a in arc(14,-pi*.2,pi*1.21):
                    fixed.rod('ceramic',(x+.78*r*cos(a),y-.015,z+.78*r*sin(a)),
                              (x+.89*r*cos(a),y-.015,z+.89*r*sin(a)),.0009,steps=4)
                fixed.rod('red',(x,y-.016,z),(x-r*.61,y-.016,z+r*.39),.0016,.0007,6)
        if d.year<1992 and not d.paddles:
            # Leave the three physical needles clear. The live gear and
            # revs widget has its own small window above the tachometer.
            width,h,zc=.052,.026,.076
            height=-.019
            fixed.box('graphite',world(0,zc,height-.01),(.073,.017,.041),.004)
        else:
            width,h,zc=.062,.031,.042
            height=-.014
        fixed.poly('@dash',[world(x*width,zc+z*h,height) for x,z in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],
                   uvs=[(0,0),(1,0),(1,1),(0,1)])
        if not d.lod:
            p.poly('@placard',[at(x*.036,z*.012,.0112) for x,z in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],
                   uvs=[(0,0),(1,0),(1,1),(0,1)])
    else:
        rimM=[.286,.215 if horseshoe else .188]
        bridge=design in ('butterfly','bridge')
        crown=.009 if horseshoe and dashboard else .024 if bridge else .071
        # The lower centre of the yoke exposes the fixed dash behind it.
        face=[(-.108,-.056),(-.091,-.071),(.091,-.071),(.108,-.056),(.108,.047),
              (.097,.069),(.068,.063),(.049,crown),(-.049,crown),(-.068,.063),
              (-.097,.069),(-.108,.047)]
        panel('weave',face,-.022,.018)
        p.poly('@placard',[at(x,z,.0186) for x,z in face],
               uvs=[(.5+x/.216,.5+z/.144) for x,z in face])
        if dashboard:
            width,h,zc=(.107,.055,.070) if oled else (.094,.043,.053)
            height=-.039
            fixed.box('weave',world(0,zc,height-.024),(.162,.037,h+.038),.011)
            fixed.box('lcd',world(0,zc,height-.011),(width+.015,.014,h+.009),.004)
            fixed.poly('@dash',[world(x*width,zc+z*h,height) for x,z in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],
                       uvs=[(0,0),(1,0),(1,1),(0,1)])
            if d.lod<2:
                for i in range(-7,8):
                    mat='green' if i<=-2 else 'red' if i<=3 else 'blue'
                    fixed.rod(mat,world(.0069*i,zc+h/2+.011,height-.006),
                              world(.0069*i,zc+h/2+.011,height+.001),.0025,steps=6)
        else:
            width,h,zc=(.104,.056,.025) if oled else (.089,.032,.033)
            height=.027
            pad('graphite',0,zc,width+.012,h+.009,.026,.004,.012)
            p.poly('@dash',[at(x*width,zc+z*h,height) for x,z in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],
                   uvs=[(0,0),(1,0),(1,1),(0,1)])
        for s in SIDES:
            # Separate sculpted left and right grips with thumb recess, finger relief and paddles.
            stations=[(.075,-.063,.017),(.105,-.061,.019),(.119,-.048,.022),
                      (.121,-.023,.021),(.121,.006,.019),(.119,.027,.017),
                      (.122,.048,.021),(.116,.068,.018),(.093,.073,.017),(.075,.067,.016)]
            if horseshoe:
                stations[0]=(.055,-.075,.016)
                stations[-1]=(.063,.089,.015)
            elif design=='butterfly':
                stations[0]=(.065,-.043,.014)
                stations[-1]=(.084,.047,.013)
            elif d.team in ('ferrari','mclaren') and oled:
                stations[0]=(.089,-.041,.014)
                stations[1]=(.101,-.053,.019)
                stations[3]=(.127,-.028,.019)
                stations[-1]=(.067,.069,.015)
            path=[at(s*x,z,.002) for x,z,r in stations]
            p.hose('velvet',path,[r for x,z,r in stations],steps=d.level(16,9,5),hint=(0,1,0),oval=1.069)
            if d.lod<2:
                p.rod('graphite',at(0,.006,-.046),at(s*.105,.036,-.042),.012,.017,oval=.29)
                pad('weave',s*.105,.015,.029,.094,-.036,.01,-.044)
                if d.year>=2000:
                    pad('raw',s*.076,-.049,.064,.022,-.042,.006,-.05)
                    p.rod('graphite',at(0,-.015,-.048),at(s*.082,-.043,-.043),.011,.008,oval=.32)
                for i,(x,z) in enumerate(switches(d)):
                    cc=('red','green','amber','blue','teal','white')[(i+2*s)%6]
                    stud('matte',s*x,z,.013,.012,.010,d.level(16,8,5))
                    stud(cc,s*x,z,.024,.006,.0077,d.level(16,8,5),.0064)
                if not d.lod:
                    stud('graphite',s*.105,.018,.003,.023,.009,16)
                    for row in range(5):
                        pad('brushed',s*.105,.011+row*.0034,.013,.0013,.027,.0004,.022)
        if horseshoe:
            p.hose('velvet',[at(.117*cos(a),.108*sin(a)) for a in arc(d.level(27,18,8),pi*.24,pi*.76)],.012)
        if design=='bridge':
            p.hose('weave',[at(.108*cos(a),-.063-.019*sin(a)) for a in arc(d.level(27,18,8),0,pi)],.01)
        if d.lod<2:
            for i in ([] if dashboard else range(-7,8)):
                mat='green' if i<=-2 else 'red' if i<=3 else 'blue'
                pad(mat,i*.0067,.063,.0049,.0049,.022,.001,.019)
            for i in range(-1,2):
                x,z=i*.037,-.031 if i else -.042
                stud(('red','white','amber')[i+1],x,z,.014,.006,.0154,20)
                stud('rubber',x,z,.020,.011,.013,16)
                stud('graphite',x,z,.031,.003,.0098,16)
                if not d.lod:
                    for a in arc(12)[:-1]:
                        stud('white',x+.014*cos(a),z+.014*sin(a),.019,.0016,.00084,6)
                    a=(i-.4)*.972
                    p.rod('ceramic',at(x,z,.034),at(x+.009*sin(a),z+.009*cos(a),.034),.00124,steps=6)
    axis=[0,round(sin(tilt),6),round(cos(tilt),6)]
    up=[0,axis[2],-axis[1]]
    centre=[0,round(Z,5),round(-Y,5)]
    sx,sy,sz=world(0,zc,height)
    d.steering=dict(status='measured',method='design',confidence='high',
                   centre=centre,normal=axis,up=up,screen=[0,round(sz,6),round(-sy,6)],rimM=rimM,
                   lcdM=[width,h],fixed=dashboard,layout=design,
                   eyeBehindM=round(d.eyeBehind,5),node=dict(status='split',name=p.name,
                   pivot=centre,pivotShiftM=0,axis=axis,up=up,rimM=rimM))


def mirrors(d):
    p=d.part('Mirrors')
    width=.129 if d.old else .161 if d.year<2023 else .214
    tall=.059 if d.old else .057
    late=d.year>=2019
    dx=.389 if d.old else .426 if not late else .517
    if d.feature('outboard-mirrors','pod-mirrors'):
        dx=.581
    dx=d.form.get('mirrorX',dx)
    y=d.headY+d.form.get('mirrorY',.317 if d.old else .404 if not late else .436)
    z=d.coaming+d.form.get('mirrorZ',.039 if d.old else .059)
    for s in SIDES:
        x=dx*s
        coat=d.finish.side('mirror',s)
        if d.id=='2009-red-bull-rb5':
            # Barcelona. The mirror sits on the shoulder vane itself,
            # without a bar running across the opening to the monocoque.
            lead,edge,lift,roll=d.form['shoulderFence']
            root=(s*(d.podHalf+edge-.052),d.podY+lead-.049,d.podTop+lift-.011)
            p.rod(coat,root,(x+s*.056,y+.009,z-.014),.018,.012,
                  steps=d.level(10,8,6),hint=(1,0,0),oval=1.97)
        else:
            path=[(s*.248,y-.051,z-.107),(s*.30,y-.024,z-.046),
                  (x-s*.059,y+.01,z-.046),(x-s*.035,y+.018,z-.015)]
            p.hose('carbon' if late else coat,path,[.014,.01,.009,.012],steps=d.level(12,7,5),oval=.53)
        if d.feature('mirror-spar'):
            from wings import section
            # W13. The upper side-impact spar is outside the radiator cover.
            wing=[(s*mix(.222,.741,t),y+.096-.074*t*t,z-.094+.038*t*t,
                   .193-.053*t,.026+.017*t) for t in (0,.15,.4,.65,.82,.94,1)]
            section(p,wing,'base','carbon',t=.199,camber=.026,fwd=s<0)
            p.rod('base',(x+s*.021,y,z-.076),(x+s*.024,y+.017,z-.021),.017,
                  hint=(1,0,0),oval=2.14)
            if d.lod<2:
                for j in range(5):
                    xx=s*(.518+.041*j)
                    tip=z-.064+.003*j
                    p.slab('carbon',[(xx,y+.032,tip-.018),(xx,y-.043,tip-.011),
                           (xx,y-.029,tip+.034),(xx,y+.01,tip+.029)],(s*.004,0,0),flip=s>0)
        elif late or dx>.52 and d.id!='2009-red-bull-rb5':
            ax,ay,az=d.guide['mirror'][s]
            p.rod('carbon',(ax,ay,az-.011),(x+s*.027,y+.015,z-.023),
                  .014,.009,hint=(1,0,0),oval=2.18)
        n=d.level(32,16,8)
        def ring(depth,scale):
            a=arc(n)
            return [(x+width*.50*signed(cos(t),.51)*scale,
                    y+depth-s*.015*signed(cos(t),.51),
                    z+.5*tall*signed(sin(t),.51)*scale) for t in a]
        housing=[ring(h,r) for h,r in ((.071,.11),(.066,.54),(.046,.89),(.017,1.06),
                    (-.019,1.06),(-.027,1),(-.029,.909))]
        if d.id=='2009-red-bull-rb5' or 'mirrorStamp' in d.form:
            # Reuse an existing emblem on the curved housing. The centre
            # is measured down from the top of the original painted panel.
            tag,cx,cy,du,dv=d.form.get('mirrorStamp',('@number',.5,.5,1.,1.))
            label=d.finish.side(tag,s)
            if label.endswith('L'):
                cx=1-cx
            if not (du>0 and dv>0 and du/2<=cx<=1-du/2 and dv/2<=cy<=1-dv/2):
                raise ValueError(f'{d.id} mirror artwork outside {label}')
            def uv(point,u,v):
                return (cx-du*(point[0]-x)/(width*1.1),1-cy+dv*(point[2]-z)/(tall*1.08))
            start=len(p.pts)
            p.grid(label,housing[:4],uv=uv,wrap=True)
            p.poly(label,housing[0][:-1],True,[uv(q,0,0) for q in housing[0][:-1]])
            p.sm[-1]=True
            p.grid(coat,housing[3:],wrap=True)
            p.continuous(start)
        else:
            p.grid(coat,housing,wrap=True)
            p.poly(coat,housing[0][:-1],True)
        p.grid('rubber',[housing[-1],ring(-.029,.865),ring(-.018,.819)],wrap=True)
        p.poly('glass',ring(-.021,.858)[:-1])
        if late and d.lod<2:
            p.box('raw',(x,y+.017,z+.041),(width+.023,.074,.006),.002)
            for g in SIDES:
                p.rod('black',(x+g*width*.439,y+.025,z+.019),(x+g*width*.439,y+.017,z+.043),
                      .012,hint=(1,0,0),oval=.22)


def guard(d):
    p=d.part('Halo')
    Y,Z=d.headY,d.headZ
    shift=d.form.get('haloHeight',.137)-.15
    for s in SIDES:
        arc_guide=[(-.182,.215,-.029),(-.148,.225,.042),(-.086,.242,.112),
            (.025,.25,.155),(.17,.234,.177),(.321,.212,.176),
            (.441,.177,.165),(.535,.097,.154),(.555,.052,.150),(.56,0,.15)]
        pts=spline(arc_guide,d.level(4,2,1))
        path=[(s*x,Y+y,Z+z+shift*min(1,(y+.182)/.222)) for y,x,z in pts]
        coat=d.finish.side('halo',s)
        radii=[.023+.015*(1-min(1,(y+.182)/.24)) for y,x,z in pts]
        p.hose(coat,path,radii,steps=d.level(20,12,7),oval=.93)
        if d.feature('rainbow-halo'):
            # Six coloured wraps straddling the crest of each side arm.
            for i,colour in enumerate(('red','orange','amber','green','blue','violet')):
                band=[]
                for v in (0.,.5,1.):
                    f=(len(path)-1)*(.463+.0219*(i+v))
                    a=int(f)
                    band.append(tuple(mix(x,y,f-a) for x,y in zip(path[a],path[a+1])))
                p.hose(colour,band,.0247,steps=d.level(20,12,7),oval=.93)
        p.bulb('weave',(s*.222,Y-.159,Z-.014),(.055,.078,.042),steps=d.level(20,12,6),shape=.66)
        if d.lod<2:
            points=[(x+s*.014,y,z+.024) for x,y,z in path[4:-2]]
            p.hose('carbon',points,.008,steps=8,oval=.49)
            p.rod('brushed',(s*.226,Y-.171,Z+.012),(s*.232,Y-.172,Z+.029),.011,.009,8)
    path=[(0,Y+.63,d.coaming-.021),(0,Y+.611,d.coaming+.011),(0,Y+.592,Z+.035),
          (0,Y+.572,Z+.122+shift),(0,Y+.561,Z+.148+shift)]
    p.hose('halo',path,[.054,.039,.032,.034,.048],steps=d.level(20,10,6),oval=.41,hint=(1,0,0))
    p.bulb('halo',(0,Y+.561,Z+.145+shift),(.036,.039,.028),shape=.82)


def cockpit(d):
    bucket(d)
    wheel(d)
    mirrors(d)
    if d.halo:
        guard(d)
    if d.year<=1995:
        p=d.part('Cockpit • wind deflector')
        # Folded lip following the opening, high enough for the binnacle but below the eye line.
        h=d.form.get('deflector',.043 if d.year<1991 else .036)
        bottom=[]
        top=[]
        for a in arc(d.level(36,20,10),-pi/2,pi/2):
            x=.208*sin(a)
            v=cos(a)
            y=d.dashY-.193+.19*v
            z=d.coaming-.021+.011*v
            bottom.append((x,y,z))
            top.append((x*.981,y-.053*v,z+.012+h*v**.57))
        p.grid('visor',[bottom,top],flip=True)
        p.grid('raw',[bottom,top])
        p.hose('raw',top,.0031,6)
