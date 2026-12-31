/**
 * The headquarters on screen (RF-HQ-01, RNF-02, RNF-09): the canvas of campusScene.js with a real button over every
 * building, so it is chosen by mouse, finger or keyboard. It stops drawing off screen, behind a dialogue and in a hidden tab.
 */

import React, { useEffect, useRef } from "react";
import { reducedMotion } from "../../components/motion";
import { t } from "../../components/texts";
import { createCampus } from "./campusScene";

export default function Campus({ year, colour, colour2, name, ink, winter, state, selected, onSelect, labels, shift = 0, children }) {
  const host = useRef(null);
  const campus = useRef(null);
  const pins = useRef({});
  const latest = useRef({});
  latest.current = { onSelect, shift, state, selected };

  useEffect(() => {
    const node = host.current;
    const canvas = document.createElement("canvas");
    node.prepend(canvas);
    const site = createCampus({ canvas, year, colour, colour2, name, ink, winter, still: reducedMotion() });
    campus.current = site;
    if (process.env.NODE_ENV !== "production") window.__campus = site;
    site.setState(latest.current.state);
    const resize = () => site.resize(node.clientWidth || 800, node.clientHeight || 480, node.clientWidth > 900 ? latest.current.shift : 0);
    resize();
    site.select(latest.current.selected, { instant: true });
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
      site.frame(dt);
      Object.entries(pins.current).forEach(([id, pin]) => {
        if (!pin) return;
        const spot = site.project(id);
        pin.style.visibility = spot ? "visible" : "hidden";
        if (spot) pin.style.transform = `translate(${Math.min(node.clientWidth - 62, Math.max(62, spot.x * node.clientWidth)).toFixed(1)}px, ${(spot.y * node.clientHeight).toFixed(1)}px)`;
      });
    };
    handle = requestAnimationFrame(loop);

    // Drag turns the camera, the wheel comes closer with Ctrl or over a chosen building, a tap picks.
    let drag = null;
    const spot = (event) => {
      const box = canvas.getBoundingClientRect();
      return [((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2];
    };
    const down = (event) => { drag = { x: event.clientX, y: event.clientY, moved: 0 }; };
    const move = (event) => {
      if (!drag) {
        if (event.target === canvas) {
          const id = site.pick(...spot(event));
          site.hover(id);
          canvas.style.cursor = id ? "pointer" : "grab";
        }
        return;
      }
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      drag = { x: event.clientX, y: event.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
      if (drag.moved > 5) site.orbit(dx, dy);
    };
    const up = (event) => {
      if (drag && drag.moved <= 5 && event.target === canvas) latest.current.onSelect(site.pick(...spot(event)));
      drag = null;
    };
    const wheel = (event) => {
      if (!event.ctrlKey && !latest.current.selected) return;
      event.preventDefault();
      site.zoom(Math.exp(event.deltaY * 0.001));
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
      site.dispose();
      canvas.remove();
      campus.current = null;
    };
    // One scene per team and season; the buildings change through setState.
  }, [year, colour, colour2, name, ink, winter]);

  useEffect(() => campus.current?.setState(state), [state]);
  useEffect(() => campus.current?.select(selected), [selected]);

  return (
    <div className="mn-fac__stage" ref={host} role="group" aria-label={t("Vista de la sede: arrastra para girar", "View of the headquarters: drag to turn")}>
      {labels.map((label) => (
        <div key={label.id} className={`mn-fac-pin${selected === label.id ? " is-on" : ""}`} ref={(node) => { pins.current[label.id] = node; }}>
          <button type="button" onClick={() => onSelect(label.id)} aria-pressed={selected === label.id}
            onPointerEnter={() => campus.current?.hover(label.id)} onPointerLeave={() => campus.current?.hover(null)} onFocus={() => campus.current?.hover(label.id)} onBlur={() => campus.current?.hover(null)}>
            <b>{label.name}</b>
            {label.detail}
          </button>
        </div>
      ))}
      {children}
    </div>
  );
}
