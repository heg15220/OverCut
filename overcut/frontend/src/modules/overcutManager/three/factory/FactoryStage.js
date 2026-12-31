/** The factory's 3D stage on screen (RF-3D-02, RNF-02, RNF-09): the team's car, a real button on every part, three rooms. */

import React, { useEffect, useRef } from "react";
import { reducedMotion } from "../../components/motion";
import { t } from "../../components/texts";
import { createAssetCar } from "../assets/assetCar";
import { carAssetFor } from "../assets/manifest";
import { buildCar } from "../carModel";
import { createOwnCar } from "../ownCar/ownCar";
import { createFactoryStage } from "./factoryScene";

export default function FactoryStage({ year, team, mode, part, pins, onPick, shift = 0, children }) {
  const host = useRef(null);
  const stage = useRef(null);
  const marks = useRef({});
  const latest = useRef({});
  latest.current = { mode, part, shift };
  const { id, color, color2, name, short, custom, brand } = team;

  useEffect(() => {
    const node = host.current;
    const canvas = document.createElement("canvas");
    node.prepend(canvas);
    const scene = createFactoryStage({ canvas, colour: color, name, still: reducedMotion() });
    stage.current = scene;
    if (process.env.NODE_ENV !== "production") window.__factory = scene;
    const compound = year >= 2007 ? "soft" : null;
    const asset = custom ? null : carAssetFor(year, id);
    const procedural = custom ? null : buildCar({ year, color, color2, name, compound });
    const car = custom
      ? createOwnCar({ brand: brand || {}, short, name, color, color2, year, compound, renderer: scene.renderer, closeUp: true, hero: true })
      : asset ? createAssetCar({ asset, placeholder: procedural, renderer: scene.renderer, year, closeUp: true, hero: true }) : procedural;
    scene.setCar(car);
    scene.setMode(latest.current.mode);
    const resize = () => scene.resize(node.clientWidth || 800, node.clientHeight || 480, node.clientWidth > 900 ? latest.current.shift : 0);
    resize();
    scene.focus(latest.current.part, { instant: true });
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    let seen = true;
    const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    sight.observe(node);
    let [handle, last] = [0, performance.now()];
    const loop = (now) => {
      handle = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!seen || document.hidden || document.documentElement.classList.contains("oc-still")) return;
      scene.frame(dt);
      Object.entries(marks.current).forEach(([key, pin]) => {
        if (!pin) return;
        const spot = scene.project(key);
        pin.style.visibility = spot ? "visible" : "hidden";
        if (spot) pin.style.transform = `translate(${(spot.x * node.clientWidth).toFixed(1)}px, ${(spot.y * node.clientHeight).toFixed(1)}px)`;
      });
    };
    handle = requestAnimationFrame(loop);
    let drag = null;
    const down = (event) => { drag = [event.clientX, event.clientY]; };
    const move = (event) => {
      if (!drag) return;
      scene.orbit(event.clientX - drag[0], event.clientY - drag[1]);
      drag = [event.clientX, event.clientY];
    };
    const up = () => { drag = null; };
    const wheel = (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      scene.zoom(Math.exp(event.deltaY * 0.002));
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      cancelAnimationFrame(handle);
      observer.disconnect();
      sight.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      scene.setCar(null);
      car.userData.own?.dispose();
      scene.dispose();
      canvas.remove();
      stage.current = null;
    };
    // One car per team and season.
  }, [year, id, color, color2, name, short, custom, brand]);

  useEffect(() => stage.current?.setMode(mode), [mode]);
  useEffect(() => stage.current?.focus(part), [part]);

  return (
    <div className={`mn-fact-stage${part ? " is-close" : ""}`} ref={host} role="group" aria-label={t("El coche en la fábrica: arrastra para girar", "The car at the factory: drag to turn")}>
      {pins.map((pin) => (
        <div key={pin.id} className={`mn-fact-pin${part === pin.id ? " is-on" : ""}${pin.busy ? " is-busy" : ""}`} ref={(node) => { marks.current[pin.id] = node; }}>
          <button type="button" aria-pressed={part === pin.id} onClick={() => onPick(pin.id)}><i aria-hidden="true" /><span>{pin.name}</span></button>
        </div>
      ))}
      {children}
    </div>
  );
}
