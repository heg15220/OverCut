/**
 * The studio's drawings: the car seen from above with every paintable zone, a painted side view for thumbnails, the
 * part silhouettes and the race kit. Drawn for OverCut; they take the brand's colours, so a change shows at once.
 */
import React, { useId, useMemo } from "react";
import { colorOf } from "../../engine/ownTeam/brand";
import { drawPattern, PROJECTION } from "../../three/ownCar/liveryPatterns";
import { TeamBadge } from "../atoms";
import { zonesFor } from "./design";
import { ZONE, t } from "./texts";

const TYRE = "#0b0c10";
const DARK = "#1b1f27";

// ------------------------------------------------------------- the side view

const BODY = "M10 41 L13 33 Q30 29 47 27 L62 15 Q66 11 74 12 L83 14 Q88 21 92 25 L112 24 Q142 27 170 35 L190 41 Q192 44 188 45 L150 46 L128 48 L24 48 Q10 47 10 41Z";

// The thumbnails use the very drawing the car wears (three/ownCar/liveryPatterns.js), on a small canvas in metres.
const EXTENT = { s0: -1.3, s1: 4.9 };
const VIEWS = {
  side: { w: 200, h: 60, frame: (g) => g.setTransform(1.5 * 32.4, 0, 0, -1.5 * 42, 1.5 * 42, 1.5 * 54) },
  top: { w: 548, h: 240, frame: (g) => g.setTransform(-0.6 * 97, 0, 0, 0.6 * 97, 0.6 * 454, 0.6 * 120) },
};
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const patternCache = new Map();
/** The pattern as a picture in the second and accent colours; null where there is no canvas (tests, very old browsers). */
const patternPicture = (livery, second, accent, view) => {
  const key = [livery.pattern, livery.angle, livery.scale, livery.offset, second, accent, view].join();
  if (patternCache.has(key)) return patternCache.get(key);
  let url = null;
  try {
    const zoom = view === "side" ? 1.5 : 0.6;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(VIEWS[view].w * zoom);
    canvas.height = Math.round(VIEWS[view].h * zoom);
    const g = canvas.getContext("2d");
    if (g) {
      const passes = view === "side" ? [1] : [1, -1];
      passes.forEach((side) => {
        VIEWS[view].frame(g);
        if (view === "top") { g.beginPath(); g.rect(-9, side > 0 ? 0 : -9, 18, 9); g.save(); g.clip(); g.scale(1, side); }
        drawPattern(g, livery, EXTENT, view);
        if (view === "top") g.restore();
      });
      const image = g.getImageData(0, 0, canvas.width, canvas.height);
      const inks = [rgb(second), rgb(accent)];
      for (let k = 0; k < image.data.length; k += 4) {
        const [r, a] = [image.data[k], image.data[k + 1]];
        const ink = inks[a > r ? 1 : 0];
        image.data[k + 3] = (Math.max(r, a) * image.data[k + 3]) / 255;
        [image.data[k], image.data[k + 1], image.data[k + 2]] = ink;
      }
      g.putImageData(image, 0, 0);
      url = canvas.toDataURL();
    }
  } catch { /* no canvas: the plain colours are still right */ }
  if (patternCache.size > 240) patternCache.clear();
  patternCache.set(key, url);
  return url;
};

const usePattern = (brand, pattern, view) => {
  const [second, accent] = [brand.colors.secondary, brand.colors.accent];
  return useMemo(() => (pattern === "solid" ? null : patternPicture({ ...brand.livery, pattern }, second, accent, view)), [brand.livery, pattern, second, accent, view]);
};

/** A pattern that lies on top of the car is shown from above, the rest from the side. */
export const PaintedCar = ({ brand, pattern = brand.livery.pattern }) => (PROJECTION[pattern] === "top" ? <PaintedTop brand={brand} pattern={pattern} /> : <PaintedSide brand={brand} pattern={pattern} />);

const PaintedTop = ({ brand, pattern }) => {
  const id = useId().replace(/:/g, "");
  const picture = usePattern(brand, pattern, "top");
  const zones = ["floor", "sidepods", "frontWing", "nose", "tub", "cover", "rearWing"];
  return (
    <svg viewBox="-126 -3 800 246" className="mt-side" aria-hidden="true">
      <defs><clipPath id={id}>{zones.slice(1).map((zone) => <path key={zone} d={SHAPES[zone]} />)}</clipPath></defs>
      <g transform="translate(548 0) scale(-1 1)">
        {WHEELS.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="7" fill={TYRE} stroke="#38445a" />)}
        {zones.map((zone) => <path key={zone} d={SHAPES[zone]} fill={colorOf(brand, brand.livery.zones[zone])} />)}
        {picture && <image href={picture} width="548" height="240" preserveAspectRatio="none" clipPath={`url(#${id})`} />}
        <ellipse cx="272" cy="120" rx="22" ry="14" fill={DARK} /><circle cx="277" cy="120" r="10" fill={colorOf(brand, brand.helmet.base)} />
      </g>
    </svg>
  );
};

/** The car from the side with the brand's zones and pattern; `pattern` tries another one. */
export const PaintedSide = ({ brand, pattern = brand.livery.pattern, title }) => {
  const id = useId().replace(/:/g, "");
  const zone = (name) => colorOf(brand, brand.livery.zones[name]);
  const c = colorOf(brand, "accent");
  const picture = usePattern(brand, pattern, "side");
  return (
    <svg viewBox="0 0 200 60" className="mt-side" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : "true"}>
      <defs><clipPath id={`${id}b`}><path d={BODY} /></clipPath></defs>
      <ellipse cx="100" cy="55" rx="94" ry="3" fill="#000" opacity=".28" />
      <path d="M2 14H25V28H18L20 40H14L12 28H2Z" fill={zone("rearWing")} /><path d="M2 14H25V17H2Z" fill={c} opacity=".8" />
      <path d="M24 48H150L144 51H30Z" fill={zone("floor")} />
      <g clipPath={`url(#${id}b)`}>
        <path d="M0 0H200V60H0Z" fill={zone("tub")} />
        <path d="M128 0H200V60H128Z" fill={zone("nose")} />
        <path d="M0 0H86V31H0Z" fill={zone("cover")} />
        <path d="M44 31H124V60H44Z" fill={zone("sidepods")} />
        {picture && <image href={picture} width="200" height="60" preserveAspectRatio="none" />}
      </g>
      <path d="M96 25Q104 17 114 24Z" fill={DARK} /><circle cx="101" cy="21" r="5.2" fill={colorOf(brand, brand.helmet.base)} /><path d="M101 19.5H106.4V22.6H101Z" fill={DARK} />
      <path d="M160 46H196Q199 47 197 50H158Z" fill={zone("frontWing")} />
      {[42, 152].map((x) => <g key={x}><circle cx={x} cy="42" r="12.5" fill={TYRE} /><circle cx={x} cy="42" r="7" fill={brand.livery.rim} stroke="#ffffff30" /><circle cx={x} cy="42" r="1.6" fill={c} /></g>)}
    </svg>
  );
};

// ---------------------------------------------------------- the zone diagram

const WHEELS = [[98, 14, 52, 38], [98, 188, 52, 38], [424, 6, 60, 46], [424, 188, 60, 46]];
const SHAPES = {
  floor: "M196 48H414Q440 52 440 76V164Q440 188 414 192H196L182 164V76Z",
  sidepods: "M212 60Q300 48 372 66Q414 80 424 106L300 100L250 90L212 88ZM212 180Q300 192 372 174Q414 160 424 134L300 140L250 150L212 152Z",
  frontWing: "M62 14L30 30Q18 72 20 120Q18 168 30 210L62 226L74 220V160L58 140V100L74 80V20Z",
  nose: "M28 110Q22 120 28 130L164 142V98Z",
  tub: "M164 98L246 88L302 98V142L246 152L164 142Z",
  cover: "M302 98Q390 102 472 113V127Q390 138 302 142Z",
  rearWing: "M486 56H530V184H486Z",
  bargeboards: "M168 66L206 58V74L176 86ZM168 174L206 182V166L176 154Z",
  diffuser: "M442 82H483V158H442Z",
  mirrors: "M224 66H238V80H224ZM224 160H238V174H224Z",
};

/** Every zone is a button: click it or reach it with the arrows, then give it a colour. */
export const ZoneDiagram = ({ brand, year, value, onChange }) => {
  const zones = zonesFor(year);
  const fill = (zone) => colorOf(brand, brand.livery.zones[zone]);
  const press = (event, zone) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onChange(zone); }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = zones[(zones.indexOf(zone) + step + zones.length) % zones.length];
    onChange(next);
    event.currentTarget.closest("svg").querySelector(`[data-zone="${next}"]`)?.focus?.();
  };
  const order = ["floor", "bargeboards", "diffuser", "sidepods", "frontWing", "nose", "tub", "cover", "rearWing", "mirrors", "halo"].filter((zone) => zones.includes(zone));
  return (
    <svg viewBox="0 0 548 240" className="mt-zones" role="radiogroup" aria-label={t("Zonas del coche", "Zones of the car")}>
      <g stroke="#5d6b80" strokeWidth="4"><path d="M140 104L120 44M140 136L120 196M430 108L452 44M430 132L452 196" /></g>
      {WHEELS.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="7" fill={TYRE} stroke="#38445a" />)}
      <path d="M472 116H500V124H472Z" fill={DARK} />
      {order.map((zone) => {
        const on = zone === value;
        const common = {
          "data-zone": zone, role: "radio", "aria-checked": on, "aria-label": ZONE[zone](), tabIndex: on ? 0 : -1, className: on ? "is-active" : "",
          onClick: () => onChange(zone), onKeyDown: (event) => press(event, zone),
        };
        return zone === "halo"
          ? <g key={zone} {...common}><path d="M212 120H246M296 100Q240 92 240 120Q240 148 296 140" fill="none" stroke="#0b0c10" strokeWidth="13" strokeLinecap="round" /><path className="mt-zones__line" d="M212 120H246M296 100Q240 92 240 120Q240 148 296 140" fill="none" stroke={fill(zone)} strokeWidth="9" strokeLinecap="round" /></g>
          : <path key={zone} {...common} d={SHAPES[zone]} fill={fill(zone)}><title>{ZONE[zone]()}</title></path>;
      })}
      <ellipse cx="272" cy="120" rx="20" ry="13" fill={DARK} pointerEvents="none" /><circle cx="277" cy="120" r="10" fill={colorOf(brand, brand.helmet.base)} pointerEvents="none" />
      <text x="140" y="127" textAnchor="middle" pointerEvents="none" fill={colorOf(brand, brand.livery.numberColor)} className="mt-zones__no">27</text>
    </svg>
  );
};

// ---------------------------------------------------------------- the kit

const TORSO = "M38 62Q60 54 82 62Q98 66 100 86L106 138L93 142L86 98L88 130L85 226H64L60 146L56 226H35L32 130L34 98L27 142L14 138L20 86Q22 66 38 62Z";
const SUIT_ART = {
  plain: () => null,
  shoulders: (c) => <path d="M0 40H120V84L60 98L0 84Z" fill={c} />,
  sash: (c) => <path d="M84 40L108 66L40 150L18 128Z" fill={c} />,
  sides: (c) => <path d="M0 40H31L44 130L42 240H0ZM120 40H89L76 130L78 240H120Z" fill={c} />,
  halves: (c) => <path d="M60 40H120V240H60Z" fill={c} />,
  hoops: (c) => <path d="M0 76H120V88H0ZM0 100H120V112H0ZM0 172H120V184H0Z" fill={c} />,
};

/** A person in the team's suit, from the front. Without the helmet he wears the team cap. */
export const SuitFigure = ({ brand, style = brand.suit.style, team, helmet = true }) => {
  const id = useId().replace(/:/g, "");
  const base = colorOf(brand, brand.suit.base);
  const trim = colorOf(brand, brand.suit.trim);
  return (
    <span className="mt-figure">
      <svg viewBox="0 0 120 240" aria-hidden="true">
        <defs><clipPath id={id}><path d={TORSO} /></clipPath></defs>
        <ellipse cx="60" cy="232" rx="42" ry="5" fill="#000" opacity=".35" />
        <path d="M34 222H57V233H28Q28 226 34 222ZM86 222H63V233H92Q92 226 86 222Z" fill="#14161b" />
        <circle cx="20" cy="146" r="8" fill={DARK} /><circle cx="100" cy="146" r="8" fill={DARK} />
        <g clipPath={`url(#${id})`}>
          <path d="M0 0H120V240H0Z" fill={base} />
          {SUIT_ART[style](trim)}
          <path d="M32 126H88V133H32Z" fill="#000" opacity=".35" />
          <path d="M60 60V126" stroke="#000" opacity=".25" strokeWidth="1.5" />
          <path d="M0 40H34L30 240H0ZM120 40H86L90 240H120Z" fill="#000" opacity=".13" />
        </g>
        <path d={TORSO} fill="none" stroke="#ffffff38" />
        <path d="M50 58Q60 66 70 58L70 50H50Z" fill={trim} />
        {helmet ? <HelmetFront brand={brand} /> : <g><ellipse cx="60" cy="36" rx="13" ry="17" fill="#c99b7a" /><path d="M45 30Q47 14 60 14T75 30L86 34Q74 37 45 33Z" fill={colorOf(brand, brand.helmet.base)} /></g>}
      </svg>
      {team && <span className="mt-figure__badge"><TeamBadge team={team} size={22} /></span>}
    </span>
  );
};

const HelmetFront = ({ brand }) => {
  const base = colorOf(brand, brand.helmet.base);
  const trim = colorOf(brand, brand.helmet.trim);
  return <g><path d="M40 38Q38 10 60 9T80 38Q80 56 70 60H50Q40 56 40 38Z" fill={base} stroke="#ffffff38" /><path d="M55 9.5H65V24H55Z" fill={trim} /><path d="M42 27Q60 21 78 27L77 42Q60 48 43 42Z" fill="#0d1017" /><path d="M46 29Q56 26 64 26L58 40L48 40Z" fill="#7fa0c8" opacity=".35" /></g>;
};

const SHELL = "M24 88C14 40 52 12 92 14C130 16 148 46 146 80L142 108Q138 122 122 122H58Q30 118 24 88Z";
const HELMET_ART = {
  plain: () => null,
  stripe: (c) => <path d="M146 58C140 26 112 16 86 18C52 20 30 46 26 92" fill="none" stroke={c} strokeWidth="15" />,
  halves: (c) => <path d="M0 78H160V140H0Z" fill={c} />,
  crown: (c) => <path d="M0 0H160V44L128 40L112 28L92 42L72 28L52 44L30 40L0 60Z" fill={c} />,
  visor: (c) => <path d="M0 46H160V90H0Z" fill={c} />,
  rays: (c) => <path d="M86 66L0 20V48ZM86 70L0 72V98ZM88 78L10 130H50ZM82 58L46 0H76Z" fill={c} />,
};

export const HelmetSide = ({ brand, style = brand.helmet.style }) => {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 160 136" className="mt-helmet" aria-hidden="true">
      <defs>
        <clipPath id={id}><path d={SHELL} /></clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".32" /><stop offset=".35" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".35" /></linearGradient>
      </defs>
      <g clipPath={`url(#${id})`}>
        <path d="M0 0H160V140H0Z" fill={colorOf(brand, brand.helmet.base)} />
        {HELMET_ART[style](colorOf(brand, brand.helmet.trim))}
        <path d="M0 0H160V140H0Z" fill={`url(#${id}g)`} />
      </g>
      <path d="M86 50Q116 46 145 56Q148 72 144 86Q116 92 92 86Q78 68 86 50Z" fill="#0c0f16" />
      <path d="M94 55Q112 52 128 55L112 82L98 81Q88 68 94 55Z" fill="#8fb2dc" opacity=".3" />
      <circle cx="84" cy="70" r="5" fill="#0c0f16" stroke="#ffffff50" />
      <path d="M112 104H138L136 112H110Z" fill="#0c0f16" opacity=".7" />
    </svg>
  );
};
