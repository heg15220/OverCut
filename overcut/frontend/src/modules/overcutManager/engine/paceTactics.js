import balance from "../data/balance/race-sim.json";

const cfg = balance.paceTactics;
const { battleAssist, cleanAir } = balance.tactics;

// Only a real neighbour on this lap can trigger a fight. Release a little later
// than entry so the driver does not change policy every time a gap crosses 1 s.
const close = (gap, previous) => Number.isFinite(gap) && gap >= 0 && gap <= (previous ? cfg.releaseSec : cfg.fightSec);

export const tacticsForPace = (car, {
  used, hot = false, wet = false, neutral = false, gapAhead, gapBehind, teamAhead, teamBehind, energy, battery = car.battery, lastLap,
}) => {
  const profile = cfg.profiles[car.mode] || cfg.profiles.normal;
  const ahead = !teamAhead && close(gapAhead, car.paceContext?.ahead);
  const behind = !teamBehind && close(gapBehind, car.paceContext?.behind);
  const worn = used >= cfg.wornShare;
  const danger = used >= cfg.dangerShare || Boolean(car.puncture);
  const save = profile.seekAir;
  const protect = hot || worn || wet || car.floorDamage > 0;
  const cautious = danger || neutral;
  const seekAir = !neutral && !behind && !lastLap && !teamAhead &&
    Number.isFinite(gapAhead) && gapAhead >= 0 && gapAhead < cleanAir.targetGapSec &&
    (save || danger || (hot && profile.risk !== "high"));
  const pins = car.tacticPins || {};
  const air = pins.cleanAir ?? seekAir;
  const canFight = energy && battery >= battleAssist.minBatteryPct && car.ersMode !== "harvest" && car.auto?.energy !== false;
  const engage = (ahead && !air && gapAhead < battleAssist.withinSec) || (behind && gapBehind < battleAssist.withinSec);
  // Never order simultaneous backing off and attacking. An explicit exception
  // is local to this driver and survives engineer/manual pace changes.
  const risk = cautious || air || hot || worn ? "low" :
    profile.risk === "high" && (!ahead || wet || (car.mode === "push" && behind)) ? "normal" : profile.risk;
  const defence = cautious || teamBehind ? "holdRacingLine" :
    profile.defence === "block" && (!behind || protect) ? "holdCarBehind" : profile.defence;
  const reason = neutral ? "neutral" : danger ? "danger" : hot ? "hot" : worn ? "worn" :
    wet ? "wet" : teamAhead || teamBehind ? "team" : behind ? "defend" : ahead ? "fight" : "pace";
  return {
    paceContext: { ahead, behind, reason },
    defence: pins.defence ?? defence,
    overtakeRisk: pins.overtakeRisk ?? risk,
    tactics: {
      avoidKerbs: pins.avoidKerbs ?? (profile.avoidKerbs || protect || neutral),
      cleanAir: air,
      battleAssist: Boolean(energy && (pins.battleAssist ??
        (profile.assist && canFight && !cautious && engage))),
    },
  };
};
