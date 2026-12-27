/**
 * A clear silhouette of each design of each part, with the proportions of its era (RF-CAR-06, RF-DEV-01): noses from
 * above, wings from the front, sidepods and engine cover from the side. They follow the shapes of the car itself
 * (tools/assets/formula/ownteam_eras.json). The names live in texts.js.
 */
import React from "react";
import { eraIdFor } from "../../engine/ownTeam/brand";

const INK = "#0c1017";

/** Wing spans, heights and noses that changed with the rules (SRS §6.2). */
const ERA = {
  e1976: { front: 62, frontY: 40, rear: 34, rearH: 12, rearY: 22, old: true },
  e1983: { front: 60, frontY: 42, rear: 32, rearH: 20, rearY: 14, old: true },
  e1989: { front: 56, frontY: 42, rear: 32, rearH: 20, rearY: 14 },
  e1994: { front: 54, frontY: 42, rear: 32, rearH: 20, rearY: 14 },
  e1998: { front: 52, frontY: 42, rear: 32, rearH: 22, rearY: 12 },
  e2009: { front: 66, frontY: 42, rear: 25, rearH: 24, rearY: 8 },
  e2014: { front: 60, frontY: 42, rear: 25, rearH: 20, rearY: 10 },
  e2017: { front: 70, frontY: 42, rear: 34, rearH: 18, rearY: 16 },
  e2022: { front: 72, frontY: 42, rear: 34, rearH: 18, rearY: 14 },
  e2026: { front: 66, frontY: 42, rear: 32, rearH: 18, rearY: 14 },
};

const NOSES = {
  a: { d: "M20 30Q20 22 32 21L140 12V48L32 39Q20 38 20 30Z", line: "M40 30H140" },
  b: { d: "M20 30Q19 16 34 15L70 14L140 12V48L70 46L34 45Q19 44 20 30Z", line: "M38 30H140" },
  c: { d: "M8 30Q10 26 22 25.5L88 22L140 13V47L88 38L22 34.5Q10 34 8 30Z", line: "M28 30H140" },
};
// The nose points right in these two.
const PODS = {
  a: "M124 16L112 14Q92 15 70 26Q48 37 16 41V46H104L122 38Z",
  b: "M124 14L112 13Q80 14 52 21Q34 26 16 33V40Q46 41 74 37Q92 33 108 27L124 25Z",
  c: "M128 15L116 13H78Q50 15 36 25Q26 34 16 38V46H108L128 40Z",
};
const COVERS = {
  a: { d: "M12 50L20 43Q52 37 80 26L98 14Q108 10 114 16L122 34L146 38V50Z" },
  b: { d: "M12 50L20 43Q52 38 80 28L98 15Q108 10 114 16L122 34L146 38V50Z", fin: "M20 46L23 17Q60 13 98 13L82 30Q52 40 20 46Z" },
  c: { d: "M12 50L18 36Q44 26 72 16L94 9Q110 7 116 14L124 34L146 38V50Z" },
};

const frontWing = (variant, era, color, trim) => {
  const { front: w, frontY: y, old } = era;
  // What tells them apart is how the flaps load the span: even, high at the tips, or low at the tips.
  const [root, tip] = { a: [9, 11], b: [6, 19], c: [15, 4] }[variant];
  const plane = `M${80 - w} ${y + 1}Q${80 - w * 0.5} ${y - 3} 62 ${y}H98Q${80 + w * 0.5} ${y - 3} ${80 + w} ${y + 1}V${y + 6}H${80 - w}Z`;
  const flap = [-1, 1].map((side) => {
    const [out, mid, inn] = [80 + side * w, 80 + side * w * 0.55, 80 + side * 15];
    return `M${out} ${y - tip}Q${mid} ${y - (root + tip) / 2 - 2} ${inn} ${y - root}V${y - 1}Q${mid} ${y - 4} ${out} ${y}Z`;
  });
  const slats = old ? [] : [-1, 1].map((side) => `M${80 + side * w} ${y - tip * 0.5}Q${80 + side * w * 0.55} ${y - (root + tip) * 0.25 - 3} ${80 + side * 15} ${y - root * 0.5}`);
  const tall = { a: 18, b: 22, c: 12 }[variant];
  return (
    <>
      <path d={old ? "M56 47L64 20Q80 14 96 20L104 47Z" : "M66 34Q68 12 80 12T94 34L88 38H72Z"} fill={INK} stroke="#4b5a70" />
      <path d={plane} fill={color} />{flap.map((d) => <path key={d} d={d} fill={trim} />)}{slats.map((d) => <path key={d} d={d} stroke={INK} strokeWidth="1.4" fill="none" />)}
      <path d={`M${80 - w - 3} ${y - tall}H${80 - w + 1}V${y + 9}H${80 - w - 3}ZM${80 + w - 1} ${y - tall}H${80 + w + 3}V${y + 9}H${80 + w - 1}Z`} fill={color} />
    </>
  );
};

const rearWing = (variant, era, color, trim) => {
  const { rear: r, rearH: h, rearY: y, old } = era;
  const w = r * 1.45;
  const [l, x] = [80 - w, 80 + w];
  const plane = {
    a: `M${l} ${y}H${x}V${y + 7}H${l}Z`,
    b: `M${l} ${y}H${x}V${y + 4}Q80 ${y + 17} ${l} ${y + 4}Z`,
    c: `M${l} ${y + 3}Q80 ${y - 3} ${x} ${y + 3}V${y + 6}Q80 ${y + 1} ${l} ${y + 6}Z`,
  }[variant];
  return (
    <>
      <path d={variant === "a" ? `M77 ${y + 6}H83V56H77Z` : `M66 ${y + 6}H70L74 56H69ZM90 ${y + 6}H94L91 56H86Z`} fill={INK} stroke="#4b5a70" />
      <path d={plane} fill={color} />
      {!old && <path d={`M${l} ${y + h}H${x}V${y + h + 3}H${l}Z`} fill={trim} />}
      <path d={`M${l - 4} ${y - 4}H${l}V${y + h + 8}${variant === "b" ? `Q${l - 2} ${y + h + 10} ${l - 4} ${y + h + 4}` : `H${l - 4}`}ZM${x} ${y - 4}H${x + 4}V${y + h + 8}H${x}Z`} fill={trim} />
    </>
  );
};

export const PartShape = ({ part, variant, year, color, trim }) => {
  const era = ERA[eraIdFor(year)];
  return (
    <svg viewBox="0 0 160 60" className="mt-part" aria-hidden="true">
      {part === "nose" && <><path d={NOSES[variant].d} fill={color} /><path d={NOSES[variant].line} stroke={trim} strokeWidth="2.5" fill="none" /></>}
      {part === "sidepods" && <><path d="M12 50V44L40 34L92 12L112 8L152 26V50Z" fill={INK} stroke="#4b5a70" /><path d="M8 47H150V51H8Z" fill={trim} /><path d={PODS[variant]} fill={color} /><path d="M121 18L127 17V29L121 31Z" fill={INK} /></>}
      {part === "cover" && <>{COVERS[variant].fin && <path d={COVERS[variant].fin} fill={trim} />}<path d={COVERS[variant].d} fill={color} /><path d="M109 15L114 15L120 28H115Z" fill={INK} /><path d="M126 36Q134 26 146 38Z" fill={INK} /></>}
      {part === "frontWing" && frontWing(variant, era, color, trim)}
      {part === "rearWing" && rearWing(variant, era, color, trim)}
    </svg>
  );
};
