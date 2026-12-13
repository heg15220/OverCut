"""SRS §7.2 RF-3D-02/04 RNF-02/03. Metric UV charts for the track edge.
The photo determines substrate and colour. Resurface it at a racing scale
so photographed vehicles, shadows and fences do not cover the verge.
"""
from atlasgeo import np, cv, math
from blender_mesh import create_object


def paints(site,photo,meters,along,side,noise,edge):
    # Work in BGR until saving the chart. The colour families remain tied
    # to the site, including alternating long strips of painted run-off.
    def smooth(a,b,t):
        u=np.clip((t-a)/(b-a),0,1)
        return u*u*(3-2*u)
    def mix(a,b,t):
        return a+(b-a)*t[:,:,None]
    dirt=site.site["surface"]=="dirt"
    oval=site.site["kind"] in ("oval","trioval")
    street=site.site["kind"]=="street"
    band=cv.GaussianBlur(photo,(0,0),2.6,1.8)
    b,g,r=cv.split(band)
    lum=.2126*r+.7152*g+.0722*b
    mineral=site.site["landscape"]=="desert"
    field=(smooth(-5,9,g-r)*smooth(4,23,g-b)*smooth(210,133,lum))
    field=np.maximum(field,smooth(1,11,2*g-b-r)*smooth(2,13,g-r)*.88)
    sand=smooth(12,48,r-b)*smooth(0,27,r-g)*smooth(60,145,lum)
    if site.id==116:
        field[:]=.83
        sand[:]=0
    if street:
        field*=.22
    # Preserve the measured hue of painted escape lanes even in dry climates.
    spread=np.max(band,axis=2)-np.min(band,axis=2)
    paint=smooth(20,54,spread)*smooth(22,67,lum)*(1-field)
    paint*=np.maximum(smooth(2,18,b-r),smooth(7,28,r-g)*smooth(8,-5,g-b))
    if oval:
        paint*=.06
    rng,micro,mottle=noise
    grit=rng.standard_normal(lum.shape,dtype="f4")
    aggregate=grit*6.8+np.clip(grit-1.42,0,1)*18+micro*4.8+mottle*3.8
    temp=np.clip((lum-127)*.16,-11,14)
    pavement=np.array([104,102,100],"f4")+(temp+aggregate)[:,:,None]
    if oval or street:
        pavement+=8
    # Maintain a continuous apron inside a superspeedway (right side high).
    if street or (oval and side>0):
        field*=.04
        sand*=.06
    if oval and site.id!=43:
        field*=smooth(1,2.1,meters)
    if site.id==43:
        field[:]=0
        sand[:]=0
    grass=np.array([49,104,75] if not mineral else [54,113,106],"f4")
    turf=grass+np.clip(lum-87,-34,41)[:,:,None]*.44
    mowing=3.6*np.cos(along*1.14)+np.sin(.68*along+meters*.1)*2.1
    blades=np.clip(grit,-1.7,1.8)*14+micro*10+mottle*4.2+mowing
    turf=turf+blades[:,:,None]+(band-grass)*.14
    tint=np.array([122,161,188] if mineral else [144,168,181],"f4")
    pebbles=tint+np.clip(lum-142,-66,46)[:,:,None]*.55
    pebbles=pebbles+(grit*17+micro*9+mottle*5.2)[:,:,None]
    base=mix(pavement,turf,smooth(.14,.66,field))
    base=mix(base,pebbles,smooth(.10,.60,sand))
    paint=mix(base,np.clip(band*1.23-23,24,237)+aggregate[:,:,None],paint)
    if dirt:
        gravel=np.array([74,105,143],"f4")+np.clip(lum-130,-64,48)[:,:,None]*.42
        gravel+=(grit*10+micro*6+np.sin(meters*27)*2.3)[:,:,None]
        paint=mix(gravel,paint,smooth(.6,3.8,meters))
    else:
        # Thin worn joint at the track/shoulder seam, in metric coordinates.
        edge_width=.31+.026*micro+.01*mottle
        scale=1-.27*np.exp(-((meters-edge_width)/.055)**2)
        paint=mix(pavement*scale[:,:,None],paint,smooth(.12,.56,meters))
        if oval and side>0:
            paint*=1-.15*smooth(.28,1.03,meters)[:,:,None]
    if site.id==87:
        from venues import spa
        paint=spa.shoulder(paint,photo,meters,along,side,aggregate)
    return np.clip(mix(paint,photo,smooth(-1.3,-.08,meters-edge)),0,255).astype("u1")


def build(site,layer,points,triangles,stats):
    length=len(site.ribbons)
    if length*8>len(points):
        raise ValueError(f"{site.id} incomplete verge")
    # Fixed atlas page, proportional longitudinal resolution. Faces at a
    # chart boundary have independent UVs but exactly coincident vertices.
    charts=4 if length<360 else 8
    width=1024 if site.track.length<850 else 2048 if site.track.length<7800 else 4096
    height=128
    sheet=np.empty((2*charts*height,width,3),"u1")
    original=cv.imread(str(site.path/"ortho.png"))
    rng=np.random.default_rng(site.id*3477)
    def noise(h,w):
        return cv.resize(rng.standard_normal((h,w),dtype="f4"),(width,height),interpolation=cv.INTER_CUBIC)
    vertices=[]
    indices=[]
    uv=[]
    start=0
    # An unwrapped pavement follows lateral distances on both sides.
    for k,side in enumerate((-1,1)):
        strip=points[k*length*4:(k+1)*length*4].reshape(-1,4,3)
        f=site.ribbons
        offsets=np.linalg.norm(strip[:,:,:2]-strip[:,0:1,:2],axis=2)
        span=max(4.,float(offsets.max()))
        scale=(height-9)/span
        stops=np.rint(np.linspace(0,length-1,charts+1)).astype(int)
        for block,(a,b) in enumerate(zip(stops[:-1],stops[1:])):
            page=height*(k*charts+block)
            i=np.arange(a,b+1)
            p=strip[i].reshape(-1,3)
            vertices.append(p)
            # The dense rows are concentrated at bends. Uniform texel
            # spacing in metres avoids smearing straight sections.
            sx=(width-9)/(f[b,9]-f[a,9])
            px=4+(f[i,9]-f[a,9])*sx
            py=page+4+offsets[i]*scale
            uv.append(np.column_stack([np.repeat((px+.5)/width,4),((py+.5)/len(sheet)).ravel()]))
            # Build the same three spans per cross-section, with sky-facing winding.
            first=(np.arange(b-a)[:,None]*4+np.arange(3)[None,:]).ravel()
            cell=np.stack([first,first+4,first+1,first+1,first+4,first+5],axis=1).reshape(-1,3)
            if side>0:
                cell=cell[:,::-1]
            indices.append(cell+start)
            start+=len(p)
            station=f[a,9]+(np.arange(width)-4)/sx
            if site.site["closed"]:
                station=np.mod(station,f[-1,9])
            x=np.minimum(np.interp(station,f[:,9],np.arange(length)),length-1.001)
            u=x.astype("i4")
            frac=(x-u)[:,None]
            def sample(arr):
                return np.float32((1-frac)*arr[u]+frac*arr[u+1])
            coord=sample(strip[:,0,:2])
            normal=sample(f[:,3:5])
            m=(np.arange(height,dtype="f4")[:,None]-4)/scale
            edge=sample(offsets[:,3:4]).T
            meters=np.minimum(m,edge)
            pixels=coord[None,:,:]+meters[:,:,None]*side*normal[None,:,:]
            source=cv.remap(original,np.float32(site.uv(pixels)*len(original)-.5),None,
                            cv.INTER_CUBIC,borderMode=cv.BORDER_REPLICATE)
            dist=sample(f[:,9:10]).T
            detail=paints(site,source.astype("f4"),meters,dist,side,(rng,noise(59,width//3),
                noise(10,max(12,min(180,int((f[b,9]-f[a,9])/4))))),edge)
            sheet[page:page+height]=detail
    assert cv.imwrite(str(site.path/"apron.png"),sheet,[cv.IMWRITE_PNG_COMPRESSION,1])
    stats["apronPixels"]=int(sheet.shape[0]*sheet.shape[1])
    out=create_object(site,layer,"atlas-shoulder",np.vstack(vertices),np.vstack(indices),
                      uv=np.vstack(uv),image="apron.png",shadow=False,smooth=True,group="road")
    result=[out]
    # The open mountain road also has short, terrain-registered end caps.
    end=length*8
    extra=triangles[np.all(triangles>=end,axis=1)]
    if len(extra):
        result.append(create_object(site,layer,"atlas-verge-ends",points[end:],extra-end,
                      uv=site.uv(points[end:,:2]),image="ortho.png",shadow=False,smooth=True,group="road"))
    return result
