/**
 * HUD-PIT HP-1 (docs/manager/HUD-PIT.md §2.4, §9.9; RNF-08, RNF-09): the words of the onboard band and of the shared
 * battery gauge (components/BroadcastHud.js, components/energyGauge.js), each with its Spanish and English version -
 * none inline in the components. OverCut's own wording: nothing transcribed from the reference (SRS §7.3).
 *
 *   BROADCAST_TEXTS   { key: { es, en } }
 *   bt(key)           the word in the module's locale (texts.js t), the key itself if it is unknown
 */

import { t } from "./texts";

export const BROADCAST_TEXTS = Object.freeze({
  bandLabel: { es: "Telemetría a bordo", en: "Onboard telemetry" },
  brake: { es: "Freno", en: "Brake" },
  throttle: { es: "Gas", en: "Throttle" },
  gForce: { es: "Fuerzas g", en: "g-forces" },
  gLateral: { es: "lateral", en: "lateral" },
  gLongitudinal: { es: "longitudinal", en: "longitudinal" },
  gear: { es: "Marcha", en: "Gear" },
  gearWord: { es: "marcha", en: "gear" },
  rpmThousands: { es: "rpm × 1000", en: "rpm × 1000" },
  // The moving wing (aeroChip): DRS 2011-2025, active aero 2026 with its front and rear flaps.
  wingGroup: { es: "Alerón móvil", en: "Moving wing" },
  drs: { es: "DRS", en: "DRS" },
  aeroFront: { es: "Aero del.", en: "Front aero" },
  aeroRear: { es: "Aero tras.", en: "Rear aero" },
  wingOff: { es: "no disponible", en: "not available" },
  wingAvailable: { es: "disponible", en: "available" },
  wingOpen: { es: "abierto", en: "open" },
  wingStraight: { es: "modo recta", en: "straight mode" },
  // The battery gauge, by its kind (energyModel.js kind) and its system.
  gaugeKers: { es: "KERS · vuelta", en: "KERS · lap" },
  gaugeErs: { es: "ERS", en: "ERS" },
  gaugeBattery: { es: "Batería", en: "Battery" },
  gaugeBoost: { es: "Boost", en: "Boost" },
  overtake: { es: "Adelantamiento", en: "Overtake" },
  overtakeOff: { es: "no disponible", en: "not available" },
  overtakeArmed: { es: "disponible", en: "available" },
  overtakeActive: { es: "activo", en: "active" },
  dirDeploying: { es: "despliega", en: "deploying" },
  dirRecovering: { es: "recupera", en: "recovering" },
  dirNeutral: { es: "neutro", en: "neutral" },
  clipping: { es: "recorte", en: "clipping" },
  levelLow: { es: "carga baja", en: "low charge" },
  levelEmpty: { es: "vacía", en: "empty" },
  lapDeployed: { es: "Desplegado", en: "Deployed" },
  lapRecovered: { es: "Recuperado", en: "Recovered" },
  lapWord: { es: "en la vuelta", en: "this lap" },
  // The turbo's boost levels (race-powertrain.json turboBoost levels).
  boostLow: { es: "bajo", en: "low" },
  boostRace: { es: "carrera", en: "race" },
  boostHigh: { es: "alto", en: "high" },
  boostQualifying: { es: "clasificación", en: "qualifying" },
  boostPower: { es: "potencia", en: "power" },
  // The fuel line.
  fuel: { es: "Combustible", en: "Fuel" },
  fuelOnBoard: { es: "a bordo", en: "on board" },
  fuelLap: { es: "vuelta", en: "lap" },
  noEnergy: { es: "Sin sistema de energía", en: "No energy system" },
  // FLAG-HUD (flagBannerModel.js, FlagBanner.js): race control's flag graphic. OverCut's own wording.
  flagRaceControl: { es: "Dirección de carrera", en: "Race control" },
  flagTitle_yellow: { es: "Bandera amarilla", en: "Yellow flag" },
  flagTitle_doubleYellow: { es: "Doble amarilla", en: "Double yellow" },
  flagTitle_sc: { es: "Coche de seguridad", en: "Safety car" },
  flagTitle_scInThisLap: { es: "Coche de seguridad", en: "Safety car" },
  flagTitle_vsc: { es: "Coche de seguridad virtual", en: "Virtual safety car" },
  flagTitle_vscEnding: { es: "Coche de seguridad virtual", en: "Virtual safety car" },
  flagTitle_red: { es: "Bandera roja", en: "Red flag" },
  flagTitle_green: { es: "Bandera verde", en: "Green flag" },
  flagYellowLine: { es: "Peligro en pista · prohibido adelantar", en: "Hazard on track · no overtaking" },
  flagDoubleYellowLine: { es: "Peligro grave · reducir y estar listo para parar", en: "Serious hazard · slow down, be ready to stop" },
  flagScLine: { es: "en pista", en: "deployed" },
  flagScInThisLapLine: { es: "Entra al final de esta vuelta", en: "In at the end of this lap" },
  flagVscLine: { es: "Respetar el delta · prohibido adelantar", en: "Keep to the delta · no overtaking" },
  flagVscEndingLine: { es: "Termina · verde en segundos", en: "Ending · green in seconds" },
  flagRedLine: { es: "Carrera detenida · todos al pit lane", en: "Race stopped · all cars to the pit lane" },
  flagGreenAfterSc: { es: "Reanudación · vuelve la carrera", en: "Restart · racing resumes" },
  flagGreenAfterVsc: { es: "Fin del VSC · vuelve la carrera", en: "VSC over · racing resumes" },
  flagGreenAfterRed: { es: "Reanudación tras la bandera roja", en: "Restart after the red flag" },
  flagSector: { es: "Sector", en: "Sector" },
  flagSectors: { es: "Sectores", en: "Sectors" },
  flagTurn: { es: "C", en: "T" },
  flagSinceLap: { es: "desde la vuelta", en: "since lap" },
});

/** The word of `key` in the module's locale (texts.js t); the key itself when it has none. */
export const bt = (key) => {
  const entry = BROADCAST_TEXTS[key];
  return entry ? t(entry.es, entry.en) : key;
};

/** The word of a boost level ("low", "race", "high", "qualifying"), the level itself when it is unknown. */
export const boostWord = (level) => {
  const key = `boost${String(level || "").charAt(0).toUpperCase()}${String(level || "").slice(1)}`;
  return BROADCAST_TEXTS[key] ? bt(key) : String(level || "");
};

export default bt;
