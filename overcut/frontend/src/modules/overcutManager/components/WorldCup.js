import React, { useId } from "react";

// A lathed cup with a brushed-metal spiral, a gold lip and an enamel OC crest.
// All the reflections are local vector shapes so the small timing bug and the
// honours screen stay crisp, including on a phone without a WebGL context.
const silver = [
  [0, "#161c26"], [.055, "#dce6ef"], [.12, "#595867"], [.2, "#f7e6bd"],
  [.23, "#fffcf1"], [.32, "#c8d4e4"], [.39, "#313a4b"], [.48, "#060e19"],
  [.55, "#ae9471"], [.56, "#fff9ec"], [.64, "#747d8d"], [.76, "#171b29"],
  [.83, "#617389"], [.9, "#fff7e7"], [.96, "#ddcca4"], [1, "#37363c"],
];
const gold = [
  [0, "#755025"], [.08, "#ffe4a0"], [.16, "#ae7332"], [.33, "#fff1bd"],
  [.49, "#d99431"], [.67, "#ffe68d"], [.74, "#fffce7"], [.95, "#a26e29"], [1, "#f8dc7a"],
];
const polish = [[0, "#e1c892"], [.09, "#343541"], [.36, "#0b111c"], [.77, "#677187"], [1, "#fff5db"]];

export default function WorldCup({ className = "" }) {
  const id = "cup" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const paint = key => "url(#" + id + key + ")";
  const steel = paint("a"), brass = paint("b"), dark = paint("c");
  return <svg viewBox="0 0 170 320" className={"oc-world-cup " + className} aria-hidden="true" focusable="false">
    <defs>
      {[silver, gold, polish].map((ramp, i) => <linearGradient key={i} id={id + "abc"[i]} x2={i === 2 ? 0 : 1} y2={i === 2 ? 1 : 0}>
        {ramp.map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
      </linearGradient>)}
      <radialGradient id={id + "glare"}><stop stopColor="#fff" /><stop offset=".18" stopColor="#ffedb9" stopOpacity=".84" /><stop offset="1" stopColor="#ffe993" stopOpacity="0" /></radialGradient>
    </defs>
    <ellipse cx="85" cy="304" rx="79" ry="12" fill="#030609" opacity=".8" />
    <path d="M17 287h136l4 14q-72 18-144 0z" fill="#0c101b" stroke="#797476" />
    <ellipse cx="85" cy="288" rx="68" ry="9" fill={dark} stroke={brass} />
    <path d="M30 284Q64 274 69 256L74 241H96L101 256Q106 274 140 284Q85 296 30 284Z" fill={steel} stroke="#bdb69c" />
    <path d="M46 282Q76 267 72 247L80 249 71 283Z M95 252Q99 274 117 285H100Z" fill="#070e19" opacity=".69" />
    {[282, 286, 298, 301].map((y, i) => <path key={y} d={i < 2 ? `M29 ${y}q56 12 112 0` : `M14 ${y}q71 15 142 0`} stroke={i % 2 ? brass : steel} fill="none" strokeWidth="2" />)}
    {Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${70 + i * 1.87} 251l${(i - 8) * 1.9} 20-6-4`} stroke={i % 2 ? "#e4d3a6" : "#121923"} fill="none" strokeWidth="1.45" />)}
    <ellipse cx="85" cy="252" rx="19" ry="4" fill={brass} />
    <path d="M17 24Q44 38 49 75Q57 157 64 232Q65 249 85 250Q105 249 106 232Q113 157 121 75Q126 38 153 24Z" fill={steel} stroke="#eadcbc" strokeWidth="1.15" />
    <path d="M22 26Q47 39 52 75L68 234L64 217Q56 93 47 61L34 36Z" fill="#fffae5" opacity=".8" />
    <path d="M32 27L57 29L70 63L77 238L65 92L58 65Z M138 30Q118 55 115 73L100 234L105 70L118 29Z" fill="#0b101b" opacity=".78" />
    <path d="M70 31L74 58L77 78L79 241L85 247L87 77L94 35Z" fill="#fffdf3" opacity=".56" />
    <path d="M37 33Q85 48 134 33L121 60Q84 76 48 60Z" fill={dark} opacity=".53" />
    <path d="M16 21Q84 5 154 21L154 27Q85 48 16 27Z" fill={steel} stroke={brass} strokeWidth="1.8" />
    <ellipse cx="85" cy="21" rx="70" ry="11" fill={dark} stroke={brass} strokeWidth="2.5" />
    <ellipse cx="85" cy="22" rx="62" ry="8" fill="#090e17" />
    <path d="M25 25Q94 39 148 24Q112 38 66 33Z" fill="#fff9db" />
    <path d="M49 66Q85 78 121 66M51 78Q85 89 119 78" stroke={brass} strokeWidth="3" fill="none" />
    <path d="M75 43L85 39L95 43V54L85 62L75 54Z" fill="#0b1930" stroke={brass} strokeWidth="1.8" />
    <path d="M78 53L83 46H87L82 53ZM84 53L89 46H93L88 53Z" fill="#ffcf4f" />
    {Array.from({ length: 14 }, (_, i) => {
      const w = 36 - i * 1.07, y = 81 + i * 11.9;
      const d = `M${85 - w} ${y + 10}Q${85 - w - 1} ${y + 6} 85 ${y + 4}T${85 + w} ${y - 2}`;
      return <g key={y}>
        <path d={d} fill="none" stroke="#0a1120" strokeWidth="5.8" transform="translate(0 1.5)" />
        <path d={d} stroke={i % 4 === 1 ? brass : steel} strokeWidth="4.25" fill="none" />
        <path d={d} stroke="#fff9db" strokeOpacity=".89" strokeWidth="1.1" fill="none" transform="translate(0 -1.5)" />
        <path d={d} stroke="#ffe8b5" strokeOpacity=".48" strokeDasharray="1 1.4 3 .8" strokeWidth=".7" fill="none" transform="translate(0 1.3)" />
      </g>;
    })}
    {[[36, 30, 1], [110, 108, .7], [65, 212, .6], [118, 288, .65]].map(([x, y, k]) =>
      <g key={y} transform={`translate(${x} ${y}) scale(${k})`}>
        <circle r="23" fill={paint("glare")} />
        <path fill="#fff" d="M0 -14L1 -1L15 0L1 1L0 14L-1 1L-14 0L-1 -1Z" />
      </g>)}
  </svg>;
}
