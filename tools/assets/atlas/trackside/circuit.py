"""RF-3D-02/03/04 RNF-02/03/05/07 SRS §7.2. Edges of a permanent circuit.

Three kinds of evidence, strongest first: areas and barriers mapped in
OpenStreetMap, the aerial photograph where it resolves the surface, and the
venue sheet. The share of each one is written to the build statistics, so an
estimated run-off is never reported as a surveyed one.
"""
from atlasgeo import CACHE, np, cv, math, load, shp
from scipy.ndimage import gaussian_filter, gaussian_filter1d, minimum_filter1d, map_coordinates, maximum_filter, median_filter, label
from trackside.corridor import Corridor, REACH
from trackside.ground import Surfaces
from trackside.kit import Kit, Frame
from trackside.street import Street
from trackside.edges import SHEETS as KERBS, cast, detail, kerb_mask

CELL = .5
OFFS = np.arange(.25, REACH-1, CELL)
GRAVEL, ASPHALT, TURF = 2, 1, 3
PAINT = (("red", 342, 14), ("green", 146, 184), ("blue", 186, 255))


def hexed(bgr):
    return "#%02x%02x%02x" % tuple(int(np.clip(v, 0, 255)) for v in bgr[::-1])


class Circuit(Corridor):
    """Corridor whose walls stand where the barriers are mapped."""

    def __init__(self, site, sheet, trees=()):
        self.trunks = trees
        super().__init__(site, sheet, ())

    def _place(self, side):
        rail = getattr(self, "rail", None)
        if rail is None:
            rail = self.rail = np.zeros_like(self.solid)
            for f in self.site.context["features"]:
                if f["kind"] == "barrier" and f.get("sub") in ("wall", "guard_rail", "retaining_wall") and len(f["points"]) > 1:
                    q = np.rint((np.asarray(f["points"], float)[:, :2]-self.o)/self.cell*16).astype("i4")
                    # The plain "wall" tag also covers steel safety barriers
                    # on the Le Mans public roads. Keep retaining walls solid.
                    steel = f["sub"]=="guard_rail" or (self.site.id==3 and f["sub"]=="wall")
                    cv.polylines(rail, [q], False, 1 if steel else 2, 2, shift=4)
            self.mapped = {}
            self.masonry = {}
            self.wood = np.zeros_like(self.solid)
            for t in self.trunks:
                c = np.rint((np.asarray(t[:2], float)-self.o)/self.cell).astype(int)
                cv.circle(self.wood, (int(c[0]), int(c[1])), 2, 1, -1)
        material = self.look(rail, side)
        hit = material > 0
        found = hit.any(1)
        at = np.where(found, OFFS[hit.argmax(1)], np.nan)
        at[at > self.free[side]] = np.nan
        # Openings for marshals and vehicles are shorter than this span.
        known = np.isfinite(at)
        n = len(at)
        if known.sum() > 30:
            i = np.arange(n)
            gap = np.full(n, 1e9)
            k = np.flatnonzero(known)
            after = np.searchsorted(k, i).clip(0, len(k)-1)
            before = (np.searchsorted(k, i, "right")-1).clip(0, len(k)-1)
            gap = np.where((k[before] <= i) & (k[after] >= i), k[after]-k[before], 1e9)
            at = np.where(gap <= 40, np.interp(i, k, at[k]), np.nan)
            at = np.where(np.isfinite(at), median_filter(np.nan_to_num(at, nan=0.), 9, mode="nearest"), np.nan)
            at[at < .3] = np.nan
        self.mapped[side] = np.isfinite(at)
        self.masonry[side] = median_filter((material[np.arange(n),hit.argmax(1)]==2).astype("u1"),13)>0
        self.guide = at
        rule = super()._place(side)
        want = np.where(np.isfinite(at), at-.3, np.nan_to_num(rule, nan=0.))
        limit = self.free[side]-.5
        # No tree stands on the track side of a barrier. A trunk detected
        # nearer than this is more likely an error of the canopy survey.
        trunk = self.look(self.wood, side) > 0
        trunk[:, OFFS < 5] = False
        clear = np.where(trunk.any(1), OFFS[trunk.argmax(1)]-1.4, REACH)
        limit = np.minimum(limit, minimum_filter1d(clear, 13, mode="nearest"))
        inside = side*self.k > .004
        limit = np.where(inside, np.minimum(limit, .80/np.maximum(1e-4, np.abs(self.k))-self.half), limit)
        out = np.minimum(want, limit)
        mode = "wrap" if self.closed else "nearest"
        for _ in range(2):
            for seq in (out, out[::-1]):
                for i in range(1, 2*n if self.closed else n):
                    a, b = (i-1) % n, i % n
                    if seq[b] > seq[a]+.5:
                        seq[b] = seq[a]+.5
        out = np.minimum(gaussian_filter1d(out, 2.5, mode=mode), limit)
        out[(out < self.sheet["minM"]) | (self.bridge & (out > 1.2))] = np.nan
        return out

    def look(self, raster, side):
        p = self.xy[:, None]+side*self.n[:, None]*(self.half+OFFS)[None, :, None]
        ij = np.rint((p-self.o)/self.cell).astype("i4")
        return raster[ij[..., 1].clip(0, raster.shape[0]-1), ij[..., 0].clip(0, raster.shape[1]-1)]

    def platform(self, frames):
        """Only a shoulder is levelled. Run-offs follow the land."""
        f = frames.copy()
        for side, col in ((-1, 6), (1, 7)):
            w = np.minimum(5., np.nan_to_num(self.wall[side], nan=0.))
            f[:, col] = np.maximum(f[:, col], self.half+np.interp(f[:, 9], self.s, w)+.4)
        return f

    def survey_bed(self, ground):
        """One smooth sheet per side, never below the terrain facets.

        Every finish samples this sheet, so gravel cannot sink under turf and
        a ridge of the terrain mesh cannot break through either of them.
        """
        self.field = {}
        pad = 14
        for side in (-1, 1):
            off = np.arange(0, REACH+1.)
            p = self.xy[:, None]+side*self.n[:, None]*(self.half+off)[None, :, None]
            t = ground.upper(p.reshape(-1, 2)).reshape(len(self.xy), -1)
            # Odd reflection keeps the cross slope at the paint.
            w = np.concatenate([2*t[:, :1]-t[:, pad:0:-1], t, 2*t[:, -1:]-t[:, -2:-pad-2:-1]], 1)
            mode = ("wrap" if self.closed else "nearest", "nearest")
            low = gaussian_filter(w, (2.5, 2.2), mode=mode)
            over = maximum_filter(np.maximum(0, w-low), (7, 5), mode=mode)
            sheet = (low+np.maximum(over, gaussian_filter(over, 1.6, mode=mode)))[:, pad:-pad]
            near = np.clip(off/1.6, 0, 1)[None]
            self.field[side] = np.maximum(t, t*(1-near)+sheet*near)

    def bed(self, side, ids, off):
        i = np.broadcast_to(np.asarray(ids, float)[:, None], off.shape)
        return map_coordinates(self.field[side], [i, off.clip(0, REACH)], order=1, mode="nearest")

    def edge(self, side, ids, extra=0.):
        # A mapped wall behind a tight apex can lie beyond the centre of
        # curvature. Following the road normals there folds it back on itself.
        # Use the same path for the barrier and clipping, leaving the surface
        # strips on their shorter, non-intersecting normals.
        q = super().edge(side, ids, extra)
        for path in self.sheet.get("wallPaths", ()):
            if side != path["side"]:
                continue
            start, end = path["startM"], path["endM"]
            s = self.s[ids]
            take = (s > start) & (s < end)
            if not take.any():
                continue
            a, b = super().edge(side, np.array([start, end]), extra)
            line = np.vstack((a, path["via"], b))
            distance = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]
            t = (s[take]-start)/(end-start)*distance[-1]
            q[take] = np.column_stack([np.interp(t, distance, col) for col in line.T])
        return q

    def polygon(self):
        # Swallow the mapped rail this wall was placed on.
        return super().polygon().buffer(2.4)


class NoRelief:
    count, left = 0, 330000

    def wants(self, *a):
        return False


class CircuitDressing:
    def __init__(self, site, sheet, trees):
        self.site, self.sheet = site, sheet
        self.cor = Circuit(site, sheet, trees)
        self.zone = self.cor.polygon()
        self.relief = NoRelief()

    def fronts(self):
        pass

    # -- evidence ----------------------------------------------------------
    def _vectors(self):
        cor = self.cor
        r = np.zeros_like(cor.solid)
        for kind, value in (("grass", TURF), ("paved", ASPHALT), ("sand", GRAVEL)):
            for _, p in self.site.parts((kind,)):
                rings = [np.rint((np.asarray(c.coords)[:, :2]-cor.o)/cor.cell*16).astype("i4") for c in (p.exterior, *p.interiors)]
                cv.fillPoly(r, rings, value, shift=4)
        self.traps = int((r == GRAVEL).sum()*cor.cell**2)
        return r

    def _photo(self):
        site = self.site
        meta = load(CACHE/f"atlas-ortho/{site.id}.json")
        img = cv.imread(str(site.photo))
        if img is None:
            return None, 9.
        lat = math.cos(math.radians(site.lat))
        pitch = (meta["bbox"][2]-meta["bbox"][0])*lat/img.shape[1]
        return (img if pitch <= 1.3 or (CACHE/"atlas-edges"/str(site.id)/"index.json").exists() else None), pitch

    def _colours(self, img, side):
        cor = self.cor
        p = cor.xy[:, None]+side*cor.n[:, None]*(cor.half+OFFS)[None, :, None]
        uv = (self.site.project(p)*len(img)-.5).astype("f4")
        base = cv.remap(img, uv[..., 0].copy(), uv[..., 1].copy(), cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)
        px, samples = detail(self.site,p,base)
        self.detailSamples += samples
        return px

    @staticmethod
    def _bands(mask, least, run=16, gap=14):
        """Smoothed [near, far] of the widest stretch at each station."""
        n, m = mask.shape
        mask = cv.morphologyEx(mask.astype("u1"), cv.MORPH_CLOSE, np.ones((7, 5), "u1"))
        near, far = np.full(n, np.nan), np.full(n, np.nan)
        pad = np.pad(mask, ((0, 0), (1, 1))).astype("i1")
        d = np.diff(pad, axis=1)
        for i in np.flatnonzero(mask.any(1)):
            a, b = np.flatnonzero(d[i] > 0), np.flatnonzero(d[i] < 0)
            j = int(np.argmax(b-a))
            if (b[j]-a[j])*CELL >= least:
                near[i], far[i] = OFFS[a[j]]-CELL/2, OFFS[b[j]-1]+CELL/2
        ok = np.isfinite(near)
        groups, count = label(np.convolve(ok, np.ones(gap), "same") > 0)
        out = []
        for g in range(1, count+1):
            k = np.flatnonzero((groups == g) & ok)
            if len(k) < 4 or k[-1]-k[0] < run:
                continue
            i = np.arange(k[0], k[-1]+1)
            a = median_filter(np.interp(i, k, near[k]), 7, mode="nearest")
            b = median_filter(np.interp(i, k, far[k]), 7, mode="nearest")
            a, b = gaussian_filter1d(a, 2.5, mode="nearest"), gaussian_filter1d(b, 2.5, mode="nearest")
            # Round the two ends instead of cutting them square.
            t = np.minimum(1, np.minimum(i-i[0], i[-1]-i)/min(9., len(i)/3))
            t = np.sqrt(t*(2-t))
            mid = (a+b)/2
            out.append((i, mid+(a-mid)*t, mid+(b-mid)*t))
        return out

    # -- surfaces ----------------------------------------------------------
    def _survey(self):
        cor, sheet = self.cor, self.sheet
        vec = self._vectors()
        img, source_pitch = self._photo()
        self.kerbs, self.detailSamples, self.photoGravel = {}, 0, 0
        self.toneFields = {}
        plan = {}
        tones = dict(turf=[], gravel=[], red=[], green=[], blue=[])
        for side in (-1, 1):
            wall = np.nan_to_num(cor.wall[side], nan=0.)
            room = OFFS[None] < wall[:, None]-.3
            v = cor.look(vec, side)
            gravel = (v == GRAVEL) & room
            asphalt = (v == ASPHALT) & room
            # In Lusail the mapped "sand" covers open desert, not a gravel
            # trap up to the edge of the road.
            if self.site.id==157:
                gravel[:] = False
            paint = {}
            px, pitch = None, source_pitch
            if img is not None:
                px = self._colours(img, side)
                if self.detailSamples:
                    pitch = min(pitch,.30)
                hsv = cv.cvtColor(px, cv.COLOR_BGR2HSV).astype("i4")
                H, S, V = hsv[..., 0]*2, hsv[..., 1], hsv[..., 2]
                # Preserve the local dry/wet meadow mosaic and exposed earth
                # at metre scale, without imprinting car shadows on verges.
                meadow = (H>=36)&(H<143)&(S>24)&(V>48)&(V<230)
                grey = px.astype("f4")
                keep = gaussian_filter(meadow.astype("f4"),(4,3))
                local = gaussian_filter(grey*meadow[...,None],(4,3,0))/np.maximum(.05,keep[...,None])
                self.toneFields[side] = (local[...,::-1],np.clip(keep*1.6,0,1))
                # Light mineral aggregate is warmer than the local tarmac.
                # A grass circuit or desert cannot acquire a gravel trap
                # just because the ground has dried yellow in summer.
                if sheet["verge"] in ("mixed","gravel"):
                    warm = (H>22)&(H<59)&(S>12)&(S<86)&(V>134)
                    light = (S<30)&(V>178)
                    candidate = (warm|light)&room&(v!=TURF)&((v!=ASPHALT)|(sheet["verge"]=="gravel"))
                    candidate = cv.morphologyEx(candidate.astype("u1"),cv.MORPH_OPEN,np.ones((4,5),"u1"))>0
                    candidate &= (OFFS>1.8)[None] & (cor.outer(side)[:,None]>.06)
                    self.photoGravel += int((candidate&~gravel).sum()*CELL)
                    gravel |= candidate
                if self.site.id==1:
                    # Measure the full striped envelope, including the neutral
                    # gaps between the blue/red abrasive bands at Le Castellet.
                    blue = (H>182)&(H<258)&(S>46)&(V>80)
                    red = ((H>340)|(H<18))&(S>65)&(V>88)
                    band = cv.morphologyEx((blue|red).astype("u1"),cv.MORPH_CLOSE,np.ones((13,13),"u1"))
                    asphalt |= (band>0)&room
                grey = (S < 40) & (V > 62) & (V < 183) & room & (v != TURF) & ~gravel
                # Tarmac continues from the paint. Grey further out is a road.
                share = np.cumsum(grey, 1)/np.arange(1, len(OFFS)+1)
                asphalt |= grey & (share > .72)
                plants = (H > 62) & (H < 140) & (S > 40)
                tones["turf"].append(px[plants & room])
                tones["gravel"].append(px[gravel])
                if pitch <= .85 and self.site.id!=1:
                    for name, a, b in PAINT:
                        hue = (H >= a) | (H < b) if a > b else (H >= a) & (H < b)
                        m = hue & (S > (86 if name != "red" else 92)) & (V > (92 if name == "green" else 120)) & room & ~gravel
                        m[:, OFFS > (38 if self.site.id in (1,23,81) else 18)] = False
                        # A lone kerb is under two metres wide.
                        rows = self._bands(m, 2.2)
                        paint[name] = rows
                        # Run-off paint is laid on tarmac, never on turf.
                        for i, a, b in rows:
                            asphalt[i] |= (OFFS[None] > np.where(a < 3, 0, a-1.2)[:, None]) & (OFFS[None] < b[:, None]+1.2) & room[i]
                        tones[name].append(px[m])
            self.kerbs[side] = kerb_mask(cor,side,sheet,px,pitch)
            if sheet["verge"]=="asphalt" or self.site.id==157:
                # Aprons whose limits cannot be resolved from 8 m Sentinel
                # data are estimates, confined to the outside of turns.
                if img is None:
                    depth = np.minimum(wall-1., 2.2+cor.outer(side)*30)
                    asphalt |= (OFFS[None]<depth[:,None])&room&~gravel
            plan[side] = dict(gravel=self._bands(gravel, 1.6), asphalt=self._bands(asphalt & ~gravel, 1.5), paint=paint,
                              source="photo" if img is not None else "map")
        if self.traps+self.photoGravel < 1500 and sheet["verge"] in ("mixed","gravel"):
            self._rule(plan)
        def tone(name, spare):
            px = np.concatenate(tones[name]) if tones[name] else np.zeros((0, 3))
            return np.median(px, axis=0) if len(px) > 80 else np.array(spare, float)
        turf = tone("turf", (64, 116, 98))
        turf = np.array([70, 122, 100.])*.55+turf*(112/max(60, turf.mean()))*.45
        gravel = tone("gravel", (140, 171, 185))
        gravel = np.array([140, 171, 185.])*.6+gravel*(165/max(80, gravel.mean()))*.4
        self.tints = dict(turf=hexed(turf*1.12), gravel=hexed(gravel*1.18))
        if sheet.get("arid"):
            self.tints.update(turf="#ceae82",gravel="#c4aa8d")
        # Trap stone read from ground photographs of the period. Aerial grass keeps half its weight.
        look = KERBS.get(str(self.site.id), {})
        if look.get("gravel"):
            self.tints["gravel"] = look["gravel"]
        if look.get("grass") and not sheet.get("arid"):
            mix = [round((int(self.tints["turf"][k:k+2],16)+int(look["grass"][k:k+2],16))/2) for k in (1,3,5)]
            self.tints["turf"] = "#%02x%02x%02x"%tuple(mix)
        for name, spare in (("red", (48, 56, 186)), ("green", (96, 134, 44)), ("blue", (166, 104, 44))):
            t = tone(name, spare)
            # Haze and resampling wash the paint out: only a hint of it is kept.
            t = np.array(spare, float)*.75+t*.25
            self.tints[name] = hexed(t)
        return plan

    def _rule(self, plan):
        """No trap is mapped here: a tarmac apron and gravel outside the turns."""
        cor = self.cor
        self.assumed = 0
        for side in (-1, 1):
            wall = np.nan_to_num(cor.wall[side], nan=0.)
            w = cor.outer(side)
            ids = np.flatnonzero((w > .3) & (wall > 9))
            if not len(ids):
                continue
            taken = np.zeros(len(wall), bool)
            for i, a, b in plan[side]["asphalt"]:
                taken[i[(b-a) > 5]] = True
            for k in np.split(ids, np.flatnonzero(np.diff(ids) > 1)+1):
                k = k[~taken[k]]
                if len(k) < 24 or np.any(np.diff(k) > 1):
                    continue
                t = np.minimum(1, np.minimum(np.arange(len(k)), np.arange(len(k))[::-1])/12)
                t = np.sqrt(t*(2-t))
                a, b = 3.2, wall[k]-2.2
                mid = (a+b)/2
                plan[side]["gravel"].append((k, mid+(a-mid)*t, mid+(b-mid)*t))
                self.assumed += float(((b-a)*t).sum())

    def _lay(self, ground):
        cor = self.cor
        plan = self._survey()
        self.plan = plan
        ground.toneFields = self.toneFields
        for side in (-1, 1):
            wall = cor.wall[side]
            limit = np.nan_to_num(wall, nan=0.)+.15
            taken = np.zeros((len(wall), len(OFFS)), "u1")
            def put(kind, i, a, b, tint, lift, pitch=2.4):
                a, b = np.maximum(.02, a), np.minimum(b, limit[i])
                taken[i] |= (OFFS[None] > a[:, None]-CELL) & (OFFS[None] < b[:, None]+CELL*(b >= limit[i]-.01)[:, None])
                ground.strip(kind, cor, side, i, np.minimum(a, b), b, tint, lift, pitch)
            for i, a, b in plan[side]["asphalt"]:
                put("runoff", i, np.where(a < 1.4, .02, a), b, self.sheet["asphalt"], .024)
                self._markings(put,i,a,b,side)
            for i, a, b in plan[side]["gravel"]:
                put("gravel", i, np.maximum(a,1.05), b, self.tints["gravel"], .033)
            for name, rows in plan[side]["paint"].items():
                for i, a, b in rows:
                    put("runoff", i, np.maximum(a,1.12), b, self.tints[name], .042)
                    self.painted[name] = self.painted.get(name, 0)+int((b-a).clip(0).sum())
            taken = cv.erode(taken, np.ones((3, 3), "u1"))
            def hidden(i, off):
                j = np.rint(off/CELL-.5).astype(int).clip(0, len(OFFS)-1)
                return taken[np.asarray(i)[:, None], j] > 0
            for ids in cor.runs(side):
                i = ids[::2] if len(ids) % 2 else np.r_[ids[::2], ids[-1]]
                kind = "gravel" if self.sheet.get("arid") else "turf"
                ground.strip(kind, cor, side, i, 0, wall[i]+.2, self.tints["turf"], .008, 2.4, hidden)

    def _markings(self, put, i, a, b, side):
        """Paint schemes estimated within the asphalt footprint. Never extend
        a colour field through a wall, trap or pit road."""
        site = self.site.id
        def band(name, x, y, colour, kind="runoff"):
            lo,hi = np.maximum(a,x),np.minimum(b,y)
            area = float(np.maximum(0,hi-lo).sum())
            if area < 1:
                return
            put(kind,i,lo,hi,colour,.043)
            self.painted[name] = self.painted.get(name,0)+round(area)
        if site == 1:
            for j in range(13):
                x = 1.7+j*3.25
                red = j>=6
                band("red" if red else "blue",x,x+1.9,"#bc3742" if red else "#29689e")
        elif site==157:
            # Reprofiled 2024 gravel strips outside fast exits.
            exitZone = self.kerbs[side][1][i]
            depth = np.where(exitZone,3.8,1.56)
            band("mineral",1.56,depth,"#dec5a1","gravel")
            zig = np.abs((i%8)-4)*.26
            band("lusail",depth,depth+1.1+zig,"#8a2547")
            band("weave",depth+1.1+zig,depth+1.5+zig,"#f1e7db")
            band("lusail",depth+1.5+zig,depth+3.1,"#a33d61")
        elif site==156:
            for j,tint in enumerate(("#df8134","#eeeae0","#39804a")):
                band("india",1.58+j*.72,1.58+(j+1)*.72,tint)
        elif site in (31,60,72,93,24,48):
            edge = self.sheet["widthM"]+.06
            band("verge",edge,edge+1.2,"#2b8a69")
        elif site==81:
            # Place the white line only against a painted red run-off apron.
            for j,lo,hi in self.plan[side]["paint"].get("red",[]):
                if j[-1]<i[0] or j[0]>i[-1]:
                    continue
                k = np.interp(i,j,hi,left=-5,right=-5)
                band("border",k+.02,k+.36,"#ecebe2")

    # -- barriers ----------------------------------------------------------
    def build(self, layer, stats):
        site, sheet, cor = self.site, self.sheet, self.cor
        self.painted, self.assumed = {}, 0
        kit, ground, street = Kit(site, sheet), Surfaces(site, turf=True), Street(site, sheet, cor)
        cor.survey_bed(site.ground)
        self._lay(ground)
        kerb, summary = cast(site,cor,layer,sheet,self.kerbs)
        for side in (-1, 1):
            outer = cor.outer(side)
            wall = np.nan_to_num(cor.wall[side], nan=0.)
            for ids in cor.runs(side):
                narrow = wall[ids] < sheet.get("concreteUntilM",2.6)
                if site.id in (3,70):
                    # Narrow verges at the Nordschleife still have Armco.
                    # Only substitute concrete along the pit frontage.
                    narrow &= np.minimum(cor.s[ids],cor.length-cor.s[ids])<300
                kind = np.where(narrow|cor.masonry[side][ids], "wall", "rail")
                kind = np.where((outer[ids] > .6) & (wall[ids] > 7), "cushion", kind)
                mesh = self._screens(side)[ids] | (kind == "cushion")
                kind = np.char.add(kind, np.where(mesh, "+", ""))
                cuts = np.r_[0, np.flatnonzero(kind[1:] != kind[:-1])+1, len(ids)]
                for a, b in zip(cuts, cuts[1:]):
                    part = ids[a:min(len(ids), b+1)]
                    if sheet["barrier"] == "bales" and not (kind[a].startswith("wall") and
                                                            np.minimum(cor.s[part], cor.length-cor.s[part]).max() < 300):
                        # Open roads of the fifties: straw outside the turns only.
                        near = self._frame(side, part, -.35) if kind[a].startswith("cushion") else None
                        if near is not None and near.length > 6:
                            kit.bales(near)
                        continue
                    fr = self._frame(side, part, .28)
                    if fr is None:
                        continue
                    if kind[a].startswith("wall"):
                        top = sheet["heightM"]
                        kit.concrete(fr, top, lambda s: 0)
                    else:
                        top = kit.armco(fr, sheet["rails"],sheet.get("railPaint"))
                    if kind[a].endswith("+") and sheet["barrier"] != "bales":
                        kit.fence(fr, top, sheet["fenceM"])
                    if kind[a].startswith("cushion"):
                        near = self._frame(side, part, -.35)
                        if near is not None and near.length > 6:
                            if sheet["cushion"] == "tyres":
                                kit.tyres(near, 2, sheet["foam"])
                            else:
                                kit.tecpro(near, sheet["foam"])
        street.marshals()
        street.plates()
        out = kit.finish(layer)+ground.finish(layer)+street.finish(layer)+[kerb]
        known = [float(np.mean(cor.mapped[s])) for s in (-1, 1)]
        stats["trackside"] = dict(barrierM={k: round(v) for k, v in kit.metres.items()},
            surfaceM2={k: round(v) for k, v in ground.area.items()}, corners=len(cor.corners),
            mappedBarrierShare=round(sum(known)/2, 3), mappedGravelM2=self.traps, assumedGravelM2=round(self.assumed),
            kerbs=summary,detailSamples=self.detailSamples,photoGravelM2=self.photoGravel,
            paintedM2=self.painted, tints=self.tints, **street.count, sheet=sheet.get("source"))
        return out

    def _screens(self, side):
        """Debris mesh stands before spectators and along the start straight."""
        if not hasattr(self, "stands"):
            self.stands = shp.union_all([p for _, p in self.site.parts(("grandstand",))]).buffer(40, quad_segs=3)
            shp.prepare(self.stands)
        cor = self.cor
        q = cor.xy+side*cor.n*(cor.half+np.nan_to_num(cor.wall[side], nan=0.))[:, None]
        near = shp.intersects_xy(self.stands, q[:, 0], q[:, 1])
        d = np.minimum(cor.s, cor.length-cor.s)
        near |= d < 260
        return maximum_filter(near, 31)

    def _frame(self, side, ids, extra):
        q = self.cor.edge(side, ids[::3] if (len(ids)-1) % 3 == 0 else np.r_[ids[::3], ids[-1]], extra)
        keep = np.r_[True, np.linalg.norm(np.diff(q, axis=0), axis=1) > .12]
        q = q[keep]
        return Frame(q, self.site.ground.upper(q), side) if len(q) > 1 else None
