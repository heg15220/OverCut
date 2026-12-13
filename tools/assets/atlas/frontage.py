"""RF-3D-02/04, RNF-02/03/05, SRS §7.2. Metric facade finishes.

Only the footprint, sampled roof, tags, and any measured elevations are
observations. The treatment of the walls, glazing and individual doors is
inferred. All channels below are sRGB until converted to Blender tints.
"""
from atlasgeo import np, cv, math


def facade_sheet():
    """Four courses in one material. Pane width is expressed in metres at use."""
    rng = np.random.default_rng(719264)
    y, x = np.mgrid[:256, :1024]
    courses = []
    for layout in range(4):
        # Each course is a different envelope. Stagger the internal blinds
        # and accent panels across the whole texture repeat.
        face = np.full((256, 1024, 3), [221, 219, 210], dtype="f4")
        if layout == 0:  # podium suite, deep blue spandrels
            face[:] = [181, 190, 195]
            bottom, top, padding = 200, 39, 6
            face[y<28] = [65, 75, 79]
            face[(y>215)&(y<244)] = [113, 126, 128]
            face[y%224<3] = [239, 238, 233]
        elif layout == 1:  # glazed tower, floor slab inside the curtain wall
            bottom, top, padding = 228, 5, 2
            face[:] = [61, 71, 79]
            face[y>236] = [96, 114, 125]
            face[y>251] = [38, 45, 50]
        elif layout == 2:  # masonry piers, paired reveals and limestone lintels
            bottom, top, padding = 197, 50, 23
            stretcher = (x + (y//7%2)*10) % 21
            variation = rng.normal(0, 7, (37, 50))
            face[:] = [199, 167, 146] + variation[y//7, (x + (y//7%2)*10)//21, None]
            face[(y%7==0)|(stretcher==0)] = [210, 199, 189]
            face[(y<22)|(y>232)] = [220, 213, 196]
            face[y<5] = [129, 116, 105]
        else:  # ribbed workshop with high strip lights
            bottom, top, padding = 121, 34, 8
            face[:] = [208, 213, 213]
            face[(x%10<3)] *= .84
            face[(x%10==3)] *= 1.06
            face[(y>239)|(y<16)] = [89, 92, 92]
            face[(x%128<3)] = [110, 117, 118]
        u = x % 128
        inside = (u>padding)&(u<128-padding)&(y>=top)&(y<bottom)
        # Recessed border, gasket and lower return.
        face[(u>padding-4)&(u<132-padding)&(y>=top-4)&(y<bottom+5)] = [43, 48, 52]
        face[(u>padding-5)&(u<133-padding)&(y>=bottom+5)&(y<bottom+9)] = [199, 201, 202]
        glass = (.66 + .33*(y-top)/(bottom-top) + .043*np.sin(x*.021-y*.034)
                 + rng.uniform(-.12, .09, 8)[x//128])
        lights = glass[:, :, None] * np.array([97, 138, 155])
        stop = rng.integers(top, bottom, 8)[x//128]
        blinds = (y<stop)&np.isin(x//128,[1,4,5])
        lights[blinds] *= np.where(y[blinds, None]%4==0,.82,1.04)*[1.23,1.08,.98]
        lights[(u<=padding+10)|(y<top+8)] *= .63
        lights[y>bottom-14] *= .77
        face[inside] = lights[inside]
        divider = (u==63)|(u==64)
        if layout in (0, 2, 3):
            divider |= abs(y-round(top*.6+bottom*.4))<2
        face[inside&divider] = [39, 48, 55]
        if layout == 1:
            face[(x%256<3)] = [153, 165, 171]
        if layout == 2:
            face[(u>14)&(u<114)&(y>=top-16)&(y<top-4)] = [218, 210, 197]
            face[(u>15)&(u<113)&(y>=bottom+9)&(y<bottom+13)] = [128, 119, 111]
        # The insets provide a gutter under mip filtering at oblique angles.
        face[:5] = face[5]
        face[-5:] = face[-6]
        face += rng.normal(0, 2.3, x.shape)[:, :, None]
        courses.append(face)
    return np.clip(np.vstack(courses), 0, 255).astype("u1")


def garage_sheet():
    """Independent 6.4 m bays with perforated shutters, tracks and thresholds."""
    rng = np.random.default_rng(358522)
    y, x = np.mgrid[:256, :512]
    modules = []
    for lift in [18, 83, 4, 49]:
        frame = np.ones((256,512,3))*[197, 200, 198]
        frame[(x<17)|(x>494)] = [150, 152, 152]
        frame[(x<4)|(x>507)] = [87, 94, 98]
        frame[(y>=14)&(y<=26)] = [56, 61, 63]
        frame[(y>=8)&(y<=11)] = [231, 231, 222]
        frame[(x>=23)&(x<=489)&(y>=34)] = [36, 42, 43]
        frame[((x>25)&(x<30)|(x<486)&(x>481))&(y>42)] = [119, 126, 128]
        inner = (x>34)&(x<477)&(y>=42)
        rolled = (.78+.073*np.sin(y*(math.pi/4))-.14*(y%8==0)-.26*np.exp(-abs(x-35)/17)
                  -.26*np.exp(-abs(x-476)/17)-.48*np.exp(-abs(y-42)/22))
        door = inner & (y<251-lift)
        frame[door] = rolled[door, None]*[176, 183, 184]
        # Offset the vision lites with the shutter. A thin seal remains below.
        horizon = max(60, 151-lift)
        for k in range(6):
            tile = abs(x-75-k*72)
            frame[(tile<32)&(abs(y-horizon)<14)] = [37, 43, 48]
            frame[(tile<29)&(abs(y-horizon)<10)] = [75, 96, 108]
            frame[(tile<29)&(abs(y-horizon+7)<2)] = [152, 166, 164]
        frame[inner&(abs(y-250+lift)<4)] = [25, 30, 31]
        frame[(x>33)&(x<478)&(y>248)] = [119, 120, 115]
        frame[(x>33)&(x<478)&(y>251)] = [86, 88, 85]
        frame[(abs(x-17)<6)&(y>=147)&(y<165)] = [69, 71, 68]
        frame[(abs(x-17)<3)&(abs(y-152)<3)] = [193, 74, 46]
        frame += rng.normal(0, 2.8, x.shape)[:, :, None]
        modules.append(frame)
    return np.clip(np.hstack(modules), 0, 255).astype("u1")


class Frontages:
    def __init__(self, site, stats):
        for name, sheet in (("glazed", facade_sheet()), ("bays", garage_sheet())):
            if not cv.imwrite(str(site.path/(name+".png")), sheet[:, :, ::-1]):
                raise IOError(f"Could not write {name}")
        # Keep period plans separate from current colours. Aerial tones are
        # a palette reference only and are never reported as facade surveys.
        self.photo = None
        self.site = site
        self.counts = stats["facadeEstimates"] = dict(roofSamples=0, suites=0, curtain=0, masonry=0, strip=0)
        if not site.epoch and site.ortho["size"]/site.ortho["width"] < 1.6:
            self.photo = cv.imread(str(site.path/"ortho.png"), cv.IMREAD_COLOR)

    def roof_tone(self, polygon):
        if self.photo is None or polygon.area<70:
            return None
        # Drop boundary mixtures with roads, tree canopies and roof shadows.
        uv = self.site.uv(np.asarray(polygon.exterior.coords))*len(self.photo)-.5
        a, b = np.maximum(0, np.floor(uv.min(axis=0)).astype(int))
        c, d = np.minimum(len(self.photo), np.ceil(uv.max(axis=0)).astype(int)+1)
        if min(c-a, d-b)<7:
            return None
        mask = np.zeros((d-b, c-a), dtype="u1")
        def ring(points):
            px = self.site.uv(np.asarray(points))*len(self.photo)-.5
            return np.rint(px-[a,b]).astype("i4")
        cv.fillPoly(mask,[ring(r.coords) for r in [polygon.exterior, *polygon.interiors]],255)
        mask = cv.erode(mask, np.ones((5,5),"u1"), borderType=cv.BORDER_CONSTANT, borderValue=0)
        rgb = self.photo[b:d,a:c,::-1][mask>0].astype("f4")
        if len(rgb)<18:
            return None
        select = (rgb[:,1] < rgb[:,0]*1.18+13)&(rgb.mean(axis=1)>49)
        if np.count_nonzero(select)<max(12, len(rgb)*.42):
            return None
        self.counts["roofSamples"]+=1
        return np.median(rgb[select],axis=0)

    def treatment(self, p, sub, floors, pit):
        # Never change shape, class tags or floor count from a colour.
        seed = int(abs(p.bounds[0]*2.715+p.bounds[1]*9.031+p.area*.27))
        tone = self.roof_tone(p)
        if pit:
            style, base = 0, [233,235,233]
        elif any(k in sub for k in ("hangar","warehouse","industrial","shed","garage","parking","workshop")):
            style, base = 3, [199, 205, 206]
        elif any(k in sub for k in ("apartments","residential","house","terrace","hotel")):
            style, base = 2, [229, 222, 209]
        elif floors>=6 or "office" in sub:
            style, base = (1 if seed%4 else 0), [209, 220, 226]
        elif floors<4 and p.area>1120:
            style, base = 3, [209, 214, 216]
        else:
            style, base = (0, 2, 0, 3)[seed%4], [228, 224, 214]
        self.counts[("suites", "curtain", "masonry", "strip")[style]] += 1
        base = np.array(base, dtype=float) + (seed%19)-9
        if tone is not None:
            base += np.clip(tone-tone.mean(), -62, 62)*.63 + (tone.mean()-150)*.21
        pigment = "#%02x%02x%02x" % tuple(np.rint(np.clip(base, 121, 255)).astype(int))
        return style, pigment, seed


def glazing(batch, a, b, low, high, floors, style, tint, seed):
    if high-low<=.02:
        return
    length = math.hypot(*(b-a))
    n = max(1, round(length/(1.6 if style==1 else 1.83)))
    dv = (high-low)/floors
    v = style * .25
    for level in range(floors):
        u = ((seed + level*3) % 8) * .125
        y = low+dv*level
        batch.face(a, b, y, y+dv, tint, [(u,v+.246),(u,v+.004),(u+n*.125,v+.004),(u+n*.125,v+.246)])
