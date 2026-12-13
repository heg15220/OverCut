"""SRS §7.2 RF-3D-02/04. Metric relief and surface response in Blender.
The realtime renderer has its own material shaders; no baked direction of
lighting, fake contact shadows or single time of day in the GLB albedo.
"""
GROUND={"atlas-terrain","atlas-shoulder","atlas-verge-ends","atlas-access","atlas-sa-paddock"}

# Noise scale [1/m], relief [m], relative albedo variation
FINISHES={
    "asphalt":(108.,.0028,.162),"pit-lane":(108.,.0028,.162),
    "kerb":(59.,.0042,.12),"concrete":(18.,.005,.186),
    "dirt":(33.,.016,.246),"masonry":(6.,.009,.16),
    "roofing":(12.,.004,.096),"water":(1.7,.043,.115),
    "hedge":(20.,.05,.34),"roof":(6.,.004,.16),
    "broad":(2.4,.08,.51),"conifer":(2.6,.074,.54),
    "trunks":(8.,.019,.31),"palm":(4.3,.018,.29),
}


def detail(site):
    import bpy
    seen=set()
    ground=None
    for obj in bpy.context.scene.objects:
        if obj.type!="MESH" or not obj.name.startswith("atlas-"):
            continue
        spec=FINISHES.get(obj.name[6:])
        if obj.name=="atlas-chicago-water":
            spec=(5.4,.022,.09)
        if obj.name=="atlas-pit-lane" and site.site["surface"]=="dirt":
            spec=(46.,.008,.204)
        if not spec and obj.name not in GROUND:
            continue
        for mat in obj.data.materials:
            if not mat or mat in seen or not mat.node_tree:
                continue
            seen.add(mat)
            tree=mat.node_tree
            bs=next((node for node in tree.nodes if node.type=="BSDF_PRINCIPLED"),None)
            if not bs:
                continue
            if obj.name in GROUND:
                if ground is None:
                    ground=_ground_group(site)
                land(obj.name,tree,bs,ground)
                continue
            def add(name,x,y):
                node=tree.nodes.new(name)
                node.location=(x,y)
                return node
            def link(a,b):
                tree.links.new(a,b)
            scale,depth,variation=spec
            geometry=add("ShaderNodeNewGeometry",-1220,-410)
            noise=add("ShaderNodeTexNoise",-970,-400)
            noise.inputs["Scale"].default_value=scale
            noise.inputs["Detail"].default_value=3.0
            noise.inputs["Roughness"].default_value=.62
            link(geometry.outputs["Position"],noise.inputs["Vector"])
            bump=add("ShaderNodeBump",-320,-465)
            bump.inputs["Strength"].default_value=.45
            bump.inputs["Distance"].default_value=depth
            link(noise.outputs["Fac"],bump.inputs["Height"])
            link(bump.outputs["Normal"],bs.inputs["Normal"])
            source=bs.inputs["Base Color"]
            mix=add("ShaderNodeMixRGB",-270,405)
            mix.blend_type="OVERLAY"
            mix.inputs[0].default_value=variation
            if source.links:
                link(source.links[0].from_socket,mix.inputs[1])
            else:
                mix.inputs[1].default_value=source.default_value
            link(noise.outputs["Fac"],mix.inputs[2])
            link(mix.outputs[0],source)
            if obj.name in ("atlas-broad","atlas-palm","atlas-conifer"):
                # Thin leaves transmit some light from the hemisphere behind
                # them. Mask the extra lobe as well as the original surface
                # to keep empty texels transparent in the Blender master.
                alpha=bs.inputs["Alpha"]
                if alpha.links:
                    ratio=add("ShaderNodeMath",-225,-650)
                    ratio.operation="MULTIPLY"
                    ratio.inputs[1].default_value=.21
                    link(alpha.links[0].from_socket,ratio.inputs[0])
                    leaf=add("ShaderNodeBsdfTranslucent",150,-190)
                    link(mix.outputs[0],leaf.inputs["Color"])
                    for output in list(bs.outputs[0].links):
                        socket=output.to_socket
                        scatter=add("ShaderNodeMixShader",480,0)
                        link(ratio.outputs[0],scatter.inputs[0])
                        link(bs.outputs[0],scatter.inputs[1])
                        link(leaf.outputs[0],scatter.inputs[2])
                        link(scatter.outputs[0],socket)
            if obj.name in ("atlas-water","atlas-chicago-water"):
                bs.inputs["Coat Weight"].default_value=.65
                bs.inputs["Roughness"].default_value=.195


def daylight(site):
    """Late spring at 09:50 local solar time. The game has its own clock."""
    import bpy
    import math
    from mathutils import Vector
    if site.id==74:
        return
    scene=bpy.context.scene
    sun=next(o for o in scene.objects if o.type=="LIGHT" and o.data.type=="SUN")
    tree=scene.world.node_tree
    sky=next(n for n in tree.nodes if n.type=="TEX_SKY")
    bg=next(n for n in tree.nodes if n.type=="BACKGROUND")
    # East, north, up. In Blender 5 the multiple-scattering sky azimuth
    # runs clockwise from +Y, whereas rotations about world Z run opposite.
    lat=math.radians(site.lat)
    dec=math.copysign(math.radians(16),lat)
    hour=math.radians(-32.5)
    x=-math.cos(dec)*math.sin(hour)
    y=math.cos(lat)*math.sin(dec)-math.sin(lat)*math.cos(dec)*math.cos(hour)
    z=math.sin(lat)*math.sin(dec)+math.cos(lat)*math.cos(dec)*math.cos(hour)
    sky.sun_disc=False
    sky.sun_elevation=math.asin(z)
    sky.sun_rotation=math.atan2(x,y)
    sky.aerosol_density=.93 if site.site["landscape"]=="desert" else .68
    bg.inputs["Strength"].default_value=.092
    sun.rotation_euler=Vector((x,y,z)).to_track_quat("Z","Y").to_euler()
    sun.data.energy=4.31
    sun.data.angle=.013
    sun.data.color=(1.,.88,.745)
    scene.view_settings.use_white_balance=True
    scene.view_settings.white_balance_temperature=7000
    scene.view_settings.exposure=-.08
    scene.render.filter_size=1.28
    for name in ("atlas-terrain","atlas-shoulder"):
        obj=scene.objects.get(name)
        if obj:
            obj.visible_shadow=True


def _ground_group(site):
    """Reusable review shader. Dimensions are world metres and camera metres."""
    import bpy
    tree=bpy.data.node_groups.new("OverCut · Ground texture","ShaderNodeTree")
    for label,kind,way in (("Survey","Color","INPUT"),("Depth","Float","INPUT"),
                           ("Albedo","Color","OUTPUT"),("Normal","Vector","OUTPUT")):
        tree.interface.new_socket(name=label,in_out=way,socket_type="NodeSocket"+kind)
    inputs=tree.nodes.new("NodeGroupInput")
    inputs.location=(-2180,320)
    outputs=tree.nodes.new("NodeGroupOutput")
    outputs.location=(10,140)
    source=inputs.outputs["Survey"]
    def add(kind,x,y,label):
        node=tree.nodes.new("ShaderNode"+kind)
        node.location=x,y
        node.label=label
        return node
    link=tree.links.new
    def calc(op,x,y,label,*args):
        node=add("Math",x,y,label)
        node.operation=op
        for socket,v in zip(node.inputs,args):
            if isinstance(v,(float,int)):
                socket.default_value=v
            else:
                link(v,socket)
        return node.outputs[0]
    def fade(v,lo,hi,a,b,x,y,label):
        node=add("MapRange",x,y,label)
        node.interpolation_type="SMOOTHSTEP"
        link(v,node.inputs[0])
        for i,k in enumerate([lo,hi,a,b],1):
            node.inputs[i].default_value=k
        return node.outputs[0]
    geometry=add("NewGeometry",-2200,-240,"Surface in metres")
    eye=add("CameraData",-2200,-680,"Distance to review camera")
    distance=eye.outputs["View Distance"]
    close=fade(distance,34,144,1,0,-1930,-605,"Fine texture footprint")
    near=fade(distance,115,480,1,0,-1930,-886,"Broad texture footprint")
    tint=add("VectorMath",-1840,320,"Green and straw chroma")
    tint.operation="DOT_PRODUCT"
    tint.inputs[1].default_value=(-.38,1.,-.62)
    link(source,tint.inputs[0])
    coarse=site.ortho["size"]/site.ortho["width"]>=3
    substrate=fade(tint.outputs["Value"],.005,.047,.75 if coarse else .62,
                   1. if coarse else .94,-1590,325,"Surface response")
    strength=calc("MULTIPLY",-1050,390,"Distance attenuation",substrate,near)
    grain=add("VectorMath",-1840,-1160,"Short directional fibres")
    grain.operation="MULTIPLY"
    grain.inputs[1].default_value=(1.34,.83,1.)
    link(geometry.outputs["Position"],grain.inputs[0])
    def noise(scale,detail,y,label):
        node=add("TexNoise",-1510,y,label)
        node.inputs["Scale"].default_value=scale
        node.inputs["Detail"].default_value=detail
        node.inputs["Roughness"].default_value=.55
        link(grain.outputs[0] if scale>6 else geometry.outputs["Position"],node.inputs["Vector"])
        return node.outputs["Fac"]
    clump=noise(.315,2.,-5,"Ground variation")
    leaf=noise(1.95,1.8,-387,"Turf clumps / aggregate")
    fibre=noise(7.5,.75,-780,"Short fibres / grit")
    fine=calc("SUBTRACT",-1240,-740,"Centred grain",fibre,.5)
    local=calc("MULTIPLY",-1040,-740,"Suppress distant sparkle",fine,close)
    base=calc("MULTIPLY_ADD",-1240,-80,"Low band",clump,.78,.61)
    mid=calc("MULTIPLY_ADD",-1240,-385,"Middle band",leaf,1.35,-.675)
    wide=calc("ADD",-980,-208,"Continuous substrate",base,mid)
    micro=calc("MULTIPLY_ADD",-746,-158,"Albedo factor",local,1.4,wide)
    # Soft bounds for the occasional extreme where the three bands align.
    gain=fade(micro,.23,1.77,.48,1.52,-510,12,"Bound highlights and shadows")
    mix=add("MixRGB",-270,396,"Survey colour × local texture")
    mix.blend_type="MULTIPLY"
    link(strength,mix.inputs[0])
    link(source,mix.inputs[1])
    link(gain,mix.inputs[2])
    link(mix.outputs[0],outputs.inputs["Albedo"])
    height=calc("MULTIPLY_ADD",-740,-545,"Microrelief",local,.29,leaf)
    bump=add("Bump",-310,-430,"Surface relief only")
    link(inputs.outputs["Depth"],bump.inputs["Distance"])
    link(strength,bump.inputs["Strength"])
    link(height,bump.inputs["Height"])
    link(bump.outputs["Normal"],outputs.inputs["Normal"])
    return tree


def land(name,tree,bs,group):
    color=bs.inputs["Base Color"]
    if not color.links:
        return
    node=tree.nodes.new("ShaderNodeGroup")
    node.node_tree=group
    node.location=(-290,320)
    node.width=204
    node.inputs["Depth"].default_value=.036 if name=="atlas-terrain" else .021
    tree.links.new(color.links[0].from_socket,node.inputs["Survey"])
    tree.links.new(node.outputs["Albedo"],color)
    tree.links.new(node.outputs["Normal"],bs.inputs["Normal"])
