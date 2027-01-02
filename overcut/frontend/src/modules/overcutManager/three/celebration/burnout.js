import * as THREE from "three";
import { clamp01, contactAt, ease, spinAt, SPIN_SECONDS } from "./titleMotion";
import { plumeTexture } from "./finishStraight";

// The tread fades at both shoulders. A strip of seeded noise breaks up
// the rubber so the hatching underneath remains visible through the mark.
function treadTexture() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 420;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let x = 0; x < size; x++) {
    const shoulder = Math.min(x, size - x - 1) / size;
    const density = ease(shoulder * 9) * (.66 + random() * .34);
    for (let y = 0; y < size; y++) {
      const index = (y * size + x) * 4;
      const grain = .47 + .53 * random();
      const grey = Math.round(density * grain * 255);
      pixels.set([grey, grey, grey, 255], index);
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

// Each tyre draws a ribbon from the actual rear axle of the loaded chassis.
// Pick the normal of the sliding tyre's path, not the car's local Z axis.
function tyreTrace(stage, rear, offset, width, tread) {
  const segments = 356;
  const vertices = [], indices = [], colours = [], uv = [];
  for (let i = 0; i <= segments; i++) {
    const t = SPIN_SECONDS * i / segments;
    const a = contactAt(t - .005, rear, offset), b = contactAt(t + .005, rear, offset);
    const p = contactAt(t, rear, offset);
    const theta = Math.atan2(b.z - a.z, b.x - a.x);
    const half = width * (.47 + .025 * Math.sin(i * 5));
    const dx = half * Math.sin(theta), dz = half * Math.cos(theta);
    vertices.push(p.x + dx, .006, p.z - dz, p.x - dx, .006, p.z + dz);
    const value = .4 + .25 * Math.sin(i * 1.4);
    const ink = ease(i / 12) * (.92 + .08 * Math.cos(i * .49));
    colours.push(value, value, value, ink, value, value, value, ink);
    uv.push(0, i / 22, 1, i / 22);
    const n = i * 2;
    if (i) indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 4));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const mark = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: "#0f131f", alphaMap: tread, transparent: true, opacity: .78, depthWrite: false, vertexColors: true }));
  stage.add(mark);
  return t => geo.setDrawRange(0, Math.round(segments * clamp01(t / SPIN_SECONDS)) * 6);
}

export function burnout(stage, car) {
  const group = new THREE.Group();
  stage.add(group);
  const rear = car.userData.spec?.rear || -1.55;
  const track = car.userData.asset?.metrics?.wheelHubs;
  const side = Math.abs(track?.wheel_rl?.[0]) || .77;
  const tread = treadTexture();
  const traces = [-side, side].map(s => tyreTrace(group, rear, s, Math.min(.38, side * .45), tread));
  const map = plumeTexture(), count = 82, lifetime = 2.85;
  const plumes = Array.from({ length: count }, () => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({
      map, color: "#d7e5f9", depthWrite: false, transparent: true, toneMapped: false,
    }));
    group.add(puff);
    return puff;
  });
  return function drive(t, photo) {
    group.visible = !photo;
    const { x, z, yaw, steer, frontRoll, rearRoll } = spinAt(t);
    if (!photo) {
      car.position.set(x, 0, z);
      car.rotation.y = yaw;
      traces.forEach(draw => draw(t));
      const tick = Math.floor(t * count / lifetime);
      plumes.forEach((puff, i) => {
        const k = tick - i, emitted = k * lifetime / count;
        puff.visible = k >= 0;
        if (!puff.visible) return;
        const age = t - emitted, f = clamp01(age / lifetime);
        const point = contactAt(emitted, rear, k % 2 ? side : -side);
        const scale = .42 + 3.9 * Math.sqrt(f);
        const drift = Math.sin(k * 3.27);
        puff.position.set(point.x + (.46 * drift - .82) * age, .13 + age * (.58 + .17 * drift), point.z + .36 * Math.cos(k * 5.47) * age);
        puff.material.opacity = (.6 + drift * .15) * (1 - ease(f));
        puff.material.rotation = k + .4 * age * Math.sin(k);
        puff.scale.set(scale * 1.25, scale, 1);
      });
    }
    for (const wheel of car.userData.wheels) {
      wheel.spin.rotation.z = photo ? 0 : -(wheel.steer ? frontRoll : rearRoll) / wheel.radius;
      if (wheel.steer) wheel.pivot.rotation.y = photo ? 0 : steer;
    }
    car.userData.sync?.();
  };
}
