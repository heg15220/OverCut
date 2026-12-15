/**
 * RF-SIM-03, RF-3D-02/05/06, RNF-02/07. Private Blender fleet, one supplier
 * per season/chassis. All measurements also drive tools/assets/formula/rubber.py.
 * The Manager still owns the compound, its changes and the shared band material.
 */
import SPEC from "../data/balance/formula-tyres.json";

export const periodTyre = (supplier, year, compound, marking) => {
  const row = SPEC.editions.find((e) => e.supplier === supplier && year >= e.from && year <= e.to);
  if (!row) return null;
  const rain = compound === "wet" || compound === "inter";
  const labels = rain && year >= 2012 ? row.labels.map((text) => text === "P ZERO" ? SPEC.wetLabel : text) : row.labels;
  const letters = row.ink || row.inks?.[compound] || marking.letters;
  const band = row.kind === "first" ? null : row.ink ? marking.band : letters;
  return { row, labels, letters, band, key: [row.supplier, row.from, labels[1], letters, band].join("/") };
};

const RAD = Math.PI / 180;
const RUBBER = "#202126";
const radial = (a, r) => [Math.sin(a * RAD) * r, -Math.cos(a * RAD) * r];

// Subdivide long edges of the letter strokes, otherwise they form chords.
function polygon(ctx, points, ink) {
  ctx.fillStyle = ink;
  ctx.beginPath();
  points.forEach(([a, r], j) => {
    const [u, v] = points[(j || points.length) - 1];
    const n = Math.max(1, Math.ceil(Math.abs(u - a) / 1.6));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const p = radial(u + (a - u) * t, v + (r - v) * t);
      if (i || j) ctx.lineTo(...p);
      else ctx.moveTo(...p);
    }
  });
  ctx.closePath();
  ctx.fill();
}

function legend(ctx, text, center, span, height, ink) {
  const from = center - span / 2;
  const mark = SPEC.wordmarks[text];
  for (const path of mark) {
    const points = [];
    const cutout = path[0] < 0;
    for (let i = cutout ? 1 : 0; i < path.length; i += 2) {
      points.push([from + path[i] * span / 1000, SPEC.radius + height * (0.5 - path[i + 1] / 100)]);
    }
    polygon(ctx, points, cutout ? RUBBER : ink);
  }
}

// Rendered only once per style/compound. Both faces use the same material.
export function drawPeriodTyre(ctx, size, { row, labels, letters, band }) {
  const half = size / 2;
  const arc = (start, end, r, h, color) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, (start - 90) * RAD, (end - 90) * RAD);
    ctx.strokeStyle = color;
    ctx.lineWidth = h;
    ctx.stroke();
  };
  ctx.save();
  ctx.fillStyle = RUBBER;
  ctx.fillRect(0, 0, size, size);
  ctx.translate(half, half);
  ctx.scale(half, half);
  for (const [radius, width, tone] of [[.625, .009, "#121317"], [.636, .005, "#37383b"], [.923, .004, "#303236"],
    [.94, .008, "#141519"], [.953, .006, "#353539"], [.975, .021, "#292a2e"]]) arc(0, 360, radius, width, tone);
  for (let i = 0; i < 120; i++) arc(i * 3, i * 3 + .4, .948, i % 10 ? .015 : .026, "#24262a");
  for (const angle of [0, 180]) {
    for (let j = 0; j < 25; j++) {
      const a = angle + 72 + j * .26;
      arc(a, a + (j % 3 ? .13 : .22), .685, .026, "#a4a39c");
    }
    for (const r of [.009, .004]) {
      ctx.beginPath();
      ctx.arc(...radial(angle + 110, .68), r, 0, 2 * Math.PI);
      ctx.fillStyle = r > .005 ? "#aca799" : "#313338";
      ctx.fill();
    }
  }
  const spans = labels.map((text, i) => text === SPEC.wetLabel ? 78 : row.span[i]);
  labels.forEach((text, i) => {
    const center = 180 * i;
    const hi = center + spans[i] / 2;
    const next = center + 180 - spans[1 - i] / 2;
    legend(ctx, text, center, spans[i], row.height, letters);
    if (row.kind === "ring" && band) {
      const { gapDeg, radius, width } = SPEC.ring;
      arc(hi + gapDeg, next - gapDeg, radius, width, band);
    }
    if (row.kind === "flag" && band) {
      const { gapDeg, height, cells } = SPEC.chequers;
      const start = hi + gapDeg;
      const step = (next - gapDeg - start) / cells;
      for (let j = 0; j < cells; j++) {
        const h = height * (1 - .83 * j / cells);
        arc(start + step * j, start + step * (j + .969), SPEC.radius + h * (j % 2 ? .25 : -.25), h * .5, band);
      }
    }
  });
  if (row.kind === "potenza" && band) arc(0, 360, .912, .029, band);
  ctx.restore();
}
