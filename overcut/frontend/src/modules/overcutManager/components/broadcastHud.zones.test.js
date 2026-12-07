/**
 * VIEW-01 of docs/manager/F1M24-CHINA.md, the zones (RF-3D-04, RNF-09, RNF-07): unit twin of the elementsFromPoint
 * check - on a 32×18 grid the picture is ≥ 65 % free with everything folded and ≥ 50 % with one driver card open, at
 * the viewports of hud.json layout.target; no two blocks overlap; each block keeps to its share; no zones below the
 * minimum window. Moved out of hudC1.test.js by HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 4): zones() is
 * HP-1's (the wider onboard band, §2.2); cardOpenOf stays in hudC1.test.js (HP-2).
 */

import HUD from "../data/balance/hud.json";
import { freeShareOf, hudZonesOf, rectsOf, towerRowsShown, zoneStyleOf } from "./hudLayout";

describe("VIEW-01 · the zones leave the picture free (elementsFromPoint on a 32×18 grid)", () => {
  const rows = Array.from({ length: 22 }, (_, index) => ({ id: `c${index}`, flags: { user: index === 6 || index === 14 } }));
  const folded = { cards: [{ open: false }, { open: false }], mid: true, towerRows: towerRowsShown({ rows, open: false }), feedOpen: false };
  const oneCard = { ...folded, cards: [{ open: true }, { open: false }] };

  HUD.layout.target.viewports.forEach(([w, h]) => {
    it(`${w}×${h}: ≥ ${HUD.layout.target.freeFolded * 100} % free folded and ≥ ${HUD.layout.target.freeOneCard * 100} % with one card`, () => {
      const zonesFolded = hudZonesOf({ w, h }, folded);
      const zonesOne = hudZonesOf({ w, h }, oneCard);
      expect(zonesFolded.zoned).toBe(true);
      expect(freeShareOf(rectsOf(zonesFolded), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeFolded);
      expect(freeShareOf(rectsOf(zonesOne), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeOneCard);
      // With the tower and the radio open too, the picture still shows through.
      const all = hudZonesOf({ w, h }, { ...oneCard, towerRows: rows.length, feedOpen: true });
      expect(freeShareOf(rectsOf(all), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeOneCard);
    });

    it(`${w}×${h}: no two blocks overlap and every block is inside the window`, () => {
      const rects = rectsOf(hudZonesOf({ w, h }, { ...oneCard, towerRows: rows.length, feedOpen: true }));
      rects.forEach((rect) => {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(w + 1e-6);
        expect(rect.y + rect.h).toBeLessThanOrEqual(h + 1e-6);
      });
      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i];
          const b = rects[j];
          const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          expect(overlap).toBe(false);
        }
      }
    });
  });

  it("each block keeps to its maximum share of the window (hud.json layout.blocks)", () => {
    const [w, h] = [1280, 720];
    const { rects } = hudZonesOf({ w, h }, { ...oneCard, towerRows: rows.length, feedOpen: true });
    const B = HUD.layout.blocks;
    expect(rects.tower.h).toBeLessThanOrEqual((B.tower.maxHeightPct / 100) * h + 1e-6);
    expect(rects.status.w).toBeLessThanOrEqual((B.status.maxWidthPct / 100) * w + 1e-6);
    expect(rects.play.w).toBeLessThanOrEqual((B.play.maxWidthPct / 100) * w + 1e-6);
    expect(rects.play.h).toBe(B.play.heightPx);
    rects.cards.forEach((card) => expect(card.h).toBeLessThanOrEqual((B.cards.openMaxHeightPct / 100) * h + 1e-6));
    expect(rects.cards[1].h).toBe(B.cards.foldedHeightPx);
  });

  it("below the minimum window there are no zones (the stacked layout of always)", () => {
    expect(hudZonesOf({ w: 1024, h: 768 }, folded).zoned).toBe(false);
    expect(zoneStyleOf({ zoned: false })).toEqual({});
    expect(zoneStyleOf(hudZonesOf({ w: 1280, h: 720 }, folded))).toHaveProperty("--z-card1-h", `${HUD.layout.blocks.cards.foldedHeightPx}px`);
  });
});
