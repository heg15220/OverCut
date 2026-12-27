/**
 * The kit of an own team on a turntable: one of its drivers with his helmet and a mechanic (RF-CAR-06, RF-3D-05,
 * RNF-02, RNF-09). For React.lazy; it starts when it is on screen, turns slowly, follows the pointer and frees its
 * renderer when it leaves. Props: { brand, year, short, name, height, className, label }.
 */
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import CREW_ASSETS from "../../data/pit-crew-assets.json";
import PIT_CREW from "../../data/balance/pit-crew.json";
import { normalizeBrand } from "../../engine/ownTeam/brand";
import { t } from "../../components/texts";
import { createHelmetLod, helmetMaterialFor, visorMaterialFor, helmetPrimitive } from "../assets/helmets";
import { helmetFor } from "../assets/helmetPick";
import { loadGltfUrl } from "../assets/loader";
import { crewAssetUrl, crewCacheFamily, boneNodeName } from "../pitCrewRig";
import { createRenderer, studioEnvironmentFor } from "../studio";
import { canRender3D } from "../support";
import { crewMaterialFor } from "./crewKit";
import { KIT } from "./kit";

const V = KIT.preview;

/** The pit crew's own figure, in the brand's kit. A driver takes off the crew helmet for the one he races in. */
export const dressFigure = (source, kit) => {
  const figure = cloneSkinned(source);
  const meshes = [];
  figure.traverse((node) => node.isMesh && meshes.push(node));
  meshes.forEach((mesh) => {
    const colour = PIT_CREW.tint[mesh.material.name];
    const dressed = crewMaterialFor({ mesh, frame: figure, material: mesh.material, closeUp: true, ...kit });
    if (dressed) mesh.material = dressed;
    else if (colour) {
      mesh.material = mesh.material.clone();
      mesh.material.color.set(colour);
      mesh.userData.ownMaterial = true;
    }
    mesh.frustumCulled = false;
  });
  // Arms closer to the body than the rest pose of the rig.
  [["upperArm.L", 1], ["upperArm.R", -1]].forEach(([bone, side]) => {
    figure.getObjectByName(boneNodeName(bone))?.rotateZ((side * V.armsInDeg * Math.PI) / 180);
  });
  return { figure, meshes };
};

export const putHelmet = ({ figure, meshes }, kit, renderer) => {
  const worn = meshes.filter((mesh) => mesh.material.name === "crew_helmet" || mesh.material.name === "visor");
  const head = figure.getObjectByName("head");
  if (!worn.length || !head) return null;
  figure.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  worn.forEach((mesh) => {
    for (let k = 0; k < mesh.geometry.attributes.position.count; k += 1) box.expandByPoint(mesh.localToWorld(mesh.getVertexPosition(k, v)));
    mesh.visible = false;
  });
  const pick = helmetFor({ driverId: null, year: kit.year, team: { brand: kit.brand, short: kit.short } });
  const group = new THREE.Group();
  const size = box.getSize(new THREE.Vector3());
  // The crew's helmet is the same shape: its middle is the head's, a little under the crown.
  group.position.copy(box.max).add(box.min).multiplyScalar(0.5);
  group.position.y = box.max.y - size.y * 0.47;
  const parts = helmetPrimitive();
  const shell = new THREE.Mesh(parts.shell, helmetMaterialFor(pick.design));
  const visor = new THREE.Mesh(parts.visor, visorMaterialFor(pick.design.visorTint));
  group.add(shell, visor);
  let lod = null;
  if (pick.asset) {
    lod = createHelmetLod({ asset: pick.asset, design: pick.design, shell: pick.shell, renderer, closeUp: true, onShow: () => {
      shell.visible = false;
      visor.visible = false;
    } });
    group.add(lod);
  }
  // Helmets look along +X, the figure along -Z.
  group.rotation.y = Math.PI / 2;
  figure.add(group);
  figure.updateMatrixWorld(true);
  head.attach(group);
  return lod;
};

export default function KitPreview({ brand, year = 2026, short = "", name = "", height = 320, className = "", label }) {
  const mount = useRef(null);
  const stage = useRef(null);
  const [failed, setFailed] = useState(() => !canRender3D());
  const look = JSON.stringify(brand || null);

  useEffect(() => {
    const host = mount.current;
    if (!host || failed) return undefined;
    const canvas = document.createElement("canvas");
    Object.assign(canvas.style, { width: "100%", height: "100%", display: "block", touchAction: "pan-y", cursor: "grab" });
    host.appendChild(canvas);
    let renderer;
    try {
      renderer = createRenderer(canvas, { alpha: true, shadows: false, tone: "neutral", supersample: true });
    } catch {
      host.removeChild(canvas);
      setFailed(true);
      return undefined;
    }
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.environment = studioEnvironmentFor(renderer);
    scene.environmentIntensity = 1.2;
    scene.add(new THREE.HemisphereLight("#dfe7f5", "#2a2d33", 1.1));
    [["#fff6ea", 1.8, 3, 4, 5], ["#a9c8ff", 2, -4, 3, -4], ["#ffffff", 0.7, -4, 2, 4]].forEach(([colour, power, x, y, z]) => {
      const lamp = new THREE.DirectionalLight(colour, power);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    });
    const camera = new THREE.PerspectiveCamera(V.fov, 1, 0.1, 40);
    const table = new THREE.Group();
    scene.add(table);
    const still = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s = { renderer, scene, camera, table, angle: V.startAngle, dressed: 0, baked: -1, onScreen: true, dirty: true };
    stage.current = s;

    const resize = () => {
      const w = host.clientWidth || 300;
      const h = host.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Both figures fit whatever the shape of the card.
      const tan = Math.tan((V.fov * Math.PI) / 360);
      const half = Math.max(V.heightM / 2, (V.figureGapM + 0.35) / camera.aspect) * V.margin;
      camera.position.set(0, V.heightM * 0.58, half / tan + 0.4);
      camera.lookAt(0, V.heightM * 0.49, 0);
      camera.updateProjectionMatrix();
      s.dirty = true;
    };
    resize();
    const sizes = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    sizes?.observe(host);
    const seen = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => { s.onScreen = entry.isIntersecting; }) : null;
    seen?.observe(host);

    let from = null;
    const down = (event) => { from = event.clientX; canvas.setPointerCapture?.(event.pointerId); };
    const move = (event) => {
      if (from === null) return;
      s.angle += (event.clientX - from) * 0.011;
      from = event.clientX;
      s.dirty = true;
    };
    const up = () => { from = null; };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    let frame = 0;
    let last = 0;
    let settle = 0;
    const loop = (now) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!s.onScreen) return;
      if (s.dressed !== s.baked) {
        // Textures and the helmet arrive in the following seconds.
        s.baked = s.dressed;
        settle = 6;
      }
      settle = Math.max(0, settle - dt);
      if (still && !s.dirty && !settle) return;
      if (!still && from === null) s.angle += dt * V.turnRadPerSec;
      s.dirty = false;
      table.children.forEach((figure) => { figure.rotation.y = figure.userData.face + s.angle; });
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      sizes?.disconnect();
      seen?.disconnect();
      s.clear?.();
      scene.environment = null;
      renderer.dispose();
      renderer.forceContextLoss();
      host.removeChild(canvas);
      stage.current = null;
    };
  }, [failed]);

  useEffect(() => {
    const s = stage.current;
    if (!s) return undefined;
    let live = true;
    const kit = { brand: normalizeBrand(brand || {}), year, short, name };
    const file = CREW_ASSETS.figure.lod[0].file;
    loadGltfUrl(crewAssetUrl(file), s.renderer, { family: crewCacheFamily(), label: file }).then((gltf) => {
      if (!live || stage.current !== s) return;
      s.clear?.();
      const driver = dressFigure(gltf.scene, kit);
      const mechanic = dressFigure(gltf.scene, kit);
      const lod = putHelmet(driver, kit, s.renderer);
      [[driver, -1], [mechanic, 1]].forEach(([{ figure }, side]) => {
        const stand = new THREE.Group();
        stand.add(figure);
        stand.position.x = side * V.figureGapM;
        stand.userData.face = Math.PI;
        s.table.add(stand);
      });
      s.dressed += 1;
      s.clear = () => {
        if (lod) lod.userData.disposed = true;
        [...driver.meshes, ...mechanic.meshes].forEach((mesh) => {
          mesh.skeleton?.dispose();
          if (mesh.userData.ownMaterial) mesh.material.dispose();
        });
        s.table.clear();
        s.clear = null;
      };
    }).catch(() => live && setFailed(true));
    return () => { live = false; };
    // The look as text: the studio may hand over a new but equal brand on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, year, short, name, failed]);

  const text = label || t("Mono y casco del piloto y mono de los mecánicos", "Driver's overalls and helmet, and the pit crew's overalls");
  return (
    <div ref={mount} className={`mn-kitpreview ${className}`.trim()} style={{ height, position: "relative" }} role="img" aria-label={text}>
      {failed && <p className="mn-hint">{t("La vista previa en 3D no está disponible en este dispositivo.", "The 3D preview is not available on this device.")}</p>}
    </div>
  );
}
