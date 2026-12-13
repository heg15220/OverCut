"""SRS §7.2 RF-3D-02/04. Metric relief and surface response in Blender.
The realtime renderer has its own material shaders; no baked direction of
lighting, fake contact shadows or single time of day in the GLB albedo.
"""
# Noise scale [1/m], relief [m], relative albedo variation
FINISHES={
    "terrain":(5.1,.033,.28),"shoulder":(21.,.009,.25),
    "asphalt":(108.,.0028,.162),"access":(62.,.0028,.25),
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
    for obj in bpy.context.scene.objects:
        if obj.type!="MESH" or not obj.name.startswith("atlas-"):
            continue
        spec=FINISHES.get(obj.name[6:])
        if not spec:
            continue
        for mat in obj.data.materials:
            if not mat or mat in seen or not mat.node_tree:
                continue
            seen.add(mat)
            tree=mat.node_tree
            bs=next((node for node in tree.nodes if node.type=="BSDF_PRINCIPLED"),None)
            if not bs:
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
            if obj.name=="atlas-water":
                bs.inputs["Coat Weight"].default_value=.65
                bs.inputs["Roughness"].default_value=.195
