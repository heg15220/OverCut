/**
 * Applying the light rig to the scene's objects (VIEW-19 review 1, 10 and minors; RF-3D-04, RNF-02, RNF-07).
 *
 * three r170 recompiles every lit material when the scene's light count changes (WebGLLights hashes the
 * number of directional, point and hemisphere lights and of shadow casters; a change bumps
 * lights.state.version and every material's program is rebuilt). A light's `visible` and `castShadow`
 * both change that count. So the view creates its lights once and only ever changes their colour,
 * intensity and shadow intensity here: a light that is "off" has intensity 0, and the shadow fades with
 * DirectionalLight.shadow.intensity, the key light always casting (the shadow map stays one).
 *
 * The air (fog, background) is updated in place: same FogExp2 / Fog and same Color while the kind of fog
 * does not change (a FogExp2 ↔ Fog swap is a program change too, so the kind follows the data, not a frame).
 */

import * as THREE from "three";

/**
 * The rig's key, fill and sky light on the view's three lights. Never touches `visible` or `castShadow`.
 * `keyFill`: the key's and fill's intensities when a passing cloud scales the sun (rig.js keyFillIntensitiesOf).
 */
export const applyRigLights = ({ sun, fill = null, hemi }, rig, keyFill = null) => {
  const k = keyFill || { key: rig.key.intensity, fill: rig.fill.intensity };
  sun.color.set(rig.key.colour);
  sun.intensity = k.key;
  sun.shadow.intensity = rig.key.shadowOpacity;
  sun.shadow.radius = rig.key.shadowRadius;
  if (fill) {
    fill.color.set(rig.fill.colour);
    fill.intensity = k.fill;
  }
  hemi.color.set(rig.hemi.sky);
  // Review 10: the rig's ground colour (sand by day already mixed in rig.js), never a literal here.
  hemi.groundColor.set(rig.hemi.ground);
  hemi.intensity = rig.hemi.intensity;
};

/**
 * The air of a rig on a scene, in place: background colour (null under the Preetham `dome`), FogExp2 of
 * `density` when there is one, else linear Fog from `linear` [near, far]. Returns the scene's fog.
 */
export const applyRigAir = (scene, colour, { dome = false, density = null, linear = [320, 2200] } = {}) => {
  if (dome) scene.background = null;
  else if (scene.background && scene.background.isColor) scene.background.set(colour);
  else scene.background = new THREE.Color(colour);
  if (Number.isFinite(density)) {
    if (scene.fog && scene.fog.isFogExp2) {
      scene.fog.color.set(colour);
      scene.fog.density = density;
    } else scene.fog = new THREE.FogExp2(colour, density);
  } else if (scene.fog && scene.fog.isFog) {
    scene.fog.color.set(colour);
    scene.fog.near = linear[0];
    scene.fog.far = linear[1];
  } else scene.fog = new THREE.Fog(colour, linear[0], linear[1]);
  return scene.fog;
};

/**
 * What decides the program of the lit materials as far as lights go (pure): the visible lights by type and
 * the shadow casters among them, read from the scene as WebGLRenderer collects them (visible ancestors).
 * Two calls returning the same key mean no material recompiles for lights between them.
 */
export const lightCountsOf = (scene) => {
  const counts = { directional: 0, point: 0, spot: 0, hemisphere: 0, ambient: 0, directionalShadows: 0, pointShadows: 0, spotShadows: 0 };
  scene.traverseVisible((node) => {
    if (!node.isLight) return;
    if (node.isDirectionalLight) {
      counts.directional += 1;
      if (node.castShadow) counts.directionalShadows += 1;
    } else if (node.isPointLight) {
      counts.point += 1;
      if (node.castShadow) counts.pointShadows += 1;
    } else if (node.isSpotLight) {
      counts.spot += 1;
      if (node.castShadow) counts.spotShadows += 1;
    } else if (node.isHemisphereLight) counts.hemisphere += 1;
    else if (node.isAmbientLight) counts.ambient += 1;
  });
  return counts;
};
