/** RF-3D-05. A side elevation using the car's own material artwork and era. */
import React, { useEffect, useRef } from "react";
import { FIGURE, pickDesign } from "../../three/assets/helmetPick";
import { paintDesign, painterFrame } from "../../three/assets/helmetPainter";

const shell = "M8 53 Q4 27 24 13 C38 3 65 3 79 12 Q89 17 94 31 L99 34 95 39 96 53 104 70 Q104 74 99 75 L62 77 Q39 72 17 69 L13 63 8 62Z";

const draw = (g, design) => {
  g.setTransform(3, 0, 0, 3, 0, 0);
  g.clearRect(0, 0, 112, 84);
  const shape = (path, fill, stroke, width = 1) => {
    const p = new Path2D(path);
    if (fill) { g.fillStyle = fill; g.fill(p); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(p); }
  };
  const gradient = (paint, stops) => {
    stops.forEach(([at, colour]) => paint.addColorStop(at, colour));
    return paint;
  };
  shape(shell, design.base, "#070e17", 4);
  g.save();
  g.clip(new Path2D(shell));
  // u=0 faces the nose. Crop the left side of the UV wrap into the silhouette.
  g.save();
  g.translate(104, 5);
  g.scale(-1, 1);
  paintDesign(g, design, painterFrame(194, 73, 1));
  g.restore();
  shape(shell, gradient(g.createRadialGradient(64, 18, 5, 65, 24, 63), [
    [0, "#ffffff66"], [0.37, "#ffffff09"], [0.7, "#070d220a"], [1, "#060b20bd"],
  ]));
  shape("M10 59 Q48 61 86 74 L113 72 102 82 0 78Z", "#07101d77");
  shape("M20 20 Q47 -1 76 12 Q45 8 20 24Z", "#ffffff8c");
  shape("M19 30 Q36 10 69 14 Q42 13 19 30", "#fff9");
  shape("M62 7 L79 9 90 19 70 13Z", "#0c1220a0");
  shape("M63 30 Q81 28 99 30 L99 53 91 56 Q68 55 57 45 Q52 38 63 30Z",
    gradient(g.createLinearGradient(81, 30, 85, 55), [[0, "#0b1325"], [0.29, FIGURE.painter.visorTints[design.visorTint] || "#35445b"], [0.48, "#81a4bb"], [0.58, "#273448"], [1, "#090f19"]]), "#0a101c", 2);
  shape("M62 30 Q81 27 99 30 L99 35 Q79 33 60 36Z", design.visorStrip || design.base);
  shape("M80 36 L90 35 82 50 76 49Z", "#fffffe3b");
  shape("M55 38a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", "#1a2433", "#bec7ce", 1.2);
  shape("M58 39 L62 37", null, "#8f9eae", 1.4);
  shape("M93 60 L103 59 103 63 95 64Z M94 66 L104 65 104 68 96 69Z", "#080e18");
  shape("M77 57 Q85 59 88 71 L84 72 Q84 63 77 57", "#ffffff77");
  shape("M10 66 Q62 76 107 72 L108 84H8Z", "#09111e");
  g.restore();
  shape(shell, null, "#ffffff73", 0.9);
};

export default function HelmetProfile({ id, driver, year, grandPrixId, round, calendar }) {
  const ref = useRef(null);
  const { driverId, teamId, color, color2, brand, teamShort } = driver || {};
  useEffect(() => {
    if (typeof Path2D === "undefined") return;
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const { design } = pickDesign({ driverId: driverId ?? id, year, grandPrixId, round, calendar, team: { id: teamId, color, color2, brand, short: teamShort } });
    draw(g, design);
  }, [id, driverId, teamId, color, color2, brand, teamShort, year, grandPrixId, round, calendar]);
  return <canvas className="mn-replay__helmet" data-testid="replay-helmet" ref={ref} width={336} height={252} aria-hidden="true" />;
}
