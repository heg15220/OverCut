/**
 * Post-processing chain of the live view (VIEW-05, VIEW-06, LOOK-C1; RF-3D-04, RNF-02, RNF-07):
 * RenderPass → motion blur (own car masked) → lens drops → bloom (VIEW-19, HDR) → OutputPass (tone mapping
 * and sRGB) → grade.
 *
 * Which passes run depends on the quality level (view-look.json quality.levels): none in `low`
 * (proposed amendment 10, F1M24-CHINA §4: blur and post off in low LOD or mobile). Built lazily from
 * three/examples. LOOK-C3 wires it into Race3D.js; with auto exposure on, a meter pass between the
 * output and the grade copies the tone-mapped frame into a view-look.json exposure.meter.sizePx square
 * every meter.everyFrames frames and reads it back (`luminance()`), for three/post/exposure.js.
 */

import LOOK from "../../data/balance/view-look.json";
import { GradeShader, applyGrade } from "./grade";
import { MotionBlurShader, applyBlur } from "./motionBlur";
import { meanLuminanceOf } from "./exposure";
import { LensDropShader, applyLens } from "../rain/lens";

/** The quality level to draw at: the one asked for, else view-look.json quality (coarse pointer → coarsePointer). */
export const qualityFor = (asked, env = typeof window !== "undefined" ? window : null) => {
  if (asked && LOOK.quality.levels[asked]) return asked;
  const coarse = Boolean(env?.matchMedia?.("(pointer: coarse)")?.matches);
  return coarse ? LOOK.quality.coarsePointer : LOOK.quality.default;
};

/** RNF-02. Limit supersampling on touch screens, retaining at least one sample per CSS pixel. */
export const livePixelRatio = (level, ratio, width, height) => {
  if (level !== "low") return ratio;
  const { lowMaxPixelRatio, lowTargetPixels } = LOOK.quality;
  return Math.min(ratio, lowMaxPixelRatio, Math.max(1, Math.sqrt(lowTargetPixels / (width * height))));
};

/** Whether the meter pass runs at a level: auto exposure on and a grade pass after it (never the last pass). */
export const meterFor = (quality = "medium") => {
  const level = LOOK.quality.levels[quality] || LOOK.quality.levels.medium;
  return Boolean(level.post && level.autoExposure && level.grade);
};

/**
 * Ordered pass ids for a quality level. `[]` means draw straight with renderer.render. LOOK-C4 (VIEW-07):
 * `lens` adds the drops on the onboard lens (three/rain/lens.js) before the tone mapping; the pass stays
 * off while there is no drop on the lens.
 */
export const postPlanFor = (quality = "medium", { lens = false, bloom = false } = {}) => {
  const level = LOOK.quality.levels[quality] || LOOK.quality.levels.medium;
  if (!level.post) return [];
  const plan = ["render"];
  if (level.motionBlur && level.blurTaps >= 2) plan.push("motionBlur");
  if (lens) plan.push("lens");
  // VIEW-19: the floodlights' and lamps' glow, in linear HDR before the tone mapping; never on a level
  // whose lighting.bloom.byQuality is "off" (low). Whether it runs each frame is the rig's (bloomActiveFor).
  if (bloom && (LOOK.lighting.bloom.byQuality[quality] ?? "off") !== "off") plan.push("bloom");
  plan.push("output");
  if (level.grade) plan.push("grade");
  return plan;
};

/**
 * VIEW-05. Only the current onboard car is sharp. Do not retain the layer
 * on a past subject when the viewer steps through the grid. The world is
 * already updated once in the main pass, update only the rider for this one.
 */
export const renderMask = (THREE, renderer, scene, camera, target, maskMaterial, subject) => {
  const layers = camera.layers.mask;
  const { background, overrideMaterial, fog, matrixWorldAutoUpdate } = scene;
  const previous = renderer.getRenderTarget();
  const color = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const marked = [];
  const layer = LOOK.blur.maskLayer;
  try {
    subject.updateWorldMatrix(true, true);
    subject.traverse((node) => {
      if (!node.layers.isEnabled(layer)) {
        node.layers.enable(layer);
        marked.push(node);
      }
    });
    camera.layers.set(layer);
    scene.matrixWorldAutoUpdate = false;
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = maskMaterial;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 1);
    renderer.clear();
    renderer.render(scene, camera);
  } finally {
    marked.forEach(node => node.layers.disable(layer));
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    scene.overrideMaterial = overrideMaterial;
    scene.background = background;
    scene.fog = fog;
    camera.layers.mask = layers;
    renderer.setRenderTarget(previous);
    renderer.setClearColor(color, alpha);
  }
};

// The first submission runs under the loader. Zero taps and zero drops
// are identity passes, so link both without changing the image or leaving
// either enabled on subsequent TV frames.
export const updateOnboardPasses = (passes, { blur, maskTexture, lens, primeOnboard = false }) => {
  if (passes.lens && lens) {
    applyLens(passes.lens.uniforms, lens.drops || [], { aspect: lens.aspect });
    passes.lens.enabled = primeOnboard || passes.lens.uniforms.dropCount.value > 0;
  }
  if (passes.motionBlur) {
    passes.motionBlur.enabled = Boolean(blur && (primeOnboard || blur.enabled));
    if (passes.motionBlur.enabled) applyBlur(passes.motionBlur.uniforms, blur, maskTexture || null);
  }
};

/**
 * The composer for a renderer, scene and camera at a quality level. Returns
 * `{plan, composer, render(), setSize(w, h), update({grade, blur, maskTexture}), dispose()}`;
 * with an empty plan `render()` is a plain renderer.render.
 */
export const createPostChain = async ({ renderer, scene, camera, quality = "medium", lens = false, bloom = false }) => {
  const plan = postPlanFor(quality, { lens, bloom });
  if (!plan.length) {
    return {
      plan,
      composer: null,
      render: () => renderer.render(scene, camera),
      setSize: () => {},
      update: () => {},
      luminance: () => null,
      dispose: () => {},
    };
  }
  const [{ EffectComposer }, { RenderPass }, { ShaderPass }, { OutputPass }, { Pass, FullScreenQuad }, { CopyShader }, THREE] = await Promise.all([
    import("three/examples/jsm/postprocessing/EffectComposer.js"),
    import("three/examples/jsm/postprocessing/RenderPass.js"),
    import("three/examples/jsm/postprocessing/ShaderPass.js"),
    import("three/examples/jsm/postprocessing/OutputPass.js"),
    import("three/examples/jsm/postprocessing/Pass.js"),
    import("three/examples/jsm/shaders/CopyShader.js"),
    import("three"),
  ]);
  const { UnrealBloomPass } = plan.includes("bloom") ? await import("three/examples/jsm/postprocessing/UnrealBloomPass.js") : {};
  const composer = new EffectComposer(renderer);
  const passes = {};
  const metered = meterFor(quality);
  const size = LOOK.exposure.meter.sizePx;
  const every = LOOK.exposure.meter.everyFrames;
  let meter = null;
  if (metered) {
    // The frame as the output pass left it (tone mapped, before the grade), copied into a tiny target.
    const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false });
    const copy = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader });
    const quad = new FullScreenQuad(copy);
    const pixels = new Uint8Array(size * size * 4);
    meter = new Pass();
    meter.needsSwap = false;
    meter.frame = 0;
    meter.value = null;
    let pending = false;
    let disposed = false;
    meter.render = (r, writeBuffer, readBuffer) => {
      meter.frame += 1;
      if (pending || disposed || (meter.frame % every !== 0 && meter.value !== null)) return;
      copy.uniforms.tDiffuse.value = readBuffer.texture;
      const previous = r.getRenderTarget();
      r.setRenderTarget(target);
      quad.render(r);
      r.setRenderTarget(previous);
      // Meter the last completed frame. A synchronous read every sixth
      // frame forced the CPU to wait for the GPU in the middle of a pan.
      if (r.readRenderTargetPixelsAsync) {
        pending = true;
        r.readRenderTargetPixelsAsync(target, 0, 0, size, size, pixels)
          .then(() => { if (!disposed) meter.value = meanLuminanceOf(pixels); })
          .catch(() => {}) // Keep the last reading across a lost context.
          .finally(() => { pending = false; });
      } else {
        r.readRenderTargetPixels(target, 0, 0, size, size, pixels);
        meter.value = meanLuminanceOf(pixels);
      }
    };
    meter.dispose = () => {
      disposed = true;
      target.dispose();
      copy.dispose();
      quad.dispose();
    };
  }
  plan.forEach((id) => {
    if (id === "render") passes.render = new RenderPass(scene, camera);
    if (id === "motionBlur") passes.motionBlur = new ShaderPass(MotionBlurShader);
    if (id === "lens") {
      passes.lens = new ShaderPass(LensDropShader);
      passes.lens.enabled = false;
    }
    if (id === "bloom") {
      const B = LOOK.lighting.bloom;
      const pass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0, B.radius, B.threshold);
      // At lighting.bloom.resolutionScale of the frame (RNF-02 budget); off until the rig asks for it.
      const setSize = pass.setSize.bind(pass);
      pass.setSize = (w, h) => setSize(Math.max(1, Math.round(w * B.resolutionScale)), Math.max(1, Math.round(h * B.resolutionScale)));
      pass.enabled = false;
      // One pixel of a floodlight's glint on the paint is worth hundreds: unclamped it blooms into a white square that jumps about.
      const bright = pass.materialHighPassFilter;
      if (bright?.fragmentShader) bright.fragmentShader = bright.fragmentShader.replace("texture2D( tDiffuse, vUv )", `min( texture2D( tDiffuse, vUv ), vec4( ${B.maxInput.toFixed(1)} ) )`);
      passes.bloom = pass;
    }
    if (id === "output") passes.output = new OutputPass();
    if (id === "grade") passes.grade = new ShaderPass(GradeShader);
    if (id === "grade" && meter) {
      passes.meter = meter;
      composer.addPass(meter);
    }
    composer.addPass(passes[id]);
  });
  return {
    plan,
    composer,
    passes,
    render: (dt) => composer.render(dt),
    /** Mean display luminance of the last metered frame (0..1), null before the first or without a meter. */
    luminance: () => (meter ? meter.value : null),
    setSize: (w, h) => composer.setSize(w, h),
    update: (params = {}) => {
      const { grade, bloom } = params;
      // VIEW-19: the rig's bloom (rig.js lightRigFor bloom): on at night (medium) or always (high).
      if (bloom && passes.bloom) {
        passes.bloom.enabled = Boolean(bloom.enabled) && bloom.strength > 0;
        passes.bloom.strength = bloom.strength;
        passes.bloom.threshold = bloom.threshold;
        passes.bloom.radius = bloom.radius;
      }
      if (grade && passes.grade) applyGrade(passes.grade.uniforms, grade);
      updateOnboardPasses(passes, params);
    },
    dispose: () => {
      Object.values(passes).forEach((pass) => pass.dispose?.());
      composer.dispose();
    },
  };
};
