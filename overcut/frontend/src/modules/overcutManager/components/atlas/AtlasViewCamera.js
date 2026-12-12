/** RF-3D-02/03/04, RNF-02, SRS §7.2. Coordinates in local metres. */
import * as THREE from "three";
import { roadProfile } from "../../three/atlas/roadTerrain";

const clamp = THREE.MathUtils.clamp;
const mod = THREE.MathUtils.euclideanModulo;
const mix = THREE.MathUtils.lerp;

// Use exactly the distances of the pavement, including the closing edge.
// Clamp the camera's look-ahead on open stages, even when playback will loop.
export function atlasRoute(site) {
  const { frames } = roadProfile(site);
  const last = frames.length - 1;
  const length = frames[last].distance;
  if (!(length > 0) || !Number.isFinite(length)) throw new Error("Invalid atlas route");
  const bounds = new THREE.Box3();
  for (const point of frames) bounds.expandByPoint(point);
  const center = bounds.getCenter(new THREE.Vector3());
  let radius = 0;
  let xx = 0, zz = 0, xz = 0;
  for (const point of frames) {
    radius = Math.max(radius, center.distanceTo(point));
    const dx = point.x - center.x;
    const dz = point.z - center.z;
    xx += dx * dx;
    zz += dz * dz;
    xz += dx * dz;
  }
  // Start with the long axis across the screen, even for narrow hill climbs.
  const azimuth = -0.5 * Math.atan2(2 * xz, xx - zz);
  const orbitDirection = new THREE.Vector3().setFromSphericalCoords(1, 0.79, azimuth);

  function sample(distance, out) {
    const d = site.closed ? mod(distance, length) : clamp(distance, 0, length);
    let lo = 0, hi = last;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].distance <= d) lo = mid;
      else hi = mid;
    }
    const a = frames[lo], b = frames[hi];
    const t = (d - a.distance) / (b.distance - a.distance || 1);
    out.lerpVectors(a, b, t);
    return mix(a.slope, b.slope, t);
  }

  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();
  const tangent = new THREE.Vector3(), right = new THREE.Vector3();
  const speed = site.surface === "dirt" || site.kind === "hill" ? 27 : 45;
  // Tour pace only. Slow in tight bends so that the heading doesn't whip
  // around during a hairpin. No values are fed back into a race or replay.
  function advance(fraction, seconds) {
    if (!seconds) return fraction;
    const d = fraction * length;
    const probe = site.closed ? d : Math.max(0, Math.min(d, length - 14));
    sample(probe - 6, a);
    sample(probe + 4, p);
    sample(probe + 14, b);
    tangent.subVectors(p, a).normalize();
    right.subVectors(b, p).normalize();
    const turn = tangent.distanceTo(right);
    return mod(d + seconds * Math.min(speed, 12 / Math.max(0.1, turn)), length) / length;
  }

  function follow(camera, mode, fraction, target) {
    const d = fraction * length;
    const bank = sample(d, p);
    const span = site.closed ? Infinity : Math.min(d, length - d);
    if (mode === "aerial") {
      // Fixed compass bearing, with a symmetric moving average across bends.
      sample(d - Math.min(17, span), a);
      sample(d + Math.min(17, span), b);
      target.copy(p).multiplyScalar(0.5).addScaledVector(a, 0.25).addScaledVector(b, 0.25);
      camera.position.set(target.x + 38, target.y + 137, target.z + 78);
      camera.up.set(0, 1, 0);
      camera.lookAt(target);
      return;
    }
    // Smooth by distance, not time. A paused seek and the same frame reached
    // at 2x therefore give precisely the same bank, pitch and eye position.
    const before = sample(d - Math.min(2, span), a);
    const after = sample(d + Math.min(2, span), b);
    target.copy(p).multiplyScalar(0.6).addScaledVector(a, 0.2).addScaledVector(b, 0.2);
    sample(d - 3, a);
    sample(d + 10, b);
    tangent.subVectors(b, a).normalize();
    right.set(-tangent.z, 0, tangent.x).normalize();
    right.y = (before + 2 * bank + after) / 4;
    camera.up.crossVectors(right, tangent).normalize();
    camera.position.copy(target).addScaledVector(camera.up, 1.24);
    target.copy(camera.position).addScaledVector(tangent, 12).addScaledVector(camera.up, -0.45);
    camera.lookAt(target);
  }

  // Fit the projected route in both dimensions, accounting for elevation
  // and perspective. The close side of a long straight can dominate the fit.
  function orbitDistance(camera, direction = orbitDirection) {
    const up = new THREE.Vector3(0, 1, 0);
    right.crossVectors(up, direction).normalize();
    up.crossVectors(direction, right);
    const fov = Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
    let distance = 0;
    for (const point of frames) {
      p.subVectors(point, center);
      const extent = Math.max(Math.abs(p.dot(right)) / camera.aspect, Math.abs(p.dot(up)));
      distance = Math.max(distance, p.dot(direction) + extent * 1.28 / fov);
    }
    return distance + Math.max(18, site.width * 2);
  }

  return { center, radius, length, orbitDirection, orbitDistance, advance, follow };
}
