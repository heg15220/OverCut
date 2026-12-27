/**
 * The podium after the flag: the first three cars on their steps, gold, silver
 * and bronze, confetti coming down and the camera circling slowly.
 *
 * Each car is the team's real GLB of that season when the manifest has it
 * (RF-3D-01; LOD0, already cached by the race), its era's procedural car
 * otherwise (RF-3D-02). Lit like the showroom: studio reflections, PBR Neutral
 * tone mapping, a cool rim light.
 */

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildCar } from "./carModel";
import { createRenderer, studioEnvironmentFor } from "./studio";
import { carAssetFor } from "./assets/manifest";
import { createAssetCar } from "./assets/assetCar";
import { createOwnCar } from "./ownCar/ownCar";
import { ownNumberOf, ownTeamLike } from "./ownCar/ownTeams";
import { useManager } from "../components/context";

const STEP = [
  { place: 1, x: 0, height: 0.9, colour: "#d4af37" },
  { place: 2, x: -5.6, height: 0.6, colour: "#c0c6cc" },
  { place: 3, x: 5.6, height: 0.4, colour: "#b0703c" },
];

const numberTexture = (place, colour) => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.fillStyle = "#0e1520";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = colour;
  g.fillRect(0, 0, 256, 10);
  g.font = "700 92px Archivo, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(place), 128, 74);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export default function Podium({ year = 2024, cars = [], height = 260, label }) {
  const teams = useManager()?.career?.world?.teams;
  const mount = useRef(null);
  useEffect(() => {
    const host = mount.current;
    if (!host) return undefined;
    const canvas = document.createElement("canvas");
    canvas.className = "mn-showroom__canvas";
    host.appendChild(canvas);
    const renderer = createRenderer(canvas, { alpha: true, tone: "neutral", supersample: true });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.environment = studioEnvironmentFor(renderer);
    scene.environmentIntensity = 1.4;
    scene.add(new THREE.HemisphereLight("#e6eeff", "#1c2230", 0.45));
    const rim = new THREE.DirectionalLight("#a9c8ff", 1.8);
    rim.position.set(-8, 6, -10);
    scene.add(rim);
    const key = new THREE.DirectionalLight("#fff6ea", 1.8);
    key.position.set(6, 12, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
    scene.add(key);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const disposables = [floor.geometry, floor.material];
    let ownSeat = 0;
    STEP.forEach((step, index) => {
      const entry = cars[index];
      const block = new THREE.Mesh(new THREE.BoxGeometry(5.2, step.height, 3.2), [
        new THREE.MeshStandardMaterial({ color: "#0e1520", roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: "#0e1520", roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: step.colour, roughness: 0.25, metalness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: "#0e1520" }),
        new THREE.MeshStandardMaterial({ map: numberTexture(step.place, step.colour), roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: "#0e1520" }),
      ]);
      block.position.set(step.x, step.height / 2, 0);
      block.castShadow = true;
      block.receiveShadow = true;
      scene.add(block);
      disposables.push(block.geometry, block.material[4].map, ...block.material);
      if (!entry) return;
      // RF-CAR-06: the player's own car in its livery; both share their sheets, at the race's size.
      const own = entry.brand ? { brand: entry.brand, name: entry.name, short: entry.short || "" } : ownTeamLike(teams, entry);
      const procedural = own ? null : buildCar({ year, color: entry.color, color2: entry.color2, name: entry.name, compound: year >= 2007 ? "soft" : null });
      const asset = entry.teamRef ? carAssetFor(year, entry.teamRef) : null;
      const car = own
        ? createOwnCar({ ...own, year, number: entry.number ?? ownNumberOf(own.team, ownSeat++), compound: year >= 2007 ? "soft" : null, renderer, closeUp: true, hero: false, sheets: "race" })
        : asset ? createAssetCar({ asset, placeholder: procedural, renderer, year, closeUp: true, hero: false }) : procedural;
      if (car.userData.own) disposables.push(car.userData.own);
      car.position.set(step.x, step.height, 0);
      car.rotation.y = -Math.PI / 2 + (index === 0 ? 0 : index === 1 ? 0.25 : -0.25);
      car.scale.setScalar(0.92);
      scene.add(car);
    });

    // Confetti in the three podium colours and the winner's.
    const count = 420;
    const confettiGeometry = new THREE.PlaneGeometry(0.12, 0.07);
    const confettiMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const confetti = new THREE.InstancedMesh(confettiGeometry, confettiMaterial, count);
    const palette = ["#d4af37", "#f1efe8", "#c0c6cc", cars[0]?.color || "#f2b705", cars[0]?.color2 || "#10294f"].map((c) => new THREE.Color(c));
    const pieces = Array.from({ length: count }, (_, i) => ({
      x: (Math.random() - 0.5) * 18, y: Math.random() * 10 + 2, z: (Math.random() - 0.5) * 8,
      speed: 0.6 + Math.random() * 1.2, spin: Math.random() * 6, phase: Math.random() * 6,
    }));
    pieces.forEach((_, i) => confetti.setColorAt(i, palette[i % palette.length]));
    scene.add(confetti);
    disposables.push(confettiGeometry, confettiMaterial);

    const camera = new THREE.PerspectiveCamera(32, 2, 0.1, 200);
    let widthBefore = 0;
    let heightBefore = 0;
    const resize = () => {
      const width = host.clientWidth || 500;
      const h = host.clientHeight || height;
      if (widthBefore === width && heightBefore === h) return;
      widthBefore = width;
      heightBefore = h;
      renderer.setSize(width, h, false);
      camera.aspect = width / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(host);

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let painted = false;
    let last = performance.now();
    let angle = 0.35;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scale = new THREE.Vector3(1, 1, 1);
    const position = new THREE.Vector3();
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (!host.clientWidth || !host.clientHeight) return;
      const now = performance.now();
      const dt = reduceMotion?.matches ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      angle += dt * 0.12;
      // Keep all three steps inside the horizontal field of view on narrow screens.
      const radius = Math.max(15, 9.2 / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect));
      camera.position.set(Math.sin(angle) * radius, 0.9 + radius * (3.5 / 15), Math.cos(angle) * radius);
      camera.lookAt(0, 0.9, 0);
      pieces.forEach((piece, i) => {
        piece.y -= piece.speed * dt;
        piece.spin += dt * 4;
        if (piece.y < 0) piece.y += 12;
        position.set(piece.x + Math.sin(piece.spin + piece.phase) * 0.3, piece.y, piece.z);
        euler.set(piece.spin, piece.spin * 0.7, 0);
        quaternion.setFromEuler(euler);
        matrix.compose(position, quaternion, scale);
        confetti.setMatrixAt(i, matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
      if (painted && !host.hasAttribute("data-ready")) host.setAttribute("data-ready", "");
      painted = true;
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      disposables.forEach((item) => item.dispose?.());
      renderer.dispose();
      host.removeAttribute("data-ready");
      host.removeChild(canvas);
    };
    // A finished race's podium does not change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={mount} className="mn-showroom mn-podium" style={{ height }} role="img" aria-label={label} />;
}
