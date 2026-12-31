/**
 * What the pit crew wears (docs/manager/HUD-PIT.md §11; RF-SIM-12, RF-CAR-06, RF-FIN-05, RF-3D-02, RNF-02, SRS §6): the
 * overalls and helmets of the team's two colours, the headgear of the era and who is under it. An own team wears its
 * brand's kit (three/ownKit); a real team gets the same tailoring with its colours and its name written plain: no
 * badge, no sponsor.
 */

import * as THREE from "three";
import { normalizeBrand } from "../engine/ownTeam/brand";
import PIT_CREW from "../data/balance/pit-crew.json";
import { crewMaterialFor } from "./ownKit/crewKit";
import { inkOn } from "./ownKit/kit";

const LOOK = PIT_CREW.crewLook;
const TINT = PIT_CREW.tint;

/** A steady number for a text (0..1): the same man has the same face in every stop (RNF-05). */
export const steady = (text) => {
  let h = 0x811c9dc5;
  for (let k = 0; k < text.length; k += 1) h = Math.imul(h ^ text.charCodeAt(k), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const pick = (list, text) => list[Math.floor(steady(text) * list.length) % list.length];

const HEX = /^#[0-9a-f]{6}$/i;
const brands = new Map();
/** The kit of a real team, as a brand three/ownKit can sew: its two colours and its name. */
export const teamKitOf = ({ color, color2, teamId, teamRef, teamName, name }) => {
  const id = teamRef || teamId || teamName || "team";
  const primary = HEX.test(color || "") ? color : "#8a8f98";
  const second = HEX.test(color2 || "") && color2.toLowerCase() !== primary.toLowerCase() ? color2 : inkOn(primary);
  const label = teamName || name || "";
  const key = `${id}|${primary}|${second}|${label}`;
  if (!brands.has(key)) {
    const ink = inkOn(primary, [second]);
    brands.set(key, normalizeBrand({
      fullName: label,
      colors: { primary, secondary: second, accent: ink },
      logo: { shape: "none", symbol: "none", layout: "wordmark", border: 0, text: label, colors: { text: ink } },
      suit: { style: pick(LOOK.styles, id), base: "primary", trim: "secondary" },
      helmet: { style: pick(LOOK.helmetStyles, `${id}|h`), base: "primary", trim: "secondary" },
    }));
  }
  return brands.get(key);
};

const materials = new Map();
export const sharedMaterial = (key, make) => {
  if (!materials.has(key)) materials.set(key, make());
  return materials.get(key);
};

const HEADS = ["head_helmet", "head_bare", "cap", "ears"];
/** Show the headgear of `look` ({ head: "helmet" | "cap" | "bare", ears }) on a figure and hide the rest. */
export const wearHead = (figure, { head = "helmet", ears = false } = {}) => {
  HEADS.forEach((name) => {
    const node = figure.getObjectByName(name);
    if (node) node.visible = name === "head_helmet" ? head === "helmet" : name === "head_bare" ? head !== "helmet" : name === "cap" ? head === "cap" : ears && head !== "helmet";
  });
  return figure;
};

/** Dress a cloned figure: `kit` = { brand, year, short, name }, `who` a steady id for the skin and the hair; `tone` = colours by slot that win. */
export const dressCrew = (figure, kit, look, who, tone = {}) => {
  wearHead(figure, look);
  const skin = pick(TINT.skin, `${who}|skin`);
  const hair = pick(TINT.hair, `${who}|hair`);
  const plain = { gloves: TINT.gloves, boots: TINT.boots, visor: TINT.visor, balaclava: TINT.balaclava, ear_cups: TINT.ears, skin, hair, cap: kit.brand.colors.primary, ...tone };
  figure.traverse((node) => {
    if (!node.isMesh) return;
    const { material } = node;
    const sewn = crewMaterialFor({ mesh: node, frame: figure, material, ...kit });
    if (sewn) node.material = sewn;
    else if (plain[material.name]) {
      const colour = plain[material.name];
      node.material = sharedMaterial(`crew|${material.name}|${colour}|${material.uuid}`, () => {
        const copy = material.clone();
        copy.color.set(colour);
        return copy;
      });
    }
    node.frustumCulled = false;
  });
  return figure;
};

/** The brand's paint on a tool's own slots (stands, boards, bands); everything else keeps its material. */
export const paintTool = (tool, brand) => {
  const { primary, secondary, accent } = brand.colors;
  const slots = { primary, accent: secondary, lollipop_ring: primary, lollipop_face: inkOn(primary, [secondary, accent]), blanket: primary };
  tool.traverse((node) => {
    const colour = node.isMesh ? slots[node.material.name] : null;
    if (!node.isMesh) return;
    node.castShadow = true;
    if (!colour) return;
    const { material } = node;
    node.material = sharedMaterial(`tool|${material.uuid}|${colour}`, () => {
      const copy = material.clone();
      copy.color = new THREE.Color(colour);
      return copy;
    });
  });
  return tool;
};
