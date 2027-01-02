/**
 * VIEW-01 (F1M24-CHINA §2.5; RF-3D-04, RNF-09, RNF-07, RF-WKD-07): the live HUD by zones.
 *
 * The capture of OverCut in China 2013 (1280×720) left under a quarter of the picture free: the site
 * header, the GP stepper, a two-row playback bar and two 250 px driver cards on top of a full-height
 * tower and side column. Here each block has its zone over the picture - the tower top left, the
 * playback bar top centre on one row, the conditions top right, the map (and the radio, opened on
 * demand) bottom right, your driver cards bottom left and right, folding to one line - with its
 * maximum size from data/balance/hud.json layout, in % of the viewport where the picture matters and
 * in px where the type does.
 *
 *   hudZonesOf(viewport, state)   the rectangle of every block, or { zoned: false } below
 *                                 layout.minViewportPx (the stacked layout of always)
 *   freeShareOf(rects, viewport)  the share of a grid of points (layout.target.grid) that no block
 *                                 covers: the unit twin of the Playwright check with elementsFromPoint
 *   zoneStyleOf(zones)            the CSS custom properties components/styles/hudZones.css reads
 *   cardOpenOf(...)               whether a driver card is open (folded to one line otherwise)
 *
 * Pure functions; the view calls them on every repaint. Nothing here touches the engine (RNF-05).
 */

import HUD from "../data/balance/hud.json";

export const LAYOUT = HUD.layout;

const pct = (value, of) => (value / 100) * of;

/**
 * The rectangles ({ x, y, w, h } in px from the top left) of the live HUD's blocks at viewport
 * `{ w, h }`. `state`: `cards` - one `{ open }` per driver card; `mid` - the team-orders box between
 * them is there; `towerRows` - rows the tower shows now (all when open, layout.blocks.tower.foldedRows
 * and yours when folded); `towerFlag` / `towerModes` - the tower shows its flag line / its mode picker;
 * `feedOpen` - the radio is open under the map; `map` - the map is drawn (not in the map view);
 * `centre` - "telemetry" (the onboard band) or "plate" (the lower third) along the bottom, or none; `centrePlate` - the
 * lower third over the onboard band too (INC-6: an onboard shot names its driver);
 * `radio` - the team radio plate is up (hud.json broadcast); `flag` - race control's flag graphic is up
 * (FLAG-HUD, hud.json flagBanner.layout): top centre under the playback bar, between the tower and the conditions.
 */
export const hudZonesOf = ({ w, h: fullHeight }, state = {}, layout = LAYOUT, broadcast = HUD.broadcast, flagSpec = HUD.flagBanner?.layout) => {
  const min = layout.minViewportPx;
  if (!(w >= min.w && fullHeight >= min.h)) return { zoned: false, w, h: fullHeight, rects: null };
  const h = fullHeight - (state.stripHeight || 0);
  const { cards = [], mid = false, towerRows = layout.blocks.tower.foldedRows, towerFlag = true, towerModes = true, feedOpen = layout.blocks.side.feedOpen, map = true } = state;
  const g = layout.gapPx;
  // HUD-R2: the blocks sit flush on the window's edges (edgePx, 0: a broadcast frame, not floating boxes); gapPx is
  // the room between two blocks.
  const e = Number.isFinite(layout.edgePx) ? layout.edgePx : g;
  const B = layout.blocks;

  const tower = { x: e, y: e, w: B.tower.widthPx, h: 0 };
  const towerFull = B.tower.headPx + (towerFlag ? B.tower.flagPx : 0) + (towerModes ? B.tower.modesPx : 0) + towerRows * B.tower.rowPx + B.tower.morePx;
  tower.h = Math.min(pct(B.tower.maxHeightPct, h), towerFull);

  const statusW = pct(B.status.maxWidthPct, w);
  const status = { x: w - e - statusW, y: e, w: statusW, h: B.status.heightPx };

  // The playback bar on one row, centred in what the tower and the conditions leave at the top.
  const playFrom = tower.x + tower.w + g;
  const playTo = status.x - g;
  const playW = Math.max(0, Math.min(pct(B.play.maxWidthPct, w), playTo - playFrom));
  const play = { x: playFrom + (playTo - playFrom - playW) / 2, y: e, w: playW, h: B.play.heightPx };

  const sideH = (map ? B.side.mapHeightPx : state.radioAccess ? broadcast.radio.toggleHeightPx : 0)
    + (feedOpen ? pct(B.side.feedHeightPct, h) + (map ? g : 0) : 0);
  const side = { x: w - e - B.side.widthPx, y: h - e - sideH, w: B.side.widthPx, h: sideH };

  // Your cards along the bottom, between the left edge and the side column: the first on the left,
  // the second on the right, the team orders between them. An open card never climbs into the tower.
  const rowFrom = e;
  const rowTo = side.x - g;
  const cardW = Math.min(B.cards.maxWidthPx, pct(B.cards.widthPct, w), (rowTo - rowFrom - (mid ? B.cards.midWidthPx + 2 * g : g)) / Math.max(1, Math.min(2, cards.length)));
  const cardRects = cards.slice(0, 2).map((card, index) => {
    const x = index === 0 ? rowFrom : rowTo - cardW;
    const underTower = x < tower.x + tower.w && x + cardW > tower.x;
    const room = underTower ? h - e - (tower.y + tower.h + g) : h - 2 * e;
    const tall = card.open ? Math.min(pct(B.cards.openMaxHeightPct, h), room) : B.cards.foldedHeightPx;
    const height = Math.max(B.cards.foldedHeightPx, tall);
    return { x, y: h - e - height, w: cardW, h: height };
  });
  const midRect = mid && cardRects.length > 1
    ? { x: (cardRects[0].x + cardRects[0].w + cardRects[1].x - B.cards.midWidthPx) / 2, y: h - e - B.cards.midHeightPx, w: B.cards.midWidthPx, h: B.cards.midHeightPx }
    : null;

  // The broadcast plates (hud.json broadcast; components/BroadcastHud.js): the onboard band or the
  // lower third centred along the bottom, over the team orders and the folded cards; the radio over the
  // map. Each moves clear of an open card (up for the radio, sideways for the centre one).
  const solid = [tower, status, play, sideH > 0 ? side : null, midRect, ...cardRects].filter(Boolean);
  const firstHit = (rect) => solid.find((other) => rect.x < other.x + other.w && rect.x + rect.w > other.x && rect.y < other.y + other.h && rect.y + rect.h > other.y) || null;
  const hits = (rect) => Boolean(firstHit(rect));
  let centre = null;
  // HUD-PIT HP-1 (§2.2): the onboard band's size is hud.json broadcast.telemetry.layout (three modules, 560 px).
  // INC-6 (HUD-R2 open item «sin rótulo inferior en los planos a bordo»): on an onboard the lower third rides over the
  // band (`centrePlate`): one zone, the band's width, the plate's height and a gap more.
  const bandSpec = broadcast.telemetry.layout;
  const centreSpec = state.centre === "title" ? { widthPx: 532, heightPx: 194 } :
    state.centre === "telemetry"
      ? state.centrePlate
        ? { widthPx: Math.max(bandSpec.widthPx, broadcast.plate.widthPx), heightPx: bandSpec.heightPx + g + broadcast.plate.heightPx }
        : bandSpec
      : state.centre === "plate"
        ? broadcast.plate
        : null;
  if (centreSpec) {
    const cw = Math.min(centreSpec.widthPx, w - 2 * g);
    const floor = Math.min(midRect ? midRect.y : h - e, ...cardRects.map((rect) => rect.y + rect.h - B.cards.foldedHeightPx)) - g;
    centre = { x: (w - cw) / 2, y: floor - centreSpec.heightPx, w: cw, h: centreSpec.heightPx };
    if (hits(centre)) {
      const open = cardRects.filter((rect) => rect.h > B.cards.foldedHeightPx);
      const left = Math.max(g, ...open.filter((rect) => rect.x + rect.w / 2 < w / 2).map((rect) => rect.x + rect.w + g));
      // HUD-PIT HP-1: moving sideways, the (wider) onboard band stops short of the radio's column.
      const radioLeft = state.radio ? w - e - Math.min(B.side.widthPx, broadcast.radio.widthPx) - g : w - e;
      const right = Math.min(w - g, radioLeft, ...open.filter((rect) => rect.x + rect.w / 2 >= w / 2).map((rect) => rect.x - g));
      centre.w = Math.max(0, Math.min(cw, right - left));
      centre.x = Math.min(Math.max(centre.x, left), right - centre.w);
      // RF-WKD-03. With both run cards open there may be barely enough
      // room between them for a single time. Use the clear row above
      // the cards, outside the tower, for the complete split comparison.
      if ((state.quali || state.centre === "title") && centre.w < B.cards.maxWidthPx && open.length) {
        const y = Math.min(...open.map((rect) => rect.y)) - g - centre.h;
        const x0 = tower.x + tower.w + g;
        const x1 = sideH && side.y < y + centre.h ? side.x - g : w - g;
        const width = Math.min(cw, x1 - x0);
        const above = { x: Math.max(x0, Math.min((w - width) / 2, x1 - width)), y, w: width, h: centre.h };
        if (width > centre.w && y > play.y + play.h && !hits(above)) centre = above;
      }
    }
  }
  // HUD-PIT HP-1: the wider onboard band can reach under the radio's column at 1280 px - the radio climbs over it.
  if (centre && centre.w > 0) solid.push(centre);
  let radio = null;

  // FLAG-HUD: the flag graphic under the playback bar, in the span the tower and the conditions leave free; never
  // at the bottom, where the onboard band and the driver cards live.
  let flag = null;
  if (state.flag && flagSpec) {
    const from = tower.x + tower.w + g;
    const to = status.x - g;
    const fw = Math.max(0, Math.min(flagSpec.widthPx, to - from));
    flag = fw > 0 ? { x: from + (to - from - fw) / 2, y: play.y + play.h + g, w: fw, h: flagSpec.heightPx } : null;
  }

  if (state.radio || state.radioChat) {
    const spec = broadcast.radio;
    const right = w - e;
    const floor = sideH ? side.y : h - e;
    // Keep the map and cards accessible. Use the narrow side column on short screens.
    const compact = !state.radioChat && spec.widthPx > status.w;
    const liveHeight = compact ? spec.compactHeightPx : spec.heightPx;
    for (const width of [compact ? spec.compactWidthPx : spec.widthPx, B.side.widthPx]) {
      const x = right - width;
      const top = Math.max(status.y + status.h, flag && flag.x + flag.w > x ? flag.y + flag.h : 0) + g;
      const bottom = Math.min(floor, ...[centre, midRect, ...cardRects].filter((r) => r && r.x + r.w > x).map((r) => r.y)) - g;
      const height = Math.min(bottom - top, state.radioChat ? spec.chatHeightPx : liveHeight);
      if (height < liveHeight || (state.radioChat && width > B.side.widthPx && height < 2 * liveHeight)) continue;
      radio = { x, y: bottom - height, w: width, h: height };
      break;
    }
  }
  return { zoned: true, w, h, rects: { tower, status, play, side: sideH > 0 ? side : null, cards: cardRects, mid: midRect, centre, radio, flag } };
};

/** Every block's rectangle in a flat list (the empty ones left out). */
export const rectsOf = (zones) => {
  if (!zones?.rects) return [];
  const { tower, status, play, side, cards, mid, centre, radio, flag } = zones.rects;
  return [tower, status, play, side, mid, centre, radio, flag, ...(cards || [])].filter((rect) => rect && rect.w > 0 && rect.h > 0);
};

/**
 * The share of the picture no block covers, sampled at the centres of a `cols × rows` grid
 * (layout.target.grid) - what the Playwright check reads with document.elementsFromPoint.
 */
export const freeShareOf = (rects, { w, h }, grid = LAYOUT.target.grid) => {
  const [cols, rows] = grid;
  let free = 0;
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const px = ((i + 0.5) / cols) * w;
      const py = ((j + 0.5) / rows) * h;
      if (!rects.some((rect) => px >= rect.x && px < rect.x + rect.w && py >= rect.y && py < rect.y + rect.h)) free += 1;
    }
  }
  return free / (cols * rows);
};

const px = (value) => `${Math.round(value * 10) / 10}px`;

/** The zones as CSS custom properties (components/styles/hudZones.css). Empty when not zoned. */
export const zoneStyleOf = (zones) => {
  if (!zones?.zoned) return {};
  const style = {};
  const put = (name, rect) => {
    if (!rect) return;
    style[`--z-${name}-x`] = px(rect.x);
    style[`--z-${name}-y`] = px(rect.y);
    style[`--z-${name}-w`] = px(rect.w);
    style[`--z-${name}-h`] = px(rect.h);
  };
  const { tower, status, play, side, cards, mid, centre, radio, flag } = zones.rects;
  put("centre", centre);
  put("radio", radio);
  put("flag", flag);
  put("tower", tower);
  put("status", status);
  put("play", play);
  put("side", side);
  put("mid", mid);
  (cards || []).forEach((rect, index) => put(`card${index}`, rect));
  style["--z-tower-row"] = px(LAYOUT.blocks.tower.rowPx);
  style["--z-gap"] = px(LAYOUT.gapPx);
  return style;
};

/**
 * HUD-PIT HP-2: the key of the viewer's fold of card `id` - its id, or `<context>|<id>` while a layout.cards.foldIn
 * context (an onboard camera, a replay on air) holds the cards folded.
 */
export const foldKeyOf = (id, foldContext = null, layout = LAYOUT) => (foldContext && (layout.cards.foldIn || []).includes(foldContext) ? `${foldContext}|${id}` : id);

/**
 * Whether driver card `id` is open: the viewer's own fold if there is one, else layout.cards.defaultOpen
 * (focus = the car you follow, if it is yours; none; all). In a session, a car in its garage has its card
 * open (layout.cards.openInGarage: the run is prepared there). Not zoned (the stacked layout), every card is open.
 */
export const cardOpenOf = ({ id, zoned, folds = {}, focusId = null, userIds = [], inGarage = false, foldContext = null, layout = LAYOUT }) => {
  if (!zoned || !layout.cards.foldable) return true;
  // HUD-PIT HP-2 (§3.2 «Plegado», layout.cards.foldIn): on an onboard camera and while a replay is on air the cards
  // fold to their title and head; the viewer's own fold there is kept apart (foldKeyOf), so leaving gives the old back.
  if (foldContext && (layout.cards.foldIn || []).includes(foldContext)) {
    const own = folds[foldKeyOf(id, foldContext, layout)];
    return own === undefined ? false : !own;
  }
  if (folds[id] === undefined && inGarage && layout.cards.openInGarage) return true;
  if (folds[id] !== undefined) return !folds[id];
  if (layout.cards.defaultOpen === "all") return true;
  if (layout.cards.defaultOpen === "none") return false;
  const followed = userIds.includes(focusId) ? focusId : userIds[0];
  return id === followed;
};

/** The rows the tower shows folded: the first layout.blocks.tower.foldedRows, plus your cars and the one you follow. */
export const towerRowsShown = ({ rows, open, layout = LAYOUT }) => {
  if (open) return rows.length;
  const first = layout.blocks.tower.foldedRows;
  return rows.filter((row, index) => index < first || row.flags?.user || row.flags?.focus).length;
};
