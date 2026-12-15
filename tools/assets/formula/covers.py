"""Outboard covers for the first four seasons on the 18-inch BBS rims.

All angles in degrees about the axle viewed from outside. Shapes, accents,
paint breaks and relative widths follow the corresponding side and launch
photos in research/modern. Covers are a rotating part of the rim, independent
of a tyre change. The A524 and C45 have different front/rear artwork.
"""
from math import sin, cos, radians
from PIL import Image
from livery import Brush, annulus, blend

DUAL={'2024-alpine-a524','2025-kick-sauber-c45'}


def cover_uv(d,front,u,v):
    # Half a tile per axle only where needed. Extra space for filtered edges.
    if d.id in DUAL:
        return ((.006 if front else .506)+u*.488,v)
    return (u,v)


def covers(b,d):
    if d.id not in DUAL:
        design(b,d,True)
        return
    for i in range(2):
        pic=Image.new('RGB',(b.w,b.h))
        design(Brush(pic),d,i==0)
        b.img.paste(pic.resize((b.w//2,b.h),Image.Resampling.LANCZOS),(i*b.w//2,0))


def polar(r,a):
    return (.5+r*sin(radians(a)),.5-r*cos(radians(a)))


def design(b,d,front):
    year,team=d.year,d.team
    clear='#101116'
    white='#EEEDE9'
    bright='#D3D7DE'
    b.clear(clear)
    def ring(r,w,col):
        b.d.ellipse(b.bounds(.5-r,.5-r,.5+r,.5+r),outline=col,width=max(1,int(w*b.w)))
    def sector(r0,r1,start,end,col):
        annulus(b,r0,r1,start,end,col)
    def turbine(n,start,end,sweep,c,w=.84):
        for i in range(n):
            angle=360*i/n
            b.path([polar(r,angle+a) for r,a in
                    ((start,0),(start+.02,0),(end,sweep),(end,sweep+360/n*w),
                     (end-.02,sweep+360/n*w),(start,360/n*w))],c)
    # Rolled edge, recessed outer panel and turned centre. Recesses have their
    # own normals in rolling.corner. Avoid painted shadows around the spindle.
    for r,w,c in ((.493,.007,'#353843'),(.485,.004,'#090A0B'),(.476,.009,'#25272C'),
                  (.417,.006,'#191A1E'),(.406,.004,'#282A31'),(.391,.011,'#15161A'),
                  (.237,.004,'#282B35'),(.194,.018,'#07080A'),(.181,.005,'#33363E'),
                  (.165,.022,'#1A1B20'),(.148,.004,'#484A50')):
        ring(r,w,c)
    for i in range(40):
        sector(.425,.464,i*9,i*9+.6,'#202229')
    if team=='alfa-romeo':
        if year==2022:
            # Asymmetric two-tone swirl on the C42.
            for j in range(2):
                start=j*180-49
                ink=white if j==0 else '#AA0922'
                for k in range(176):
                    t=k/176
                    sector(.227+.036*t,.424-.064*t,start+k,start+k+1.4,ink)
            ring(.44,.008,'#C72032')
            ring(.223,.003,'#9D1525')
        else:
            ring(.429,.206,'#710616')
            turbine(12,.208,.427,23,'#D20A2C',.865)
            turbine(12,.225,.418,23,'#B10623',.25)
            for i in range(12):
                sector(.23,.412,i*30+19,i*30+19.7,'#440713')
            ring(.186,.01,bright)
    elif team=='alphatauri':
        ring(.219,.025,white)
        ring(.36,.003,'#424659')
    elif team=='alpine':
        if year==2024:
            for i,ink in enumerate(('#1D54DE','#22B9F2','#91EBFE') if front else
                                    ('#DE70B6','#F79CCE','#F5DCEB')):
                ring(.393-i*.041,.031 if i!=2 else .013,ink)
            ring(.163,.013,'#2C7DFF' if front else '#F388C8')
        else:
            ring(.298,.006,'#7F868E')
            ring(.165,.012,'#16845C')
    elif team=='aston-martin':
        for k in range(6):
            a=60*k
            sector(.268,.399,a+5,a+32,'#383835')
            sector(.269,.399,a+10,a+16,'#222524')
            sector(.386,.392,a+11,a+29,'#ADCE45')
            sector(.275,.289,a+22,a+30,'#A7BE5A')
        ring(.192,.008,'#ACCD3C')
        ring(.153,.014,'#DCED63')
    elif team=='haas':
        if year==2023:
            ring(.302,.046,'#CE1623')
            ring(.24,.005,'#A51224')
        elif year>=2024:
            ring(.35,.061,white)
            ring(.36,.019,'#D50B21')
            for k in (0,180):
                a=k+58
                sector(.281,.364,a,a+27,clear)
                sector(.29,.348,a+8,a+20,'#BE1721')
                sector(.297,.342,a+12,a+14,white)
            ring(.197,.006,'#979BA3')
        else:
            ring(.189,.008,'#787984')
    elif team=='kick-sauber':
        if year==2024:
            ring(.421,.193,'#097828')
            turbine(15,.232,.419,14,'#24F333',.82)
            turbine(15,.239,.414,14,'#26C63F',.26)
            ring(.431,.012,'#25E642')
            ring(.232,.02,'#0AC642')
        elif front:
            for r in (.426,.389,.348,.318,.271):
                ring(r,.014,'#18DD58')
            ring(.251,.038,'#064D32')
        else:
            ring(.434,.009,'#244E42')
            ring(.254,.006,'#086643')
        ring(.193,.029,'#E31320')
    elif team=='ferrari':
        ring(.423,.211,'#D90D12')
        ring(.409,.045,'#F82C1E')
        ring(.35,.024,'#FFD643')
        ring(.316,.004,'#970F16')
        ring(.221,.007,'#FFEDBA')
        ring(.187,.018,'#B8060D')
    elif team=='mclaren':
        for angle,a,z in [(0,'#DD3428','#CE3726'),(90,'#1D78E7','#278CF0'),
                          (180,'#2AB069','#108755'),(270,'#FBB527','#FDD052')]:
            for i in range(90):
                sector(.246,.383,angle+i-45.5,angle+i-43.9,blend(a,z,i/90))
        ring(.388,.005,'#45464B')
    elif team=='mercedes':
        tint='#2AD1A5' if year>2022 else '#D2F447'
        ring(.177,.018,tint)
        if year>2022:
            ring(.192,.006,'#158161')
            ring(.152,.005,'#75F5CC')
            for i in range(8):
                sector(.217,.23,i*45,i*45+19,'#174637')
    elif team=='red-bull':
        ring(.151,.011,'#E9E446')
    elif team=='racing-bulls':
        ring(.447,.007,'#E7E8FC')
        ring(.424,.021,'#161936')
        ring(.395,.007,'#8086B0')
        ring(.346,.019,'#232649')
    elif team=='williams':
        if year==2023:
            for k in range(12):
                a=k*30
                b.path([polar(r,a+t) for r,t in ((.395,0),(.295,5),(.333,8),
                         (.298,11),(.394,15),(.39,11),(.36,9),(.393,7))],'#3299F7')
            ring(.222,.008,'#5196CC')
        elif year==2024:
            ring(.327,.013,'#E3E6EB')
            ring(.304,.004,'#939AA4')
            ring(.383,.006,'#727A92')
        else:
            ring(.211,.005,'#667180')
    else:
        raise ValueError(f'Check the race references before adding a wheel cover for {d.id}')
    for j in range(6):
        x,y=polar(.458,j*60+17)
        b.oval(x,y,.0075,.0075,'#08090B')
        b.oval(x-.001,y-.001,.0045,.0045,'#535A66')
        b.oval(x,y,.002,.002,'#18191C')
