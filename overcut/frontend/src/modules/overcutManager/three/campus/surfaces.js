/**
 * The materials of the headquarters, painted on canvas (RF-HQ-01): walls by style and season, roofs, asphalt, grass. One
 * tile is one bay by one storey, so a wall of any size keeps its windows whole. Nothing is downloaded.
 */

import * as THREE from "three";

export const BAY = 6;
export const STOREY = 4;
const SIZE = 256;

let seed = 7;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const canvasOf = (draw, w = SIZE, h = SIZE) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  return canvas;
};
const textureOf = (canvas, colour = true) => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};
const speckle = (g, w, h, amount, alpha, dark = 0, light = 255) => {
  for (let n = 0; n < amount; n += 1) {
    const tone = rand() < 0.5 ? dark : light;
    g.fillStyle = `rgba(${tone},${tone},${tone},${rand() * alpha})`;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
};

/** Paint one bay twice: its colour, and its roughness (green) with its metalness (blue). */
const facade = (paint) => {
  const colour = canvasOf((g, w, h) => paint((x, y, bw, bh, tone) => {
    g.fillStyle = tone;
    g.fillRect(x * w, y * h, bw * w, bh * h);
  }, g, w, h));
  const surface = canvasOf((g, w, h) => {
    g.fillStyle = "rgb(0,200,0)";
    g.fillRect(0, 0, w, h);
    paint((x, y, bw, bh, tone, kind = "wall") => {
      g.fillStyle = { glass: "rgb(0,18,150)", metal: "rgb(0,95,170)", wall: "rgb(0,205,0)" }[kind];
      g.fillRect(x * w, y * h, bw * w, bh * h);
    }, null, w, h);
  });
  return { map: textureOf(colour), surface: textureOf(surface, false) };
};

const GLASS = ["#23394d", "#2a4358", "#1e3346", "#304b60"];
const pane = (put, x, y, w, h, frame) => {
  put(x, y, w, h, frame, "metal");
  put(x + 0.008, y + 0.012, w - 0.016, h - 0.024, GLASS[Math.floor(rand() * 4)], "glass");
};

const WALLS = {
  brick: {
    hall: (put, g, w, h) => {
      put(0, 0, 1, 1, "#8a4a36");
      if (g) {
        for (let row = 0; row < 32; row += 1) for (let col = -1; col < 13; col += 1) {
          g.fillStyle = `hsl(${12 + rand() * 8},${36 + rand() * 12}%,${29 + rand() * 12}%)`;
          g.fillRect(((col + (row % 2) / 2) / 12) * w + 1, (row / 32) * h + 1, w / 12 - 1.5, h / 32 - 1.5);
        }
      }
      for (let n = 0; n < 4; n += 1) pane(put, 0.24 + n * 0.13, 0.3, 0.13, 0.36, "#d9d2c2");
    },
    office: (put, g, w, h) => {
      WALLS.brick.hall(put, g, w, h);
      for (let n = 0; n < 2; n += 1) pane(put, 0.1 + n * 0.45, 0.24, 0.34, 0.48, "#efe9da");
    },
    glass: (put) => {
      put(0, 0, 1, 1, "#c9c2b2");
      for (let n = 0; n < 4; n += 1) pane(put, 0.02 + n * 0.245, 0.2, 0.225, 0.62, "#e7e1d2");
    },
    homes: (put, g, w, h) => WALLS.brick.office(put, g, w, h),
  },
  clad: {
    hall: (put) => {
      put(0, 0, 1, 1, "#c3c9ce", "metal");
      for (let n = 0; n < 24; n += 1) put(n / 24, 0, 0.012, 1, n % 2 ? "#aeb5bb" : "#d3d8dc", "metal");
      put(0, 0.96, 1, 0.04, "#8f979e", "metal");
    },
    office: (put) => {
      put(0, 0, 1, 1, "#d6d8d6");
      for (let n = 0; n < 4; n += 1) pane(put, n / 4, 0.28, 0.25, 0.42, "#7f8a93");
      put(0, 0.72, 1, 0.02, "#a6abad", "metal");
    },
    glass: (put) => {
      put(0, 0, 1, 1, "#8b969e", "metal");
      for (let n = 0; n < 4; n += 1) pane(put, n / 4, 0.03, 0.25, 0.8, "#8b969e");
    },
    homes: (put) => {
      put(0, 0, 1, 1, "#ded6c6");
      pane(put, 0.08, 0.22, 0.36, 0.56, "#f0ece2");
      pane(put, 0.6, 0.3, 0.26, 0.36, "#f0ece2");
      put(0.04, 0.78, 0.44, 0.06, "#8d8a83", "metal");
    },
  },
  modern: {
    hall: (put) => {
      put(0, 0, 1, 1, "#e6e8ea");
      for (let n = 0; n < 4; n += 1) put(n / 4, 0, 0.006, 1, "#b9bec3");
      put(0, 0, 1, 0.012, "#b9bec3");
      put(0, 0.5, 1, 0.008, "#c9cdd1");
    },
    office: (put) => {
      put(0, 0, 1, 1, "#eceeef");
      for (let n = 0; n < 5; n += 1) pane(put, n / 5, 0.2, 0.2, 0.62, "#39434c");
    },
    glass: (put) => {
      put(0, 0, 1, 1, "#2d3740", "metal");
      for (let n = 0; n < 4; n += 1) pane(put, n / 4, 0, 0.25, 0.9, "#4c5862");
      put(0, 0.9, 1, 0.1, "#dfe3e6");
    },
    homes: (put) => {
      put(0, 0, 1, 1, "#f1efe9");
      put(0.56, 0, 0.44, 1, "#a5835e");
      pane(put, 0.06, 0.16, 0.44, 0.66, "#39434c");
      put(0.04, 0.82, 0.48, 0.05, "#39434c", "metal");
    },
  },
};
const COMMON = {
  panel: (put) => {
    put(0, 0, 1, 1, "#eef0f1");
    for (let n = 0; n < 3; n += 1) put(n / 3, 0, 0.006, 1, "#c2c7cb");
    for (let n = 0; n < 2; n += 1) put(0, n / 2, 1, 0.01, "#c2c7cb");
  },
  louvre: (put) => {
    put(0, 0, 1, 1, "#4b545c", "metal");
    for (let n = 0; n < 16; n += 1) put(0, n / 16, 1, 0.022, "#6d7780", "metal");
    put(0, 0, 0.03, 1, "#39424a", "metal");
  },
  steel: (put) => {
    put(0, 0, 1, 1, "#aeb8bf", "metal");
    for (let n = 0; n < 2; n += 1) put(n / 2, 0, 0.012, 1, "#87929a", "metal");
    put(0, 0, 1, 0.014, "#87929a", "metal");
  },
};

const plain = (colour, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color: colour, roughness, metalness });
const noisy = (base, repeat, amount, alpha, roughness = 0.95) => new THREE.MeshStandardMaterial({
  map: textureOf(canvasOf((g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, amount, alpha);
  })), roughness, userData: { repeat },
});

/** Every material of one campus. `dispose` lets go of all of them. */
export const createSurfaces = ({ style, colour, colour2, winter = false }) => {
  seed = 7;
  const made = [];
  const keep = (material) => {
    made.push(material);
    return material;
  };
  const walls = {};
  const wall = (kind) => {
    if (!walls[kind]) {
      const { map, surface } = facade(WALLS[style][kind] || COMMON[kind] || WALLS[style].hall);
      walls[kind] = keep(new THREE.MeshStandardMaterial({ map, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, envMapIntensity: 1.1 }));
    }
    return walls[kind];
  };
  const grass = keep(noisy(winter ? "#7d7f58" : "#5f7f3c", 14, 9000, 0.16));
  const flat = {
    grass,
    lawn: keep(noisy(winter ? "#868960" : "#6c9145", 9, 6000, 0.1)),
    asphalt: keep(noisy("#4a4d51", 10, 9000, 0.16)),
    paving: keep(noisy("#b9b4a9", 6, 5000, 0.12)),
    dirt: keep(noisy("#8b6f50", 9, 9000, 0.25)),
    roof: keep(noisy(style === "brick" ? "#6a5a50" : style === "clad" ? "#8d9499" : "#c5c9cb", 8, 7000, 0.12)),
    concrete: keep(plain("#aaa79f")),
    white: keep(plain("#f0f1ef", 0.6)),
    dark: keep(plain("#2b3036", 0.5, 0.3)),
    steel: keep(plain("#a9b2b8", 0.4, 0.7)),
    solar: keep(plain("#16243c", 0.18, 0.5)),
    team: keep(plain(colour, 0.45, 0.1)),
    team2: keep(plain(colour2 || "#e8e8e8", 0.45, 0.1)),
    crane: keep(plain("#e3a71a", 0.5, 0.2)),
    scaffold: keep(plain("#9aa3a8", 0.4, 0.6)),
    netting: keep(new THREE.MeshStandardMaterial({ color: "#3f7d63", roughness: 1, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })),
    timber: keep(plain("#a98459")),
    water: keep(plain("#3f7f97", 0.08, 0.1)),
    bark: keep(plain("#5b4632")),
    glass: keep(plain("#2b4256", 0.06, 0.6)),
  };
  return {
    wall, flat,
    keep,
    dispose: () => made.forEach((material) => {
      ["map", "roughnessMap", "metalnessMap"].forEach((slot) => material[slot]?.dispose());
      material.dispose();
    }),
  };
};

/** A name on a wall: the team's, never a logo. */
export const signTexture = (text, ink, background = null) => {
  const canvas = canvasOf((g, w, h) => {
    if (background) {
      g.fillStyle = background;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 92;
    do {
      g.font = `700 ${size}px Archivo, Arial, sans-serif`;
      size -= 4;
    } while (g.measureText(text).width > w * 0.94 && size > 20);
    g.fillText(text, w / 2, h / 2 + 4);
  }, 1024, 128);
  const texture = textureOf(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  return texture;
};
