"""RF-3D-03/04. Sighted cameras inside the editable masters.

Use the same geometry that is saved, including temporary structures. Cast
in a small cone to reject a clear centre pixel behind a foreground column.
All locations here are in Blender XYZ, not the web engine's coordinate axes.
"""
from mathutils import Vector
import bpy
from atlasgeo import np


def arrange(site, scene, camera):
    frames=site.frames
    start=frames[0]
    bpy.context.view_layer.update()
    graph=bpy.context.evaluated_depsgraph_get()
    diagnostics={}

    def clear(eye,target):
        origin=Vector(eye)
        point=Vector(target)
        for _ in range(5):
            ray=point-origin
            distance=ray.length
            if distance<.22:
                return True
            ray.normalize()
            hit,pos,_,_,obj,_=scene.ray_cast(graph,origin,ray,distance=distance-.2)
            if not hit:
                return True
            if obj.name in ("atlas-wire","atlas-fence-mesh") or (site.id==74 and obj.name in
                    ("atlas-expo-ceiling","atlas-expo-truss","atlas-expo-lamps") and eye[2]>start[2]+9.1):
                origin=pos+ray*.15
                continue
            return False
        return False

    def choose(name,candidates):
        best=-1
        for i,(eye,aim,lens) in enumerate(candidates):
            forward=Vector(aim)-Vector(eye)
            right=Vector((forward.y,-forward.x,0)).normalized()
            span=min(3.2,max(1.05,forward.length*.085))
            score=4*int(clear(eye,aim))
            if score:
                for side in (-1,1):
                    sample=Vector(aim)+right*side*span
                    score+=int(clear(eye,sample))
                    score+=int(clear(Vector(eye)+right*side*.23,sample+Vector((0,0,.7))))
            if score>best:
                best=score
                choice=(eye,aim,lens)
                variant=i
            if score==8:
                break
        obj=camera(name,*choice)
        obj["target_m"]=list(map(float,choice[1]))
        obj["clear_centre"]=best>=4
        obj["visibility_score"]=best
        diagnostics[name]=dict(option=variant,score=best)
        return obj

    def anchor(index,d=0,h=0):
        x,z,y,nx,nz,slope=frames[index,:6]
        return (x+nx*d,-z-nz*d,y+h+slope*d)

    def station(index,along):
        d=frames[index,9]+along
        if site.site["closed"]:
            d%=frames[-1,9]
        return min(len(frames)-1,max(0,int(np.searchsorted(frames[:,9],d))))

    def views(index,offsets,lens):
        for back,side,up,ahead,aim_h in offsets:
            i=station(index,-back)
            j=station(index,ahead)
            a=anchor(i,side,up)
            b=anchor(j,0,aim_h)
            if np.linalg.norm(np.subtract(a,b))>6:
                yield a,b,lens
        for back,side,up in ((14,0,3.8),(20,2,5.6),(10,0,2.1),(8,0,7.3),(14,0,10.5)):
            yield anchor(station(index,-back),side,up),anchor(station(index,6),0,1.3),32

    grid=[(23,1.6,5.,23,.9),(23,-1.6,4.7,18,.9),(18,0,3.4,8,1.15)]
    if site.id==31:
        grid.insert(0,(67,1.3,5.6,5,2.1))
    if site.id==6:
        grid.insert(0,(86,-2.5,6.1,-13,1.8))
    if site.id==37:
        # Keep both the near finish panel and the Operabroen in frame.
        grid.insert(0,(40,-2.5,4.35,19,1.3))
    if not site.site["closed"]:
        grid=[(0,0,3.3,25,.75),(0,0,2.6,13,1.0)]
    scene.camera=choose("Grid",views(0,grid,32))
    bend=np.abs(np.diff(np.unwrap(np.arctan2(frames[:,4],frames[:,3]))))
    peak=int(np.argmax(np.convolve(bend,np.ones(5),mode="same")[3:-3]))+3
    nx,nz=frames[peak,3:5]
    s=1 if (frames[peak+1,3]*nz-frames[peak+1,4]*nx)>0 else -1
    edge=s*site.width*.5
    apex=[(0,edge+s*1.6,1.65,-14,.75),(2,edge,2.15,-15,.82),
          (2,-edge,2.4,-12,.9),(10,-edge*.74,1.8,8,1.1),(8,edge*.65,2.1,10,1.25)]
    choose("Apex",views(peak,apex,29))

    def sector():
        y=start[2]
        if site.id==31:
            yield anchor(station(0,-153),3,13.2),anchor(station(0,-47),-10,4.2),42
        if site.id==43:
            yield (-42,-29,y+9.3),(120,-14,y+16),32
        if site.id==74:
            yield (118,4.8,y+7.3),(170,4.8,y+1),25
        if site.id==47:
            # From the lakeside towards Grant Park and the Loop.
            yield (282,-101,y+43),(133.75,-3.46,y+7),37
        if site.id==105:
            # From the inside of Southern Loop to the Bass Strait coast.
            yield (-388,-662,y+47),(-271,-774,y-10),42
        if site.id==116:
            yield anchor(station(0,-42),-4.6,3.5),anchor(0,14,4.4),39
        pit=len(frames)//4
        for back,side,h in ((56,11,12),(65,-17,14),(65,20,19),(40,-10,9),(43,7,17)):
            yield anchor(station(pit,-back),side,h),anchor(pit,0,.89),57
        yield from views(pit,[(40,0,13,6,1.1)],48)

    choose("Sector",sector())
    return diagnostics
