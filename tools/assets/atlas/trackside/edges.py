"""RF-3D-02/03 RNF-07. Ground evidence and modular kerbs, in lap metres."""
from atlasgeo import HERE, CACHE, load, np, cv
from scipy.ndimage import maximum_filter1d, uniform_filter1d, gaussian_filter1d
from blender_mesh import Batch

PALETTE = load(HERE.parents[2]/"overcut/frontend/src/modules/overcutManager/data/balance/atlas-kerbs.json")["venues"]
# Block length, profile, exit colours and ground tones seen in photographs of each layout (kerb_import.py).
SHEETS = load(HERE/"trackside/kerb_sheets.json")
RISE = dict(raised=1.35, sausage=1.35, sawtooth=1.15)
BARE = "#b4b0a5"


def _triangles(verts):
    """Three pieces of one block: a painted triangle on the track side and its two pale flanks."""
    u = np.array([0., .13, .86, 1.])
    apex = np.linspace(0, .5, 5)
    lines = [np.zeros(5), apex, 1-apex, np.ones(5)]
    rows = [np.array([[np.interp(line[c], u, verts[:, c, k]) for k in range(3)] for c in range(5)]) for line in lines]
    return [np.stack(rows[k:k+2]) for k in range(3)]


def detail(site, points, base):
    """Layer higher resolution samples without rescaling the whole landscape."""
    root = CACHE/"atlas-edges"/str(site.id)
    if not (root/"index.json").exists():
        return base, 0
    m = load(root/"index.json")
    if m["bbox"] != site.ortho["bbox"] or m["source"] != site.ortho["source"]:
        raise ValueError(f"{site.id} detail tiles need new registration")
    uv = site.project(points)*m["n"]
    cells = np.floor(uv).astype("i4")
    count = 0
    for t in m["entries"]:
        x,y = t["col"],t["row"]
        mask = (cells[...,0]==x)&(cells[...,1]==y)
        if not mask.any():
            continue
        img = cv.imread(str(root/t["file"]))
        q = ((uv[mask]-[x,y])*m["size"]-.5).astype("f4")
        # Never pass more than 32766 samples along one OpenCV dimension.
        base[mask] = np.concatenate([cv.remap(img, v[:,None,:], None, cv.INTER_LINEAR,
                                    borderMode=cv.BORDER_REPLICATE)[:,0] for v in np.array_split(q,1+len(q)//30000)])
        count += len(q)
    return base, count


def kerb_mask(cor, side, sheet, px, pitch):
    """Inside arc and downstream catch strip. Refine both with alternating
    colour/brightness evidence. A continuous coloured apron is not a kerb.
    """
    n = len(cor.s)
    entry = np.zeros(n)
    exit_ = np.zeros(n)
    for bend in cor.corners:
        if abs(bend["angle"]) < .26:
            continue
        run = min(sheet["exitM"],max(20,abs(bend["angle"])*62))
        if bend["side"] == side:
            lead = (bend["apex"]-bend["start"])%n
            tail = (bend["end"]-bend["apex"])%n
            d = cor._ahead(bend["apex"])
            entry = np.maximum(entry, np.clip(np.minimum(d+min(lead+6,64),min(tail+7,68)-d)/4,0,1))
        elif abs(bend["angle"]) > .48:
            d = cor._ahead(bend["end"])
            exit_ = np.maximum(exit_,np.clip(np.minimum(d+10,run-d)/6,0,1))
    visible = np.zeros(n,bool)
    if px is not None and pitch <= .85:
        # Restrict to the first two metres. Look for four or more changes
        # of contrast per 12 m, then require a coherent run of such blocks.
        band = px[:,:4].astype("f4")
        delta = np.max(np.abs(band-np.roll(band,1,axis=0)),axis=2)
        periodic = uniform_filter1d((delta>33).astype(float),12,axis=0,mode="wrap")
        coloured = (np.ptp(band,axis=2)>38) | (band.mean(2)>185)
        strong = (periodic>.31)&(uniform_filter1d(coloured.astype(float),12,axis=0,mode="wrap")>.28)
        visible = uniform_filter1d(strong.any(1).astype(float),12,mode="wrap")>.5
    probable = np.maximum(entry,exit_*.90)
    adjacent = maximum_filter1d(probable,37,mode="wrap")>0
    measured = visible & adjacent
    weight = np.maximum(probable,gaussian_filter1d(measured.astype(float),2,mode="wrap"))
    # Stay out of split lanes, bridges, walls, tight hairpins and crossings.
    clear = np.minimum(cor.free[side], np.nan_to_num(cor.wall[side],nan=0.))-.35
    clear = np.minimum(clear, .77/np.maximum(.001,cor.k*side)-cor.half)
    weight = np.minimum(weight,np.maximum(0,clear/sheet["widthM"]))
    weight[cor.bridge] = 0
    return weight, exit_>entry, measured & (weight>.3)


def cast(site, cor, layer, sheet, survey):
    """Separate casts with sloping leading edges and a shorter exit crown.
    Interpolate between actual ribbon stations so the inner lip follows banking.
    """
    batch = Batch("kerb", image="runoff.png", repeat=True, roughness=.81, shadow=False, group="road")
    f = cor.f
    palette = PALETTE[str(site.id)]
    tones = ["#%02x%02x%02x"%tuple(rgb) for rgb in palette["stripes"]]
    look = SHEETS.get(str(site.id), {})
    if look.get("bare"):
        tones = [BARE]
    outer = look.get("exitStripes") or tones
    block = look.get("blockM", sheet["pitchM"])
    rise = sheet["riseM"]*RISE.get(look.get("profile"), 1.)
    result = dict(units=0,entryM=0,exitM=0,contrastM=0,colours=tones,confidence=palette["confidence"])
    for side in (-1,1):
        widths, exits, measured = survey[side]
        result["contrastM"] += int(measured.sum())
        ok = widths>.16
        seq = (np.arange(len(ok))+int(np.argmin(ok)))%len(ok)
        ids = np.flatnonzero(ok[seq])
        if not len(ids):
            continue
        for group in np.split(ids,np.flatnonzero(np.diff(ids)>1)+1):
            if len(group)<6:
                continue
            start = seq[group[0]]
            end = seq[group[-1]]
            length = (end-start)%len(ok) if end>=start else end+cor.length-start
            count = max(3,round(length/block))
            marks = np.linspace(0,length,count+1)
            # Four radial samples per unit, duplicated paint boundaries.
            step = length/count
            t = (marks[:-1,None]+np.array([.0,.13,.86,1.])[None]*step).ravel()
            s = (start+t)%cor.length
            indices = np.rint(s).astype(int)%len(ok)
            w = np.interp(s,cor.s,widths,period=cor.length)*sheet["widthM"]
            w *= np.clip(np.minimum(t,length-t)/2,.14,1)
            outside = exits[indices]
            high = rise*np.where(outside,.62,1.)*np.minimum(1,w/.75)
            high *= np.tile([.65,.83,1.,.65],count)
            # Piecewise-linear interpolation of both edges, not a smoothed
            # copy of the chassis racing line. Shared joints stay watertight.
            pos = np.column_stack([np.interp(s,f[:,9],f[:,k]) for k in range(6)])
            off = w[:,None]*np.array([0.,.20,.67,.91,1.])[None]
            xy = pos[:,None,:2] + side*pos[:,None,3:5]*(cor.half+off)[...,None]
            deck = pos[:,2,None]+side*pos[:,5,None]*(cor.half+off)
            bed = cor.bed(side,indices,off)
            factor = np.minimum(1,off/.6)
            y = deck+factor*(np.maximum(deck,bed)-deck)+.011+factor*.03
            y += high[:,None]*np.array([0,.55,1,.76,0])[None]
            verts = np.dstack((xy,y)).reshape(count,20,3)
            corners = np.arange(15).reshape(3,5)[:,:4].ravel()
            faces = (corners[:,None]+[0,1,5,1,6,5]).reshape(-1,3)
            if side<0:
                faces = faces[:,::-1]
            tri = faces.ravel().tolist()
            for j, v in enumerate(verts):
                row = outer if outside[j*4] else tones
                tone = row[j%len(row)]
                if look.get("bands") == "all" or (look.get("bands") == "exit" and outside[j*4]):
                    # Paint along the kerb: the first tone lies next to the track.
                    for c in range(4):
                        part = v.reshape(4,5,3)[:,c:c+2].reshape(8,3)
                        flat = (np.arange(0,6,2)[:,None]+[0,1,2,1,3,2]).reshape(-1,3)
                        flat = flat[:,::-1] if side<0 else flat
                        batch.add(part.tolist(),flat.ravel().tolist(),row[c*len(row)//4],(part[:,:2]/1.8).tolist())
                    continue
                if look.get("pattern") == "triangles":
                    for k, part in enumerate(_triangles(v.reshape(4,5,3))):
                        near = np.arange(4)
                        flat = (near[:,None]+[0,1,5,1,6,5]).reshape(-1,3)
                        flat = flat[:,::-1] if side<0 else flat
                        part = part.reshape(10,3)
                        batch.add(part.tolist(),flat.ravel().tolist(),tones[0 if k==1 else 1],(part[:,:2]/1.8).tolist())
                    continue
                # Helmet tribute at the Senna S, 2024. The rest of the track
                # retains the green/yellow/white family.
                if site.id==95 and 0<s[j*4]<550:
                    tone = ("#168559","#f1ca24","#265ca9")[j%3]
                batch.add(v.tolist(),tri,tone,(v[:,:2]/1.8).tolist())
            result["units"]+=count
            result["exitM"]+=int(round(length*outside.mean()))
            result["entryM"]+=int(round(length*(1-outside.mean())))
    return batch.finish(site,layer),result
