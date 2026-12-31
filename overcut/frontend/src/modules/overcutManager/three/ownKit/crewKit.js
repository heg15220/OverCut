/** The pit crew of an own team (RF-CAR-06, RF-SIM-12, RF-STF-07): its overalls and its helmets. */
import { KIT, ownHelmetDesign } from "./kit";
import { ownHelmetSlot } from "./helmetPaint";
import { suitMaterialFor } from "./suitMaterial";

/** The material of one mesh of the crew figure, or null for the slots every team shares (gloves, boots, visor). */
export const crewMaterialFor = ({ mesh, frame, material, brand, year, short, name, closeUp = false }) => {
  if (material.name === "crew_helmet") return ownHelmetSlot(ownHelmetDesign(brand, { year, short }), "crew", material, closeUp);
  const slot = KIT.crew.slots[material.name];
  return slot ? suitMaterialFor({ mesh, frame, material, slot, brand, year, short, name, closeUp }) : null;
};
