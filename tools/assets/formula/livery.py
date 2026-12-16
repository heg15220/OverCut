"""Original UV artwork. The source photos are references only and never texture inputs.

Atlas coordinates below are at 2048 px. The editable source and showroom use twice this
linear resolution. Every band has a gutter for filtered mip levels at distance.
"""
from functools import lru_cache
import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageColor

PANELS={
    'pod':(0,0,1032,286), 'cover':(0,286,1032,570), 'tub':(0,570,1032,764),
    'deck':(0,764,1032,988), 'sill':(0,988,1032,1070),
    'frontWing':(0,1070,1032,1222), 'rearWing':(0,1222,1032,1420),
    'flap':(0,1420,1032,1552), 'tyre':(0,1552,496,2048),
    'wheelCover':(496,1552,992,2048), 'rearEnd':(1032,0,1548,446),
    'frontEnd':(1032,446,1548,644), 'cockpit':(1032,644,1548,780),
    'fin':(1032,780,1548,984), 'number':(1032,984,1290,1186),
    'dash':(1290,984,1548,1186), 'headrest':(1032,1186,1548,1326),
    'flapRear':(1032,1326,1548,1470), 'floor':(1032,1470,1548,1552),
    'nose':(1548,0,2048,1470), 'rearLogo':(1548,1470,2048,1650),
    'coverTop':(992,1552,1548,1676), 'frontFlap':(992,1676,1548,1800),
    'placard':(992,1800,1548,2048),
    # Free end of the last palette row, clear of the 71 colour swatches.
    'mirror':(1664,2000,2048,2048)
}
GUTTER=7
SCALE=2
# 'R' panels use +X in Blender. On the left the spatial mask is reflected
# but lettering still reads forwards. A single 4K texture holds both sides.
SIDED=frozenset(('pod','cover','deck','tub','cockpit','frontEnd','rearEnd','fin','sill',
                 'frontWing','frontFlap'))
for name in SIDED:
    x,y,x1,y1=PANELS[name]
    PANELS[name]=(x,y,(x+x1)//2,y1)
    PANELS[name+'L']=((x+x1)//2,y,x1,y1)
# Material colours in sRGB. Palette cells have independent metallic and roughness values.
SWATCH={
    'white':('#f5f5f2',.31,.10), 'black':('#0c0d10',.33,.16),
    'rubber':('#242528',.79,.02), 'sidewall':('#1b1b1f',.73,.02),
    'carbon':('#1d2024',.43,.30), 'raw':('#25272b',.52,.43),
    'matte':('#101116',.67,.04), 'alloy':('#a3a8b1',.29,.91),
    'brushed':('#7a8089',.40,.89), 'chrome':('#e9eef2',.17,.97),
    'silver':('#d0d2d3',.24,.79), 'gold':('#daae5c',.31,.83),
    'graphite':('#40454d',.29,.73), 'steel':('#656b77',.23,.84),
    'rotor':('#494846',.65,.36), 'copper':('#bf7543',.38,.83),
    'burnt':('#755445',.33,.76), 'blueSteel':('#524968',.38,.8),
    'shadow':('#050608',.91,.0), 'mesh':('#2e3031',.69,.2),
    'red':('#e12019',.26,.22), 'brake':('#a3110c',.27,.1),
    'amber':('#ffbe17',.26,.15), 'green':('#54c35e',.27,.25),
    'blue':('#297bc1',.28,.27), 'teal':('#35cbcc',.23,.25),
    'plank':('#9f8262',.81,.01), 'foam':('#303137',.84,.02),
    'velvet':('#222327',.88,.0), 'visor':('#334655',.11,.76),
    'glass':('#a3b8c2',.06,1.), 'lcd':('#161e23',.21,.57),
    'ceramic':('#cfccbb',.51,.18), 'tape':('#e2e4df',.59,.05),
    'suede':('#745341',.94,.0),'scarlet':('#af1726',.811,.01),
    'orange':('#ef6021',.31,.1),'violet':('#6b44b8',.29,.12),
    'lime':('#d7f92c',.48,.06)
}
FONTS=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
FONT_FILES={'regular':'arial.ttf','bold':'arialbd.ttf','black':'ariblk.ttf',
            'serif':'timesbd.ttf','elegant':'timesbi.ttf','fast':'arialbi.ttf',
            'narrow':'impact.ttf','technical':'consolab.ttf','round':'segoeuib.ttf',
            'thin':'segoeui.ttf','italic':'seguisbi.ttf','condensed':'FRAMDCN.TTF'}


@lru_cache(maxsize=60)
def font(key,px=180):
    f=FONTS/FONT_FILES.get(key,'arialbd.ttf')
    fallback=Path(__file__).resolve().parents[1]/'.cache/fonts/Archivo.ttf'
    return ImageFont.truetype(str(f if f.exists() else fallback),px)


def rgb(c):
    if isinstance(c,str):
        return ImageColor.getrgb(c)[:3]
    return tuple(int(k) for k in c[:3])


def luminosity(c):
    r,g,b=rgb(c)
    return r*.259+g*.645+b*.096


def blend(a,b,t):
    return tuple(round(x+(y-x)*t) for x,y in zip(rgb(a),rgb(b)))


def contrast(c):
    return '#10121a' if luminosity(c)>152 else '#f7f8f6'


def word_image(label,color,face='bold',edge=None,outline=3):
    f=font(face)
    border=outline if edge else 0
    x,y,x1,y1=f.getbbox(label,stroke_width=border)
    im=Image.new('RGBA',(max(1,x1-x+6),max(1,y1-y+6)))
    ImageDraw.Draw(im).text((3-x,3-y),label,fill=color,font=f,stroke_width=border,stroke_fill=edge or color)
    return im


class Brush:
    def __init__(self,img,left=False,aspect=None):
        self.img=img
        self.d=ImageDraw.Draw(img)
        self.w,self.h=img.size
        self.left=left
        self.aspect=aspect or self.w/self.h

    def clear(self,color):
        self.rect(0,0,1,1,color)

    def pt(self,x,y):
        return round((1-x if self.left else x)*self.w),round(y*self.h)

    def bounds(self,x0,y0,x1,y1):
        a,b=self.pt(x0,y0)
        c,d=self.pt(x1,y1)
        return [(min(a,c),min(b,d)),(max(a,c),max(b,d))]

    def path(self,points,color,width=None):
        pts=[self.pt(*p) for p in points]
        if width is None:
            self.d.polygon(pts,fill=color)
        else:
            self.d.line(pts,fill=color,width=max(1,round(width*self.h)),joint='curve')

    def rect(self,x0,y0,x1,y1,color):
        self.d.rectangle(self.bounds(x0,y0,x1,y1),fill=color)

    def oval(self,x,y,rx,ry,c):
        self.d.ellipse(self.bounds(x-rx,y-ry,x+rx,y+ry),fill=c)

    def sample(self,x,y):
        return self.img.getpixel((min(self.w-1,max(0,int(self.w*(1-x if self.left else x)))),
                               min(self.h-1,max(0,int(self.h*y)))))

    def word(self,label,x,y,w,h,face='bold',color=None,edge=None,angle=0,outline=3,stretch=False):
        if not label or w<.003 or h<.003:
            return
        text=word_image(str(label),color or contrast(self.sample(x,y)),face,edge,outline)
        tw,th=round(w*self.aspect*self.h),round(h*self.h)
        scale=min(tw/text.width,th/text.height)
        # Keep recognisable glyphs on narrow surfaces.
        if not stretch:
            tw=min(tw,round(text.width*scale*1.16))
            th=min(th,round(text.height*scale*1.16))
        sx=self.w/(self.aspect*self.h)
        if not angle:
            tw=round(tw*sx)
        text=text.resize((max(1,tw),max(1,th)),Image.Resampling.LANCZOS)
        if angle:
            text=text.rotate(-angle if self.left else angle,Image.Resampling.BICUBIC,expand=True)
            text=text.resize((max(1,round(text.width*sx)),text.height),Image.Resampling.LANCZOS)
        a,b=self.pt(x,y)
        self.img.paste(text,(round(a-text.width/2),round(b-text.height/2)),text)

    def mark(self,label,x,y,w,h,rot=0):
        """Lettering is drawn anew with the host's typefaces. Nothing is sampled from photos."""
        if not label:
            return
        key=label.lower().strip().replace(' ','').replace('®','')
        bg=self.sample(x,y)
        pale=luminosity(bg)>150
        fg=contrast(bg)
        style='bold'
        if len(label)>14:
            style='condensed'
        if any(s in key for s in ('marlboro','camel','rothmans','mildseven','honda','minardi','british','renault','luckystrike','johnnie','ray ban','rover','jaguar','benson','ferrari','barclay','parmalat')):
            style='serif'
        if any(s in key for s in ('redbull','elf','ford','esso','west','intel','fast','gitanes','vodafone','playlife','hitachi','total','panasonic','power')):
            style='black'
        if any(s in key for s in ('goodyear','michelin','mclaren','martini','oracle','canon','mobil','dhl','fedex','cognizant','telefonica','bwt','titleist','mugen','allianz','stp')):
            style='fast'
        if any(s in key for s in ('virgin','saudia','santander','martini','magneti','pioneer','deutsche','gauloises','olivetti')):
            style='elegant'
        if any(s in key for s in ('mercedes','euron','sauber','airasia','ginni','caterham','acer','west','etihad','siemens','arrows','ralph')):
            style='round'
        outline=blend(bg,'#000000',.24) if not pale else '#fffef9'
        # Narrow labels are reserved for the endplate maker or the technical partners.
        if key in ('stp','ford','esso','hp','bmw','bp') and not rot:
            ratio=1/self.aspect
            tw=min(w,h*ratio*(2.45 if key=='ford' else 1.48 if key=='stp' else 1.03))
            self.oval(x,y,tw*.49,h*.5,'#eceeed')
            self.oval(x,y,tw*.455,h*.459,'#da2017' if key in ('stp','esso') else '#278bbf' if key=='hp' else '#007741' if key=='bp' else '#163976')
            self.word(label,x,y,tw*.824,h*.72,'elegant' if key=='ford' else 'fast','#ffffff')
            return
        if key in ('ge','lg','fina','total','shell','bwt','malboro','marlboro','vodafone','bridgestone','dhl','santander','oracle','redbull','pirelli','petronas'):
            if pale or (key=='redbull' and luminosity(bg)<100):
                fg={'petronas':'#00988f','bwt':'#163ca3','oracle':'#141515','bridgestone':'#16171a','pirelli':'#e12919'}.get(key,'#d9162d')
                outline='#fffefa'
        if key in ('shell','shellv-power') and not rot:
            r=min(w*.5*self.w/self.h,h*.5)
            rx=r*self.h/self.w
            self.oval(x,y-r*.05,rx,r*.91,'#ce2512')
            self.oval(x,y-r*.065,rx*.89,r*.795,'#ffde11')
            self.rect(x-rx*.63,y+r*.49,x+rx*.63,y+r*.93,'#ce2512')
            self.rect(x-rx*.51,y+r*.49,x+rx*.51,y+r*.79,'#ffde11')
            for j in range(7):
                a=j*math.pi/8+math.pi/8
                self.path([(x-rx*.58*math.cos(a),y+r*.83),(x-rx*.99*math.cos(a),y-r*.88*math.sin(a)),(x-rx*.75*math.cos(a),y+r*.57)],'#ce2512')
            return
        if key in ('mobil1','mobil') and not rot:
            self.word(label,x,y,w,h,'black','#17377b' if pale else fg,edge=outline)
            return
        if key in ('johnplayer','jps','johnplayerspecial'):
            fg='#c5aa6f'
        if key in ('cognizant','aramco','aramcocognizant','sauber','stake','salesforce','crowdstrike'):
            style='round'
        if key in ('marlboro','rothmans','benson&hedges','saudia'):
            outline=contrast(fg)
        if key in ('virgin','vodafone','dhl','castrol','fina','redbull','honda','panasonic','shell','esso','hp','martini','sony','ford','benetton','benettonsportsystem','lotus','mobil1','mobil','mclaren','agip','mildseven','cam el','petronas','kaspersky','bridgestone','total','siemens','camel'):
            stroke=3
        else:
            stroke=2
        self.word(label,x,y,w,h,style,fg,outline,rot,stroke)

    def arc_letters(self,label,start,stop,rad,cap,color,face='black'):
        if not label:
            return
        weights=[max(.28,font(face,80).getlength(letter)/80) for letter in label]
        scale=(stop-start)/sum(weights)
        degree=start
        for char,weight in zip(label,weights):
            a=math.radians(degree+weight*scale/2)
            degree+=weight*scale
            if char==' ':
                continue
            self.word(char,.5+rad*math.sin(a),.5-rad*math.cos(a),rad*math.radians(abs(scale)*weight)*.97,
                      cap,face,color,angle=-math.degrees(a),stretch=True)


def annulus(b,r0,r1,first,last,fill):
    a=[math.radians(first+(last-first)*j/18) for j in range(19)]
    b.path([(.5+rad*math.sin(t),.5-rad*math.cos(t)) for rad,angles in
            ((r0,a),(r1,reversed(a))) for t in angles],fill)


def disc_art(b,d,ring):
    # Separate outboard discs on 2026 rims. The team artwork rotates with the
    # wheel and stays in place when only the tyre compound changes in the game.
    charcoal='#12131B'
    white='#F9F9F8'
    b.clear(charcoal)
    for r,w,c in ((.489,.004,'#616674'),(.465,.014,'#24262D'),(.461,.003,'#656975'),
                  (.354,.008,'#2A2C33'),(.327,.005,'#333541')):
        ring(r,w,c)
    if d.team=='aston-martin':
        for centre,starting in ((0,'CELSIUS'),(120,'LIVE FIT. GO.'),(240,'CELSIUS')):
            b.arc_letters(starting,centre-45,centre+45,.392,.078,white,'black')
            if starting=='CELSIUS':
                annulus(b,.383,.442,centre-58,centre-48,white)
                annulus(b,.396,.43,centre-56,centre-51,charcoal)
    if d.team=='williams':
        for k in range(2):
            angle=180*k
            b.arc_letters('JACKPOT CITY',angle-46,angle+46,.404,.061,white,'black')
            for j in range(10):
                aa=angle+47.8+j*8.46
                tone=white if j%2==0 else '#894ACD'
                annulus(b,.35,.457,aa,aa+8.41,tone)
                annulus(b,.387,.421,aa+3.03,aa+5.33,'#8144C1' if j%2==0 else white)
    if d.team=='racing-bulls':
        ring(.485,.021,white)
        ring(.434,.004,'#A7AFC3')
        ring(.349,.263,'#ECEDF2')
        ring(.151,.008,'#A00A2A')
        for j in range(12):
            annulus(b,.151,.346,j*30,j*30+.85,'#C9CBD5')
    if d.feature('rainbow-rims'):
        # Soft transitions between distinct colour sectors on the McLaren ring.
        stops=[(0,'#2C73FE'),(65,'#518FF6'),(140,'#4286ED'),(181,'#25A267'),
               (221,'#35B45F'),(239,'#F9CA26'),(264,'#FED635'),(296,'#F9443C'),
               (321,'#3879EF'),(360,'#2C73FE')]
        for (start,c),(end,e) in zip(stops,stops[1:]):
            for i in range(start,end):
                annulus(b,.291,.441,i-.2,i+1.23,blend(c,e,(i-start)/(end-start)))
        ring(.455,.005,'#515451')
    if d.team=='alpine':
        ring(.403,.004,'#18547A')
        for a in range(0,360,45):
            annulus(b,.357,.439,a,a+3,'#45495D')
    if d.team=='haas':
        ring(.439,.019,'#B6BBC5')


def wheel_art(b,d,cover):
    y=d.year
    wall=('#1d1e22' if y>2000 else '#212226')
    b.rect(0,0,1,1,wall if not cover else '#14151a')
    def ring(r,w,col):
        b.d.ellipse([b.pt(.5-r,.5-r),b.pt(.5+r,.5+r)],outline=col,width=max(1,int(w*b.w)))
    if cover:
        if d.active:
            disc_art(b,d,ring)
            return
        if d.covers:
            from covers import covers
            covers(b,d)
            return
        rim=d.art.get('paint',{}).get('rim','black')
        ring(.485,.021,'#2c3037')
        ring(.467,.006,'#55585e')
        ring(.422,.014,'#343842')
        ring(.332,.012,d.art['colors'][1] if rim not in ('black','carbon') else '#696c6f')
        ring(.294,.032,'#2d3135')
        ring(.139,.021,'#434449')
        for i in range(24):
            a=math.pi*i/12
            b.oval(.5+.39*math.sin(a),.5+.39*math.cos(a),.006,.006,'#323334')
        return
    from rubber import tyre_art
    tyre_art(b,d)


def region_colors(d,alternate=False):
    a=d.art
    if alternate:
        a={**a,**a.get('right',{})}
    colors={k:c[0] for k,c in SWATCH.items()}
    colors.update(dict(zip(('base','second','accent','dark'),a['colors'])))
    paint={**d.art.get('paint',{}),**a.get('paint',{})}
    def get(key,default='base'):
        v=paint.get(key,default)
        return colors.get(v,v if isinstance(v,str) and v.startswith('#') else colors[default])
    colors.update({key:get(key) for key in ('pod','cover','nose','tub','frontWing','rearWing','frontEnd','rearEnd','mirror','halo','rim')})
    colors['top']=get('top')
    colors['fin']=get('fin','base')
    colors['deck']=get('deck','pod')
    colors['sill']=get('sill','tub')
    colors['coverTop']=colors['cover']
    colors['frontFlap']=get('frontFlap','frontWing')
    colors['flap']=colors['rearWing']
    colors['flapRear']=get('flapRear','rearWing')
    colors['rearLogo']=colors['rearWing']
    colors['cockpit']=get('cockpit','tub')
    colors['headrest']=colors['tub']
    colors['number']=colors['cover']
    colors['floor']=colors['carbon']
    colors['dash']=colors['lcd']
    colors['placard']=colors['alloy']
    colors['tyre']=colors['rubber']
    colors['wheelCover']=colors['rim']
    return colors


def pin(b,points,stroke,width=.016):
    b.path(points,stroke,width)


def ribbon(b,curve,t,width,color,secondary=None):
    """Sample a spline for the two borders of a painted stripe."""
    p=[(x/60,curve(x/60)+t) for x in range(61)]
    q=[(x,y+width) for x,y in p]
    b.path(p+q[::-1],color)
    if secondary:
        pin(b,p,secondary)
        pin(b,q,secondary)


def pattern_side(b,part,d,pat,c):
    bg=c[part]
    other=c['second'] if rgb(bg)!=rgb(c['second']) else c['base']
    accent=c['accent']
    if pat=='gradient':
        for y in range(b.h):
            fac=y/b.h
            b.d.line((0,y,b.w,y),fill=blend(other,bg,min(1,fac*2.7)))
        return
    if pat=='solid':
        return
    if part in ('cover','fin','coverTop'):
        if pat in ('sweep','waves','diagonal','chevron'):
            ribbon(b,lambda x: .79-.20*(1-x)**1.4,0,.24,other,accent)
        elif pat in ('pinstripe','stripes','belt'):
            b.rect(0,.84,1,.862,accent)
            b.rect(0,.88,1,.94,other)
        elif pat in ('wedge','blocks'):
            b.path([(0,0),(.52,0),(.24,1),(0,1)],other)
        return
    if part=='cockpit' or part=='sill':
        if pat in ('stripes','spine','pinstripe','belt'):
            b.rect(0,.77,1,.81,accent)
            b.rect(0,.85,1,.95,other)
        return
    if pat=='belt':
        b.rect(0,.68,1,.95,other)
        b.rect(0,.64,1,.68,accent)
    elif pat=='blocks':
        b.path([(0,0),(.19,0),(.30,1),(0,1)],other)
        b.path([(0,0),(1,0),(1,.09),(0,.1)],accent)
    elif pat=='spine':
        b.rect(0,.023,1,.063,other)
    elif pat=='stripes':
        b.rect(0,.68,1,.75,other)
        b.rect(0,.78,1,.82,accent)
    elif pat=='wedge':
        b.path([(0,.71),(1,.93),(1,1),(0,1)],other)
        pin(b,[(0,.71),(1,.93)],accent,.026)
        b.path([(0,0),(.07,0),(.8,.21)],other)
    elif pat=='chevron':
        p=[(0,.3),(.25,.68),(.96,.77),(.985,.87),(.28,.92),(0,.38)]
        b.path(p,other)
        pin(b,p[:3],accent,.027)
    elif pat=='diagonal':
        b.path([(0,0),(.14,0),(.34,1),(0,1)],other)
        pin(b,[(.18,0),(.38,1)],accent,.029)
    elif pat=='sweep':
        ribbon(b,lambda x:.835-.55*(1-x)**3,0,.21,other,accent)
    elif pat=='waves':
        ribbon(b,lambda x:.74+.14*math.sin(5.5*x),0,.23,other,accent)
    elif pat=='pinstripe':
        pin(b,[(0,.06),(1,.06)],accent,.014)
        pin(b,[(0,.91),(1,.91)],other,.024)


def graphic(b,part,d,pat,c,labels,alternate):
    """Bespoke paint masks. UV x runs from the tail towards the front on the right-hand side."""
    bg=c[part]
    other=c['second'] if rgb(bg)!=rgb(c['second']) else c['base']
    stripe=c['accent']
    y=d.year
    team=d.team
    if part in ('tyre','wheelCover'):
        wheel_art(b,d,part=='wheelCover')
        return
    if part in ('cover','deck','coverTop','tub','pod','fin','cockpit','sill'):
        pattern_side(b,part,d,pat,c)
    key=d.id
    if part=='nose':
        # The lower end of the image is the leading edge. Screen width expands where
        # the outline of the nose rises into the front bulkhead.
        if bg!=c['top']:
            b.path([(0,0),(1,0),(1,.66),(.5,.82),(0,.66)],c['top'])
        if pat in ('spine','wedge'):
            b.path([(.43,0),(.57,0),(.69,1),(.31,1)],other)
            pin(b,[(.42,0),(.30,1)],stripe,.005)
            pin(b,[(.58,0),(.70,1)],stripe,.005)
        elif pat in ('stripes','belt','sweep','waves','pinstripe'):
            for s in (-1,1):
                u=.5+s*.375
                w=.024 if pat=='pinstripe' else .057
                b.path([(u-w,0),(u+w,0),(u+w*.8,1),(u-w*.8,1)],other)
                b.rect(u-w-.02,0,u-w-.005,1,stripe)
        elif pat in ('chevron','diagonal','blocks'):
            b.path([(0,0),(1,0),(1,.19),(.5,.30),(0,.19)],other)
            pin(b,[(0,.208),(.5,.32),(1,.208)],stripe,.008)
        if key=='1988-ags-jh23':
            b.rect(0,0,1,1,bg)
            b.path([(.48,0),(.52,0),(.72,.91),(.5,1),(.28,.91)],other)
        if key=='1996-benetton-b196':
            b.rect(0,0,1,1,bg)
            b.path([(0,0),(1,0),(1,.21),(0,.3)],c['base'])
            b.path([(0,.30),(1,.21),(1,.24),(0,.33)],c['dark'])
            b.rect(0,.935,1,1,'#e42926')
        if key=='2011-virgin-mvr-02':
            b.rect(0,0,1,1,c['base'])
            b.path([(.04,0),(.96,0),(1,1),(0,1)],stripe)
            b.path([(.12,0),(.88,0),(.95,.74),(.5,.79),(.05,.74)],c['second'])
        if team=='williams' and y==2011:
            b.rect(0,0,1,1,c['base'])
            for s in (-1,1):
                pin(b,[(.5+s*.4,0),(.5+s*.3,.7),(.5+s*.27,1)],c['second'],.021)
                pin(b,[(.5+s*.32,0),(.5+s*.22,.7),(.5+s*.19,1)],stripe,.006)
        for t in (.26,.68):
            b.rect(.015,t,.985,t+.0013,blend(bg,'#000000',.45))
            for u in (.088,.912):
                b.oval(u,t-.011,.009,.0023,'#22252a')
                b.oval(u,t-.011,.004,.0013,'#b3b4b1')
        numC=contrast(b.sample(.5,.464))
        b.word(d.number,.5,.456,.572,.148,'narrow' if d.old else 'fast',numC,contrast(numC),outline=5,stretch=True)
        b.mark(labels.get('nose'),.5,.616,.70,.061)
        b.mark(labels.get('cockpit'),.5,.178,.55,.051)
        if not d.old:
            b.mark(labels.get('front'),.5,.755,.66,.05)
        # nose badge / constructor script, not a fictional sponsor
        b.word(d.row['team'].upper(),.50,.847,.68,.038,'fast')
        b.rect(.466,.917,.534,.924,contrast(b.sample(.5,.92)))
    elif part=='pod':
        if key=='2011-virgin-mvr-02':
            b.rect(0,0,1,1,bg)
            ribbon(b,lambda x:.95-.65*x**3,0,.7,c['base'],stripe)
        if key=='2011-williams-fw33':
            b.rect(0,0,1,1,bg)
            b.path([(0,.38),(.37,.2),(.96,.16),(.94,.36),(.28,.32)],c['second'])
            pin(b,[(0,.46),(.37,.31),(.96,.31)],stripe,.045)
            b.path([(0,.72),(.37,.59),(.96,.49),(.85,.76),(.35,.68)],c['second'])
        tx=.623 if y>=2001 else .58
        ty=.373 if d.venturi else .504 if y<1998 else .44
        if key=='1996-benetton-b196':
            b.rect(0,0,1,1,'#118755')
            tx=.59
        if labels.get('side'):
            b.mark(labels['side'],tx,ty,.554 if y>=2001 else .598,.304 if y>1997 else .339)
        if 1996<=y<=2008:
            b.mark(labels.get('podRear'),.225,.526,.18,.295)
    elif part=='cover':
        if key=='2011-virgin-mvr-02':
            b.rect(0,0,1,1,bg)
            ribbon(b,lambda x:.775-.55*(1-x)**2,0,.9,c['base'],stripe)
        if key=='1996-benetton-b196':
            b.rect(0,0,1,1,'#60a9dc')
            b.rect(0,.79,1,1,'#f3f5f4')
        b.mark(labels.get('cover'),.665,.688,.414,.268)
        if y>=2017 or d.old:
            col=contrast(b.sample(.341,.812))
            b.word(d.number,.341,.812,.126,.269,'fast' if y>=1998 else 'black',col,contrast(col),outline=4)
        if labels.get('engine'):
            b.mark(labels['engine'],.668,.88,.26,.112)
    elif part=='deck':
        if labels.get('deck'):
            b.mark(labels['deck'],.55,.47,.54,.52)
    elif part=='tub':
        if bg!=c['nose']:
            b.path([(.3,0),(1,0),(1,1),(.63,1)],c['nose'])
        if key=='2011-virgin-mvr-02':
            b.rect(0,0,1,1,bg)
            b.path([(.38,1),(1,.4),(1,1)],c['second'])
            pin(b,[(0,.92),(.42,.91),(1,.336)],stripe,.035)
        if key=='1996-benetton-b196':
            b.rect(0,0,1,1,c['nose'])
            b.path([(0,0),(.25,0),(.42,1),(0,1)],bg)
            b.path([(.25,0),(.27,0),(.44,1),(.42,1)],c['dark'])
        b.mark(labels.get('cockpit'),.178,.512,.231,.219)
        b.mark(labels.get('nose'),.701,.461,.176,.248)
        if 1995<=y<=2013:
            b.word(d.number,.871,.45,.071,.382,'fast')
    elif part=='fin':
        if (y>=2017 or y<1996) and d.fin=='full':
            col=contrast(bg)
            b.word(d.number,.47,.508,.55,.69,'fast',col,contrast(col),outline=5)
        else:
            b.mark(labels.get('fin'),.55,.5,.53,.42)
    elif part=='cockpit':
        b.mark(labels.get('cockpit'),.494,.53,.44,.302)
    elif part=='headrest':
        b.word(d.row['team'].upper(),.50,.5,.71,.42,'bold')
    elif part=='frontWing':
        if pat in ('sweep','wedge','diagonal','chevron','stripes'):
            b.path([(0,.92),(.85,.915),(1,.54),(1,1),(0,1)],other)
        b.mark(labels.get('front'),.531,.46,.613,.536)
    elif part in ('flap','flapRear','rearWing'):
        if pat=='stripes':
            b.rect(0,.9,1,.984,other)
        if part!='rearWing':
            b.mark(labels.get('rearBack' if part=='flapRear' else 'rear',labels.get('rear')),.5,.465,.827,.708)
        elif labels.get('lowerWing'):
            b.mark(labels.get('lowerWing'),.5,.46,.757,.66)
    elif part=='rearLogo':
        # Rear-facing auxiliary blades are usually left unlettered.
        # Application of a second wordmark is a per-chassis decision.
        return
    elif part=='rearEnd':
        if pat in ('chevron','diagonal','sweep','wedge'):
            b.path([(0,.72),(.91,1),(0,1)],other)
        if y<=2008:
            b.word(d.number,.485,.642,.605,.431,'black' if y<1996 else 'fast',contrast(bg),bg)
            b.mark(labels.get('endplate'),.492,.261,.75,.22)
        else:
            b.mark(labels.get('endplate'),.535,.29,.786,.242)
    elif part=='frontEnd':
        b.mark(labels.get('frontEnd',labels.get('front')),.51,.51,.735,.445)
    elif part=='number':
        b.word(d.number,.5,.5,.94,.825,'fast',contrast(bg),bg)
    elif part=='dash':
        from instruments import digital
        digital(b,d)
    elif part=='placard':
        from instruments import legends
        legends(b,d)
    if team=='bar' and y==1999 and part=='nose':
        b.rect(.469,0,.531,1,'#59595d')
        for i in range(80):
            x=.48 if i%2 else .499
            b.rect(x,i/80,x+.026,i/80+.007,'#d7d2ca')


def panel_bounds(name):
    x,y,x1,y1=PANELS[name]
    return (x+GUTTER,y+GUTTER,x1-GUTTER,y1-GUTTER)


def uv_box(name):
    x,y,x1,y1=panel_bounds(name)
    return lambda u,v: ((x+u*(x1-x))/2048,1-(y1-v*(y1-y))/2048)


def cell(n):
    return 1560+(n%10)*48,1660+(n//10)*48


def paint_response(d,rgb,panel=None):
    """Approximate the clear coat from the painted regions, not the whole car.

    Preserve dielectric decals and unpainted black panels on metallic colours.
    A smooth threshold keeps filtered antialiased edges from becoming bright
    silver outlines. This affects specular response, never the printed colours.
    """
    r,g,b=rgb.astype(np.float32).transpose(2,0,1)
    high=np.maximum(np.maximum(r,g),b)
    low=np.minimum(np.minimum(r,g),b)
    def ramp(x,start,end):
        return np.clip((x-start)/(end-start),0,1)
    y,t=d.year,d.team
    satin=((t=='red-bull' and y>=2016) or (t=='ferrari' and 2019<=y<2026) or
           (t=='mclaren' and y>=2019) or (t in ('alpine','haas','racing-bulls','kick-sauber') and y>=2022))
    metal=np.full_like(high,18 if not satin else 14)
    rough=np.full_like(high,(112 if t=='red-bull' else 103) if satin else 70 if y<2014 else 77)
    def layer(alpha,gloss,flake):
        rough[:]+=(gloss-rough)*alpha
        metal[:]+=(flake-metal)*alpha
    # Reflective silver sides on the West and later chrome McLarens. Mercedes
    # retains a softer metallic sheen, with dark carbon towards the floor.
    if (t=='mclaren' and 1997<=y<=2015) or t=='mercedes' or (t=='toro-rosso' and y>=2017):
        silver=ramp(low,53,112)*ramp(low,244,218)*ramp(high-low,44,20)
        if t=='mclaren' and y>=2006:
            layer(silver,46,192)
        else:
            layer(silver,59 if t=='mercedes' else 62,137)
    if t in ('jaguar','aston-martin'):
        green=ramp(g-r,14,55)*ramp(g,43,82)*ramp(g,202,158)*ramp(g-b,-12,4)
        layer(green,61 if t=='aston-martin' else 65,88 if t=='aston-martin' else 78)
    if t in ('prost','sauber','toro-rosso','simtek') or (t=='red-bull' and y<2016):
        blue=ramp(b-r,15,51)*ramp(b-g,4,36)
        layer(blue,62,90 if t=='toro-rosso' and y>=2017 else 62)
    if t=='jordan' and y==1996:
        layer(ramp(r-b,45,65)*ramp(g,83,135)*ramp(b,60,80),60,118)
    # Clear-cut, uncoated areas of the 2022+ cars. Keep a little specular rolloff
    # on the exposed composite panels and around the ducts.
    if y>=2022:
        layer(ramp(high,49,22)*ramp(high-low,23,10),128,35)
    layer(ramp(low,215,243),86 if satin else 76,11)
    if panel:
        # Alter the finish locally without repainting a livery or changing
        # the reflectance of the remaining panels. A thin satin finish on
        # the nose helps the fine marks survive grazing views in the game.
        minimum=d.form.get('roughnessMin',{}).get(panel)
        if minimum is None and panel=='nose' and t=='mercedes':
            minimum=.334 if y>=2020 else .307
        if minimum is not None:
            if not .13<=minimum<=.73:
                raise ValueError(f'{d.id} unreasonable finish for {panel}')
            np.maximum(rough,minimum*255,out=rough)
    return np.stack((np.full_like(low,255),rough,metal),-1).astype('uint8')


def atlas(d,path,alternate=False):
    a={**d.art,**d.art.get('right',{})} if alternate else d.art
    colors=region_colors(d,alternate)
    pattern=a.get('pattern','solid')
    labels={**d.art.get('labels',{}),**a.get('labels',{})}
    atlas=Image.new('RGB',(2048*SCALE,2048*SCALE),'#161719')
    orm=Image.new('RGB',(2048,2048),(255,84,21))
    mask=ImageDraw.Draw(orm)
    from custom import draw
    ratios=panel_aspects(d)
    for region,(x,y,x1,y1) in PANELS.items():
        if region=='mirror':
            if not 1998<=d.year<=2009:
                continue
            from mirrors98 import settings
            if 'print' not in settings(d.id):
                continue
            if len(colors)>72:
                raise ValueError(f'{d.id} palette would overlap the mirror')
        left=region.endswith('L')
        k=region[:-1] if left else region
        w=(x1-x-2*GUTTER)*SCALE
        h=(y1-y-2*GUTTER)*SCALE
        part=Image.new('RGB',(w,h),colors[k])
        brush=Brush(part,left,ratios.get(k))
        painted=draw(brush,k,d,colors,labels,alternate)
        if painted:
            d.drawn_panels.append(region+('+' if alternate else ''))
        if k=='frontFlap':
            if painted:d.paint_flap=True
        elif not painted:
            graphic(brush,k,d,pattern,colors,labels,alternate)
        expanded=Image.fromarray(np.pad(np.array(part),((GUTTER*SCALE,GUTTER*SCALE),)*2+((0,0),),mode='edge'))
        atlas.paste(expanded,(x*SCALE,y*SCALE))
        if k in ('tyre','wheelCover','dash','placard'):
            rough,metal={'tyre':(182,4),'wheelCover':(90,147),'dash':(56,73),'placard':(122,72)}[k]
            mask.rectangle([x,y,x1,y1],(255,rough,metal))
            if k=='placard' and 1998<=d.year<=2009:
                # Suede along the top of the instrument tile. Keep the
                # wrap matt without softening the printed carbon plate.
                mask.rectangle([x,y,x1-1,y+GUTTER+12],fill=(255,220,5))
        else:
            rgb=np.asarray(expanded.resize((x1-x,y1-y),Image.Resampling.BOX))
            orm.paste(Image.fromarray(paint_response(d,rgb,k)),(x,y))
    draw=ImageDraw.Draw(atlas)
    tiles={}
    for i,(k,color) in enumerate(colors.items()):
        x,y=cell(i)
        if x+48>2048 or y+48>2048:
            raise ValueError('Palette overflow')
        draw.rectangle((x*SCALE,y*SCALE,(x+48)*SCALE,(y+48)*SCALE),fill=color)
        if k in SWATCH:
            _,rough,metal=SWATCH[k]
            value=(255,int(rough*255),int(metal*255))
        else:
            single=np.array(ImageColor.getrgb(color)[:3]).reshape((1,1,3))
            value=tuple(int(c) for c in paint_response(d,single)[0,0])
        mask.rectangle((x,y,x+48,y+48),fill=value)
        tiles[k]=((x+24)/2048,1-(y+24)/2048)
    atlas.save(path/'coachwork.png',compress_level=2)
    orm.resize((1024,1024),Image.Resampling.BOX).save(path/'finish.png',compress_level=2)
    return tiles


def panel_aspects(d):
    """Approximate projected aspect of each UV patch for physically sized lettering."""
    root=d.dashY
    return {'pod':(d.podY*.881-.084)/(d.podTop-.006-d.form.get('uvSill',d.floorZ+.042)),
            'sill':.65 if d.feature('intake-shields') else 1.39 if d.year<1999 else 1.27,
            'deck':(d.podY-.124)/(d.podHalf-.21),
            'cover':d.backY*.875/max(.175,d.backbone+.035-d.podTop),
            'tub':(d.noseY-root-.083)/.331,
            'cockpit':(d.dashY-d.backY)/max(.138,d.rimZ-d.podTop+.021),
            'frontEnd':2.13 if d.year<2009 else 1.979,
            'rearEnd':.69 if d.year<1995 else .558 if d.year<2017 else .643,
            'fin':.86 if d.art.get('paint',{}).get('pylon') else 1.06 if d.feature('hoop-gusset')
                  else 1.41 if d.feature('faired-hoop') else 3.51,
            'nose':.186,'frontWing':(d.wingF/2-.157)/.248,
            'frontFlap':(d.wingF/2-.244)/.268 if d.art.get('paint',{}).get('spanFlaps') else
                        3.93 if d.year<1997 else 5.38 if d.year<2009 else 7.72 if not d.active else 6.05,
            'rearWing':d.wingR/.239, 'flap':d.wingR/.19,'flapRear':d.wingR/.19,
            'rearLogo':d.wingR/.207,'headrest':3.79,'placard':1.50,'dash':2.17}
