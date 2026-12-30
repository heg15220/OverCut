/**
 * The tyres of each GLB car as the asset pipeline split and measured them (RF-SIM-03, RF-3D-02, RF-3D-05, RF-3D-06;
 * RNF-07).
 *
 * data/car-tyres.json is written by tools/assets/build_assets.py tyres (blender/split_tyres.py), never by hand: per car
 * `<season>-<teamRef>` a status `split` (the GLB carries each tyre as its own plain-rubber mesh `tyre_fl|fr|rl|rr`,
 * child of its wheel node, and `wheels.<wheel_xx>` its measured sidewall profile) or `fallback` with its reason (the
 * GLB is as it was; the view measures the sidewall on the wheel node itself, three/tyreSidewall.js measureProfile).
 * Pure: no three.js.
 *
 *   carTyresOf(asset)          → the car's row when it is `split`, else null
 *   tyreProfileOf(asset, name) → { centre, rows, radius, rim } of wheel node `name` from a split row, else null
 */

import tyresData from "../../data/car-tyres.json";

export const CAR_TYRES = tyresData;

/** The key of a manifest car in car-tyres.json. */
export const carTyresIdOf = (asset) => (asset && Number.isFinite(asset.season) && asset.teamRef ? `${asset.season}-${asset.teamRef}` : null);

/** The car's split row, or null (fallback, pending or no row). */
export const carTyresOf = (asset, data = tyresData) => {
  const id = carTyresIdOf(asset);
  const row = asset?.formulaId ? asset.tyres : id ? data?.cars?.[id] : null;
  return row && row.status === "split" && row.wheels ? row : null;
};

/**
 * A measured profile with its dips filled (08/12/2026): a radius band where the pipeline caught too few vertices reads far
 * inside the rubber (2013 Ferrari and McLaren rear wheels: 0.007-0.05 m among 0.2 m), and the marking would cut into the
 * sidewall there. A sample (or a run of two) lower than the bulge on both sides takes the lower of the two sides' highs;
 * the fall-off towards the tread (one-sided) is untouched. Pure.
 */
export const cleanProfile = (rows) => {
  const out = rows.map((row) => [...row]);
  for (let c = 1; c <= 2; c += 1) {
    for (let k = 1; k < out.length - 1; k += 1) {
      const before = Math.max(out[k - 1][c], k >= 2 ? out[k - 2][c] : -Infinity);
      const after = Math.max(rows[k + 1][c], k + 2 < rows.length ? rows[k + 2][c] : -Infinity);
      const floor = Math.min(before, after);
      if (out[k][c] < floor) out[k][c] = floor;
    }
  }
  return out;
};

/** The measured sidewall of one wheel node of a split car (rows [[r, minus, plus], ...] in the node's frame, dips filled). */
export const tyreProfileOf = (asset, name, data = tyresData) => {
  // MP4-31: the unsplit inboard upright extends past the tread. Sampling
  // the entire hub shifts the lettering into the original painted rubber.
  if (!asset?.formulaId && carTyresIdOf(asset) === "2016-mclaren" && /^wheel_[fr][lr]$/.test(name)) {
    const rows = name.startsWith("wheel_f")
      ? [[.177, .166, .173], [.205, .18, .183], [.28, .185, .19], [.3, .177, .185], [.321, .15, .16]]
      : [[.183, .186, .19], [.215, .194, .195], [.3, .195, .196], [.314, .19, .19]];
    if (name.endsWith("r")) rows.forEach((v) => { [v[1], v[2]] = [v[2], v[1]]; });
    return { centre: [0, 0, 0], rows, radius: rows[rows.length - 1][0], rim: rows[0][0] };
  }
  const wheel = carTyresOf(asset, data)?.wheels?.[name];
  if (!wheel || !Array.isArray(wheel.profile) || wheel.profile.length < 2) return null;
  const rows = cleanProfile(wheel.profile);
  // The MP4/4 includes raised lettering out to 216 mm on the rear wheels.
  if (!asset.formulaId && carTyresIdOf(asset) === "1988-mclaren" && name.startsWith("wheel_r")) {
    const side = name.endsWith("r") ? 2 : 1;
    for (const row of rows) {
      if (row[0] <= .275) row[side] = Math.max(row[side], .217 - Math.abs(wheel.centreM[0]));
    }
  }
  // The split rubber can bulge between samples, particularly on rear tyres.
  // Extend each shoulder by one sample, keeping the rim and tread edges.
  if (!asset.formulaId) {
    for (let i = 1; i < rows.length - 1; i++) {
      for (const side of [1, 2]) {
        rows[i][side] = Math.max(rows[i][side], wheel.profile[i - 1][side], wheel.profile[i + 1][side]);
      }
    }
  }
  return { centre: wheel.centreM, rows, radius: wheel.radiusM, rim: wheel.rimM };
};
