/**
 * The helmet of an own team's driver, painted in the nominal coordinates every shell shares (RF-CAR-06, RF-3D-02,
 * RF-3D-05; docs/manager/helmets/DESIGN-SCHEMA.md): u round the head (0 the front, 0.25 his left), v from the lower
 * edge to the zenith. One texture for the helmet GLB of the year's shell and another for the primitive.
 */
import * as THREE from "three";
import LIVERY from "../../data/helmet-livery.json";
import FIGURE from "../../data/balance/driver-figure.json";
import { colorOf } from "../../engine/ownTeam/brand";
import { inkOn, KIT, kitKey } from "./kit";
import { drawBrandLogo } from "./logo";
import { kitMaterial, kitTexture } from "./textures";

const H = KIT.helmet;
const P = FIGURE.painter;
const METRIC = LIVERY.metric;

/** How long one turn is at height v, in units of v (the shell narrows towards the zenith). */
const turnAt = (v) => {
  const table = METRIC.circumference;
  const at = Math.min(0.999, Math.max(0, v)) * (table.length - 1);
  const k = Math.floor(at);
  return METRIC.uToV * Math.max(0.05, table[k] + (table[k + 1] - table[k]) * (at - k));
};

/**
 * Paint the brand's helmet on `width` x `height`. `share`: the part of the height the shell covers from the top (the
 * primitive's texture goes on below its edge). `visor`: draw the visor too, for the primitive that has no opening.
 */
export const paintOwnHelmet = (g, width, height, brand, { share = 1, visor = false, year, short = "" } = {}) => {
  const base = colorOf(brand, brand.helmet.base);
  const trim = colorOf(brand, brand.helmet.trim);
  const accent = brand.colors.accent;
  const X = (u) => u * width;
  const Y = (v) => (1 - v) * share * height;
  /** Fill between two edges given as functions of v, drawn three times so it wraps round the nape. */
  const between = (left, right, v0, v1, color) => {
    g.fillStyle = color;
    const steps = 48;
    for (const turn of [-1, 0, 1]) {
      g.beginPath();
      for (let k = 0; k <= steps; k += 1) {
        const v = v0 + ((v1 - v0) * k) / steps;
        g.lineTo(X(left(v) + turn), Y(v));
      }
      for (let k = steps; k >= 0; k -= 1) {
        const v = v0 + ((v1 - v0) * k) / steps;
        g.lineTo(X(right(v) + turn), Y(v));
      }
      g.closePath();
      g.fill();
    }
  };
  const flat = (value) => () => value;
  const ring = (v0, v1, color) => between(flat(0), flat(1), v0, v1, color);

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = base;
  g.fillRect(0, 0, width, height);
  switch (brand.helmet.style) {
    case "stripe":
      // Front to back over the top: as wide in metres all the way up.
      [0, 0.5].forEach((u) => {
        const half = (extra) => (v) => Math.min(0.25, (H.stripeWidth / 2 + extra) / turnAt(v));
        const wide = half(H.edgeWidth);
        const inner = half(0);
        between((v) => u - wide(v), (v) => u + wide(v), 0, 1, accent);
        between((v) => u - inner(v), (v) => u + inner(v), 0, 1, trim);
      });
      break;
    case "halves": {
      between(flat(0), flat(0.5), 0, 1, trim);
      const line = (v) => Math.min(0.1, H.edgeWidth / 2 / turnAt(v));
      [0, 0.5].forEach((u) => between((v) => u - line(v), (v) => u + line(v), 0, 1, accent));
      break;
    }
    case "crown":
      ring(H.crownV, 1, trim);
      ring(H.crownV - H.edgeWidth, H.crownV, accent);
      break;
    case "visor": {
      // A band as tall as the visor in front that narrows towards the nape.
      const [low, high] = H.visorBand;
      const mid = (low + high) / 2;
      const shape = (grow, color) => {
        g.fillStyle = color;
        g.beginPath();
        const edge = (u, sign) => mid + sign * (((high - low) / 2) * (1 - H.visorTaper * (1 - Math.abs(1 - 2 * u)) ** 1.5) + grow);
        for (let k = 0; k <= 64; k += 1) g.lineTo(X(k / 64), Y(edge(k / 64, 1)));
        for (let k = 64; k >= 0; k -= 1) g.lineTo(X(k / 64), Y(edge(k / 64, -1)));
        g.closePath();
        g.fill();
      };
      shape(H.edgeWidth, accent);
      shape(0, trim);
      break;
    }
    case "rays":
      for (let k = 0; k < H.rays; k += 1) {
        const u = k / H.rays;
        const half = (v) => (0.25 / H.rays) * Math.max(0, (v - H.rayFromV) / (1 - H.rayFromV)) * 2;
        between((v) => u - half(v), (v) => u + half(v), H.rayFromV, 1, k % 3 === 0 ? accent : trim);
      }
      break;
    default:
      ring(0, H.edgeWidth, trim);
      break;
  }

  // The logo on both sides and the short name on the nape: metres are the same both ways there.
  const upright = (u, v, draw) => {
    const unit = share * height;
    g.save();
    g.translate(X(u), Y(v));
    g.scale(X(1) / turnAt(v), unit);
    draw();
    g.restore();
  };
  [H.logo.u, 1 - H.logo.u].forEach((u) => {
    const on = brand.helmet.style === "visor" || (brand.helmet.style === "halves" && u < 0.5) ? trim : base;
    upright(u, H.logo.v, () => drawBrandLogo(g, brand, { x: 0, y: 0, size: H.logo.size, year, short, on }));
  });
  if (short) {
    upright(0.5, H.napeText.v, () => {
      g.scale(0.001, 0.001);
      let ground = brand.helmet.style === "stripe" ? trim : base;
      if (brand.helmet.style === "halves") {
        // On the seam of the two colours it needs a plate of its own.
        ground = accent;
        g.fillStyle = ground;
        g.fillRect(-H.napeText.size * 1300, -H.napeText.size * 600, H.napeText.size * 2600, H.napeText.size * 1200);
      }
      g.fillStyle = inkOn(ground, [accent]);
      g.font = `800 ${Math.round(H.napeText.size * 1000)}px Archivo, Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(short, 0, 0);
    });
  }
  if (visor) {
    between(flat(P.visor.u[0]), flat(P.visor.u[1]), P.visor.v[0], P.visor.v[1], P.visorTints[H.visorTint]);
    between(flat(P.visor.u[0]), flat(P.visor.u[1]), P.visorStripV[0], P.visorStripV[1], trim);
  }
};

const finishOf = () => P.finishes[H.finish];

/** The primitive shell's material (three/assets/helmets.js helmetMaterialFor) for a design with `own`. */
export const ownPrimitiveMaterial = (design) => {
  const { brand, short } = design.own;
  const [width, height] = P.textureSize;
  const entry = kitTexture(`helmet|${kitKey(brand)}|${short}|primitive`, brand, width, height, (g) => paintOwnHelmet(g, width, height, brand, { share: FIGURE.procedural.shellThetaShare, visor: true, year: design.from, short }));
  return kitMaterial(entry, "primitive", (map) => {
    const material = new THREE.MeshPhysicalMaterial({ color: map ? "#ffffff" : design.base, map, ...finishOf() });
    material.name = `helmet:${design.id}`;
    return material;
  });
};

/** The livery texture for the helmet GLBs: their UVs put the front in the middle and leave [0, 1] at the nape. */
const glbSheet = (design, closeUp) => {
  const { brand, short } = design.own;
  const size = closeUp ? KIT.textures.previewSize : KIT.textures.raceSize;
  return kitTexture(`helmet|${kitKey(brand)}|${short}|glb|${size}`, brand, size, size, (g) => paintOwnHelmet(g, size, size, brand, { year: design.from, short }), (texture) => {
    texture.flipY = false;
    texture.wrapS = THREE.RepeatWrapping;
    texture.offset.x = -0.5;
  });
};

/**
 * The material `slot` ("livery", "visorStrip") of a helmet GLB lent by another design, repainted for the brand; any
 * other slot keeps the lender's. Copies only: the parsed GLB is shared with the driver it belongs to.
 */
export const ownHelmetSlot = (design, slot, material, closeUp = false) => {
  if (slot !== "livery" && slot !== "visorStrip" && slot !== "crew") return material;
  const entry = glbSheet(design, closeUp);
  return kitMaterial(entry, `${slot}|${material.uuid}`, (map) => {
    const copy = material.clone();
    if (slot === "visorStrip") copy.color.set(design.visorStrip);
    else {
      copy.map = map;
      copy.color.set(map ? "#ffffff" : design.base);
    }
    if (slot === "crew") {
      // The crew's shell is one skin: its lining is dark, seen from behind under the chin.
      copy.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= 0.05;");
      };
      copy.customProgramCacheKey = () => "crew-helmet";
    }
    return copy;
  });
};
