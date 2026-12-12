/**
 * PISTA-FLUIDA PF-4 ronda 3 (prueba manual del usuario del 11/12/2026: «sigue siendo IMPOSIBLE adelantar por dentro en la
 * frenada», Albert Park 2012, Rosberg por dentro de Vettel en la frenada; RF-SIM-07, RF-SIM-15, RNF-05): a follower with its
 * nose at the rear wheel of the car ahead and the inside of the braking for T3 (a right-hander) goes for it and takes the
 * corner in a meaningful share of the cases - not always: the draw of its execution, the defender's cover and the side by
 * side keep the rest - with every existing tactic (OVERTAKE-AI §5) as it is.
 */
import { runScenario, scenarioContext } from "./scenarioKit";

jest.setTimeout(400000);

describe("PF-4 ronda 3: the inside late-braking dive at Albert Park 2012 T3", () => {
  const T3 = 3;
  const SEEDS = 24;
  const setup = (seed, gapSec) => ({
    year: 2012,
    seed,
    lap: 6,
    at: 0.165,
    laps: 1,
    cars: [{}, { gapSec, lat: 2.4, expectedDelta: -0.3 }],
  });

  it("takes the corner from the inside in a meaningful share of the brakings, not in all", async () => {
    const context = await scenarioContext();
    let tried = 0;
    let won = 0;
    let runs = 0;
    for (let k = 1; k <= SEEDS; k += 1) {
      for (const gapSec of [0.05, 0.1]) {
        const r = runScenario(setup(`in-${k}`, gapSec), context);
        runs += 1;
        const id = r.state.cars[r.cars[1]].id;
        if (r.duels.some((d) => d.attacker === id && d.corner === T3)) tried += 1;
        if (r.passes.some((p) => p.carId === id && p.corner === T3)) won += 1;
      }
    }
    // eslint-disable-next-line no-console
    console.log(`inside dive Albert Park 2012 T3: ${runs} brakings, tried ${tried}, corner won ${won}`);
    expect(tried / runs).toBeGreaterThan(0.5);
    expect(won / runs).toBeGreaterThan(0.25);
    expect(won).toBeLessThan(runs);
  });
});
