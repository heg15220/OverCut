/** RF-3D-02/04, RNF-02/03. Original clustered crowns with an irregular silhouette
 * in aerial and trackside views. One prototype per species, recoloured and
 * oriented per plant. No texture downloads or work in the animation loop. */
import * as THREE from "three";

const sample = (items, random) => items[Math.floor(items.length * random())];

// Radial layers with a broken outer edge instead of a solid conical crown.
// The darker undersides give the canopy depth in overcast conditions.
export const crown = (species, random, distant = false) => {
  const pos = [];
  const colours = [];
  const index = [];
  const ring = (count, layers, dx = 0, dz = 0) => {
    const start = pos.length / 3;
    layers.forEach(([height, radius, value, roughness], row) => {
      for (let i = 0; i < count; i++) {
        const a = i * Math.PI * 2 / count;
        const r = radius * (1 + roughness * (random() - 0.5));
        const y = height + radius * roughness * (random() - 0.5);
        pos.push(dx + r * Math.sin(a), y, dz + r * Math.cos(a));
        const tint = value * (0.72 + random() * 0.35);
        colours.push(tint, tint, tint);
        if (!row) continue;
        const j = start + (row - 1) * count;
        const k = j + (i + 1) % count;
        index.push(j + i, k, k + count, j + i, k + count, j + i + count);
      }
    });
  };
  if (distant) {
    if (species === "conifer") {
      ring(6, [[0.24, 0, 0.27, 0], [0.26, 0.19, 0.51, 0.27], [0.58, 0.14, 0.89, 0.25], [1, 0, 1, 0]]);
    } else if (species === "palm") {
      ring(8, [[0.71, 0, 0.31, 0], [0.65, 0.36, 0.71, 0.61], [0.84, 0, 0.91, 0]]);
    } else {
      ring(7, [[0.37, 0, 0.27, 0], [0.56, 0.32, 0.55, 0.32], [0.8, 0.32, 0.85, 0.36], [1, 0, 1, 0]]);
    }
  } else if (species === "conifer") {
    for (let i = 0; i < 4; i++) {
      const r = 0.181 - i * 0.031;
      const h = 0.21 + i * 0.158;
      ring(10, [[h + 0.017, 0.017, 0.27, 0], [h, r, 0.62, 0.67], [h + 0.14, r * 0.65, 1, 0.52], [h + 0.316, 0, 0.8, 0]]);
    }
  } else if (species === "palm") {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const length = i % 2 ? 0.28 : 0.39;
      const rise = 0.06 + random() * 0.27;
      const start = pos.length / 3;
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        const width = 0.052 * Math.sin(Math.PI * t);
        for (const side of [-1, 0, 1]) {
          const s = width * side;
          pos.push(t * length * Math.sin(a) + s * Math.cos(a),
            0.73 + rise * t - 0.22 * t * t - Math.abs(s) * 0.59,
            t * length * Math.cos(a) - s * Math.sin(a));
          const value = side ? 0.51 : 1;
          colours.push(value, value, value * 0.89);
          if (!j || side === 1) continue;
          const k = start + 3 * (j - 1) + side + 1;
          index.push(k, k + 1, k + 4, k, k + 4, k + 3);
        }
      }
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const x = i === 4 ? 0 : 0.13 * Math.sin(i * 1.57);
      const z = i === 4 ? 0 : 0.13 * Math.cos(i * 1.57);
      const y = i === 4 ? 0.82 : 0.59 + random() * 0.16;
      ring(7, [[y - 0.23, 0.025, 0.27, 0], [y - 0.15, 0.164, 0.44, 0.65],
        [y + 0.04, 0.199, 0.84, 0.57], [y + 0.169, 0.103, 1, 0.73], [y + 0.221, 0, 0.91, 0]], x, z);
    }
  }
  const geo = new THREE.BufferGeometry();
  // An oblique projection keeps the small-scale texture visible from above.
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) {
    uv.push(pos[i] * 2.8 + pos[i + 1], pos[i + 2] * 2.8 - pos[i + 1]);
  }
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
};

export const distantCrown = (species, random) => crown(species, random, true);

// Diffuse leaf clusters with sub-canopy shadows. Mips average out the flecks
// in aerial views. Geometry colours still supply the darker canopy underside.
export const foliageMap = random => {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const patches = Array.from({ length: 256 }, () => random());
  for (let i = 0; i < size * size; i++) {
    const tile = ((i % size) >> 2) + (i >> 8) * 16;
    const light = 107 + 67 * patches[tile] + 81 * random();
    data.set([light, light, light * 0.92, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
};

const palettes = {
  forest: ["#30553b", "#4b6a36", "#567b49", "#344d37", "#69864a"],
  grassland: ["#547433", "#798943", "#628339", "#435e29"],
  coast: ["#496f3a", "#607f3c", "#609255", "#365e47"],
  desert: ["#84834a", "#89804c", "#9d9458", "#67754a"],
  urban: ["#46774b", "#396d3a", "#557939", "#679345"],
};

export const plantVerges = (site, layout, batch, random, outside) => {
  const biome = site.landscape;
  const palette = palettes[biome] || palettes.grassland;
  const arid = biome === "desert";
  const forest = biome === "forest" || site.kind === "hill";
  const palms = (biome === "coast" || arid) && Math.abs(site.lat) < 38;
  const street = site.kind === "street" || biome === "urban";
  const trunk = batch("atlas-trunks", new THREE.CylinderGeometry(0.012, 0.023, 1, 6), new THREE.MeshLambertMaterial());
  const rock = batch("atlas-outcrops", new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.98 }));
  const leaves = {};
  for (const species of ["conifer", "palm", "broad"]) {
    leaves[species] = batch("atlas-" + species, crown(species, random),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: foliageMap(random) }),
      false, crown(species, random, true));
  }

  // Group plants around groves, rather than following every bend in rows.
  const count = Math.min(470, Math.ceil(site.length / (forest ? 5 : street ? 21 : 12)));
  for (let g = 0; g < count; g++) {
    const index = Math.floor(random() * site.points.length);
    const { x, z, nx, nz } = layout.frames[index];
    const side = outside ?? (random() < 0.5 ? -1 : 1);
    const dist = side * (layout.margins[index] + 8 + random() ** 1.7 * (street ? 53 : 149));
    const conifer = forest && random() < 0.67;
    const type = palms && random() < 0.77 ? "palm" : conifer ? "conifer" : "broad";
    const grove = forest ? 8 : street ? 2 : 5;
    for (let j = 0; j < grove; j++) {
      const px = x + dist * nx + (random() - 0.5) * 36;
      const pz = z + dist * nz + (random() - 0.5) * 36;
      const rubble = (arid || site.kind === "hill" || site.kind === "offroad") && random() < 0.32;
      const shrub = !rubble && (arid ? random() < 0.88 : random() < 0.25);
      const height = rubble ? 1 + random() * 3.5 : shrub ? 0.65 + random() * 1.6 : 6 + random() * (forest ? 13 : 7);
      const species = shrub ? "broad" : type;
      const diameter = height * (rubble ? 1.8 : shrub ? 1.08 : species === "conifer" ? 0.49 : 0.87);
      const plot = layout.reserve(px, pz, random() * 2 * Math.PI, diameter, diameter);
      if (!plot) continue;
      if (rubble) {
        rock(plot, arid ? "#bb9470" : "#82857c", 0, 0.06, 0, diameter, height, diameter * 0.74, 0.25);
        continue;
      }
      const width = shrub ? height * 1.3 : height;
      if (!shrub) {
        const top = species === "palm" ? 0.74 : 0.61;
        trunk(plot, "#6a503b", 0, height * (top - 0.24) / 2, 0, height, height * (top + 0.24), height);
      }
      leaves[species](plot, sample(palette, random), 0, shrub ? -height * 0.51 : 0, 0, width, height, width);
    }
  }
};
