/** The pit crew of an own team (RF-CAR-06, RF-SIM-12, RF-STF-07): its overalls, its helmets and its tools. */
import { colorOf } from "../../engine/ownTeam/brand";
import * as THREE from "three";
import PIT_CREW from "../../data/balance/pit-crew.json";
import { trimGeometry } from "./figureTrim";
import { KIT, ownHelmetDesign } from "./kit";
import { ownHelmetSlot } from "./helmetPaint";
import { suitMaterialFor } from "./suitMaterial";

const ENDS = { gloves: PIT_CREW.tint.gloves, gloveFrom: KIT.crew.figure.gloveFrom, neck: PIT_CREW.tint.boots, neckFromM: KIT.crew.figure.neckFromM };
let bootsAndNeck = null;

/** The material of one mesh of the crew figure, or null for the slots every team shares (gloves, visor). */
export const crewMaterialFor = ({ mesh, frame, material, brand, year, short, name, closeUp = false }) => {
  if (material.name === "crew_helmet") return ownHelmetSlot(ownHelmetDesign(brand, { year, short }), "crew", material, closeUp);
  if (material.name === "boots") {
    const geometry = trimGeometry(mesh, frame);
    if (!geometry) return null;
    mesh.geometry = geometry;
    // The soles and the top of the neck are open shells.
    if (!bootsAndNeck) bootsAndNeck = new THREE.MeshStandardMaterial({ name: "boots", color: PIT_CREW.tint.boots, roughness: KIT.suit.roughness, side: THREE.DoubleSide });
    return bootsAndNeck;
  }
  const slot = KIT.crew.slots[material.name];
  return slot ? suitMaterialFor({ mesh, frame, material, slot, brand, year, short, name, closeUp, ends: ENDS }) : null;
};

/** The brand's colour for a tool's material (own-kit.json crew.tools), or null to keep the tool's. */
export const crewToolColour = (brand, materialName) => {
  const role = KIT.crew.tools[materialName];
  return role ? colorOf(brand, role) : null;
};
