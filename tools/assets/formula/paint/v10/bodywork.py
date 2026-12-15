"""Additional model-specific sections, in metres in the chassis frame.

Stations are estimates from the respective profile, not mechanical data.
The meshes join the standard assemblies and move with their transforms.
"""

from math import cos, pi, sin

from surface import SIDES, mix, samples, smooth, spline


# End points relative to the sidepod and axle. The high corner is towards
# the *front* of the RB1 board, unlike the later low scallop on the RB5.
# Each profile is (run, crown height, foot height, outboard bow).
BOARDS={
    # The low Ferrari blade rises from an extended heel ahead of the duct.
    # On the C18 the crown instead sweeps towards the front suspension.
    '1999-ferrari-f399':(.145,.568,.125,.253,(
        (0,.101,.063,.012),(.107,.135,.064,.019),(.273,.187,.076,.029),
        (.397,.293,.081,.031),(.554,.347,.082,.022),(.748,.369,.084,.013),
        (.94,.372,.088,0),(1,.34,.089,0))),
    '1999-minardi-m01':(.017,.423,.044,.249,(
        (0,.403,.063,.011),(.047,.44,.066,.013),(.25,.448,.069,.029),
        (.418,.45,.071,.03),(.635,.442,.081,.017),(.94,.451,.087,.006),
        (1,.411,.083,.0))),
    '1999-prost-ap02':(.034,.359,.055,.237,(
        (0,.46,.085,.017),(.102,.478,.094,.021),(.37,.491,.116,.032),
        (.614,.483,.133,.029),(.772,.464,.136,.021),(.923,.439,.129,.01),
        (1,.386,.118,.0))),
    '1999-sauber-c18':(.008,.389,.072,.237,(
        (0,.127,.067,.012),(.17,.178,.073,.018),(.398,.26,.08,.026),
        (.631,.351,.087,.031),(.818,.422,.091,.022),(.949,.463,.084,.011),
        (1,.443,.081,0))),
    '1999-stewart-sf3':(.023,.321,.058,.228,(
        (0,.175,.057,.006),(.111,.207,.059,.014),(.279,.265,.06,.02),
        (.499,.308,.066,.034),(.677,.371,.071,.023),(.826,.422,.076,.013),
        (.942,.418,.079,.004),(1,.407,.082,.0))),
    '1999-williams-fw21':(.085,.439,.044,.253,(
        (0,.408,.065,.016),(.111,.453,.082,.024),(.314,.464,.106,.028),
        (.539,.457,.104,.022),(.816,.465,.126,.016),(.96,.463,.129,.004),
        (1,.436,.132,0))),
    # A short, nearly horizontal foot steps into the high panel on BAR 002.
    # Its red World Online disc is on the raised front section.
    '2000-bar-002':(.024,.356,.049,.223,(
        (0,.179,.063,.003),(.19,.178,.066,.015),(.312,.184,.073,.028),
        (.367,.205,.075,.033),(.405,.316,.076,.035),(.44,.353,.078,.032),
        (.632,.374,.08,.019),(.761,.398,.082,.01),(.821,.422,.086,.005),
        (.944,.418,.085,.003),(1,.414,.081,.0))),
    '2000-jaguar-r1':(.031,.37,.056,.241,(
        (0,.116,.064,.019),(.074,.141,.069,.021),(.241,.225,.086,.032),
        (.501,.349,.121,.038),(.692,.415,.132,.029),(.833,.453,.129,.014),
        (.968,.48,.126,.004),(1,.463,.125,0))),
    '2000-prost-ap03':(.041,.35,.064,.234,(
        (0,.119,.052,.003),(.097,.181,.07,.009),(.282,.264,.088,.015),
        (.434,.332,.097,.022),(.662,.416,.094,.018),(.913,.476,.089,.009),
        (.969,.469,.089,.006),(1,.452,.093,.003))),
    '2000-sauber-c19':(.027,.362,.084,.239,(
        (0,.083,.061,.012),(.206,.147,.079,.019),(.41,.236,.093,.025),
        (.653,.352,.106,.024),(.847,.425,.116,.017),(.94,.451,.122,.009),
        (1,.433,.122,.001))),
    '2000-williams-fw22':(.057,.374,.035,.231,(
        (0,.38,.096,.018),(.103,.441,.097,.023),(.295,.447,.113,.029),
        (.616,.438,.133,.026),(.795,.435,.169,.018),(.963,.437,.193,.006),
        (1,.42,.202,.001))),
    '2001-bar-003':(.038,.359,.048,.224,(
        (0,.229,.071,.004),(.175,.237,.081,.013),(.378,.246,.089,.023),
        (.514,.289,.096,.025),(.687,.393,.097,.019),(.816,.427,.094,.012),
        (.977,.437,.092,.008),(1,.42,.09,.005))),
    '2001-benetton-b201':(.035,.357,.06,.216,(
        (0,.101,.063,.003),(.19,.168,.069,.011),(.41,.241,.077,.022),
        (.666,.312,.08,.019),(.835,.366,.083,.012),(.958,.393,.085,.003),
        (1,.387,.085,.0))),
    '2001-jaguar-r2':(.024,.375,.047,.237,(
        (0,.157,.058,.013),(.063,.321,.061,.018),(.201,.423,.067,.028),
        (.478,.448,.078,.031),(.681,.427,.086,.016),(.907,.377,.09,.007),
        (1,.359,.091,0))),
    '2001-mclaren-mp4-16':(.036,.355,.053,.249,(
        (0,.196,.083,.009),(.143,.24,.086,.013),(.362,.321,.092,.023),
        (.589,.388,.096,.028),(.754,.445,.087,.019),(.94,.459,.084,.013),
        (1,.43,.081,.012))),
    '2001-prost-ap04':(.025,.333,.053,.246,(
        (0,.101,.061,.008),(.132,.156,.064,.014),(.34,.237,.072,.022),
        (.557,.316,.075,.031),(.787,.374,.078,.023),(.963,.408,.081,.007),
        (1,.391,.081,.002))),
    '2001-sauber-c20':(.023,.361,.071,.242,(
        (0,.114,.064,.016),(.08,.159,.079,.023),(.203,.217,.092,.031),
        (.451,.317,.103,.038),(.749,.403,.108,.024),(.951,.428,.109,.007),
        (1,.418,.109,.002))),
    '2001-williams-fw23':(.031,.37,.056,.241,(
        (0,.357,.079,.024),(.17,.409,.083,.029),(.312,.427,.092,.041),
        (.614,.429,.113,.035),(.869,.437,.161,.021),(.961,.452,.194,.013),
        (1,.446,.218,.001))),
    '2002-arrows-a23':(.046,.415,.046,.255,(
        (0,.321,.082,.017),(.142,.385,.099,.02),(.286,.412,.101,.027),
        (.427,.449,.109,.029),(.738,.463,.096,.014),(.942,.475,.083,.006),
        (1,.45,.077,0))),
    '2002-ferrari-f2001b':(.044,.358,.048,.246,(
        (0,.088,.064,.017),(.199,.156,.064,.016),(.354,.216,.071,.02),
        (.497,.293,.074,.022),(.681,.357,.079,.023),(.852,.368,.077,.013),
        (.963,.367,.075,.007),(1,.328,.074,.005))),
    '2002-jaguar-r3b':(.037,.397,.036,.241,(
        (0,.289,.067,.017),(.109,.427,.071,.026),(.214,.469,.074,.033),
        (.437,.466,.079,.036),(.671,.454,.089,.023),(.898,.435,.091,.012),
        (1,.419,.09,.005))),
    '2003-ferrari-f2002b':(.048,.36,.056,.25,(
        (0,.081,.068,.011),(.204,.191,.069,.025),(.446,.311,.074,.029),
        (.61,.361,.076,.022),(.818,.366,.074,.013),(.966,.36,.071,.004),
        (1,.326,.07,0))),
    '2003-ferrari-f2003-ga':(.033,.367,.043,.249,(
        (0,.086,.061,.013),(.21,.175,.064,.021),(.39,.284,.069,.027),
        (.527,.345,.069,.026),(.609,.363,.07,.022),(.828,.367,.073,.014),
        (.955,.368,.075,.006),(1,.338,.075,.004))),
    '2003-jaguar-r4':(.024,.409,.057,.243,(
        (0,.411,.079,.014),(.17,.448,.078,.023),(.42,.456,.082,.026),
        (.649,.454,.084,.021),(.823,.447,.088,.015),(.965,.429,.083,.009),
        (1,.404,.081,.003))),
    '2003-mclaren-mp4-17d':(.026,.38,.072,.237,(
        (0,.297,.12,.006),(.088,.353,.145,.013),(.239,.436,.154,.018),
        (.587,.467,.146,.011),(.8,.456,.131,.006),(.947,.429,.12,.002),
        (1,.408,.118,0))),
    '2003-minardi-ps03':(.025,.412,.048,.252,(
        (0,.396,.061,.009),(.212,.415,.066,.019),(.448,.438,.073,.024),
        (.674,.43,.075,.022),(.819,.399,.083,.013),(.974,.363,.095,.006),
        (1,.348,.096,.003))),
    '2003-renault-r23b':(.038,.389,.044,.251,(
        (0,.464,.065,.016),(.111,.472,.064,.024),(.323,.48,.072,.029),
        (.651,.435,.081,.023),(.78,.363,.089,.017),(.892,.291,.097,.011),
        (1,.222,.103,.003))),
    '2003-sauber-c22':(.05,.423,.064,.258,(
        (0,.095,.073,.012),(.203,.178,.072,.022),(.471,.278,.078,.023),
        (.574,.314,.081,.02),(.742,.316,.083,.012),(.947,.301,.083,.004),
        (1,.288,.083,.002))),
    '2003-toyota-tf103':(.021,.392,.054,.245,(
        (0,.233,.056,.012),(.111,.305,.072,.018),(.22,.344,.068,.024),
        (.582,.412,.076,.026),(.789,.418,.078,.014),(.961,.413,.081,.005),
        (1,.398,.083,0))),
    '2004-jaguar-r5':(.015,.419,.038,.227,(
        (0,.157,.066,.005),(.197,.212,.064,.021),(.342,.249,.065,.028),
        (.619,.266,.073,.02),(.893,.244,.079,.011),(1,.228,.088,.002))),
    '2004-jaguar-r5b':(.024,.428,.047,.236,(
        (0,.178,.072,.013),(.148,.227,.072,.018),(.325,.237,.076,.022),
        (.672,.25,.082,.022),(.88,.249,.085,.014),(1,.206,.081,.002))),
    '2004-jordan-ej14':(.051,.393,.072,.239,(
        (0,.076,.061,.009),(.194,.095,.063,.017),(.572,.116,.066,.019),
        (.789,.165,.068,.011),(.945,.201,.072,.006),(1,.2,.073,.003))),
    '2004-mclaren-mp4-19b':(.028,.451,.093,.233,(
        (0,.066,.057,.003),(.118,.089,.059,.006),(.265,.137,.064,.012),
        (.418,.205,.068,.016),(.688,.237,.069,.009),(.917,.224,.069,.004),
        (1,.214,.071,.003))),
    '2004-minardi-ps04':(.04,.434,.054,.239,(
        (0,.098,.067,.002),(.196,.17,.069,.019),(.392,.224,.075,.026),
        (.642,.288,.078,.018),(.83,.314,.078,.011),(.954,.31,.08,.008),
        (1,.297,.083,.005))),
    '2004-renault-r24b':(.023,.408,.039,.249,(
        (0,.08,.066,.022),(.162,.16,.069,.025),(.294,.249,.069,.029),
        (.422,.313,.07,.029),(.608,.347,.071,.021),(.848,.344,.074,.011),
        (.97,.314,.076,.006),(1,.29,.076,.004))),
    '2004-sauber-c23':(.031,.431,.046,.255,(
        (0,.092,.063,.008),(.145,.168,.065,.018),(.377,.321,.071,.027),
        (.526,.354,.076,.024),(.778,.363,.081,.013),(.962,.338,.086,.005),
        (1,.305,.088,.004))),
    '2004-toyota-tf104':(.047,.422,.036,.246,(
        (0,.396,.085,.019),(.172,.344,.076,.024),(.337,.305,.077,.022),
        (.588,.242,.079,.017),(.861,.208,.087,.009),(1,.147,.089,.008))),
    '2004-toyota-tf104b':(.028,.424,.058,.259,(
        (0,.226,.069,.014),(.162,.237,.069,.017),(.423,.211,.072,.019),
        (.664,.188,.077,.014),(.847,.136,.081,.01),(.982,.121,.083,.004),
        (1,.102,.083,.001))),
    '2004-williams-fw26':(.032,.466,.068,.26,(
        (0,.127,.067,.008),(.205,.198,.067,.014),(.42,.216,.072,.017),
        (.612,.2,.08,.012),(.879,.159,.092,.009),(1,.118,.098,.003))),
    '2005-ferrari-f2004m':(-.119,.397,.036,.313,(
        (0,.154,.064,.003),(.21,.207,.064,.012),(.415,.289,.067,.022),
        (.641,.354,.07,.029),(.759,.357,.071,.022),(.943,.355,.072,.009),
        (.982,.342,.071,.005),(1,.312,.071,.002))),
    '2005-minardi-ps04b':(.021,.428,.059,.257,(
        (0,.29,.066,.01),(.102,.352,.071,.016),(.351,.369,.073,.018),
        (.674,.349,.079,.016),(.855,.301,.083,.012),(.984,.249,.087,.007),
        (1,.227,.088,.004))),
    '2005-red-bull-rb1':(.028,.418,.045,.243,(
        (0,.092,.057,.006),(.095,.154,.059,.013),(.277,.257,.064,.02),
        (.481,.355,.071,.027),(.736,.409,.081,.022),(.919,.418,.09,.009),
        (.989,.386,.092,.002),(1,.344,.094,.0))),
    '2005-toyota-tf105b':(.019,.447,.072,.237,(
        (0,.216,.062,.007),(.239,.204,.063,.017),(.454,.193,.071,.019),
        (.721,.191,.076,.014),(.938,.138,.086,.009),(1,.106,.088,.004))),
    '2006-bmw-sauber-f1-06':(.016,.414,.051,.234,(
        (0,.082,.062,.007),(.121,.155,.066,.016),(.267,.25,.072,.022),
        (.511,.404,.076,.031),(.763,.481,.081,.017),(.933,.488,.087,.009),
        (1,.467,.093,.003))),
    '2006-super-aguri-sa05':(.039,.426,.051,.244,(
        (0,.09,.062,.01),(.137,.157,.062,.014),(.332,.251,.061,.019),
        (.457,.293,.066,.018),(.695,.307,.075,.016),(.957,.317,.082,.009),
        (1,.298,.083,.004))),
    '2006-toyota-tf106b':(.031,.431,.071,.254,(
        (0,.172,.078,.009),(.211,.199,.085,.014),(.524,.197,.093,.017),
        (.728,.192,.117,.012),(.939,.166,.128,.004),(1,.155,.132,.001))),
    '2007-bmw-sauber-f1-07':(.034,.401,.049,.223,(
        (0,.084,.057,.003),(.105,.202,.064,.013),(.278,.309,.071,.02),
        (.453,.354,.078,.024),(.617,.346,.081,.017),(.772,.312,.093,.011),
        (.884,.264,.098,.006),(1,.198,.104,.001))),
    '2007-honda-ra107':(.042,.438,.066,.226,(
        (0,.181,.065,.005),(.128,.245,.068,.018),(.436,.258,.079,.024),
        (.706,.242,.083,.01),(.914,.199,.092,.008),(1,.161,.102,.001))),
    '2007-mclaren-mp4-22':(.023,.421,.051,.244,(
        (0,.278,.062,.007),(.157,.306,.068,.015),(.448,.289,.074,.022),
        (.702,.272,.081,.018),(.884,.223,.093,.006),
        (.944,.176,.092,.003),(1,.135,.099,.001))),
    '2007-renault-r27':(.053,.472,.072,.237,(
        (0,.081,.068,.014),(.129,.166,.074,.021),(.298,.219,.079,.03),
        (.523,.217,.082,.022),(.733,.197,.082,.011),(.862,.164,.081,.009),
        (1,.101,.084,.001))),
    '2007-spyker-f8-vii':(.031,.457,.051,.252,(
        (0,.226,.069,.009),(.079,.24,.071,.014),(.354,.218,.077,.022),
        (.618,.204,.082,.013),(.867,.177,.09,.007),(1,.148,.096,.002))),
    '2007-spyker-f8-viib':(.041,.44,.066,.239,(
        (0,.205,.064,.003),(.096,.23,.071,.013),(.327,.251,.074,.023),
        (.602,.224,.081,.016),(.805,.194,.085,.011),
        (.941,.15,.087,.007),(1,.134,.093,.004))),
    '2007-toyota-tf107':(.04,.456,.067,.272,(
        (0,.207,.079,.005),(.196,.214,.089,.012),(.402,.193,.097,.015),
        (.721,.179,.119,.019),(.855,.166,.122,.009),(1,.157,.129,.001))),
    '2007-williams-fw29':(.024,.412,.067,.247,(
        (0,.075,.05,.004),(.209,.112,.063,.008),(.412,.224,.081,.013),
        (.591,.331,.091,.022),(.71,.347,.1,.017),(.941,.351,.096,.008),
        (1,.326,.094,0))),
    '2007-red-bull-rb3':(.083,.454,.047,.246,(
        (0,.301,.067,.002),(.177,.306,.068,.013),(.519,.294,.077,.034),
        (.861,.308,.085,.03),(.964,.312,.093,.017),(1,.303,.1,0))),
    '2007-toro-rosso-str2':(.059,.426,.062,.27,(
        (0,.169,.065,.001),(.094,.221,.067,.012),(.342,.29,.07,.031),
        (.572,.301,.078,.024),(.915,.299,.085,.008),(1,.28,.09,.0))),
    '2008-toro-rosso-str2b':(.067,.425,.073,.27,(
        (0,.182,.059,.016),(.142,.217,.063,.029),(.366,.281,.07,.033),
        (.644,.302,.073,.028),(.933,.308,.078,.009),(1,.295,.084,.0))),
    '2008-toyota-tf108':(.048,.421,.081,.235,(
        (0,.108,.073,.006),(.142,.164,.081,.014),(.238,.222,.086,.02),
        (.477,.257,.089,.025),(.812,.261,.096,.018),(.943,.253,.099,.009),
        (1,.204,.101,.002))),
    '2009-force-india-vjm02':(.027,.712,.143,.228,(
        (0,.106,.064,.0),(.163,.151,.069,.005),(.39,.17,.073,.016),
        (.608,.162,.083,.012),(.879,.14,.088,.007),(1,.116,.093,.003))),
    '2009-mclaren-mp4-24':(.015,.666,.138,.23,(
        (0,.328,.079,.004),(.185,.326,.083,.012),(.316,.273,.086,.02),
        (.493,.211,.087,.018),(.616,.207,.089,.01),
        (.783,.178,.098,.007),(1,.13,.103,.001))),
    '2009-red-bull-rb5':(-.118,.855,.127,.356,(
        (0,.263,.083,.0),(.105,.273,.074,.011),(.309,.296,.071,.036),
        (.61,.303,.069,.028),(.89,.304,.069,.014),(1,.297,.072,.0))),
    '2009-toyota-tf109':(.062,.741,.114,.243,(
        (0,.088,.059,.003),(.216,.147,.068,.011),(.397,.211,.079,.016),
        (.588,.179,.088,.012),(.883,.132,.093,.008),(1,.111,.094,.003))),
    '2009-williams-fw31':(.054,.689,.143,.219,(
        (0,.241,.073,.001),(.147,.257,.077,.014),(.312,.25,.078,.021),
        (.537,.215,.081,.013),(.706,.202,.087,.009),
        (.942,.186,.094,.004),(1,.151,.095,.001))),
}


def turning_board(d,p,s):
    offset,clear,outer,tip,shape=BOARDS[d.id]
    rear=d.podY+offset
    front=d.wb-clear
    values=spline(shape,d.level(5,3,1))
    top=max(v[1] for v in values)
    bottom=min(v[2] for v in values)
    rows=[]
    for u,h,floor,bow in values:
        x=mix(d.podHalf-outer,tip,u**.938)+bow
        y=mix(rear,front,u)
        row=[]
        for t in samples(d.level(5,3,2)):
            row.append((s*(x+.021*t-.012*sin(pi*t)),y,mix(floor,h,t)))
        rows.append(row)
    inner=[[(x-s*.0047,y,z) for x,y,z in line] for line in rows]
    p.grid(d.finish.side('@sill',s),rows,flip=s>0,
           uv=lambda q,u,v:((q[1]-rear)/(front-rear) if s>0 else (front-q[1])/(front-rear),
                            (q[2]-bottom)/(top-bottom)))
    p.grid('weave',inner,flip=s<0,tile=(2,3))
    for k in (0,-1):
        p.grid('raw',[rows[k],inner[k]],flip=(s>0)==(k==0))
        p.grid('carbon',[[line[k] for line in shell] for shell in (rows,inner)],
               flip=(s>0)==(k<0))
        p.hose('raw',[row[k] for row in rows],.0032,6)
    if d.lod==2:
        return
    # Twin internal support stays and the curved carbon shoe under the vane.
    for u in (.257,.894):
        q=inner[round(u*(len(rows)-1))][1]
        p.rod('graphite',q,(s*.194,q[1]-.061,q[2]+.009),.0077,.011,7,oval=.41)
    sole=[[(x-s*.093,y-.014,z+.002),(x-s*.016,y,z),(x+s*.021,y,z+.004)]
          for line in rows for x,y,z in line[:1]]
    p.grid('weave',sole,flip=s<0,tile=(1,3))
    p.grid('raw',[[(x,y,z-.005) for x,y,z in line] for line in sole],flip=s>0)


def shield(d,p,s):
    """Vertical turn ahead of the side inlet. Each rib is described by
    lateral offset, longitudinal offset, height from floor and chord.
    The 2009 Toyota blade carries a broken brush stroke above its foot."""
    late=d.year==2009
    start,edge,lift,roll=d.form.get('shoulderFence',(.09,.022,.041,.092))
    y=d.podY+start
    x=d.podHalf+edge
    z=d.podTop+lift
    if d.team=='toyota':
        stations=[(-.129,-.09,.076,.067),(-.091,-.046,.188,.089),
                  (-.036,-.02,.261,.113),(-.01,.018,.349,.144),
                  (.0,.028,z-.079,.138),(-.018,.02,z-.008,.138),
                  (-.086,.009,z,.122),(-roll-.051,.011,z-.009,.097)]
    elif d.team=='force-india':
        stations=[(-.059,-.012,.075,.088),(-.026,-.036,.163,.136),
                  (-.009,-.032,.337,.153),(.0,.004,.421,.142),
                  (-.011,.036,z-.058,.126),(-.037,.048,z,.143),
                  (-.086,.053,z+.004,.118),(-roll-.042,.04,z-.016,.077)]
    elif d.team=='williams':
        stations=[(-.088,-.142,.087,.047),(-.055,-.084,.161,.123),
                  (-.021,-.021,.208,.204),(-.011,-.004,.34,.201),
                  (-.009,.003,z-.045,.207),(-.017,.041,z-.01,.228),
                  (-.068,.03,z,.209),(-roll,.011,z-.008,.163)]
    elif d.team=='mclaren':
        stations=[(-.085,-.037,.224,.073),(-.018,-.016,.246,.098),
                  (.0,-.013,.296,.111),(.009,-.017,.417,.108),
                  (-.007,-.009,z-.034,.119),(-.019,-.017,z,.116),
                  (-.066,-.034,z-.005,.093),(-roll,-.043,z-.021,.079)]
    elif late and d.team=='red-bull':
        # Spain. Narrow turning vane, vertical all the way to the mirror
        # mount. It sits clear of the coke bottle at the base.
        stations=[(-.028,-.057,.068,.229),(-.019,-.053,.109,.211),
                  (-.008,-.021,.319,.18),(-.005,-.009,.466,.197),
                  (0.,.002,z-.062,.207),(-.002,.007,z-.027,.203),
                  (-.029,.018,z,.157),(-.064,.019,z-.007,.137),
                  (-roll-.029,.009,z-.022,.106)]
    elif late:
        stations=[(-.103,-.169,.071,.082),(-.061,-.116,.218,.153),
                  (-.021,-.071,.371,.181),(0.,-.024,z-.106,.205),
                  (-.007,.014,z-.034,.194),(-.035,.037,z,.145),
                  (-.091,.028,z-.008,.107),(-roll-.028,.006,z-.03,.088)]
    else:
        stations=[(-.139,-.161,.062,.118),(-.086,-.091,.16,.135),
                  (-.034,-.01,.327,.164),(.0,.034,z-.112,.164),
                  (-.01,.029,z-.037,.106),(-.047,.015,z,.082),
                  (-roll-.029,.009,z-.014,.078),(-roll-.096,.0,z-.032,.065)]
    ribs=spline(stations,d.level(5,3,1))
    # Split the outside face from the inner return to avoid double printing.
    out=[]
    inner=[]
    for a,b,h,w in ribs:
        strip=[]
        lining=[]
        for u in samples(d.level(9,5,3)):
            pos=y+b+w*(u-1)
            strip.append((s*(x+a+.005*sin(pi*u)),pos,h))
            lining.append((s*(x+a-.004-.003*sin(pi*u)),pos,h-.002))
        out.append(strip)
        inner.append(lining)
    coat='accent' if d.team=='force-india' else 'dark' if d.team=='toyota' else 'base'
    ink='@coverTop' if d.team in ('toro-rosso','toyota') or late and d.team=='red-bull' else coat
    p.grid(ink,out,flip=s<0,
           uv=lambda q,u,v:(1-u if s<0 and late else u,(q[2]-.059)/(z-.056)))
    p.grid(coat,inner,flip=s>0)
    for k in (0,-1):
        p.grid('raw',[out[k],inner[k]],flip=(s>0)==(k==0))
        p.grid('raw',[[row[k] for row in shell] for shell in (out,inner)],
               flip=(s>0)==(k<0))
        if not d.lod:
            p.hose(coat,[row[k] for row in out],.0023,6)
    p.rod('carbon',inner[-1][1],(s*(x-roll-.131),d.podY-.125,d.podTop-.035),
          .012,.013,steps=d.level(8,6,5),oval=.41)
    if not d.lod:
        m=inner[int(len(inner)*.46)][1]
        p.rod('weave',m,(s*(x-.181),d.podY-.214,m[2]-.024),.007,.011,
              steps=6,oval=.41)


def shoulder(d,p,s):
    """Faired upper inlet strakes. The Toyota wraps its badge around a
    small forward-facing scoop. The SA07 turns in over the radiator."""
    japan=d.team=='super-aguri'
    early=d.year==2006
    height=d.podTop
    x=d.podHalf
    y=d.podY
    if japan:
        rows=[(-.135,-.08,-.192,.144),(-.072,.048,-.171,.229),
              (-.011,.133,-.128,.311),(.027,.151,-.053,.377),
              (.038,.162,.041,.369),(.015,.142,.119,.296),
              (-.046,.101,.142,.206),(-.134,.063,.149,.158)]
    elif d.id=='2008-toyota-tf108':
        rows=[(-.159,-.041,-.183,.149),(-.082,.054,-.168,.252),
              (-.019,.096,-.134,.297),(.036,.16,-.079,.339),
              (.047,.169,-.018,.306),(.029,.151,.049,.299),
              (-.064,.109,.063,.272),(-.164,.056,.043,.194)]
    elif d.team=='toyota':
        rows=[(-.153,-.065,-.145,.093),(-.097,.071,-.116,.174),
              (-.011,.142,-.081,.268),(.05,.178,-.042,.351),
              (.061,.171,.025,.363),(.042,.139,.058,.322),
              (-.047,.063,.071,.301),(-.16,.038,.06,.22)]
    elif d.team=='renault':
        rows=[(-.121,-.102,-.207,.128),(-.064,-.037,-.139,.201),
              (.026,.106,-.074,.167),(.052,.15,.0,.235),
              (.062,.148,.071,.237),(-.049,.113,.087,.206),
              (-.145,.104,.078,.153)]
    elif early:
        rows=[(-.139,-.086,-.207,.117),(-.072,.013,-.179,.191),
              (.011,.067,-.157,.266),(.034,.079,-.067,.257),
              (.037,.057,.006,.243),(-.024,.018,.036,.171),
              (-.153,-.016,.031,.13)]
    else:
        rows=[(-.146,-.129,-.208,.103),(-.041,-.015,-.154,.19),
              (.017,.051,-.091,.23),(.047,.085,-.031,.235),
              (.049,.091,.022,.206),(.011,.072,.062,.157),
              (-.082,.04,.063,.123),(-.136,.01,.054,.106)]
    shells=[[],[]]
    for dx,dy,dz,chord in spline(rows,d.level(4,3,1)):
        for j,shell in enumerate(shells):
            shell.append([(s*(x+dx+(.008 if not j else -.008)*sin(pi*t)),
                           y+dy+chord*(t-1),height+dz-.004*j+.002*t)
                          for t in samples(d.level(10,6,3))])
    out,inside=shells
    low,high=rows[0][2],rows[-1][2]
    p.grid('@coverTop',out,flip=s<0,
           uv=lambda q,u,v:(u if s>0 else 1-u,(q[2]-height-low)/(high-low+.004)))
    skin='base' if d.team in ('honda','renault') else 'second'
    p.grid(skin,inside,flip=s>0)
    for k in (0,-1):
        p.grid(skin,[out[k],inside[k]],flip=(s>0)==(k==0))
        p.grid(skin,[[line[k] for line in surf] for surf in shells],flip=(s>0)==(k<0))
        if not d.lod:
            p.hose(skin,[line[k] for line in out],.0025,6)
    p.rod(skin,inside[-1][1],(s*(x-.193),y-.107,height-.026),.019,.025,
          steps=d.level(9,7,5),oval=.41)
    p.rod('graphite',inside[0][1],(s*(x-.195),y-.219,height-.202),
          .011,.013,steps=d.level(8,6,5),oval=.418)


def raised_towers(d):
    """Monaco 1997 and Imola 1998.

    The Tyrrell and Prost roofs cantilever out over an inboard blade.
    Jordan and Sauber enclose the span with two blades. Only the 1997
    Tyrrell has a white diagonal tie returning to the head guard.
    """
    from wings import section
    p=d.part('Aero • flow conditioners')
    y=d.podY-d.form['towerBack']
    z=d.form['towerH']
    c=d.form['towerChord']
    x=d.form['towerX']
    inner=x-d.form['towerSpan']*.5
    outer=x+d.form['towerSpan']*.5
    for s in SIDES:
        height=d.podTop-.079
        under=d.form.get('towerPost','white')
        # Elliptical sections, widening into the endplates. Kinks in the
        # front and side views are independent of one another.
        posts=[inner,outer] if d.form.get('towerLegs',1)==2 else [inner]
        for mount in posts:
            ribs=[]
            for u in samples(d.level(15,9,4)):
                a=smooth((u-.754)/.244)
                b=1-smooth(u/.297)
                lead=y+d.form.get('towerSweep',.045)*(1-u)
                if d.team=='prost':
                    lead+=.041*sin(pi*u)-.015*a
                width=d.form.get('towerFoot',.037)+.024*b+.053*a
                bend=d.form.get('towerBend',.0)*(1-u)**1.4
                if mount==outer:
                    bend=-.036*(1-u)**2
                x0=mount+bend
                radius=.0058+.0022*a+.0026*b
                ribs.append([(s*(x0+radius*sin(t)),lead+width*cos(t),
                              mix(height,z+.009,u))
                             for t in (2*pi*k for k in samples(d.level(12,8,5)))])
            p.grid(under,ribs,flip=s>0,wrap=True)
            p.poly(under,ribs[-1][:-1],flip=s>0)
        if d.year==1997:
            p.rod('white',(s*.235,y+.055,d.coaming-.047),
                  (s*(inner+.002),y+.024,z-.042),.012,.009,
                  steps=d.level(12,9,6),oval=1.48)
        indices=list(samples(d.level(10,6,3)))
        def leaf(u,start,drop,chord,lift):
            return (s*mix(inner,outer,u),y+c*start,z+drop+.002*sin(u*pi),
                    c*chord,lift-.002*u)
        if d.form.get('towerFlap'):
            section(p,[leaf(u,.5,-.025,.619,.019) for u in indices],
                    d.form['towerTone'],'carbon',t=.093,fwd=s<0)
            section(p,[leaf(u,-.064,.001,.436,.034) for u in indices],
                    d.form['towerFlap'],'carbon',t=.074,fwd=s<0)
        else:
            section(p,[leaf(u,.5,-.025,1.,.057) for u in indices],
                    d.form['towerTone'],'black',t=.093,fwd=s<0)
        for i,k in ((inner,-1),(outer,1)):
            border=[(y+c*.5+.002,z-.026),(y+c*.5-.006,z-.046),
                    (y+c*.42,z-.052),(y-c*.47,z-.053),
                    (y-c*.54,z-.047),(y-c*.56,z+.031),
                    (y-c*.489,z+.044),(y+c*.456,z+.042)]
            p.slab(d.form['towerTip'],[(s*i,u,v) for u,v in border],
                   (s*k*.008,0,0),flip=s*k>0)


def camera_mast(d):
    """Single onboard fairing before the current transverse camera bar.

    The roll hoop and the optical window are separate pieces. The fairing
    leans to the front of the car on the McLarens, to the rear on the
    Benetton. The film gate is inset remotely from the driver's helmet.
    """
    p=d.part('Power unit • cowl')
    offset,depth,lean,tone=d.form['cameraMast']
    height=getattr(d,'mast',d.form['cameraStem'])
    first=len(p.pts)
    fy=d.backY-offset
    z=d.backbone
    # Forward and rear faces track the inclination of the box individually.
    def point(u,v):
        return (fy+lean*v+depth*(u-.5),z+height*v)
    def cheek(half,corners,material,rim):
        a=[(half,*point(u,v)) for u,v in corners]
        b=[(-x,y,z) for x,y,z in a]
        p.poly(material,a)
        p.poly(material,b,flip=True)
        p.grid(rim,[a+[a[0]],b+[b[0]]],smooth=False)
    cheek(.027,[(.022,-.227),(.918,-.227),(.946,.511),(.992,.751),
                 (.968,.927),(.894,.961),(.052,.956),(.011,.916)],
          tone,tone)
    cheek(.029,[(.015,.82),(.935,.82),(.982,.886),(.949,.961),
                 (.833,1.),(.024,.988),(-.022,.932)],'graphite','matte')
    if d.lod==2:
        d.camera_range=(p.name,first,len(p.pts))
        return
    cheek(.0277,[(.096,.195),(.888,.195),(.892,.751),(.061,.761)],'raw','graphite')
    cheek(.0283,[(.168,.245),(.803,.245),(.808,.711),(.137,.712)],'brushed','steel')
    y,h=point(.938,.83)
    p.rod('graphite',(0,y-.012,h),(0,y+.016,h),.019,.016,steps=12)
    p.rod('visor',(0,y+.016,h),(0,y+.019,h),.013,steps=12)
    if not d.lod:
        for u in (.11,.86):
            y,h=point(u,.124)
            p.rod('steel',(-.0286,y,h),(.0286,y,h),.0025,steps=7)
    d.camera_range=(p.name,first,len(p.pts))


def barcelona_09(d,s):
    """RB5, Barcelona-spec independent outer foil.

    The upright carrying the foil is set into the main plane, at a station
    defined on the actual blade so its height follows the Y250 transition.
    """
    from wings import foil_thickness, section
    from hinges import sample
    # A single, long auxiliary element carries the whole wordmark. There
    # is light between the leading edge and the mainplane below.
    p=d.part('front_wing_ep_'+('r' if s>0 else 'l'))
    profile=d.aero_section['front']['profile']
    if s<0:
        profile=[(-x,y,z,c,h) for x,y,z,c,h in profile]
    lateral=d.aero_section['front']['plateX']
    row=[(.271,.915,.255,.049,.012),(.34,.912,.252,.071,.019),
         (.451,.922,.25,.079,.023),(.608,.939,.246,.086,.029),
         (.731,.964,.243,.094,.03),(lateral,.98,.239,.102,.034)]
    foil=[(s*x,d.wb+at,h,c,r) for x,at,h,c,r in spline(row,d.level(4,2,1))]
    section(p,foil,'@rearLogo','carbon',t=.052,camber=.018,fwd=s<0,reverse=s<0,
            window=(row[0][0],lateral),detail=True)
    x,y,z,c,r=foil[d.level(5,2,1)]
    fy=y-.479*c
    upper=z+.479*r-.018*c
    _,py,pz,ch,rise=sample(profile,[x])[0]
    t=max(.03,min(.96,(py-fy)/ch))
    h=pz+rise*t+ch*(foil_thickness(t,.096)-.136*t*(1-t))
    p.rod('carbon',(x,py-t*ch,h-.003),(x,fy,upper+.002),.0049,.0042,
          steps=d.level(8,6,5),oval=3.41,hint=(1,0,0))
    if not d.lod:
        p.hose('raw',[(x,y-c,z+r) for x,y,z,c,r in foil],.00145,6)


def centre_fw26(d):
    """Blue central flap seen between the two ivory tusks at the launch.

    The centre has one broad chord. It continues the inner lip of the
    FedEx flaps and leaves a passage under the end of the nose. Geometry
    is part of the detachable front wing, including the two dark stays.
    """
    from wings import section
    from hinges import sample, stacked_blade
    p=d.part('front_wing')
    front=d.aero_section['front']
    if 'grids' in front:
        low,high=[leaf[0] for leaf in front['leaves']]
        if low[0]!=high[0]:
            raise ValueError(f'{d.id} central blade does not meet both flaps')
        x=abs(low[0])
        # Carry every actual station of the spoon, in both directions. The
        # varying chord and rise of the lower element control the central slot.
        right=[row for row in front['profile'] if 0<=row[0]<=x]
        cuts=sorted({row[0] for row in right} | {u*x for u in samples(d.level(9,5,3))})
        side=sample(right,cuts)
        profiles=[(-u,*row) for u,*row in side[:0:-1]]+[tuple(q) for q in side]
        bed=[]
        wanted=[]
        for a,y,z,c,h in profiles:
            bed.append((a,y,z,c,h))
            crown=(abs(a)/x)**2
            nose=y-c+.017
            aft=high[1]-high[3]+.008*(1.-crown)
            start=z+h+.011
            finish=high[2]+high[4]-.006*(1.-crown)
            wanted.append((a,nose,start,nose-aft,finish-start))
        ribs,gaps=stacked_blade(bed,wanted,True,.0108,shapes=((.096,.034),(.059,.017)))
    else:
        from wings import front_section, half_span
        inner=front['profile'][0]
        low,high=[leaf[0] for leaf in front['leaves']]
        x=abs(inner[0])
        span=half_span(d)
        # The centre of the primary blade has three stations. Use that
        # exact piecewise surface for slot height instead of a second spline.
        y0,z0=front_section(d,0.)
        y1,z1=front_section(d,.118/span)
        bed=[]
        wanted=[]
        for t in samples(d.level(16,10,6)):
            a=(2*t-1)*x
            u=abs(a)/.118
            y,z=mix(y0,y1,u),mix(z0,z1,u)
            bed.append((a,y,z,inner[3],inner[4]))
            crown=(abs(a)/x)**2
            nose=y-inner[3]+.021
            aft=high[1]-high[3]+.008*(1.-crown)
            start=z+inner[4]+.011
            finish=high[2]+high[4]-.006*(1.-crown)
            wanted.append((a,nose,start,nose-aft,finish-start))
        ribs,gaps=stacked_blade(bed,wanted,True,.0108,shapes=((.103,.034),(.059,.017)))
    front['centreFlap']=ribs
    front['gapsMm'].append(gaps)
    n=d.level(7,5,3)
    front['centreGrid']=(len(p.pts),len(ribs),n,n)
    section(p,ribs,'base','carbon',t=.059,camber=.017,detail=True)
    for sign in SIDES:
        # A thin tapered closure at the transition to the double slot.
        _,a,b,c,h=ribs[-1]
        x0=sign*(x-.001)
        profile=[(x0,a,b),(x0,low[1]-.016,low[2]+.006),
                 (x0,high[1],high[2]+.004),(x0,a-c,b+h),
                 (x0,a-.54*c,b+.54*h-.009)]
        p.slab('base',profile,(sign*.002,0,0),flip=sign<0)
    if not d.lod:
        p.hose('raw',[(a,y-c,z+h) for a,y,z,c,h in ribs],.00145,5)


def legacy_camera_09(d,s):
    from wings import section
    p=d.part('Monocoque • nose')
    tip=d.tip[0]
    root=min(d.guide['nose'],key=lambda r:abs(r[0]-tip+.318))
    y,w,lo,hi,_=root
    z=mix(lo,hi,.617)
    mount=s*(w-.016)
    end=s*(w+.14)
    section(p,[(mount,y+.041,z,.087,.013),(s*(w+.048),y+.029,z+.004,.081,.017),
               (end,y+.024,z+.004,.066,.015)],'graphite','carbon',t=.331,camber=.015,fwd=s<0)
    p.rod('matte',(end,y-.009,z+.009),(end+s*.004,y-.009,z+.009),.014,
          steps=d.level(12,9,7),oval=1.99,hint=(0,0,1))
    if not d.lod:
        p.rod('glass',(end-s*.026,y+.014,z+.006),(end-s*.026,y+.028,z+.006),
              .0082,steps=10,oval=.844)


def build(d):
    # The new wing calls its own detailing pass after fitting its tips.
    legacy='grids' not in d.aero_section['front']
    if legacy and d.id=='2004-williams-fw26':
        centre_fw26(d)
    if d.form.get('cameraMast'):
        camera_mast(d)
    if d.form.get('towerInboard'):
        raised_towers(d)
    if d.id in BOARDS:
        p=d.part('Aero • flow conditioners')
        for s in SIDES:
            turning_board(d,p,s)
            if d.year==2009 or d.team in ('red-bull','toro-rosso') and d.year>=2007:
                shield(d,p,s)
            if legacy and d.id=='2009-red-bull-rb5':
                legacy_camera_09(d,s)
                barcelona_09(d,s)
    if d.id in ('2006-bmw-sauber-f1-06','2007-bmw-sauber-f1-07','2007-super-aguri-sa07',
                '2007-honda-ra107','2007-toyota-tf107','2007-renault-r27','2008-toyota-tf108'):
        p=d.part('Aero • flow conditioners')
        for s in SIDES:
            shoulder(d,p,s)
