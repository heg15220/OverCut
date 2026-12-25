/** RF-3D-01/02/04, RNF-02/04/09. A JS chunk resolving is not a frame.
 * Let IO, the height grid and the first car LODs overlap. Avoid compiling
 * the throwaway scene on cold starts. Never wait for camera upgrades.
 * The circuit is always waited for whole: trackReady comes with its GLB on
 * the scene (or once it is known to have failed), never from a time limit. */
import UI from "../../data/balance/weekend-ui.json";

export function firstFrame(start, limits = UI.circuitLoading) {
  let track = false;
  let grid = false;
  let effects = false;
  let renderingAt = null;
  let submitted = false;
  let sync = null;
  let ready = false;
  let phase;
  const report = (stage, notify) => {
    if (phase === stage) return;
    phase = stage;
    notify?.(stage);
  };
  const dispose = () => {
    if (sync) sync.gl.deleteSync(sync.token);
    sync = null;
  };
  return {
    trackReady() { track = true; },
    gridReady() { grid = true; },
    effectsReady() { effects = true; },
    // The compile gate skips some frames, so only call this when
    // renderer.info.render.frame actually advanced during the draw.
    submitted(gl) {
      if (ready || submitted) return;
      submitted = true;
      const token = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (token) {
        sync = { gl, token };
        gl.flush();
      }
    },
    // Poll on the animation clock without gl.finish or a blocking readback.
    next(now, notify) {
      if (ready) return "draw";
      if (renderingAt === null) {
        if (!track) {
          report("circuit", notify);
          return now - start < limits.trackWaitMs ? "wait" : "map";
        }
        if (now - start < limits.assetWaitMs && !(grid && effects)) {
          report(!grid ? "grid" : "render", notify);
          return "wait";
        }
        renderingAt = now;
        report("render", notify);
        // Give the browser a paint before submitting the first shaders.
        return "wait";
      }
      if (submitted) {
        const result = sync?.gl.clientWaitSync(sync.token, 0, 0);
        if (!sync || result !== sync.gl.TIMEOUT_EXPIRED) {
          const failed = sync && result === sync.gl.WAIT_FAILED;
          dispose();
          if (failed) return "map";
          ready = true;
          report("ready", notify);
          return "draw";
        }
      }
      if (now - renderingAt >= limits.frameWaitMs) return "map";
      return submitted ? "wait" : "draw";
    },
    get ready() { return ready; },
    dispose,
  };
}
