"""Monaco 1993 race fittings. RF-3D-01/02/04/05/06, SRS §7.2, ADR-001."""
from surface import samples
from wings import section


def race_trim(d):
    shields(d)
    p=d.part('MP4-8 Monaco fittings')
    # Silver lateral camera housing on the driver's right of the roll hoop.
    y=d.backY-.142
    z=.824
    p.rod('graphite',(.083,y,z),(.123,y,z),.023,.018,steps=10)
    p.rod('brushed',(.114,y,z),(.265,y,z),.017,.015,steps=d.level(16,10,6),
          hint=(0,0,1),oval=.82)
    p.bulb('brushed',(.269,y,z),(.014,.017,.014),steps=d.level(14,8,6))
    if d.lod<2:
        p.rod('raw',(.269,y+.009,z),(.269,y+.018,z),.009,steps=10)
        p.rod('glass',(.269,y+.017,z),(.269,y+.019,z),.0067,steps=10)
    # The second, lower red section is set just above the beam.
    half=.5*d.wingR-.009
    lip=[]
    for t in samples(d.level(16,8,4)):
        x=2*t-1
        lip.append((x*half,-.253-.006*x*x,.509+.007*x*x,.141,.064))
    section(p,lip,'rearWing','rearWing',t=.073,camber=.024)


def shields(d):
    """Curved, detached turning vanes in front of the sidepod inlets."""
    p=d.part('MP4-8 turning vanes')
    for s in (-1,1):
        outside=[]
        for i in range(13):
            t=i/12
            x=d.podHalf+.026-.189*t-.306*t*t
            y=d.podY-.105+.78*t
            low=d.floorZ+.042+.006*t
            high=.416+.012*t
            outside.append([(s*x,y,low),(s*(x+.004),y,high)])
        inside=[[(x-s*.004,y,z) for x,y,z in line] for line in outside]
        p.grid(d.finish.side('@sill',s),outside,flip=s>0,
               uv=lambda p,u,v:(v if s>0 else 1-v,u))
        p.grid('raw',inside,flip=s<0)
        for j in (0,-1):
            p.grid('raw',[inside[j],outside[j]],flip=(j==0)==(s<0))
            p.grid('raw',[[row[j],inner[j]] for row,inner in zip(outside,inside)],
                   flip=(j==0)==(s>0))
        if d.lod<2:
            p.hose('carbon',[row[0] for row in outside],.005,steps=6)
            for i in (0,10):
                x,y,z=inside[i][1]
                p.rod('graphite',(x,y,z-.022),(s*(.612 if i==0 else .19),y-.067,z-.086),
                      .007,.01,steps=6)
