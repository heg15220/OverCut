/**
 * RF-3D-04/05, RF-WKD-02/03, RF-CMD-04, RNF-02/05. One paint timestamp per
 * session, independent of how long the main thread spent on the last HUD,
 * worker messages, audio or GL submission. The simulation owns its fixed step.
 * This only paces playback. The map can keep ticking while 3D is detached.
 */
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const schedule = (fn) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : setTimeout(() => fn(now()), 50));
const unschedule = (id) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id));

export function createPlaybackFrames(request = schedule, cancel = unschedule) {
  let advance = null;
  let draw = null;
  let pending = null;
  let previous = null;
  let epoch = 0;

  const scheduleNext = () => {
    if (pending === null && (advance || draw)) pending = request(paint);
  };

  function paint(stamp) {
    pending = null;
    const time = Number.isFinite(stamp) ? stamp : now();
    // A resumed tab must not skip the race. Keep the existing 100 ms limit.
    const dt = previous === null ? 0 : Math.min(0.1, Math.max(0, time - previous) / 1000);
    previous = time;
    advance?.(time, dt);
    draw?.(time, dt);
    scheduleNext();
  }

  const stopIfIdle = () => {
    if (advance || draw) return;
    if (pending !== null) cancel(pending);
    pending = previous = null;
  };

  return {
    onAdvance(fn) {
      advance = fn;
      scheduleNext();
      return () => {
        if (advance === fn) advance = null;
        stopIfIdle();
      };
    },
    onDraw(fn) {
      draw = fn;
      scheduleNext();
      return () => {
        if (draw === fn) draw = null;
        stopIfIdle();
      };
    },
    // A real seek can be shorter than a frame at ×16. Do not infer it from dt.
    seek() { epoch += 1; },
    get epoch() { return epoch; },
  };
}
