/** SRS §7.2 · RF-CMD-01, RF-SIM-15 */
import { tacticsForPace } from "./paceTactics";
import { quickTeamSwap, requestTeamOrder } from "./teamOrders";
import balance from "../data/balance/race-sim.json";

const base = { mode: "attack", ersMode: "balanced", battery: 62, tacticPins: {} };
const safe = { energy: true, gapAhead: 0.6, gapBehind: 3, used: 0.3 };
const decide = (car = {}, world = {}) => tacticsForPace({ ...base, ...car }, { ...safe, ...world });

describe("The driver's pace policy", () => {
  it.each([
    ["conserve", "low", "holdRacingLine", true, true, false],
    ["save", "low", "holdCarBehind", true, true, false],
    ["normal", "normal", "holdCarBehind", false, false, true],
    ["push", "high", "holdCarBehind", false, false, true],
    ["attack", "high", "holdCarBehind", false, false, true],
  ])("%s on a dry track with an opponent ahead", (mode, overtakeRisk, defence, avoidKerbs, cleanAir, battleAssist) => {
    expect(decide({ mode })).toMatchObject({ overtakeRisk, defence, tactics: { avoidKerbs, cleanAir, battleAssist } });
  });

  it("uses a separate release gap and only blocks a real threat", () => {
    const pressed = decide({}, { gapBehind: 0.4 });
    expect(pressed.defence).toBe("block");
    const gapBehind = (balance.paceTactics.fightSec + balance.paceTactics.releaseSec) / 2;
    expect(decide({}, { gapBehind }).defence).toBe("holdCarBehind");
    expect(decide(pressed, { gapBehind }).defence).toBe("block");
    expect(decide(pressed, { gapBehind: null }).defence).toBe("holdCarBehind");
    expect(decide({ mode: "save" }, { gapBehind: 0.2 }).tactics.cleanAir).toBe(false);
    expect(decide({ mode: "save" }, { lastLap: true }).tactics.cleanAir).toBe(false);
  });

  it("adapts to heat, worn tyres, damage, wet track and neutralisation", () => {
    for (const world of [{ hot: true }, { used: 0.88 }, { wet: true }]) {
      const row = decide({}, { ...world, gapBehind: 0.4 });
      expect(row.tactics.avoidKerbs).toBe(true);
      expect(row.defence).not.toBe("block");
      expect(row.overtakeRisk).not.toBe("high");
    }
    expect(decide({ floorDamage: 0.3 }).tactics.avoidKerbs).toBe(true);
    for (const world of [{ used: 0.99 }, { neutral: true }]) {
      expect(decide({}, world)).toMatchObject({ overtakeRisk: "low", defence: "holdRacingLine", tactics: { battleAssist: false } });
    }
  });

  it("does not burn the battery against a cooperating team-mate or override manual energy management", () => {
    for (const world of [{ teamAhead: true }, { energy: false }, { battery: 5 }, { gapAhead: null }]) {
      expect(decide({}, world).tactics.battleAssist).toBe(false);
    }
    expect(decide({ auto: { energy: false } }).tactics.battleAssist).toBe(false);
    expect(decide({ ersMode: "harvest" }).tactics.battleAssist).toBe(false);
    expect(decide({ tacticPins: { battleAssist: true } }, { energy: false }).tactics.battleAssist).toBe(false);
    expect(decide({}, { teamBehind: true, gapBehind: 0.4 }).defence).toBe("holdRacingLine");
  });

  it("respects explicit false, even across a pace change, and does not ask for clean air and a pass at once", () => {
    const pins = { avoidKerbs: false, cleanAir: true, defence: "block" };
    const plan = decide({ mode: "conserve", tacticPins: pins });
    expect(plan).toMatchObject({ defence: "block", tactics: { avoidKerbs: false, cleanAir: true } });
    expect(decide({ tacticPins: pins })).toMatchObject({ overtakeRisk: "low", tactics: { battleAssist: false } });
    expect(decide({}, { gapAhead: null }).overtakeRisk).not.toBe("high");
  });
});

describe("Quick simulation team orders", () => {
  const race = () => ({
    teamOrders: {},
    cars: [
      { id: "alo", position: 1, time: 100, status: "running", teamId: "ferrari" },
      { id: "mas", position: 2, time: 101, status: "running", teamId: "ferrari" },
    ],
  });
  const request = (s, name = "swap", banned = false) => requestTeamOrder(s, "ferrari", name, { teamOrdersBanned: banned });

  it("keeps the original direction until the road is clear, and confirms only an actual order change", () => {
    const s = race();
    request(s);
    const [f, b] = s.cars;
    const expectPending = (why, pair = s.cars, yellow = false) => {
      expect(quickTeamSwap(s, "ferrari", pair, yellow)).toBeNull();
      expect(s.teamSwaps.ferrari.stage).toBe(why);
      expect(s.teamOrders.ferrari).toBe("swap");
      expect(f.time).toBe(100);
    };
    expectPending("restricted", s.cars, true);
    s.safetyCar = { virtual: true };
    expectPending("restricted");
    s.safetyCar = null;
    f.pit = "medium";
    expectPending("boxes");
    f.pit = null;
    expectPending("traffic", [f, { teamId: "other", time: 100.4 }, b]);
    b.time = 106;
    expectPending("gap");
    b.time = 102;
    expect(quickTeamSwap(s, "ferrari", s.cars)).toEqual({ type: "swap", carId: "mas", otherId: "alo" });
    expect(f.time).toBeGreaterThan(b.time);
    expect(s.teamOrders.ferrari).toBe("free");
  });

  it("rejects banned or malformed orders and forgets a cancelled request", () => {
    const s = race();
    request(s, "hold", true);
    request(s, "swap", true);
    request(s, "invalid");
    expect(s.teamOrders).toEqual({});
    request(s);
    request(s, "hold");
    expect(s.teamOrders.ferrari).toBe("hold");
    expect(s.teamSwaps.ferrari).toBeUndefined();
    request(s, "free");
    expect(s.teamOrders.ferrari).toBe("free");
  });

  it("never swaps back after a stop or awards a pass over a retired team-mate", () => {
    for (const cause of ["settled", "stopped"]) {
      const s = race();
      request(s);
      if (cause === "settled") s.cars[1].time = 98;
      else s.cars[1].status = "retired";
      expect(quickTeamSwap(s, "ferrari", s.cars)).toBeNull();
      expect(s.teamSwaps.ferrari.stage).toBe(cause);
      expect(s.teamOrders.ferrari).toBe("free");
      expect(s.cars[0].time).toBe(100);
    }
  });
});
