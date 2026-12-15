"""Neutral studio for source .blend files, in-game cutouts and the inspection gallery."""
import bpy
import math
from mathutils import Vector

LOOKS={
    'hero': (.71,.84,.326), 'front':(0,1,.0), 'rear':(0,-1,.0),
    'side':(1,0,0), 'left':(-1,0,0), 'top':(0,0,1), 'under':(0,0,-1),
    'back':(-.67,-.88,.367), 'over':(-.57,.824,.892), 'three':(.78,.68,.233),
    'wheel':(.63,.86,.27), 'cockpit':(.22,-.4,.74),
    'snout':(.98,.295,.141), 'engine':(-.629,-.981,.348),
    'radiator':(.608,.798,.381), 'gearbox':(.321,-1.,-.109),
    'frontwing':(-.54,.932,.368), 'rearwing':(.737,-1.,.276)
}


def setup(d,gpu=True):
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.render.use_persistent_data=True
    scene.cycles.samples=10
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=4
    scene.cycles.transparent_max_bounces=3
    scene.cycles.diffuse_bounces=1
    scene.cycles.glossy_bounces=3
    scene.cycles.sample_clamp_indirect=3.0
    scene.cycles.seed=1108
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.resolution_percentage=100
    scene.render.image_settings.compression=28
    scene.render.resolution_x=1440
    scene.render.resolution_y=810
    if gpu:
        prefs=bpy.context.preferences.addons['cycles'].preferences
        try:
            prefs.compute_device_type='OPTIX'
            prefs.refresh_devices()
            found=False
            for device in prefs.devices:
                device.use=device.type=='OPTIX'
                found=found or device.use
            if found:
                scene.cycles.device='GPU'
                scene.cycles.denoiser='OPTIX'
                scene.cycles.denoising_use_gpu=True
                print('Cycles: OptiX rendering and denoising',flush=True)
        except (RuntimeError,TypeError):
            pass
    world=bpy.data.worlds.new('Studio • north light')
    scene.world=world
    world.use_nodes=True
    node=world.node_tree.nodes.get('Background')
    node.inputs[0].default_value=(.745,.803,.943,1.)
    node.inputs[1].default_value=.475
    scene.view_settings.view_transform='Khronos PBR Neutral'
    scene.view_settings.look='None'
    scene.view_settings.exposure=-.94
    scene.view_settings.gamma=1.
    studio=bpy.data.collections.new('Lighting and cameras')
    scene.collection.children.link(studio)
    at=Vector((0,d.wb*.55,.39))
    def softbox(name,rel,size,energy,tint):
        light=bpy.data.lights.new(name,'AREA')
        light.energy=energy
        light.color=tint
        light.shape='RECTANGLE'
        light.size,light.size_y=size
        ob=bpy.data.objects.new(name,light)
        ob.location=at+Vector(rel)
        ob.rotation_euler=(at-ob.location).to_track_quat('-Z','Y').to_euler()
        studio.objects.link(ob)
    softbox('01 • diffuser',(3.5,3.8,5.9),(5.6,3),640,(1,.955,.92))
    softbox('02 • floating strip',(-3.3,-.89,3.9),(5.8,1.),720,(.805,.909,1))
    softbox('03 • tail',(.9,-4.8,2.1),(2.8,2),345,(1,.952,.93))
    softbox('04 • bounce',(-2.,4.7,1.3),(2,3),200,(1,.995,.983))
    softbox('05 • long reflection',(4.,-1.,1.4),(4,.55),260,(.776,.851,1))
    softbox('06 • cockpit',(0,d.headY-.105-at[1],1.22),(1.2,.92),26,(.824,.904,1))
    softbox('07 • lower bounce',(1.4,-1.7,-2.36),(4.1,1.4),0,(.933,.948,1))
    softbox('08 • floor strip',(-1.75,1.2,-2.21),(1.2,5.1),0,(.953,.937,.915))
    cam=bpy.data.objects.new('Inspection camera',bpy.data.cameras.new('Studio'))
    studio.objects.link(cam)
    scene.camera=cam
    return scene


def frame(scene,d,view='hero',width=1440,height=810):
    scene.render.resolution_x=width
    scene.render.resolution_y=height
    cam=scene.camera
    cam.data.lens=72
    vec=Vector(LOOKS[view]).normalized()
    centre=Vector((0,(d.noseY+d.tailY)*.5,.51))
    # A horizontal camera on the nose axis sees the tail softbox mirrored
    # at near-grazing incidence, especially on silver and on exposed carbon.
    # A flag in its reflection path preserves the fill for the rest of the
    # car, the side highlights and the actual production paint response.
    bpy.data.objects['03 • tail'].visible_glossy=(view!='front')
    bpy.data.lights['06 • cockpit'].energy=62 if view=='cockpit' else 17
    bpy.data.lights['07 • lower bounce'].energy={'under':465,'gearbox':232,'rear':75}.get(view,0)
    bpy.data.lights['08 • floor strip'].energy={'under':385,'gearbox':127}.get(view,0)
    if view=='cockpit':
        centre=Vector((0,d.steerY-.185,d.rimZ+.01))
    if view=='wheel':
        centre=Vector(d.wheels['wheel_fr'][0])
    if view=='snout':
        centre=Vector((.025,d.noseY-.374,.282))
    if view=='engine':
        centre=Vector((-.211,d.headY*.547,.622))
    if view=='radiator':
        centre=Vector((d.podHalf*.743,d.podY-.108,.438))
    if view=='gearbox':
        centre=Vector((0,d.tailY+.274,.309))
    if view=='frontwing':
        centre=Vector((0,d.wingY-.283,.224))
    if view=='rearwing':
        centre=Vector((0,-.353,d.topR-.219))
    cam.data.type='ORTHO' if view in ('side','left','top','under','front','rear') else 'PERSP'
    cam.data.sensor_fit='HORIZONTAL'
    cam.rotation_euler=(-vec).to_track_quat('-Z','Y').to_euler()
    if view in ('top','under'):
        cam.rotation_euler=(0 if view=='top' else math.pi,0,math.pi/2)
    distance={'wheel':2.85,'cockpit':2.85,'snout':2.43,'radiator':2.68,'engine':4.17,'gearbox':3.88}
    distance.update(frontwing=d.wingF*2.35,rearwing=d.wingR*2.92)
    cam.location=centre+vec*distance.get(view,10.5)
    cam.data.ortho_scale=5.8
    cam.data.shift_x=cam.data.shift_y=0
    bpy.context.view_layer.update()
    if view in distance:
        return
    # Fit the projected geometry rather than a guessed camera distance. Corners of
    # the whole assembly's AABB would otherwise leave the long wings with excessive margin.
    import numpy as np
    matr=cam.matrix_world.inverted()
    projected=[]
    for ob in scene.objects:
        if ob.type!='MESH': continue
        coords=np.empty(3*len(ob.data.vertices),dtype='f')
        ob.data.vertices.foreach_get('co',coords)
        m=np.array(matr @ ob.matrix_world)
        proj=coords.reshape(-1,3) @ m[:3,:3].T + m[:3,3]
        if cam.data.type=='PERSP':
            proj[:,:2]/=-proj[:,2:3]
        projected.append(proj[:,:2])
    p=np.concatenate(projected)
    low,high=p.min(0),p.max(0)
    span=max(high[0]-low[0],(high[1]-low[1])*width/height)*1.087
    if cam.data.type=='ORTHO':
        cam.data.ortho_scale=span
    else:
        cam.data.lens=cam.data.sensor_width/span
    cam.data.shift_x=(high[0]+low[0])/(2*span)
    cam.data.shift_y=(high[1]+low[1])/(2*span)
    bpy.context.view_layer.update()


def render(scene,d,out,view='hero',width=1440,samples=12):
    height=round(width*(.5625 if view in ('hero','three','over','back','wheel','cockpit','snout','engine','radiator','gearbox','frontwing','rearwing') else
                        .305 if view in ('side','left') else .512 if view in ('top','under') else .67))
    frame(scene,d,view,width,height)
    scene.cycles.samples=samples
    scene.render.filepath=str(out)
    bpy.ops.render.render(write_still=True)
