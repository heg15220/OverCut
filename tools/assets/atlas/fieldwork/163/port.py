"""RF-3D-02/03 RNF-07. Digitised port survey in PNOA 2010 GetMap coordinates.
Run from atlas with Blender's Python. Only measurements enter the repository.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from base import HERE, Ref, np, math
from atlasgeo import save
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d

# Each window is at 0.5 m/px nominal, with origin in the parent 2048 x 1024
# raster (1 m/px). The two WGS84 scales are independent.
windows = dict(p=(925,0), n=(1000,-250), e=(1600,-220), s=(1050,490), w=(250,400), m=(0,0))
origin = [-.3325,39.45664542]
r = math.pi/180
k = 1-.00669437999014*math.sin(origin[1]*r)**2
scale = np.array([.0238/2048*6378137*r*math.cos(origin[1]*r)/math.sqrt(k),
                  -.00922326/1024*6378137*r*(1-.00669437999014)/k**1.5])
def xy(key, pts):
    return (np.asarray(pts,float)/(1 if key=="m" else 2)+windows[key]-[1024,512])*scale

def trace():
    route, widths, turns = [], [], []
    def part(key,data):
        for row in data:
            u,v,width,*turn=row
            if turn:
                assert turn[0]==len(turns)+1
                turns.append(len(route))
            route.append(xy(key,[u,v]))
            widths.append(width)
    # Along the west of tinglados 4 and 5, through the first fast right.
    part("p",[(345,750,14.4),(314,692,14.4),(286,618,14),(244,482,14),(217,393,14),
              (210,348,14),(211,307,14,1),(220,258,14),(240,211,14),(272,166,14),
              (330,101,14),(409,14,14)])
    part("n",[(316,411,14),(383,341,14),(425,304,14),(452,285,14),(470,281,14,2),
              (488,290,14),(513,326,14),(536,358,14),(560,382,14,3),(601,395,14),
              (675,393,14),(759,390,14),(845,393,14),(970,401,14),(1047,406,14),
              (1075,400,14),(1095,381,14,4),(1100,353,14),(1106,318,14),(1115,297,14),
              (1136,284,14,5),(1174,281,14),(1280,287,14),(1400,297,14),(1453,302,14,6),(1496,296,14)])
    part("e",[(387,199,14),(520,152,14),(670,120,14),(819,108,14,7),(900,113,14),
              (960,129,14),(1063,165,14),(1195,213,14),(1232,231,14),(1245,248,14,8),
              (1244,271,14),(1221,298,14),(1192,328,14),(1175,353,14,9),
              (1170,390,13.2),(1165,479,13.2),(1160,564,13.2),(1156,622,13.2),
              (1150,641,13.2,10),(1133,644,13.4),(1105,631,14),(1010,595,14),
              (922,577,14),(820,570,14),(720,576,14),(610,601,14),(513,642,14,11),
              (435,687,14),(361,744,14),(305,802,14),(222,901,14)])
    # Railway-side straight, chicane on the roundabout and Camino de las Moreras.
    part("m",[(1617,346,14),(1490,498,14)])
    part("s",[(734,284,14),(663,369,14),(624,411,14),(607,418,14,12),(582,413,14),
              (562,390,14),(532,344,14),(511,327,14),(480,324,14,13),(443,338,14),
              (412,367,14),(353,451,14),(291,538,14),(262,561,14,14),(231,563,14),
              (203,554,14),(139,508,14),(50,445,14)])
    part("m",[(1019,680,14),(984,662,14),(928,645,14),(878,632,14),(840,632,14,15),(790,645,14)])
    part("w",[(990,517,14),(859,546,14),(698,573,14),(622,590,14,16),(519,618,14),
              (379,641,14),(241,663,14),(211,661,14),(198,644,14,17),(200,624,14),
              (218,606,14),(307,550,14),(390,497,14),(410,476,14,18),(417,448,14),(427,319,14),
              (433,282,14),(447,259,14,19),(480,234,14),(604,148,14),(636,136,14,20),
              (678,141,14),(822,180,14),(962,222,14),(1053,253,14,21),(1110,280,14),
              (1182,320,14,22),(1243,342,14),(1304,354,14)])
    part("m",[(949,580,14),(994,582,14),(1020,579,14,23),(1044,571,14)])
    part("p",[(267,1129,14),(306,1117,14),(348,1116,14,24),(414,1132,14),(501,1156,14),
              (545,1168,14),(570,1166,14),(581,1151,14,25),(574,1130,14),(529,1047,14),
              (470,951,14.4),(417,866,14.4),(383,811,14.4)])
    p = np.vstack((route,route[:1]))
    arc = np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    spline = CubicSpline(arc,p,bc_type="periodic")
    t=np.linspace(0,arc[-1],round(arc[-1]*3),endpoint=False)
    q=gaussian_filter1d(spline(t),9,axis=0,mode="wrap")
    ss=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.vstack((q,q[:1])),axis=0),axis=1))]
    length=float(ss[-1])
    s=np.linspace(0,length,round(length),endpoint=False)
    out=np.stack([np.interp(s,ss[:-1],v) for v in q.T],1)
    save(HERE/"163/ref.json",dict(origin=origin,length=round(length,3),xy=out.round(3).tolist()))
    stations=np.interp(arc[turns],t,ss[:-1]).round(1)
    print("Length",length,"turns",stations)
    return Ref(163), stations, np.interp(s,ss[:-1],np.interp(t,arc,widths+widths[:1]))

ref, apex, width=trace()
# Stations of the original road survey, tied to the same corner features
# when the control through the port's parallel carriageways is revised.
anchors=[301.4,656.7,725.4,998.8,1054.6,1213.7,1506.8,1734.7,1800.1,1944.9,2275.3,
         3065.7,3150.5,3315.2,3692.2,3978.6,4198.7,4337.9,4449.4,4562.8,4779.8,
         4852.6,5034.6,5117.3,5222.]
def station(s):
    return round(float(np.interp(s,[0,*anchors,5396],[0,*apex,ref.length])),2)

sources = {
 "air":dict(title="Valencia 2008, aerial view of pit lane and grid, Autosport",date="2008",licence="reference only",
    url="https://www.autosport.com/f1/news/can-f1s-madrid-street-race-avoid-the-fate-of-valencias-white-elephant/10568548/"),
 "quay":dict(title="Formula 1, European GP 2012, quay and yacht berths",date="2012",licence="reference only",
    url="https://www.formula1.com/en/latest/article/were-streaming-the-2012-european-grand-prix-heres-why-you-should-watch.244ZvAr0xa7yaZh4GON7ct"),
 "pnoa":dict(title="Ortofotos históricas PNOA 2008, 2010 y 2012, IGN / CNIG",date="2008–2012",
     licence="CC BY 4.0, IGN y comunidades autónomas",url="https://www.ign.es/wms/pnoa-historico?SERVICE=WMS&REQUEST=GetCapabilities"),
 "fia":dict(title="FIA 2012 European GP race preview",date="2012",licence="reference only",url="https://www.fia.com/race-preview-6"),
 "plan":dict(title="2012 circuit diagram and corner numbers",date="2012",licence="reference only",url="https://www.f1-fansite.com/f1-circuits/valencia-street-circuit/"),
 "race":dict(title="Autocar India, 2012 European GP photograph",date="2012-06",licence="reference only",url="https://www.autocarindia.com/motor-sports-news/thrilling-victory-for-alonso-306185"),
 "bridge":dict(title="El puente del circuito está listo",date="2008-05-31",licence="reference only",url="https://circuitourbanovalencia.es/2008/05/31/el-puente-del-circuito-esta-listo/")
}
# Width changes at the grid and the bridge. Offsets measured in the photo
# sections are smoothed between supports. Never scale the loop to nominal km.
segments=[(0,14.4),(140,14),(270,13.7),(380,14),(640,14),(730,14.5),(780,14),(950,14.2),
 (1100,14),(1260,13.5),(1440,13.7),(1690,14),(1810,13.2),(1932,13.2),(1980,14),
 (2300,14),(2520,13.6),(3000,13.8),(3060,14.2),(3300,14.1),(3500,14),(3780,13.6),
 (4130,13.5),(4200,13.1),(4260,13.7),(4450,14),(4600,14),(5000,13.8),(5210,13.6),(5270,14.4)]
segments=[(station(s),w) for s,w in segments]
def half(s):
    return round(float(np.interp(s,*np.array(segments).T,period=ref.length))/2,2)
edges=[dict(s=s,l=-half(s),r=half(s),src="pnoa",conf="V") for s in range(0,int(ref.length),7)]
turns=[dict(n=n+1,s=float(s),src="plan",conf="V") for n,s in enumerate(apex)]
# Entry around the outside of T25. Pit fast lane between racing carriageway
# and tinglado 4. The blue strip on the 2010 flight is on the racing side.
lane=xy("p",[(455,1158),(514,1182),(564,1195),(602,1192),(627,1175),(638,1143),(632,1117),
    (606,1093),(566,1050),(504,950),(451,865),(410,800),(377,747),(345,687),(314,611),
    (273,477),(246,390),(239,346),(239,308),(246,267),(266,223),(295,181),(352,115),(393,60)])
pit=dict(side="R",xy=lane.round(2).tolist(),width=6,entry=station(5160),exit=465,limit=[ref.length-182,99],
         garages={"from":ref.length-140,"to":43,"d":14,"count":24},src="air",conf="V")
walls,kerbs,surfaces,structures,lights=[],[],[],[],[]
sheet=dict(id=163,edition="2012",direction="cw",lengthM=5419,sources=sources,start=dict(s=0,src="plan",conf="V"),
    edges=edges,turns=turns,walls=walls,kerbs=kerbs,surfaces=surfaces,structures=structures,lights=lights,pit=pit,
    gaps=["Temporary barriers and seating estimated from available space and period pictures.",
          "Shed heights, temporary roofs and pit merge lines approximate. The two leaves are modelled closed.",
          "2010 aerial control, with 2008 and 2012 comparisons. Harbour shoreline and peripheral buildings may postdate the race."])
def write():
    save(HERE/"163/sheet.json",sheet)

# Left and right protection lines in metres from the ruler. Control points
# at service entries, apexes, hardstand tapers and the rail crossing.
controls=[
 (0,10,9),(130,11,9),(210,13,9),(255,21,9),(300,33,10),(347,20,10),(411,11,9),
 (510,10,10),(570,12,10),(611,14,10),(650,26,10),(665,31,9),(683,20,11),(702,10,11),
 (725,9,13),(750,9,12),(800,9,10),(940,10,10),(980,9,15),(1001,9,23),(1022,12,16),
 (1053,24,9),(1078,17,9),(1110,11,10),(1200,10,10),(1260,10,11),(1440,9,11),
 (1530,10,10),(1585,18,10),(1650,26,10),(1695,28,10),(1735,32,9),(1750,25,10),
 (1783,13,13),(1800,9,14),(1817,9,9),(1930,9,9),(1944,21,9),(1960,17,10),
 (2015,12,10),(2200,10,9),(2380,11,10),(2480,9,10),(2890,9,10),(2992,11,12),
 (3040,23,10),(3066,39,9),(3084,25,10),(3115,12,14),(3150,10,25),(3180,12,14),
 (3268,12,10),(3315,27,9),(3350,17,11),(3400,10,10),(3570,9,13),(3692,9,22),
 (3750,9,17),(3830,9,11),(3990,9,10),(4120,10,11),(4175,17,10),(4198,59,9),
 (4210,36,9),(4230,18,10),(4275,10,10),(4320,10,12),(4338,9,23),(4370,10,14),
 (4410,11,11),(4450,24,9),(4480,21,9),(4560,28,10),(4600,26,10),(4690,19,10),
 (4780,18,10),(4852,11,16),(4950,11,11),(5034,9,14),(5117,12,10),(5185,11,10),
 (5222,9,16),(5240,11,10),(5290,10,9),(5396,10,9)]
controls=[(station(s),l,r) for s,l,r in controls]
def strip(a,b,side,lo,hi):
    s=np.linspace(a,b,max(3,1+math.ceil((b-a)/3)))
    sign=1 if side=="R" else -1
    return np.vstack([np.column_stack([ss,[sign*(fn(t) if callable(fn) else fn) for t in ss]])
                     for ss,fn in [(s,lo),(s[::-1],hi)]]).round(2).tolist()
def pavement(a,b,side,lo,hi,colour,kind="paint",**kwargs):
    surfaces.append(dict(kind=kind,colour=colour,sd=strip(a,b,side,lo,hi),src="pnoa",conf="NV",**kwargs))
for side,j in (("L",1),("R",2)):
    sign=1 if side=="R" else -1
    def barrier(t):
        return float(np.interp(t,np.asarray(controls)[:,0],np.asarray(controls)[:,j]))
    for x,y in zip(controls,controls[1:]):
        a,b=x[0],min(y[0],ref.length)
        # Pit mouth and rejoin. The divider remains on the racing side.
        if side=="R" and (station(5185)<=a<station(5240) or station(411)<=a<station(570)):
            # Leave the mouth open at the divider but retain its outer enclosure.
            if a<500:
                walls.append(dict(kind="concrete",side="R",sd=strip(a,b,side,21,21)[:1+math.ceil((b-a)/3)],
                                  src="air",conf="NV",height=1.05,fence=True,colours=["#315fa6"]))
            continue
        def protection(lo,hi,kind,offset,confidence="NV"):
            stations=np.linspace(lo,hi,1+math.ceil((hi-lo)/2))
            sd=[[round(float(s),2),round(sign*(barrier(s)+offset),2)] for s in stations]
            tones=["#315fa6","#f5f3e7"] if kind=="tyres" else ["#24558e","#fcfaf2"]
            walls.append(dict(kind=kind,side=side,sd=sd,src="pnoa",conf=confidence,
                              height=1.05,fence=kind!="tyres",colours=tones,rows=2))
        if a>=station(1817) and b<=station(1930):
            protection(a,b,"armco",0)
        else:
            protection(a,b,"concrete",0)
        if max(x[j],y[j])>=20:
            lo,hi=a,b
            if x[j]<15: lo=a+(15-x[j])*(b-a)/(y[j]-x[j])
            if y[j]<15: hi=b-(15-y[j])*(b-a)/(x[j]-y[j])
            if hi-lo>4: protection(lo,hi,"tyres",-2.2)
            pavement(a,b,side,half,barrier,"#57595c","asphalt")
# Apex kerbs and their independently traced exit strips. Orange and yellow
# longitudinal bands, blue hardstanding and a green artificial grass edge.
for n,side,lead,tail in [(2,"R",15,24),(3,"L",16,29),(4,"L",15,14),(5,"R",13,24),
 (6,"L",21,24),(8,"R",23,22),(9,"L",14,13),(10,"R",12,26),(12,"R",16,18),
 (13,"L",17,19),(14,"R",21,24),(15,"L",24,35),(16,"L",16,28),(17,"R",25,25),
 (18,"L",19,21),(19,"R",16,23),(20,"R",26,23),(21,"R",36,14),(22,"L",12,27),
 (23,"L",22,19),(24,"R",14,21),(25,"L",15,17)]:
    at=apex[n-1]
    a,b=round(at-lead,1),round(at+tail,1)
    kerbs.append({"side":side,"from":a,"to":b,"width":1.05,"kind":"bevel","stripe":0,
                  "turn":n,"colours":["#c6602d","#e9b33a"],"src":"race","conf":"NV"})
    pavement(a,b,side,lambda s:half(s)+.99,lambda s:barrier(s)-.12,"#3862b0")
    if n in (3,5,8,10,14,17,18,20,22):
        other="L" if side=="R" else "R"
        pavement(b+1,b+47,other,half,lambda s:half(s)+1.45,"#5da457","turf")
        kerbs.append({"side":other,"from":b+1,"to":b+40,"width":.85,"kind":"flat","stripe":0,
                      "turn":n,"colours":["#d88b32","#e6bd52"],"src":"pnoa","conf":"NV"})
for x,y,side in [(622,688,"L"),(975,1018,"R"),(1698,1764,"L"),(3042,3091,"L"),(4181,4215,"L"),(5200,5231,"R")]:
    pavement(station(x),station(y),side,half,lambda s:min(11.5,float(np.interp(s,np.asarray(controls)[:,0],np.asarray(controls)[:,1 if side=="L" else 2]))-.1),"#385cac")
for s in [5265,554,1627,2894,4060,4700]:
    s=station(s)
    structures.append(dict(kind="gantry",name=f"Portal {s}",sd=[[s,-12],[s,12]],height=6,src="plan",conf="NV"))
for a,b,side,step in [(10,560,"L",34),(737,942,"L",28),(1180,1610,"R",30),(2010,2430,"R",36),
        (2480,2970,"L",38),(3350,4120,"R",40),(4230,4810,"L",39),(4910,5175,"L",36)]:
    lights.append({"from":station(a),"to":station(b),"side":side,"pitch":step,"kind":"street","height":9,"src":"pnoa","conf":"NV"})

sources["stands"]=dict(title="Valmor, zonas de público",date="2010-06-19",licence="reference only",
 url="https://www.europapress.es/deportes/formula1-00312/noticia-formula-gp-europa-organizadores-abriran-tres-taquillas-facilitar-venta-entradas-20100619104459.html")
def footprint(name,key,pts,h,kind="landmark",src="pnoa",conf="V",**kw):
    structures.append(dict(kind=kind,name=name,xy=xy(key,pts).round(2).tolist(),height=h,src=src,conf=conf,**kw))
footprint("Tinglado 4","p",[(359,670),(442,618),(648,946),(566,998)],11)
footprint("Tinglado 5","p",[(605,1053),(661,970),(943,1164),(889,1245)],11.4)
footprint("Tinglado 2","n",[(232,650),(482,355),(552,416),(302,711)],12.2)
footprint("Veles e Vents","e",[(193,466),(307,409),(352,499),(238,554)],24.5)
footprint("La Marina swing bridge","e",[(1150,348),(1190,350),(1175,630),(1135,628)],3.3,src="bridge")
footprint("Muelle del reloj","p",[(273,265),(296,214),(359,235),(342,292)],22)
footprint("Marina west pier","p",[(425,258),(744,319),(742,344),(425,281)],1)
footprint("Marina east pier","p",[(889,207),(923,214),(859,529),(825,522)],1)
footprint("Darsena","e",[(411,720),(920,502),(880,439),(383,630)],1,src="quay",conf="NV")
footprint("Rail terminal","m",[(1610,388),(1790,217),(1850,265),(1658,465)],13)
footprint("Quay viaduct","e",[(340,858),(550,740),(548,713),(320,829)],6)
for i,(k,q,h) in enumerate([
 ("p",[(444,620),(547,566),(612,664),(512,728)],13),
 ("p",[(520,741),(615,686),(668,767),(576,823)],9),
 ("p",[(579,836),(698,772),(764,868),(642,934)],12),
 ("p",[(286,444),(378,374),(468,510),(342,582)],7),
 ("n",[(590,276),(741,269),(750,366),(613,371)],14),
 ("n",[(763,258),(849,263),(846,370),(758,367)],15),
 ("n",[(857,275),(931,279),(927,376),(851,371)],12),
 ("n",[(941,278),(1084,293),(1067,380),(936,377)],12),
 ("n",[(1242,303),(1348,339),(1313,423),(1201,394)],17)]):
    footprint("Base "+str(i+1),k,q,h)
# The covered principal banks occupy the second carriageway. The lengths
# and seat counts of temporary stands outside the grid are estimates.
for i,(zone,a,b,side,d,deep,rows,roof) in enumerate([
 ("Principal",-170,-73,-1,12,17,21,True),("Principal",-66,38,-1,12,17,21,True),
 ("Principal",69,135,-1,15,17,21,False),("Principal",140,180,-1,17,15,18,False),
 ("Principal",310,395,-1,16,14,17,False),("Malvarrosa",490,549,-1,19,15,17,False),
 ("Malvarrosa",730,810,1,16,10,12,False),("Malvarrosa",1004,1105,-1,20,14,16,False),
 ("Malvarrosa",1385,1490,-1,23,17,20,False),("Malvarrosa",1520,1630,-1,34,18,22,False),
 ("Nazaret",2890,2960,-1,24,17,21,False),("Nazaret",3380,3500,-1,18,13,16,False),
 ("Grao",3885,3960,1,17,15,18,False),("Grao",3980,4045,1,17,15,18,False),
 ("Grao",4198,4250,1,21,11,13,False),("Grao",4440,4540,-1,32,14,16,False),
 ("Grao",4570,4660,-1,28,13,16,False)]):
    c=ref.xy((a+b)*.5,0)
    front=ref.xy(np.array([a,b]),side*d)
    axis=front[1]-front[0]
    normal=side*np.array([axis[1],-axis[0]])/np.linalg.norm(axis)
    q=np.vstack((front,front[::-1]+normal*deep))
    structures.append(dict(kind="grandstand",name=zone+" "+str(i+1),xy=q.round(2).tolist(),height=round(1.7+rows*.43,1),
                      face=c.round(2).tolist(),rows=rows,roof=roof,colours={"seat":"#253656" if i<5 else "#3d6484"},
                      src="air" if i<4 else "stands",conf="V" if i<4 else "NV"))
for s in (450,890,1600,2850,3950,4530):
    structures.append(dict(kind="tower",name="TV "+str(s),sd=[[s,-16],[s+3,-16],[s+3,-19],[s,-19]],
                           height=10,detail="camera tower",src="plan",conf="NV"))
# Paint the pit divider and the inside berm on the water's edge.
pavement(5210,ref.length-1, "R",half,9.0,"#416fb5")
pavement(0,98,"R",half,8.85,"#416fb5")
pavement(1892,2230,"L",half,8.55,"#699c51","turf")
pavement(1892,2230,"R",half,8.9,"#3d6299")
for w in walls:
    if w["kind"]=="armco":
        w.update(src="bridge",conf="V")
    if w["side"]=="R" and (w["sd"][0][0]>5192 or w["sd"][0][0]<65):
        w.update(src="air",conf="V",fence=False,colours=["#f0ede7"])
    if w["side"]=="R" and 1900<w["sd"][0][0]<2310:
        w.update(src="quay",conf="V",colours=["#295ba0"])
write()
