/** RF-3D-01/04/05, RNF-02/03/04/07. Independent cache and LOD for seated bodies. */
import wear from "../../data/manager-racewear.json";
import figure from "../../data/balance/driver-figure.json";

const family = { prefix: "overcut-manager-racewear-", hash: wear.hash };

// Both levels have their own skeleton. Leave only the selected rig in the
// graph so all bones, flags and shadows change over together, even on a cut.
export function racewearLevels({ body, closeUp, load, original, install, show }) {
  const variants = wear.bodies[body.id];
  const last = (variants || body.lods).length - 1;
  let desired = closeUp ? 0 : last;
  let current = null;
  const levels = new Map();
  const requested = new Set();

  const select = () => {
    const next = levels.get(desired) || levels.get(last) || levels.get(0);
    if (!next || next === current) return;
    show(next, current);
    current = next;
  };

  function request(index) {
    if (requested.has(index)) return;
    requested.add(index);
    const entry = variants?.[index];
    const fallback = () => original(body.lods[Math.min(index, body.lods.length - 1)]);
    const task = entry
      ? load(`${process.env.PUBLIC_URL || ""}/manager-assets/${entry.file}?v=${family.hash}`, { family, label: entry.file }).catch(fallback)
      : fallback();
    task.then(gltf => {
      levels.set(index, install(gltf));
      select();
    }).catch(() => {
      // A cached race can start offline with one of the two LODs missing.
      if (index !== last) request(last);
    });
  }

  request(desired);
  return distance => {
    if (closeUp || !variants) return;
    const threshold = desired === 0 ? figure.steer.detailReleaseM : figure.steer.detailDistanceM;
    const next = distance < threshold ? 0 : last;
    if (next === desired) return;
    desired = next;
    request(next);
    select();
  };
}
