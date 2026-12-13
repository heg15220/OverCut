"""SRS §7.2 RF-3D-02/03/04. Bespoke event structures.

Dimensions with published plans are listed with the site. Other members,
finishes and positions are visual reconstructions. East, south, height in m.
"""
import bpy
from atlasgeo import np,math,shp
from blender_mesh import Batch


def ring(batch,centre,levels,tint,segments=24):
    """Turned circular or tapered sections about local vertical."""
    x,z=centre
    for (r,h),(q,k) in zip(levels,levels[1:]):
        for i in range(segments):
            c,s=math.cos(i*math.tau/segments),math.sin(i*math.tau/segments)
            a,b=math.cos((i+1)*math.tau/segments),math.sin((i+1)*math.tau/segments)
            batch.quad((x+c*r,z+s*r,h),(x+c*q,z+s*q,k),
                       (x+a*q,z+b*q,k),(x+a*r,z+b*r,h),tint)


def arch(batch,origin,axis,width,depth,base,crown,radius,top,tint):
    """Masonry spandrel with a clear semicircular opening and a barrel soffit."""
    dx,dz=axis
    def p(t,v,h):
        return (origin[0]+t*dx-dz*v,origin[1]+t*dz+dx*v,h)
    sill=crown-radius
    edges=[(-width/2,base),(-radius,base)]
    for theta in np.linspace(math.pi,0,21):
        edges.append((math.cos(theta)*radius,sill+math.sin(theta)*radius))
    edges.extend([(radius,base),(width/2,base)])
    a,b=-depth/2,depth/2
    for (u,y),(v,h) in zip(edges,edges[1:]):
        for plane in (a,b):
            if v-u>.0001:
                batch.quad(p(u,plane,y),p(v,plane,h),p(v,plane,top),p(u,plane,top),tint)
        batch.quad(p(u,a,y),p(v,a,h),p(v,b,h),p(u,b,y),tint)
    for end in (-width/2,width/2):
        batch.quad(p(end,a,base),p(end,b,base),p(end,b,top),p(end,a,top),tint)
    batch.quad(p(-width/2,a,top),p(width/2,a,top),p(width/2,b,top),p(-width/2,b,top),tint)


def curved_point(t,v=0):
    # Radial fit of the LA Coliseum east peristyle from the 2016 survey.
    angle=t/120
    return (14.2+(120+v)*math.cos(angle),14.7+(120+v)*math.sin(angle))


def peristyle(stone,metal,glass,lights,y):
    # The technical guide gives about 12.42 m from the playing field
    # to the street, and a 37.64 m cauldron above the street.
    street=y-.66+40.75*.3048
    crown=street+123.5*.3048
    wall="#ddc3a0"
    marble="#e9d8bd"
    def p(t,v,h):
        return (*curved_point(t,v),street+h)
    for u,v in zip(np.linspace(-57,57,51),np.linspace(-57,57,51)[1:]):
        stone.quad(p(u,-28,-1),p(v,-28,-1),p(v,7,-1),p(u,7,-1),"#c9b297")
        stone.quad(p(u,-28,-1),p(v,-28,-1),p(v,-28,-12.1),p(u,-28,-12.1),wall)
        stone.beam(p(u,-28,-.48),p(v,-28,-.48),.45,marble,1.08)
        if abs(u)>10:
            for d in (-4.2,3.8):
                stone.beam(p(u,d,11.38),p(v,d,11.38),1.1,marble,.62)
                stone.beam(p(u,d,12.13),p(v,d,12.13),.71,wall,.93)
    # Six principal arcade openings on either side, with a shallower
    # passage at each end. No obsolete video boards cover the arches.
    for sign in (-1,1):
        for k in range(7):
            t=sign*(12.6+k*6.92)
            axis=(-math.sin(t/120),math.cos(t/120))
            arch(stone,curved_point(t),axis,7.23,7.4,street-1.1,street+8.1,2.52,street+11.5,wall)
            if k<6:
                for offset in (-4.05,4.05):
                    ring(stone,curved_point(t-sign*3.48,offset),
                         [(.75,street-1),(.75,street+.23),(.48,street+.53),
                          (.44,street+9.26),(.73,street+9.5),(.73,street+10.7)],marble,12)
                xy=curved_point(t,-2)
                metal.beam((*xy,street+12),(*xy,street+19.2),.11,"#d1d1c9")
                lights.beam((*xy,street+19.16),(*xy,street+19.34),.2,"#e8c28c",caps=True)
        for t in (9.2,55.8):
            stone.beam(p(sign*t,-3.9,5.25),p(sign*t,4,5.25),1.9,marble,12.5,True)
    arch(stone,curved_point(0),(0,1),18.6,11.25,street-1.1,street+15.2,5.55,street+20.92,wall)
    for level,width,depth in [(19.9,19.5,12),(21.1,20.2,12.5),(21.63,18.3,11.9)]:
        stone.beam((134.2,14.7-width/2,street+level),(134.2,14.7+width/2,street+level),depth,marble,.55,True)
    # Architectural fascia and the smaller screen in the central bay.
    glass.beam((128.4,10.86,street+10.7),(128.4,18.54,street+10.7),.4,"#17212b",3.66,True)
    metal.beam((128.5,8.65,street+12.61),(128.5,20.75,street+12.61),.3,"#555454",.22,True)
    for z in (11,18.4):
        metal.beam((128.5,z,street+12.46),(128.5,z,street+16.1),.115,"#646460",.23,True)
    for i in range(5):
        metal.beam((128.3,9.9+i*2.4,street+17.6),(128.3,10.97+i*2.4,street+17.6),.2,"#a88540",.85,True)
    centre=(135.4,14.7)
    ring(stone,centre,[(3.7,street+21.8),(3.4,street+23.65),(2.55,street+24),
                       (2.35,crown-4.45),(3.05,crown-3.72)],"#cfb484")
    ring(metal,centre,[(2.4,crown-3.88),(3.9,crown-1.24),(4.2,crown-.95),
                       (4.2,crown-.26),(4.54,crown),(3.76,crown),(3.3,crown-1.4)],"#628278")
    for a in np.linspace(0,math.tau,20,endpoint=False):
        metal.beam((centre[0]+math.cos(a)*2.65,centre[1]+math.sin(a)*2.65,crown-3.5),
                   (centre[0]+math.cos(a)*4.12,centre[1]+math.sin(a)*4.12,crown-.13),.12,"#9db4a0")
    # Stepped lower terrace down to the bowl, with the central aisle.
    for i in range(15):
        x=101.75+i*.36
        stone.beam((x,11,street-3.96+.202*i),(x,18.4,street-3.96+.202*i),.38,"#bca58b",.45,True)
    for a in (-1,1):
        for offset in range(7):
            stone.beam((103.7,14.7+a*(4.4+offset*3),street-1.8),
                       (104,14.7+a*(4.4+offset*3),street+1.48),.28,"#a9a69d")


def screens_and_tower(stone,metal,glass,lights,y):
    # West and two new east videoboards, dimensions from LA technical
    # guide p. 41. Plain dark LED faces keep the stadium branding neutral.
    screens=[(-175,14,0,1,45.8,12.17,44.1),
             (99,-63,.64,.768,30.36,8.03,39.7),
             (99,91,.64,-.768,30.36,8.03,39.7)]
    for x,z,dx,dz,w,h,top in screens:
        def q(u,v,t):
            return x+u*dx-v*dz,z+u*dz+v*dx,y+t
        k=1 if x<0 else -1
        metal.beam(q(-w/2-.54,0,top),q(w/2+.54,0,top),1.52,"#423b36",h+1,True)
        glass.beam(q(-w/2,-.81*k,top),q(w/2,-.81*k,top),.08,"#18222b",h,True)
        lights.beam(q(-w/2,-.89*k,top-h*.48),q(w/2,-.89*k,top-h*.48),.09,"#b35739",.19)
        for pos in np.arange(-w/2+1.8,w/2,4.3):
            metal.beam(q(pos,0,12),q(pos,0,top+h/2),.55,"#747371")
            metal.beam(q(pos,0,top-h/2),q(pos,2.3*k,17),.28,"#737475")
    # Scholarship Club press pavilion follows the curved south stands.
    def q(t,d,level):
        return -26+t,87.6+d-.00135*t*t,y+level
    for k in range(32):
        a,b=-92+4.125*k+26,-92+4.125*(k+1)+26
        for floor in range(5):
            low=20.1+floor*4.74
            for depth in (0,26):
                shade="#355060" if not depth else "#ac8b70"
                glass.quad(q(a,depth,low),q(b,depth,low),q(b,depth,low+4.74),q(a,depth,low+4.74),shade)
                stone.beam(q(a,depth,low),q(b,depth,low),1.45,"#dcc6aa",.84)
                metal.beam(q(a,depth,low),q(a,depth,low+4.74),.24,"#a7a199")
            for end in (-66,66) if k==0 else ():
                stone.quad(q(end,0,low),q(end,26,low),q(end,26,low+4.74),q(end,0,low+4.74),"#b59575")
            if floor==0:
                stone.beam(q(a,0,12),q(a,0,20.4),.84,"#b29074")
                stone.beam(q(a,26,12),q(a,26,20.4),.91,"#b29074")
        stone.quad(q(a,-2.1,44),q(b,-2.1,44),q(b,28,44),q(a,28,44),"#c9bfac")
        stone.beam(q(a,-2.1,44),q(b,-2.1,44),1.3,"#dacab2",1.24)
        if k%2==0:
            metal.beam(q(a,0,43.6),q(a,-3.7,45.2),.29,"#6e746f")
            lights.beam(q(a,-3.7,45.2),q(b,-3.7,45.2),.52,"#ffefcc",.54,True)
    # Northern lighting galleries at the lip of the bowl.
    for start in range(-109,66,21):
        for i in range(6):
            a=start+2.5*i
            def pos(dx,h):
                return a+dx,-95.1+.002*(a+dx+16)**2,y+h
            if i in (0,5):
                metal.beam(pos(0,27),pos(0,42),.34,"#777677")
            metal.beam(pos(-.3,40.5),pos(2.35,40.5),.94,"#68655d",2.4)
            for level in (40,41):
                lights.beam(pos(-.13,level),pos(2.13,level),1.03,"#fff8e1",.81,True)


def coliseum(site,stone,metal,glass,lights):
    y=site.frames[0,2]
    peristyle(stone,metal,glass,lights,y)
    screens_and_tower(stone,metal,glass,lights,y)
    # Continuous low inner island and pit car stalls, following the
    # temporary asphalt footprint. Open access around the west end.
    p=site.frames[:-1]
    side=site.width/2+2.35
    for i,f in enumerate(p):
        g=p[(i+1)%len(p)]
        if abs(f[0])>52 or abs(f[3])>.1:
            continue
        def at(fr,d,h):
            return (*(fr[:2]-fr[3:5]*d),fr[2]-fr[5]*min(d,site.width/2)+h)
        stone.beam(at(f,side,.37),at(g,side,.37),.55,"#a4a39c",.97,True)
        stone.beam(at(f,side,.87),at(g,side,.87),.5,"#dbdbd1",.14)
        # The temporary stall divider paint is laid on the service deck.
    for x in range(-48,49,12):
        metal.beam((x,14,y-.26),(x,14,y+3.26),.23,"#6e7174")
        metal.beam((x-2.28,14,y+3.2),(x+2.28,14,y+3.2),.49,"#424b51",.28,True)
        lights.beam((x-2.14,14,y+3.12),(x+2.14,14,y+3.12),.51,"#fff8e4",.14)
    # Starter's rostrum just beyond the catch fence.
    for x in (-7.8,-5.2):
        for z in (48.5,50):
            metal.beam((x,z,y-.5),(x,z,y+5.25),.112,"#8c9193")
        metal.beam((x,48.5,y+5.24),(x,50,y+5.24),.106,"#c4c6c6")
    for h in (4.38,4.81,5.25):
        metal.beam((-7.8,48.5,y+h),(-5.2,48.5,y+h),.064,"#8e9497")
    metal.beam((-7.9,49.25,y+4.0),(-5.1,49.25,y+4.0),2,"#3d4347",.38,True)


def expo(site,stone,metal,glass,lights,roof,rig,bulbs):
    # 1,180 ft long envelope, 770 ft upper / 410 ft lower. X=~56 m
    # is the ramp line. Surveyed ridge runs parallel to the pit hall.
    y=site.frames[0,2]
    def p(x,u,h):
        return x,u-4.1-x*.007,y+h
    def pitch(u):
        return 20.48-.171*abs(u)
    def roofedge(x,u):
        return p(x,u,pitch(u))
    # Exact sawtooth side-wall footprint, including the entrances.
    outline=site.hall
    for a,b in zip(outline,np.roll(outline,-1,axis=0)):
        if math.dist(a,b)<.06:
            continue
        def level(q):
            return pitch(q[1]+4.1+q[0]*.007)
        stone.quad((*a,y-2.8),(*b,y-2.8),(*b,y+level(b)),(*a,y+level(a)),"#a99580")
        metal.beam((*a,y+4.7),(*b,y+4.7),.36,"#675d53",.44)
        metal.beam((*a,y+level(a)),(*b,y+level(b)),.51,"#95887a",.66)
    for x in (-181.9,184.6):
        stone.quad(roofedge(x,-60),roofedge(x,0),roofedge(x,60),p(x,60,8),"#a09985")
        stone.quad(p(x,-60,7),roofedge(x,-60),roofedge(x,60),p(x,60,7),"#908d82")
        for u in (-8.4,8.4):
            metal.beam(p(x-.46,u,-.2),p(x-.46,u,7.26),.62,"#a6a7a4")
        for side in (-1,1):
            metal.beam(p(x-.43,-8,7.05),p(x-.43,8,7.05),.6,"#a6a7a4",.4)
            for i in range(24):
                h=.3*i
                glass.beam(p(x-.38,-8,h),p(x-.38,8,h),.11,"#777f80" if i%2 else "#8a8e8d",.3)
    # The upper hall is always roofed. The eastern roof is a separate
    # one-sided mesh for broadcast cameras and a cutaway in plan view.
    for side in (-1,1):
        for t in range(14):
            a=side*t*4.6
            b=side*(t+1)*4.6
            tone="#aaa79e" if t%2 else "#bebdb4"
            upper=[roofedge(-182,a),roofedge(54.7,a),roofedge(54.7,b),roofedge(-182,b)]
            lower=[roofedge(54.7,a),roofedge(184.7,a),roofedge(184.7,b),roofedge(54.7,b)]
            stone.quad(*upper,tone)
            roof.quad(*(lower if side>0 else lower[::-1]),tone)
        for t in range(1,33):
            u=side*t*1.86
            rig.beam(p(54.7,u,pitch(u)-.09),p(184.7,u,pitch(u)-.09),.082,"#828681",.14)
    # Inclined transfer slabs at the three doors on the dividing line.
    for u in (0,-48,48):
        stone.quad(p(45,u-5,3.8),p(65,u-5,.075),p(65,u+5,.075),p(45,u+5,3.8),"#817a71")
    stone.quad(p(-181,-56,3.85),p(45,-56,3.85),p(45,56,3.85),p(-181,56,3.85),"#86837e")
    for x in np.linspace(-176,179,40):
        for side in (-1,1):
            column=side*46.5
            metal.beam(p(x,column,-.5),p(x,column,pitch(column)),.36,"#9b9587",.4,True)
            metal.beam(p(x-.28,column,2.1),p(x+.28,column,2.1),.59,"#b65935",1.33,True)
            metal.beam(p(x,column,pitch(column)-3.4),p(x,column-side*3,pitch(column)-1.4),.15,"#756c5b")
        if x<46:
            continue
        # The roof truss is a Warren frame, including the diagonal webs
        # and a lower chord. All spans terminate on their paired columns.
        for side in (-1,1):
            for i in range(15):
                a,b=side*i*3.1,side*(i+1)*3.1
                top=lambda u:p(x,u,pitch(u)-.29)
                bottom=lambda u:p(x,u,10.45)
                rig.beam(top(a),top(b),.23,"#716859",.29)
                rig.beam(bottom(a),bottom(b),.19,"#716859",.24)
                rig.beam(top(a),bottom(a),.105,"#7e7364")
                rig.beam(top(a if i%2 else b),bottom(b if i%2 else a),.15,"#7a7467")
            for u in (side*12,side*27,side*39):
                rig.beam(p(x,u,10.5),p(x,u,9.62),.068,"#3e4143")
                rig.beam(p(x-.67,u,9.63),p(x+.67,u,9.63),.87,"#303536",.31,True)
                bulbs.beam(p(x-.57,u,9.39),p(x+.57,u,9.39),.72,"#fff1c8",.17,True)
    # Wiring and tie plates, ribbon fascia and timing stands at both ends.
    for u in (-40,-27,-12,0,12,27,40):
        rig.beam(p(56,u,10.5),p(184,u,10.5),.11,"#79786d")
    for x in (56.1,183):
        glass.beam(p(x,-6,9),p(x,6,9),.48,"#192026",4.73,True)
        metal.beam(p(x,-6.36,11.44),p(x,6.36,11.44),.6,"#313638",.4,True)
        for u in (-5.85,5.85):
            metal.beam(p(x,u,5.5),p(x,u,14),.44,"#525451")
    # Low clay berms inside the racing ribbon and two lines of tyres.
    for i in range(0,len(site.frames)-1,6):
        f=site.frames[i]
        q=f[:2]-f[3:5]*9.05
        if getattr(site,"pit",None) and site.pit.drive.distance(shp.Point(q))<1.04:
            continue
        level=float(site.ground.upper(q))+.03
        ring(stone,q,[(.94,level-.16),(.94,level+.34),(.82,level+.48),(.47,level+.48),(.47,level+.09)],
             "#dedbd1" if i%12 else "#a83327",12)
    for i in range(6):
        level=y+.1
        x=108+i*4.6
        metal.beam(p(x,-.62,0),p(x,-.62,1.3),.12,"#706251")
        metal.beam(p(x,.62,0),p(x,.62,1.3),.12,"#706251")
        metal.beam(p(x,-.62,1.3),p(x,.62,1.3),.07,"#aea18e")
    # Practical diffuse fill lights in the editable master. Runtime
    # lighting is provided by the manager instead of 90 point lights.
    collection=bpy.context.scene.collection
    for x in (80,120,160):
        for z in (-22,22):
            lamp=bpy.data.lights.new("Expo high-bay","AREA")
            lamp.energy=12600
            lamp.shape="DISK"
            lamp.size=16
            lamp.color=(1,.918,.795)
            obj=bpy.data.objects.new(lamp.name,lamp)
            obj.location=(x,4.8-z,y+9.3)
            collection.objects.link(obj)


def build(site,layer,stats):
    if site.id not in (43,74):
        return []
    stone=Batch("venue-concrete",roughness=.85)
    metal=Batch("venue-frame",roughness=.63,metalness=.48)
    glass=Batch("venue-glass",roughness=.28,metalness=.26)
    lights=Batch("venue-lights",roughness=.32,shadow=False)
    roof=Batch("expo-ceiling",roughness=.82,shadow=False)
    rig=Batch("expo-truss",roughness=.56,metalness=.55,shadow=False)
    bulbs=Batch("expo-lamps",roughness=.35,shadow=False)
    stats["eventSources"]=site.context["eventSources"]
    if site.id==43:
        coliseum(site,stone,metal,glass,lights)
        stats["eventOverlay"]={"fieldLevelM":42.6,"peristyle":True,"videoboards":3,
                               "construction":"2022 temporary event, estimated deck and fit-out"}
    else:
        expo(site,stone,metal,glass,lights,roof,rig,bulbs)
        stats["eventOverlay"]={"hallLengthFt":1180,"lowerLevelFt":410,"upperLevelFt":770,
                               "construction":"Lower hall, estimated bleachers and internal fixtures"}
    meshes=[b.finish(site,layer) for b in (stone,metal,glass,lights,roof,rig,bulbs)]
    for obj in layer.objects:
        mat=obj.data.materials[0]
        shader=mat.node_tree.nodes.get("Principled BSDF")
        if obj.name in ("atlas-expo-ceiling","atlas-expo-truss","atlas-expo-lamps"):
            # Reconstruct the camera altitude from the incoming camera ray.
            # Only cut away overhead members for an elevated direct view.
            # Preserve the physical ceiling for shadows, reflections and GI.
            def node(kind,x,y):
                n=mat.node_tree.nodes.new("ShaderNode"+kind)
                n.location=(x,y)
                return n
            link=mat.node_tree.links.new
            geometry=node("NewGeometry",-1260,-420)
            data=node("CameraData",-1260,-960)
            path=node("LightPath",-780,-980)
            origin=node("VectorMath",-1010,-430)
            origin.operation="SCALE"
            link(geometry.outputs["Incoming"],origin.inputs[0])
            link(data.outputs["View Distance"],origin.inputs["Scale"])
            world=node("VectorMath",-790,-420)
            world.operation="ADD"
            link(origin.outputs[0],world.inputs[0])
            link(geometry.outputs["Position"],world.inputs[1])
            xyz=node("SeparateXYZ",-560,-430)
            link(world.outputs[0],xyz.inputs[0])
            high=node("Math",-360,-430)
            high.operation="GREATER_THAN"
            link(xyz.outputs["Z"],high.inputs[0])
            high.inputs[1].default_value=site.frames[0,2]+9.1
            alpha=node("Math",-145,-435)
            alpha.operation="MULTIPLY_ADD"
            link(high.outputs[0],alpha.inputs[0])
            alpha.inputs[1].default_value=-1
            alpha.inputs[2].default_value=1
            mask=node("Math",75,-450)
            mask.operation="MAXIMUM"
            link(alpha.outputs[0],mask.inputs[0])
            link(path.outputs["Ray Depth"],mask.inputs[1])
            link(mask.outputs[0],shader.inputs["Alpha"])
        if obj.name in ("atlas-expo-lamps","atlas-venue-lights"):
            shader.inputs["Emission Color"].default_value=(1,.904,.728,1)
            shader.inputs["Emission Strength"].default_value=3.0
    return meshes
