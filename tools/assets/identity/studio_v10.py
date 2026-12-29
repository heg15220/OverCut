"""High-contrast cowl and nose artwork, shared by the late V10 and V8 cars."""
from math import cos, sin, tau

from brands import alias
from studio_badges import signs, INK, PAPER, ROSSO


@signs('v10.grove.arrow')
def arrow(q):
    c=q.info['ink']
    q.oval(.5,.5,.477,.49,c)
    q.oval(.5,.5,.444,.442,PAPER)
    q.path([(.17,.256),(.332,.256),(.351,.575),(.48,.304),(.552,.304),
            (.572,.595),(.721,.256),(.87,.256),(.61,.79),(.47,.79),
            (.449,.557),(.343,.79),(.228,.79)],c)
    q.path([(.402,.16),(.729,.16),(.66,.217),(.369,.217)],c)


@signs('v10.toyota.nose_mark')
def halo(q):
    ink=q.info['ink']
    for u,v,rx,ry,c in ((.5,.51,.474,.451,ink),(.5,.541,.415,.348,PAPER),
                          (.5,.472,.149,.397,ink),(.5,.437,.086,.298,PAPER),
                          (.5,.304,.368,.131,ink),(.5,.265,.289,.084,PAPER)):
        q.oval(u,v,rx,ry,c)
    q.path([(.342,.535),(.504,.757),(.661,.535),(.519,.914)],ink)


@signs('v10.marks.bmw')
def roundel(q):
    q.oval(.5,.5,.498,.498,'#A7B2C4')
    q.oval(.5,.5,.465,.465,INK)
    q.oval(.5,.5,.32,.32,PAPER)
    for k in (0,2):
        a=tau*(.068+k*.25)
        q.path([(.5,.5)]+[(.5+.32*cos(a+i*tau/48),.5+.32*sin(a+i*tau/48))
                           for i in range(13)],'#3385BD')
    q.type('B M W',.5,.107,.46,.092,'bold',PAPER)
    q.path([(.311,.874),(.608,.874),(.648,.904),(.354,.904)],PAPER)


@signs('v10.marks.bull v10.milton.charge modern.charging.bull')
def charging(q):
    # The long leaping mark spans cowl, pod and engine cover. Retain the
    # established haunch, joints and trailing silhouette, but replace the
    # brow with two triangular ears and the nose with a cut-in cheek.
    info=q.info
    modern=q.key.startswith('paint.modern')
    fall=info.get('fall',0)
    slope=info.get('slope',0)
    width=info['w']*info.get('facing',1)
    fill=info.get('fill',info.get('coat'))
    edge=info.get('line',info.get('edge'))
    def at(u,v):
        return q.x+width*(u-.5),q.y+q.h*(v-.5-slope*(u-.5)+fall*max(0,.622-u)*(1-v)**2)
    q.original(**info)
    if modern:
        ears = [(.756,.367),(.806,.289),(.841,.435),(.902,.301),(.883,.535),
                (.978,.617),(.941,.742),(.843,.726),(.797,.572)]
        cheek = [(.832,.554),(.883,.575),(.853,.608)]
        neck = [(.782,.335),(.785,.499),(.826,.634)]
    else:
        ears = [(.743,.231),(.769,.031),(.817,.197),(.883,.091),(.881,.31),
                (.952,.413),(.931,.531),(.861,.545),(.781,.391)]
        cheek = [(.826,.332),(.889,.351),(.846,.379)]
        neck = [(.748,.252),(.761,.368),(.811,.478)]
    pts=[at(u,v) for u,v in ears]
    if edge:
        q.b.path(pts[:7],edge,.033*q.h)
    q.b.path(pts,fill)
    if edge:
        q.b.path([at(u,v) for u,v in cheek],edge)
        q.b.path([at(u,v) for u,v in neck],edge,.017*q.h)


@signs('v10.marks.leaper')
def leaper(q):
    # This profile is registered at its top-left, unlike the centred stamps.
    q.original(**q.info)
    coat=q.info['coat']
    q.b.path([(q.x+q.info['w']*u,q.y+q.h*v) for u,v in
              ((.131,.756),(.326,.591),(.461,.386),(.357,.603),(.174,.773))],coat)
    q.b.path([(q.x+q.info['w']*u,q.y+q.h*v) for u,v in
              ((.742,.087),(.808,.015),(.836,.141),(.77,.126))],coat)


@signs('v10.y1999.three_fives')
def racing_numbers(q):
    # Only the hand-drawn BAR partner on the blue half, never a race number.
    q.type('558',.513,.521,.957,.961,'serif','#102254')
    q.type('558',.491,.481,.957,.961,'serif','#F9CD3C')


@signs('v10.y2003.hp_flag')
def angled_disc(q):
    """Interlocked hx stems. Keep the FW25/FW26 tilted plate and the
    axis-aligned circular mask, including the reversed colours at the nose.
    """
    ink,ground,slope=q.info['ink'],q.info['logo'],q.info['slope']
    if alias('hp') != 'hx':
        raise ValueError('Update the two-letter hx stencil')
    def at(x,y):
        return q.x+abs(q.w)*(x-.351*slope*y), q.y+q.h*(y+slope*x)
    q.b.path([at(-.5,-.479),at(.5,-.479),at(.5,.479),at(-.5,.479)],ink)
    q.oval(.5,.5,.305,.509,ground)
    direction=-1 if q.b.left else 1
    def stroke(points):
        q.b.path([at(direction*(x-.162*y),y) for x,y in points],ink)
    stroke([(-.226,-.509),(-.15,-.509),(-.15,-.20),(-.073,-.20),
            (-.033,-.18),(-.014,-.132),(-.014,.236),(-.091,.236),
            (-.091,-.093),(-.15,-.093),(-.15,.236),(-.226,.236)])
    stroke([(.006,-.20),(.091,-.20),(.141,-.07),(.201,-.20),(.283,-.20),
            (.182,.013),(.26,.236),(.174,.236),(.124,.09),(.064,.236),
            (-.021,.236),(.082,.009)])


@signs('v10.y2003.fedex_flap')
def freight_flap(q):
    """FlyAx, solid lowercase ascenders with a double-line Ax on the flap."""
    ink,ground=q.info['white'],q.info['navy']
    if alias('FedEx') != 'FlyAx':
        raise ValueError('Update the FlyAx stencil')
    q.b.clear(ground)
    def stamp(points,c=ink):
        q.b.path([(.498+q.w*(q.info['offset']+q.info['span']*(x/1000-.5)),
                   .52925+q.info['cap']*(y/250-.5)) for x,y in points],c)
    stamp([(0,0),(207,0),(207,50),(68,50),(68,93),(179,93),(179,143),
           (68,143),(68,218),(0,218)])
    stamp([(222,0),(285,0),(285,218),(222,218)])
    stamp([(298,56),(369,56),(402,149),(439,56),(506,56),(421,229),
           (393,250),(316,250),(316,207),(358,207),(367,193)])
    stamp([(443,218),(546,0),(640,0),(724,218),(641,218),(629,180),
           (548,180),(531,218)])
    stamp([(471,202),(555,15),(629,15),(698,202),(653,202),(639,165),
           (536,165),(519,202)],ground)
    stamp([(552,132),(587,38),(622,132)])
    stamp([(678,56),(774,56),(821,103),(867,56),(966,56),(876,137),
           (983,218),(876,218),(822,174),(777,218),(681,218),(767,138)])
    stamp([(722,70),(767,70),(821,122),(875,70),(925,70),(853,137),
           (937,204),(881,204),(821,154),(770,204),(722,204),(789,137)],ground)


@signs('v10.woking.aigo')
def electronics(q):
    # Aivo / 艾沃星. Custom strokes on the side of the MP4-22 and MP4-24
    # avoid falling back to missing glyphs on machines without a CJK font.
    ink=q.info['ink']
    q.type('aigo',.276,.50,.544,1,'bold',ink)
    glyphs=(
        (((1,5),(19,5)),((6,1),(6,9)),((14,1),(14,9)),
         ((4,10),(10,15),(15,18),(19,19)),((16,9),(11,14),(6,17),(1,19))),
        (((1,2),(5,5)),((1,8),(5,10)),((2,19),(5,13)),
         ((7,5),(13,4),(18,2)),((7,10),(19,10)),((13,4),(12,12),(10,16),(6,19)),
         ((13,10),(15,15),(19,19))),
        (((4,9),(4,1),(16,1),(16,9),(4,9)),((4,5),(16,5)),
         ((5,10),(2,15)),((4,12),(18,12)),((5,15),(17,15)),
         ((10,10),(10,19)),((1,19),(19,19))),
    )
    for k,glyph in enumerate(glyphs):
        for stroke in glyph:
            q.path([(.554+.149*(k+x/20),.186+.58*y/20) for x,y in stroke],ink,.049)


@signs('v10.y2004.logotype')
def shanghai(q):
    # These are graphic lettering paths, not text in the source font.
    label = 'HSBC' if q.info['name']=='滙豐' else 'JAGUAR'
    q.type(label,.5,.465,.991,.814,'serif',q.info['ink'])
    q.path([(.009,.948),(.808,.948),(.991,.887),(.913,.993),(.013,.993)],q.info['ink'])


@signs('v10.leafield.aderans v10.leafield.asahi')
def leafield(q):
    # Keep the original thermal-shield plaque and the custom kana lettering.
    # Aderven (アデルヴェン) and Asora (アソラ) are set by hand to avoid
    # fallback glyphs on hosts without CJK fonts.
    if q.key.endswith('asahi'):
        q.rect(0,0,1,1,'#8C1830')
        inks=PAPER
        text='アソラ'
        q.type('SOLAR',.5,.832,.84,.182,'bold',PAPER)
        top,height=.071,.53
    else:
        inks=q.info['ink']
        text='アデルヴェン'
        top,height=.015,.93
    strokes={
        'ア': (((.05,.14),(.95,.14),(.78,.365),(.614,.452)),
               ((.464,.329),(.455,.594),(.33,.777),(.15,.923))),
        'デ': (((.18,.18),(.643,.18)),((.05,.453),(.892,.453)),
               ((.5,.49),(.432,.74),(.256,.918)),((.746,.012),(.8,.21)),((.914,.005),(.959,.154))),
        'ル': (((.295,.154),(.25,.633),(.044,.882)),
               ((.546,.067),(.546,.89),(.761,.776),(.945,.505))),
        'ヴ': (((.154,.492),(.154,.296),(.858,.296),(.711,.736),(.389,.929)),
               ((.463,.039),(.463,.274)),((.732,.018),(.768,.21)),((.938,.014),(.969,.167))),
        'ェ': (((.209,.394),(.792,.394)),((.5,.411),(.5,.819)),((.133,.819),(.875,.819))),
        'ン': (((.067,.139),(.377,.334)),((.111,.896),(.548,.739),(.936,.256))),
        'ソ': (((.093,.138),(.291,.428)),((.873,.07),(.707,.536),(.273,.923))),
        'ラ': (((.228,.114),(.799,.114)),((.074,.379),(.922,.379),(.72,.716),(.34,.922))),
    }
    for i,c in enumerate(text):
        for stroke in strokes[c]:
            q.path([(.044+.907*(i+u)/len(text),top+v*height) for u,v in stroke],inks,.096*height)
