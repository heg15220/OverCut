/** RF-SIM-09/10, RF-3D-04, RNF-05/07, SRS §7.2. */
import { createReplayArchive, hasAction } from "./replayArchive";
import { REPLAY, planReplay, replayPoseAt, replaySpan } from "./replayBuffer";
import { eventBanners } from "../hudBanners";

const setup = () => {
  const source = {
    current: { cars: [{ id: "a" }, { id: "b" }] },
    sample: (car, t) => ({ x: car.id === "a" ? t * 2 : 12 + t, progress: t / 90, v: 50 }),
  };
  const desk = createReplayArchive(source, { ...REPLAY, archiveSize: 3 });
  desk.record(0);
  desk.record(12);
  return desk;
};

test("a pass confirmed a sector later still contains the original approach, crossing and exit", () => {
  const desk = setup();
  const pass = { type: "pass", carId: "a", otherId: "b", at: 12, confirmedAt: 48 };
  const [banner] = eventBanners({ events: [pass], isUser: () => true });
  desk.remember(pass, 12);
  desk.record(15);
  desk.record(48);
  const clip = desk.find(banner.replayEvent);
  expect(hasAction(clip)).toBe(true);
  expect(replaySpan(desk.ring).from).toBeGreaterThan(clip.at);
  const plan = planReplay({ event: clip, at: clip.at, trigger: "pass" }, clip, { year: 2013 });
  expect(plan.from).toBeLessThan(12);
  expect(plan.to).toBeGreaterThan(12);
  const lead = (t) => replayPoseAt(clip, "a", t).x - replayPoseAt(clip, "b", t).x;
  expect(lead(plan.from)).toBeLessThan(0);
  expect(lead(plan.at)).toBe(0);
  expect(lead(plan.to)).toBeGreaterThan(0);
  expect(plan.angles.every((angle) => Math.abs(angle.from - 12) >= REPLAY.angles.minSec / 2)).toBe(true);
});

test("a decision links back through the investigation, even in reverse order and after eviction of unrelated clips", () => {
  const desk = setup();
  const hit = desk.remember({ type: "impact", carId: "b", other: "a", t: 11.8 }, 12);
  const attention = { type: "investigation", carId: "a", otherId: "b", offence: "collision" };
  expect(desk.remember(attention, 12)).toBe(hit);
  for (let t = 13; t < 24; t += 1) {
    desk.record(t);
    desk.remember({ type: "pass", carId: "a", otherId: "b" }, t);
  }
  desk.record(180, true);
  expect(desk.remember({ type: "penalty", carId: "a", offence: "collision" }, 180)).toBe(hit);
  expect(hit.at).toBe(11.8);
  expect(hasAction(hit)).toBe(true);
  expect(desk.remember({ type: "penalty", carId: "a", offence: "speeding" }, 180)).toBeUndefined();
});

test("a seek never fabricates a lead-in or offers a clip after the event", () => {
  const desk = setup();
  desk.record(200, true);
  desk.record(202);
  expect(replaySpan(desk.ring)).toEqual({ from: 200, to: 202 });
  expect(desk.remember({ type: "mistake", carId: "b" }, 198)).toBeNull();
  expect(planReplay({ trigger: "pass", at: 199, event: {} }, desk.ring)).toBeNull();
});
