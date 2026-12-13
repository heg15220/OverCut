/**
 * The real circuit on the weekend briefing (RF-3D-01): the calibrated GLB from
 * the asset manifest, seen from a slow orbit around its spline.
 *
 * Kept cheap on purpose (RNF-02): no shadows, pixel ratio capped at 1.5, a
 * frame every 50 ms at most, nothing drawn while the card is off screen or the
 * tab hidden, and a single still frame when the player prefers reduced motion.
 * The historic loader caches its parsed GLB. Atlas shares only versioned
 * bytes with the race and releases its own scene on close. A missing file calls `onError`
 * and the card keeps its 2D map (RF-3D-02).
 */

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { createRenderer, environmentFor } from "./studio";
import { loadCircuitAsset } from "./assets/assetCircuit";
import { detailCircuit } from "./circuitDetail";

const FRAME_MS = 50;
const TURN_PER_SECOND = 0.05;

export default function CircuitPreview({ asset, circuit, active = true, label, onReady, onError, background = "#0e1520" }) {
  const mount = useRef(null);
  const visibility = useRef(null);
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    const host = mount.current;
    if (!host || (!asset && !circuit?.atlasId)) return undefined;
    const canvas = document.createElement("canvas");
    const scene = new THREE.Scene();
    let renderer;
    try {
      renderer = createRenderer(canvas, { shadows: false });
      scene.environment = environmentFor(renderer);
    } catch {
      renderer?.dispose();
      renderer?.forceContextLoss?.();
      callbacks.current.onError?.();
      return undefined;
    }
    const lost = () => callbacks.current.onError?.();
    canvas.addEventListener("webglcontextlost", lost);
    canvas.style.visibility = "hidden";
    host.appendChild(canvas);
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setClearColor(background, 1);
    scene.background = new THREE.Color(background);
    scene.add(new THREE.HemisphereLight("#dfe9ff", "#1a2230", 0.9));
    const sun = new THREE.DirectionalLight("#fff6e8", 2);
    sun.position.set(0.6, 1, 0.35);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(28, 1.6, 1, 20000);
    const view = { center: new THREE.Vector3(), radius: 600, angle: -0.6, ready: false };

    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = false;
    let disposed = false;
    let detail = null;
    let seconds = 0;
    let handle = 0;
    let last = 0;
    let lastFrame = 0;
    let presented = false;
    let survey;

    const place = () => {
      const { center, radius, angle } = view;
      let horizontal = radius * 1.9, height = radius * 1.05;
      if (circuit?.atlasId) {
        // Fit a cylinder around the entire racing line for every azimuth.
        // The large satellite terrain around it must not determine the zoom.
        const slope = Math.tan(camera.fov * Math.PI / 360) * 0.92;
        const sin = 0.5, cos = Math.sqrt(0.75);
        const distance = Math.max(
          radius * Math.hypot(cos, 1 / (camera.aspect * slope)) + view.relief * sin,
          radius * (cos + sin / slope) + view.relief * (sin + cos / slope)
        );
        horizontal = distance * cos;
        height = distance * sin;
        scene.fog.near = distance + radius;
        scene.fog.far = distance + radius * 4;
      }
      camera.position.set(center.x + Math.cos(angle) * horizontal, center.y + height, center.z + Math.sin(angle) * horizontal);
      camera.lookAt(center);
    };
    const draw = () => {
      if (!visible || !view.ready || disposed || document.hidden) return;
      place();
      detail.update(seconds, 0, undefined, camera);
      // gateRenderer can skip the first draws while shaders are linking.
      // Keep the map and retry even when reduced motion requests one still.
      const before = renderer.info?.render.frame;
      renderer.render(scene, camera);
      if (before !== undefined && before === renderer.info.render.frame) return;
      if (!presented) {
        presented = true;
        canvas.style.visibility = "visible";
        callbacks.current.onReady?.(survey);
      }
    };
    const resize = () => {
      const width = host.clientWidth || 320;
      const height = host.clientHeight || 200;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (view.ready) draw();
    };
    resize();
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(host);
    const loop = (time) => {
      if (!visible || disposed) return;
      if (time - lastFrame >= FRAME_MS) {
        const dt = !reduce && last ? Math.min(0.2, (time - last) / 1000) : 0;
        last = time;
        lastFrame = time;
        view.angle += dt * TURN_PER_SECOND;
        seconds += dt;
        draw();
      }
      if (!reduce || !presented) handle = requestAnimationFrame(loop);
    };

    visibility.current = enabled => {
      visible = enabled;
      cancelAnimationFrame(handle);
      if (!visible || !view.ready) return;
      last = 0;
      draw();
      if (!reduce || !presented) handle = requestAnimationFrame(loop);
    };

    const pending = circuit?.atlasId
      ? import("./atlas/race").then(({loadAtlasPreview}) => !disposed && loadAtlasPreview(circuit, renderer, () => disposed))
      : loadCircuitAsset(asset, renderer);
    pending
      .then(model => {
        if (disposed) {
          model?.detail?.dispose();
          return;
        }
        if (!model) {
          callbacks.current.onError?.();
          return;
        }
        const { scene: track, spline } = model;
        survey = model.survey;
        detail = model.detail || detailCircuit(track, { id: asset.splineId, renderer, quality: "low" });
        scene.add(track);
        // Frame the road, not the whole mesh (a sky dome or far scenery would shrink it to a dot).
        const box = new THREE.Box3();
        (spline.points || []).forEach(([x, y, z]) => box.expandByPoint(new THREE.Vector3(x, y, z)));
        if (box.isEmpty()) box.setFromObject(track);
        box.getCenter(view.center);
        const size = box.getSize(new THREE.Vector3());
        view.radius = Math.max(size.x, size.z) * 0.5 || 600;
        if (circuit?.atlasId) {
          view.relief = size.y / 2;
          for (const [x, , z] of spline.points) {
            view.radius = Math.max(view.radius, Math.hypot(x - view.center.x, z - view.center.z));
          }
        }
        camera.near = Math.max(1, view.radius / 200);
        camera.far = view.radius * 12;
        camera.updateProjectionMatrix();
        scene.fog = new THREE.Fog(background, view.radius * 2.6, view.radius * 6);
        view.ready = true;
        visibility.current(visible);
      })
      .catch(() => {
        if (!disposed) callbacks.current.onError?.();
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(handle);
      resizeObserver?.disconnect();
      visibility.current = null;
      canvas.removeEventListener("webglcontextlost", lost);
      detail?.dispose();
      scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [asset, circuit, background]);

  useEffect(() => {
    visibility.current?.(active);
  }, [active, asset, circuit, background]);

  return <div ref={mount} className="wk-preview" role="img" aria-label={label} />;
}
