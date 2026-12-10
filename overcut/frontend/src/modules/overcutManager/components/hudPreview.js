/**
 * HUD-R, development only (INCIDENTS.md §3; RF-3D-04): a hook to show the HUD's incident states in the running app
 * before the engine sends them (INC-1 … INC-3 pending) - damage per part, motion, smoke, limp and the §3.2 events -
 * for the browser checks and the captures of docs/manager/validation/hud-r/. Never in a build: `installHudPreview`
 * does nothing unless NODE_ENV is "development", and the view reads it through the same functions in every build
 * (they return the car and the events untouched when nothing was injected).
 *
 * From the browser console (or Playwright's eval step):
 *   __ocHud.cars()                                   ids, names and which are yours
 *   __ocHud.damage("user", { frontWing: 2, rearWing: 0, floor: 1, susp: [0, 2, 0, 0], puncture: [false, false, true, false], lossSecPerLap: 1.4 })
 *   __ocHud.incident("user2", { motion: 5, smoke: { kind: 2, rate: 60 }, limp: 0.55 })
 *   __ocHud.event({ type: "impact", carId: "P4", kind: "wall", speedKmh: 182 })   (carId: an id, "user", "user2" or "P<n>")
 *   __ocHud.clear()
 * Events are stamped with the race clock when they are injected; the view never sends anything to the engine.
 */

import { t } from "./texts";

const store = { cars: {}, events: [], tau: 0, list: [], positions: {}, countdown: undefined };
let installed = false;

export const PREVIEW_ON = process.env.NODE_ENV === "development";

/** Who `target` is: a car id, "user" / "user2" (your first or second car) or "P<n>" (the car in that place now). */
const resolve = (target) => {
  if (typeof target !== "string") return target;
  if (target === "user" || target === "user2") {
    const own = store.list.filter((car) => car.isUser);
    return own[target === "user" ? 0 : 1]?.id ?? target;
  }
  const place = /^P(\d+)$/.exec(target);
  if (place) return Object.keys(store.positions).find((id) => store.positions[id] === Number(place[1])) ?? target;
  return target;
};

/** Install window.__ocHud (development only; once). */
export const installHudPreview = () => {
  if (!PREVIEW_ON || installed || typeof window === "undefined") return;
  installed = true;
  window.__ocHud = {
    cars: () => store.list.map((car) => ({ id: car.id, name: car.name, user: Boolean(car.isUser), position: store.positions[car.id] ?? null })),
    damage: (target, damage) => {
      const id = resolve(target);
      store.cars[id] = { ...(store.cars[id] || {}), damageLive: damage };
      return id;
    },
    incident: (target, incident) => {
      const id = resolve(target);
      store.cars[id] = { ...(store.cars[id] || {}), incidentLive: incident };
      return id;
    },
    event: (event) => {
      const stamped = { ...event, carId: resolve(event.carId), otherId: event.otherId !== undefined ? resolve(event.otherId) : undefined, at: event.at ?? store.tau, preview: true };
      store.events.push(stamped);
      return stamped;
    },
    // HUD-R2: the tower's lap board as with `left` laps to go ("last" for the last lap, null to clear).
    lapsLeft: (left) => {
      if (left === null || left === undefined) store.countdown = undefined;
      else if (left === "last") store.countdown = { left: 1, last: true, label: t("Última vuelta", "Final lap") };
      else store.countdown = { left, last: false, label: t(`Quedan ${left} vueltas`, `${left} laps to go`) };
      return store.countdown ?? null;
    },
    clear: () => {
      store.cars = {};
      store.events = [];
      store.countdown = undefined;
    },
  };
};

/** The view tells the hook its cars, their places and the race clock (every frame; no copies). */
export const previewFrame = (cars, positions, tau) => {
  if (!installed) return;
  store.list = cars;
  store.positions = positions;
  store.tau = tau;
};

/** The car with what was injected for it (a shallow copy), or the car itself. */
export const previewCar = (car) => {
  if (!installed || !car || !store.cars[car.id]) return car;
  return { ...car, ...store.cars[car.id] };
};

/** HUD-R2: the lap countdown injected with __ocHud.lapsLeft, or the view's own. */
export const previewCountdown = (countdown) => (installed && store.countdown !== undefined ? store.countdown : countdown);

/** The events injected so far (already at or before the clock when they were made). */
export const previewEvents = (tau) => (installed ? store.events.filter((event) => event.at <= tau) : []);
