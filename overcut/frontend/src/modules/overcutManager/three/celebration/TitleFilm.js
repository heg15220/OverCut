import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { IconFastForward, IconPause, IconPlay } from "../../components/icons";
import { t } from "../../components/texts";
import { CrewCredit, HelmetCredits } from "../HelmetCredits";
import { buildCar } from "../carModel";
import { carAssetFor } from "../assets/manifest";
import { createAssetCar } from "../assets/assetCar";
import { createHelmetLod, dressDriver, seatFor } from "../assets/helmets";
import { createOwnCar } from "../ownCar/ownCar";
import { ownNumberOf, ownTeamOf } from "../ownCar/ownTeams";
import { wearHead } from "../crewLook";
import { createRenderer, disposeTree, studioEnvironmentFor } from "../studio";
import { createPerson, loadPeople } from "./person";
import { finishStraight, flyingGold } from "./finishStraight";
import { burnout } from "./burnout";
import { ease, SHOW_SECONDS, SPIN_SECONDS } from "./titleMotion";

function carFor(model, id, renderer) {
  const { team, year, own, asset, round, race, calendar, kit } = model;
  const number = Math.max(0, team.drivers.indexOf(id));
  const options = { year, color: team.color, color2: team.color2, name: team.name,
    compound: year >= 2007 ? "soft" : null, tcam: number ? "#f5e400" : "#10141a" };
  const display = { renderer, closeUp: true, hero: false };
  const standard = own ? null : buildCar(options);
  const car = own ? createOwnCar({ ...own, ...options, ...display, number: ownNumberOf(team, number), sheets: "race" }) :
    asset ? createAssetCar({ asset, placeholder: standard, year, ...display }) : standard;
  dressDriver(car, { driverId: id, year, grandPrixId: race.grandPrixId, round, calendar, team: kit, renderer, closeUp: true });
  return car;
}

// A static, helmeted victory pose on the monocoque. The body is a copy of
// the game's skinned team figure. The helmet uses the same event-specific
// pick as the cockpit, with its own local visibility and no edits to the GLB.
function poseFor(person, car, renderer, wake) {
  const { root } = person;
  const helmet = root.getObjectByName("head_helmet");
  wearHead(root, { head: "helmet" });
  const head = root.getObjectByName("head");
  const pick = car.userData.driver?.pick;
  if (head && pick?.asset) {
    const lod = createHelmetLod({ ...pick, renderer, closeUp: true, onShow: () => { if (helmet) helmet.visible = false; wake(); } });
    lod.position.set(0, .13, -.026);
    lod.rotation.y = Math.PI / 2;
    head.add(lod);
  }
  const pose = person.update("up", .43, .04, { body: 0, head: -6 });
  root.position.y = -pose.hop;
  root.rotation.y = -2.37;
}

function teamPhoto(scene, model, cars, renderer, wake) {
  const cast = new THREE.Group();
  scene.add(cast);
  const figures = [];
  let stopped = false;
  const { year, kit, pair, asset } = model;
  loadPeople(renderer).then(people => {
    if (stopped || !people.near || !people.solver) return;
    const entry = { ...kit, teamId: kit.id, teamName: kit.name };
    if (!pair) {
      const celebrant = createPerson({ key: "podium-race-suit", people, entry, year });
      poseFor(celebrant, cars[0], renderer, wake);
      const seat = seatFor({ year, asset: cars[0].userData.asset || asset });
      const { head } = seat;
      celebrant.root.position.set(head[0] + .1, head[1] - .19 + celebrant.root.position.y, .02);
      cast.add(celebrant.root);
      figures.push(celebrant);
    }
    const count = pair ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const mechanic = createPerson({ key: "title-crew-" + i, people, entry, year, cap: true });
      const { root } = mechanic;
      root.position.set(-3.9 - .18 * Math.sin(i * 2.8), 0, .79 * (i - (count - 1) / 2) + .21);
      root.rotation.y = -2.07 + (i % 3) * .17;
      const pose = mechanic.update(i % 3 === 1 ? "clap" : "up", i * .17, .05, { body: 0, head: i % 2 ? -7 : 7 });
      // Borrow the raised arms from the pit wall, not the jump.
      root.position.y = -pose.hop;
      figures.push(mechanic);
      cast.add(root);
    }
    cast.traverse(node => { if (node.isSkinnedMesh) node.castShadow = true; });
    wake();
  }).catch(() => { /* Keep the two cars and board when no skeleton is available. */ });
  return {
    show(visible) {
      cast.visible = visible;
      for (const car of cars) {
        const driver = car.userData.driver;
        if (driver?.figure) driver.figure.visible = !!car.userData.shown && !(visible && figures.length);
        const placeholder = car.userData.placeholder || car;
        if (placeholder.userData.head) placeholder.userData.head.visible = !(visible && figures.length);
        if (driver?.rigs[0]?.arms) driver.rigs[0].arms.visible = !(visible && figures.length);
      }
    },
    dispose() {
      stopped = true;
      figures.forEach(person => person.dispose());
      cast.traverse(node => { if (node.name === "helmet-glb") node.userData.disposed = true; });
    },
  };
}

function stageFor(host, model, wake) {
  const canvas = document.createElement("canvas");
  const renderer = createRenderer(canvas, { tone: "neutral" });
  renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
  host.appendChild(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#080f22");
  scene.fog = new THREE.FogExp2("#0c172c", .026);
  scene.environment = studioEnvironmentFor(renderer);
  scene.environmentIntensity = 1.3;
  const camera = new THREE.PerspectiveCamera(32, 2, .08, 95);
  const key = new THREE.DirectionalLight("#fff5db", 2.55);
  key.position.set(3.2, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -.00025;
  key.shadow.normalBias = .018;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .2, far: 22 });
  key.shadow.camera.updateProjectionMatrix();
  const rim = new THREE.DirectionalLight("#a9ccff", 3);
  rim.position.set(-3, 5, -6);
  scene.add(key, rim, new THREE.HemisphereLight("#e2f1ff", "#756449", .84));
  const road = finishStraight(scene, model);
  const gold = flyingGold(road.stage, model.team);
  const cars = model.ids.map(id => carFor(model, id, renderer));
  cars.forEach(car => {
    scene.add(car);
    car.userData.onShow?.push(wake);
  });
  const spin = burnout(road.stage, cars[0]);
  const cast = teamPhoto(scene, model, cars, renderer, wake);
  let w = 0, h = 0;
  const { pair } = model;
  return {
    draw(t) {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height) return;
      if (w !== width || h !== height) {
        w = width;
        h = height;
        camera.aspect = w / h;
        renderer.setSize(w, h, false);
      }
      const photo = t >= SPIN_SECONDS;
      const progress = ease((t - SPIN_SECONDS) / (SHOW_SECONDS - SPIN_SECONDS));
      const shotTime = t - SPIN_SECONDS;
      const shape = Math.max(1, (pair && photo ? 2 : 1.8) / camera.aspect);
      road.update(t, photo);
      gold.update(shotTime, photo);
      spin(t, photo);
      cast.show(photo);
      if (cars[1]) cars[1].visible = photo;
      if (!photo) {
        const p = cars[0].position;
        const alpha = .3 + .8 * ease(t / SPIN_SECONDS);
        const radius = 6.4 + 3.15 * ease(t / SPIN_SECONDS);
        camera.position.set(Math.sin(alpha) * radius, 10.2 - 4.5 * ease(t / SPIN_SECONDS), Math.cos(alpha) * radius);
        camera.lookAt(p.x * .58, .22, p.z * .58);
        camera.fov = 40 * Math.min(shape, 1.4);
      } else {
        cars[0].position.set(0, 0, pair ? 1.24 : 0);
        cars[0].rotation.y = pair ? .065 : 0;
        if (cars[1]) {
          cars[1].position.set(-.48, 0, -1.26);
          cars[1].rotation.y = -.09;
        }
        const alpha = (pair ? .99 : .86) - .32 * progress;
        const radius = (pair ? 9.5 : 8.45) - progress * .66;
        camera.position.set(Math.sin(alpha) * radius, pair ? 2.4 - progress * .36 : 1.43 - progress * .46, Math.cos(alpha) * radius);
        camera.lookAt(.14, pair ? .68 : 1.06, 0);
        camera.fov = 29 * Math.min(1.7, shape);
      }
      camera.updateProjectionMatrix();
      // The game's parallel shader gate may skip rendering while a new
      // material compiles. Never publish a still until a frame was drawn.
      const frame = renderer.info.render.frame;
      renderer.render(scene, camera);
      if (frame === renderer.info.render.frame) return false;
      host.dataset.shot = photo ? "board" : "donuts";
      host.dataset.asset = cars[0].userData.shown ? "glb" : "procedural";
      return true;
    },
    dispose() {
      cast.dispose();
      gold.dispose();
      cars.forEach(car => {
        if (car.userData.onShow) car.userData.onShow = car.userData.onShow.filter(fn => fn !== wake);
        car.userData.own?.dispose();
        car.traverse(node => { if (node.name === "helmet-glb") node.userData.disposed = true; });
      });
      // GLB geometry and livery textures are shared with the race. Do not
      // recursively dispose the cars, crew or helmets.
      road.dispose();
      disposeTree(road.stage);
      scene.environment?.dispose();
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

// Mount only after a title has been awarded. No listeners, RAF or GLB loads
// on the timing tower, in an ordinary GP or when the title has been lost.
export default function TitleFilm({ result, onFail }) {
  const { ctx, tables, kind } = result;
  const { career } = ctx;
  const { world, teamId, round, year } = career;
  const controls = useRef(null), mount = useRef(null);
  const [mode, setMode] = useState("play");
  const [board, setBoard] = useState(false);
  const [model] = useState(() => {
    const team = world.teams[teamId];
    const official = (ctx.sprint ? career.weekend.sprint : career.weekend.result).rows;
    const finishers = official.filter(row => row.teamId === teamId);
    const constructors = kind === "constructors";
    const primary = !constructors ? tables.drivers.winner.id : finishers[0]?.driverId ?? team.drivers[0];
    const ids = constructors ? [...new Set([primary, ...finishers.map(row => row.driverId), ...team.drivers])].slice(0, 2) : [primary];
    const own = ownTeamOf(world.teams, teamId);
    const asset = own ? null : carAssetFor(year, teamId);
    const kit = { id: teamId, color: team.color, color2: team.color2, name: team.name, short: team.short, brand: own?.brand };
    return {
      ids, team, kit, pair: ids.length === 2, own, asset, year, calendar: world.races, race: world.races[round], round: round + 1,
      drive: finishers.some(r => r.driverId === primary && r.status === "finished"),
      labels: { stars: kind === "double" ? "★ ★" : "★", team: team.name,
        top: kind === "double" ? t("DOBLE", "DOUBLE") : t("MUNDIAL", "WORLD"),
        bottom: kind === "double" ? t("CORONA", "CROWN") : constructors ? t("EQUIPOS", "TEAMS") : t("PILOTOS", "DRIVERS") },
    };
  });

  useEffect(() => {
    const host = mount.current;
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const start = model.drive ? 0 : SPIN_SECONDS;
    let time = motion?.matches ? SHOW_SECONDS : start;
    let playing = !motion?.matches, photo = time >= SPIN_SECONDS;
    setMode(playing ? "play" : "ended");
    setBoard(photo);
    let stopped = false, inView = true, frame = 0, last;
    let stage, pendingSince;
    const draw = now => {
      frame = 0;
      if (stopped || document.hidden || !inView) return;
      if (playing && last !== undefined) time = Math.min(SHOW_SECONDS, time + Math.max(0, Math.min(.13, (now - last) / 1000)));
      last = now;
      if (photo !== (time >= SPIN_SECONDS)) { photo = !photo; setBoard(photo); }
      try {
        if (stage.draw(time) === false) {
          last = undefined;
          pendingSince ??= now;
          if (now - pendingSince > 12000) { onFail(true); return; }
          frame = requestAnimationFrame(draw);
          return;
        }
        pendingSince = undefined;
      } catch {
        onFail(true);
        return;
      }
      if (playing && time >= SHOW_SECONDS) { playing = false; setMode("ended"); }
      if (playing) frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      last = undefined;
      if (!stopped && !frame && !document.hidden && inView) frame = requestAnimationFrame(draw);
    };
    try {
      stage = stageFor(host, model, wake);
    } catch {
      onFail(true);
      return undefined;
    }
    const lostContext = () => { if (!stopped) onFail(true); };
    host.addEventListener("webglcontextlost", lostContext, true);
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(wake) : null;
    resize?.observe(host);
    const visibility = typeof IntersectionObserver === "function" ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      wake();
    }) : null;
    visibility?.observe(host);
    const still = () => {
      if (!motion?.matches) return;
      playing = false;
      time = SHOW_SECONDS;
      setMode("ended");
      wake();
    };
    document.addEventListener("visibilitychange", wake);
    motion?.addEventListener?.("change", still);
    controls.current = {
      toggle() {
        if (time >= SHOW_SECONDS) time = start;
        playing = !playing;
        setMode(playing ? "play" : "pause");
        wake();
      },
      finish() {
        time = SHOW_SECONDS;
        playing = false;
        setMode("ended");
        wake();
      },
    };
    wake();
    return () => {
      stopped = true;
      controls.current = null;
      host.removeEventListener("webglcontextlost", lostContext, true);
      document.removeEventListener("visibilitychange", wake);
      motion?.removeEventListener?.("change", still);
      resize?.disconnect();
      visibility?.disconnect();
      cancelAnimationFrame(frame);
      stage.dispose();
    };
  }, [model, onFail]);

  const { team, asset } = model;
  const toggle = mode === "play" ? t("Pausar", "Pause") :
    mode === "pause" ? t("Continuar", "Resume") : t("Repetir", "Replay");
  return <>
    <div ref={mount} className="tc-film" role="img"
        aria-label={t(`Celebración del campeonato de ${team.name}`, `${team.name} championship celebration`)} />
    <div className="tc-film-tools">
      <button type="button" onClick={() => controls.current?.toggle()}>
        {mode === "play" ? <IconPause size={15} /> : <IconPlay size={15} />}{toggle}
      </button>
      {!board && <button type="button" onClick={() => controls.current?.finish()}>
        <IconFastForward size={15} />{t("Foto final", "Final shot")}
      </button>}
      <details>
        <summary>{t("Créditos", "Credits")}</summary>
        <div>
          {asset && <p>{asset.chassis || team.name} · {asset.source
            ? <a href={asset.source} target="_blank" rel="noopener noreferrer">{asset.author || team.name}</a> : asset.author} · {asset.license}</p>}
          <HelmetCredits year={year} drivers={model.ids.map(driverId => ({ driverId, team: model.kit }))} />
          <CrewCredit />
        </div>
      </details>
    </div>
  </>;
}
