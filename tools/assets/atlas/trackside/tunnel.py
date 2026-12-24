"""RF-3D-02/04 RNF-07 SRS §7.2. Covered sections of a street lap.

The elevation model sees the deck above, so elevation/grades.mjs holds the
road at the level of both mouths and this lining closes the cut.
"""
from atlasgeo import np
from blender_mesh import Batch


class Tunnel:
    def __init__(self, site, sheet, cor, lamp):
        self.site, self.sheet, self.cor, self.lamp = site, sheet, cor, lamp
        self.shell = Batch("tunnel", roughness=.86)
        self.metres = 0

    def _both(self, batch, q, tint):
        # Exported materials are double-sided, one face is enough.
        batch.quad(*q, tint)

    def build(self):
        for t in self.sheet.get("tunnels", []):
            self._bore(t)
        return self.metres

    def _bore(self, t):
        cor, f = self.cor, self.site.ribbons
        n = max(2, round((t["to"]-t["from"])/4))
        S = np.linspace(t["from"], t["to"], n+1)
        at = lambda c: np.interp(S, f[:, 9], f[:, c])
        i = np.rint(S).astype(int) % len(cor.s)
        xy, nn, y = cor.xy[i], cor.n[i], at(2)
        wide, high = cor.half+t.get("vergeM", 1.5), t.get("heightM", 5.2)
        p = lambda k, d, h: (*(xy[k]+nn[k]*d), y[k]+h)
        wall, dado, roof = t.get("wall", "#b9b6ad"), t.get("dado", "#e7e4da"), "#8f8d86"
        reach = wide+t.get("coverM", 10)
        for k in range(n):
            for s in (-1, 1):
                w = s*wide
                # Safety barrier, tiled dado, then plain lining to the crown.
                for a, b, d0, d1, tone in ((-.4, .95, w-s*.18, w-s*.12, "#dfe1df"), (.95, 1.0, w-s*.12, w, "#dfe1df"),
                                           (1.0, 3.1, w, w, dado), (3.1, high-.5, w, w, wall), (high-.5, high, w, w-s*.7, wall)):
                    self._both(self.shell, [p(k, d0, a), p(k, d1, b), p(k+1, d1, b), p(k+1, d0, a)], tone)
                if k % 2 == 0:
                    # Rib and a pair of luminaires every eight metres.
                    r = w-s*.16
                    self._both(self.shell, [p(k, r, 1), p(k, r, high-.5), p(k, w, high-.5), p(k, w, 1)], "#a19e95")
                    c = lambda u, d: (*(xy[k]*(1-u)+xy[k+1]*u+nn[k]*d), y[k]+high-.12)
                    self.lamp.beam(c(.15, w*.52), c(.75, w*.52), .32, "#ffe9c4", .08, True)
            u = wide-.7
            self._both(self.shell, [p(k, -u, high), p(k, u, high), p(k+1, u, high), p(k+1, -u, high)], roof)
            top = high+.75
            self._both(self.shell, [p(k, -reach, top), p(k, reach, top), p(k+1, reach, top), p(k+1, -reach, top)], "#a9a59b")
        for k in (0, n):
            # Portal: a framed face from the opening to the deck edge.
            for a, b, h0, h1 in ((-reach, -wide, -1.5, high+1.7), (wide, reach, -1.5, high+1.7), (-wide, wide, high-.02, high+1.7)):
                self._both(self.shell, [p(k, a, h0), p(k, a, h1), p(k, b, h1), p(k, b, h0)], "#cbc5b6")
            self._both(self.shell, [p(k, -wide, high), p(k, -wide, high+.35), p(k, wide, high+.35), p(k, wide, high)], "#8c877b")
        self.metres += round(t["to"]-t["from"])

    def finish(self, layer):
        return [self.shell.finish(self.site, layer)] if self.metres else []
