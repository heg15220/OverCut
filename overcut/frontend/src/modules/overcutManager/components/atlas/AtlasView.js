/** RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. Standalone atlas viewport. */
import React, { useEffect, useRef, useState } from "react";
import { t } from "../texts";
import { atlasModelUrl, readAtlasModel } from "../../three/atlas/models";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createRenderer, disposeTree } from "../../three/studio";
import { buildRoad } from "../../three/atlas/road";
import { groundHeight } from "../../three/atlas/roadTerrain";
import { buildSurroundings } from "../../three/atlas/surroundings";
import { atlasRoute } from "./AtlasViewCamera";
import { atlasSky } from "./AtlasViewSky";

const style = { position: "absolute", inset: 0, display: "block", width: "100%", height: "100%" };

export default function AtlasView({ site, mode = "orbit", playing = false, speed = 1, onProgress, onError, seek }) {
  const canvas = useRef(null);
  const [source, setSource] = useState("loading");
  const props = useRef(null);
  props.current = { mode, playing, speed, onProgress, onError, seek };

  useEffect(() => {
    if (!site || !canvas.current) return undefined;
    const element = canvas.current;
    const scene = new THREE.Scene();
    let renderer, controls, surroundings, sky, request;
    let disposed = false;

    function dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(request);
      element.removeEventListener("webglcontextlost", lost);
      controls?.dispose();
      sky?.dispose();
      surroundings?.userData.dispose();
      scene.traverse(item => { if (item.isInstancedMesh) item.dispose(); });
      disposeTree(scene);
      scene.clear();
      renderer?.dispose();
    }

    function fail(error) {
      if (disposed) return;
      dispose();
      props.current.onError?.(error);
    }

    function lost(event) {
      event.preventDefault();
      fail(new Error("WebGL context lost"));
    }

    async function start() {
      const route = atlasRoute(site);
      let model = null;
      if (atlasModelUrl(site)) {
        setSource("loading");
        model = await readAtlasModel(site, renderer, () => disposed).catch(() => null);
      }
      if (disposed) {
        if (model) {
          scene.add(model.road, model.surroundings);
          model.surroundings.userData.dispose();
          scene.traverse(item => { if (item.isInstancedMesh) item.dispose(); });
          disposeTree(scene);
        }
        return;
      }
      const road = model?.road || buildRoad(site);
      scene.add(road);
      // Distant fence mip levels carry the mean wire coverage. A binary
      // cutoff would turn the entire fence into an opaque wall at speed.
      const fence = road.getObjectByName("atlas-wire");
      if (fence) Object.assign(fence.material, {
        transparent: true, depthWrite: false, forceSinglePass: true, alphaTest: 0.01, alphaToCoverage: false,
      });
      surroundings = model?.surroundings || buildSurroundings(site);
      setSource(model ? "glb" : "procedural");
      scene.add(surroundings);
      for (const mesh of surroundings.children) {
        if (/^atlas-(broad|conifer|palm|trunks|outcrops|glazing|tents|framing)$/.test(mesh.name)) mesh.castShadow = true;
      }
      sky = atlasSky(site, scene, road, route, renderer);
      const far = Math.max(8500, route.radius * 23);
      const orbit = new THREE.PerspectiveCamera(42, 1, 1, far);
      const following = new THREE.PerspectiveCamera(60, 1, 0.13, far);
      const focus = new THREE.Vector3();
      const bearing = route.orbitDirection.clone();
      controls = new OrbitControls(orbit, element);
      controls.target.copy(route.center);
      controls.cursor.copy(route.center);
      controls.maxTargetRadius = route.radius * 1.2;
      controls.minDistance = 32;
      controls.enableDamping = true;
      controls.dampingFactor = 0.14;
      controls.screenSpacePanning = false;
      controls.zoomToCursor = true;
      controls.maxPolarAngle = Math.PI * 0.45;
      controls.minPolarAngle = 0.05;
      let width = 0, height = 0, fit = 0;
      let previousMode, previousSeek, previousPlaying, lastTime, lastProgress;
      let fraction = 0, elapsed = 0;
      let needsRender = true;
      let manual = false;
      controls.addEventListener("start", () => { manual = true; });
      controls.addEventListener("change", () => { needsRender = true; });
      const resize = (w, h) => {
        width = w;
        height = h;
        renderer.setSize(width, height, false);
        orbit.aspect = following.aspect = w / h;
        orbit.updateProjectionMatrix();
        following.updateProjectionMatrix();
        const distance = route.orbitDistance(orbit, bearing);
        if (!fit) orbit.position.copy(route.center).addScaledVector(bearing, distance);
        else orbit.position.sub(controls.target).multiplyScalar(distance / fit).add(controls.target);
        controls.maxDistance = Math.max(2.4 * distance, route.radius * 5);
        fit = distance;
        needsRender = true;
      };

      function frame(now) {
        if (disposed) return;
        try {
          const { mode, speed, seek, playing, onProgress } = props.current;
          const dt = Math.min(0.1, Math.max(0, (now - (lastTime ?? now)) * 0.001));
          lastTime = now;
          const w = element.clientWidth, h = element.clientHeight;
          if (!document.hidden && w && h) {
            if (width !== w || height !== h) resize(w, h);
            const changed = previousMode !== mode;
            if (changed) {
              previousMode = mode;
              controls.enabled = mode === "orbit";
              element.style.touchAction = controls.enabled ? "none" : "auto";
              following.fov = mode === "drive" ? 65 : 43;
              following.near = mode === "drive" ? 0.13 : 1;
              following.updateProjectionMatrix();
            }
            const seeking = previousSeek !== seek && Number.isFinite(seek?.fraction);
            previousSeek = seek;
            if (seeking) fraction = THREE.MathUtils.clamp(seek.fraction, 0, 1);
            if (playing) elapsed += dt;
            const orbital = mode === "orbit";
            const camera = orbital ? orbit : following;
            if (orbital) {
              controls.autoRotate = playing;
              controls.autoRotateSpeed = 0.43 * speed;
              if (controls.update(dt)) needsRender = true;
              if (!manual && playing) {
                // The long side rotates into the short axis of the screen.
                // Adjust distance smoothly until the first manual interaction.
                bearing.subVectors(orbit.position, controls.target).normalize();
                fit = THREE.MathUtils.damp(fit, route.orbitDistance(orbit, bearing), 6, dt);
                orbit.position.copy(controls.target).addScaledVector(bearing, fit);
              } else if (manual) {
                const floor = groundHeight(site, orbit.position.x, orbit.position.z);
                orbit.position.y = Math.max(orbit.position.y, floor + 4);
              }
            } else if (playing && !seeking) {
              fraction = route.advance(fraction, dt * speed);
            }
            if (needsRender || changed || playing || seeking) {
              if (!orbital) route.follow(camera, mode, fraction, focus);
              sky.update(camera, mode, orbital ? controls.target : focus);
              surroundings.userData.update(camera, elapsed);
              const before = renderer.info.render.frame;
              renderer.render(scene, camera);
              // The Manager renderer can defer frames during shader compilation.
              needsRender = before === renderer.info.render.frame;
            }
            if (seeking || changed || (previousPlaying && !playing) || (playing && !orbital && now - lastProgress >= 100)) {
              lastProgress = now;
              onProgress?.(fraction);
            }
            previousPlaying = playing;
          }
          if (!disposed) request = requestAnimationFrame(frame);
        } catch (error) {
          fail(error);
        }
      }
      request = requestAnimationFrame(frame);
    }
    try {
      renderer = createRenderer(element);
      element.addEventListener("webglcontextlost", lost);
      start().catch(fail);
    } catch (error) {
      fail(error);
    }
    return dispose;
  }, [site]);

  return (
    <>
      <canvas ref={canvas} style={style} aria-label={site?.name} data-model={source} />
      {source === "loading" && <span className="at-loading-model" role="status">{t("Cargando modelo 3D…", "Loading 3D model…")}</span>}
      {source === "glb" && (
        <a className="at-download" href={atlasModelUrl(site)} download={atlasModelUrl(site).split("?")[0].split("/").pop()}>
          {t("Descargar GLB", "Download GLB")}
        </a>
      )}
    </>
  );
}
