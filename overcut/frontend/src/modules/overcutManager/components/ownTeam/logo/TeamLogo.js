/** A built team's logo as inline SVG (RF-CAR-06, RNF-09). Same orders as the canvas (`draw.js`). */
import React, { useId, useMemo } from "react";
import { normalizeBrand } from "../../../engine/ownTeam/brand";
import { FONTS, layoutLogo } from "./layout";

const matrix = (m) => `matrix(${m.map((value) => Math.round(value * 1000) / 1000).join(" ")})`;

/** An opened line places each letter; a closed one is stretched to its measured width. */
const spacing = (node) => (node.xs ? { x: node.xs.map((x) => Math.round(x * 100) / 100).join(" ") } : { textLength: node.width, lengthAdjust: "spacingAndGlyphs" });

const Node = ({ node, clip }) => {
  const clipPath = node.clip && clip ? `url(#${clip})` : undefined;
  if (node.type === "image") return <g clipPath={clipPath}><image href={node.href} x={node.x} y={node.y} width={node.width} height={node.height} preserveAspectRatio="xMidYMid meet" /></g>;
  const paint = { fill: node.fill || "none", stroke: node.stroke, strokeWidth: node.lineWidth, strokeMiterlimit: node.stroke ? 4 : undefined };
  if (node.type === "path") return <g clipPath={clipPath}><path d={node.d} transform={matrix(node.m)} fillRule="evenodd" {...paint} /></g>;
  const font = FONTS[node.font];
  return (
    <g clipPath={clipPath}>
      <text transform={matrix(node.m)} style={{ fontFamily: font.family, fontWeight: font.weight, fontStretch: font.stretch, fontSize: `${node.size}px`, letterSpacing: 0 }} {...spacing(node)} {...paint}>
        {node.text}
      </text>
    </g>
  );
};

/**
 * `size` is the side of the square the logo fits in; give `width` and/or `height` for a wide layout. With `title` it is
 * an image with that name; without it, decoration next to a name already written.
 */
export const TeamLogo = ({ brand, short = "", name = "", size = 64, width = size, height = size, layout, on = null, compact = false, title, className, style }) => {
  const clip = `logo${useId().replace(/[^\w-]/g, "")}`;
  const laid = useMemo(() => layoutLogo(brand.logo?.colors && brand.colors ? brand : normalizeBrand(brand), { short, name, layout, on, compact }), [brand, short, name, layout, on, compact]);
  return (
    <svg className={className} style={style} width={width} height={height} viewBox={`0 0 ${laid.width} ${laid.height}`} preserveAspectRatio="xMidYMid meet" {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })} focusable="false">
      {title && <title>{title}</title>}
      {laid.clip && <defs><clipPath id={clip}><path d={laid.clip.d} transform={matrix(laid.clip.m)} /></clipPath></defs>}
      {laid.nodes.map((node, k) => <Node key={k} node={node} clip={clip} />)}
    </svg>
  );
};

export default TeamLogo;
