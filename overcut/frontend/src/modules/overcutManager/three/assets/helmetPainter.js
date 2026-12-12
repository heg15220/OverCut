/** Shared UV artwork for the 3D shell and the broadcast side view (RF-3D-05). */
import { FIGURE } from "./helmetPick";

const P = FIGURE.painter;
const PROC = FIGURE.procedural;

// ------------------------------------------------------------------ painting a design

/** The canvas coordinates of the contract's (u, v) on the primitive shell's texture. */
export const painterFrame = (width, height, share = PROC.shellThetaShare) => ({
  x: (u) => u * width,
  y: (v) => (1 - (1 - share + v * share)) * height,
  width,
  height,
  share,
});

/** Fill u0..u1 (wrapping round the seam) x v0..v1. */
const fillUV = (g, f, u0, u1, v0, v1) => {
  const lo = Math.min(v0, v1);
  const hi = Math.max(v0, v1);
  if (hi <= lo) return;
  const span = u1 - u0;
  if (span <= 0) return;
  const rect = (a, b) => g.fillRect(f.x(a), f.y(hi), f.x(b) - f.x(a), f.y(lo) - f.y(hi));
  if (span >= 1) {
    rect(0, 1);
    return;
  }
  const a = ((u0 % 1) + 1) % 1;
  const b = a + span;
  if (b <= 1) rect(a, b);
  else {
    rect(a, 1);
    rect(0, b - 1);
  }
};


/** A layer's zone (driver-figure.json painter.zones); `side` with mirror false is the left side only. */
export const zoneOf = (layer) => {
  const name = layer.zone || "all";
  if (name === "side" && layer.params?.mirror === false) return P.zones.sideLeft;
  return P.zones[name] || P.zones.all;
};

const fillZoneBand = (g, f, zone, v0, v1) => {
  const lo = Math.max(zone.v[0], v0);
  const hi = Math.min(zone.v[1], v1);
  zone.u.forEach(([a, b]) => fillUV(g, f, a, b, lo, hi));
};

const polygon = (g, f, points) => {
  g.beginPath();
  points.forEach(([u, v], index) => (index ? g.lineTo(f.x(u), f.y(v)) : g.moveTo(f.x(u), f.y(v))));
  g.closePath();
  g.fill();
};

const star = (g, f, u, v, size) => {
  const r = size / 2;
  // In u the shell is about share/2 as long per unit as it is tall in v: keep the star round on the shell.
  const ku = f.share / 2;
  const points = [];
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const scale = k % 2 ? 0.45 : 1;
    points.push([u + Math.cos(a) * r * scale * ku, v - Math.sin(a) * r * scale]);
  }
  polygon(g, f, points);
};

/** The side spans of a "from the front backwards" shape: the left side, and its mirror on the right. */
const sideSpans = (layer, length, start = 0.02) => {
  const end = Math.min(0.5, start + length);
  const left = [start, end];
  return layer.params?.mirror === false || (layer.zone && layer.zone !== "side") ? [left] : [left, [1 - end, 1 - start]];
};

const text = (g, f, value, u, v, size, color) => {
  const px = Math.max(6, size * f.share * f.height);
  g.fillStyle = color;
  g.font = `900 ${Math.round(px)}px Arial, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(value), f.x(u), f.y(v));
};

/**
 * Paint a design's facts on a 2D context (any object with the CanvasRenderingContext2D calls used):
 * base, layers in order, chin, visor and visor strip. Logos are never in the data, so never drawn.
 */
export const paintDesign = (g, design, f) => {
  g.fillStyle = design.base;
  g.fillRect(0, 0, f.width, f.height);
  (design.layers || []).forEach((layer) => {
    const p = { ...P.defaults, ...(layer.params || {}) };
    const zone = zoneOf(layer);
    const color = layer.color;
    g.fillStyle = color;
    switch (layer.type) {
      case "band":
      case "ring": {
        fillZoneBand(g, f, zone, p.position - p.width / 2, p.position + p.width / 2);
        if (layer.color2) {
          const edge = p.width * 0.18;
          g.fillStyle = layer.color2;
          fillZoneBand(g, f, zone, p.position + p.width / 2 - edge, p.position + p.width / 2);
          fillZoneBand(g, f, zone, p.position - p.width / 2, p.position - p.width / 2 + edge);
        }
        break;
      }
      case "stripe": {
        const count = layer.params?.count || 1;
        const width = layer.params?.width ?? p.width / 4;
        for (let i = 0; i < count; i += 1) {
          const v = p.position - i * p.spacing;
          if (layer.zone === "side") {
            const slope = Math.tan((p.angle * Math.PI) / 180) * 2;
            sideSpans(layer, p.length).forEach(([a, b], index) => {
              // From the front backwards: the slope runs away from the front on both sides.
              const front = index === 0 ? a : b;
              const back = index === 0 ? b : a;
              const dv = slope * Math.abs(back - front);
              polygon(g, f, [[front, v + width / 2], [back, v + dv + width / 2], [back, v + dv - width / 2], [front, v - width / 2]]);
            });
          } else fillZoneBand(g, f, zone, v - width / 2, v + width / 2);
        }
        break;
      }
      case "crown":
        fillZoneBand(g, f, zone, p.position, 1);
        break;
      case "split":
        if (Math.abs(p.angle) >= 45) zone.u.length && fillUV(g, f, 0.25, 0.75, zone.v[0], zone.v[1]);
        else fillZoneBand(g, f, zone, p.position, 1);
        break;
      case "fade": {
        const grad = g.createLinearGradient(0, f.y(zone.v[0]), 0, f.y(zone.v[1]));
        grad.addColorStop(0, layer.color2 ? color : design.base);
        grad.addColorStop(1, layer.color2 || color);
        g.fillStyle = grad;
        fillZoneBand(g, f, zone, zone.v[0], zone.v[1]);
        break;
      }
      case "star":
        star(g, f, p.u, p.position, p.size);
        if (layer.zone === "side" && layer.params?.mirror !== false) star(g, f, 1 - p.u, p.position, p.size);
        break;
      case "stars": {
        const spans = zone.u;
        const total = spans.reduce((sum, [a, b]) => sum + (b - a), 0);
        for (let i = 0; i < p.count; i += 1) {
          let at = ((i + 0.5) / p.count) * total;
          const span = spans.find(([a, b]) => {
            if (at <= b - a) return true;
            at -= b - a;
            return false;
          }) || spans[0];
          star(g, f, span[0] + at, p.position, p.size);
        }
        break;
      }
      case "checker": {
        const dv = p.size;
        const du = (p.size * f.share) / 2;
        zone.u.forEach(([a, b]) => {
          for (let u = a, i = 0; u < b; u += du, i += 1) {
            for (let v = zone.v[0], j = 0; v < zone.v[1]; v += dv, j += 1) {
              if ((i + j) % 2 === 0) fillUV(g, f, u, Math.min(b, u + du), v, Math.min(zone.v[1], v + dv));
            }
          }
        });
        break;
      }
      case "dots": {
        const r = p.size / 2;
        const spans = zone.u;
        for (let i = 0; i < p.count; i += 1) {
          const [a, b] = spans[i % spans.length];
          const u = a + ((Math.floor(i / spans.length) + 0.5) / Math.ceil(p.count / spans.length)) * (b - a);
          g.beginPath();
          g.ellipse(f.x(u), f.y(p.position), Math.max(1, f.x((r * f.share) / 2)), Math.max(1, (r * f.share * f.height)), 0, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
      case "chevron":
      case "arrow":
      case "flame": {
        const tips = layer.type === "flame" ? 3 : 1;
        sideSpans({ ...layer, zone: "side" }, Math.min(p.length, 0.35), 0.1).forEach(([a, b], index) => {
          const tip = index === 0 ? a : b;
          const back = index === 0 ? b : a;
          for (let k = 0; k < tips; k += 1) {
            const v = p.position - (k - (tips - 1) / 2) * p.width;
            polygon(g, f, [[tip, v], [back, v + p.width / 2], [back, v - p.width / 2]]);
          }
        });
        break;
      }
      case "halo": {
        const [u0, u1] = P.visor.u;
        const [v0, v1] = P.visor.v;
        const w = layer.params?.width ?? p.width / 3;
        fillUV(g, f, u0 - w, u1 + w, v1, v1 + w);
        fillUV(g, f, u0 - w, u1 + w, v0 - w, v0);
        fillUV(g, f, u0 - w, u0, v0, v1);
        fillUV(g, f, u1, u1 + w, v0, v1);
        break;
      }
      case "panel":
      case "flag": {
        const du = layer.params?.length ?? (p.size * f.share) / 2;
        const dv = layer.params?.width ?? p.size;
        const centres = layer.zone === "side" && layer.params?.mirror !== false ? [p.u, 1 - p.u] : layer.zone === "rear" ? [0.5] : [p.u];
        centres.forEach((u) => {
          fillUV(g, f, u - du / 2, u + du / 2, p.position - dv / 2, p.position + dv / 2);
          if (layer.type === "flag" && layer.color2) {
            g.fillStyle = layer.color2;
            fillUV(g, f, u - du / 2, u + du / 2, p.position - dv / 2, p.position);
            g.fillStyle = color;
          }
        });
        break;
      }
      case "number":
      case "text": {
        const centres = layer.zone === "side" && layer.params?.mirror !== false ? [p.u, 1 - p.u] : layer.zone === "rear" ? [0.5] : layer.zone === "front" ? [0] : [p.u];
        centres.forEach((u) => text(g, f, layer.params?.value ?? "", u, p.position, p.size, color));
        break;
      }
      default:
        // outline: a profile of the layer before; not drawn by the procedural painter.
        break;
    }
  });
  if (design.chin) {
    g.fillStyle = design.chin;
    const zone = P.zones.chin;
    zone.u.forEach(([a, b]) => fillUV(g, f, a, b, zone.v[0], zone.v[1]));
  }
  g.fillStyle = P.visorTints[design.visorTint || "smoke"] || P.visorTints.smoke;
  fillUV(g, f, P.visor.u[0], P.visor.u[1], P.visor.v[0], P.visor.v[1]);
  if (design.visorStrip) {
    g.fillStyle = design.visorStrip;
    fillUV(g, f, P.visor.u[0], P.visor.u[1], P.visorStripV[0], P.visorStripV[1]);
  }
};
