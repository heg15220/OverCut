// Generado por tools/assets/road_profile.mjs: no editar a mano. Carga diferida (un trozo por circuito) del perfil
// transversal de la calzada medido en la malla GLB (RF-3D-03, RF-3D-05): three/Race3D.js lo pide al cargar el circuito.
const loaders = {
  "austin-1": () => import(/* webpackChunkName: "road-austin-1" */ "./austin-1/road-profile.json"),
  "bahrain-1": () => import(/* webpackChunkName: "road-bahrain-1" */ "./bahrain-1/road-profile.json"),
  "catalunya-4": () => import(/* webpackChunkName: "road-catalunya-4" */ "./catalunya-4/road-profile.json"),
  "catalunya-6": () => import(/* webpackChunkName: "road-catalunya-6" */ "./catalunya-6/road-profile.json"),
  "hockenheimring-2": () => import(/* webpackChunkName: "road-hockenheimring-2" */ "./hockenheimring-2/road-profile.json"),
  "hockenheimring-4": () => import(/* webpackChunkName: "road-hockenheimring-4" */ "./hockenheimring-4/road-profile.json"),
  "hungaroring-3": () => import(/* webpackChunkName: "road-hungaroring-3" */ "./hungaroring-3/road-profile.json"),
  "imola-3": () => import(/* webpackChunkName: "road-imola-3" */ "./imola-3/road-profile.json"),
  "indianapolis-2": () => import(/* webpackChunkName: "road-indianapolis-2" */ "./indianapolis-2/road-profile.json"),
  "interlagos-2": () => import(/* webpackChunkName: "road-interlagos-2" */ "./interlagos-2/road-profile.json"),
  "istanbul-1": () => import(/* webpackChunkName: "road-istanbul-1" */ "./istanbul-1/road-profile.json"),
  "jeddah-1": () => import(/* webpackChunkName: "road-jeddah-1" */ "./jeddah-1/road-profile.json"),
  "jerez-2": () => import(/* webpackChunkName: "road-jerez-2" */ "./jerez-2/road-profile.json"),
  "magny-cours-3": () => import(/* webpackChunkName: "road-magny-cours-3" */ "./magny-cours-3/road-profile.json"),
  "marina-bay-1": () => import(/* webpackChunkName: "road-marina-bay-1" */ "./marina-bay-1/road-profile.json"),
  "melbourne-1": () => import(/* webpackChunkName: "road-melbourne-1" */ "./melbourne-1/road-profile.json"),
  "monaco-6": () => import(/* webpackChunkName: "road-monaco-6" */ "./monaco-6/road-profile.json"),
  "montreal-6": () => import(/* webpackChunkName: "road-montreal-6" */ "./montreal-6/road-profile.json"),
  "monza-6": () => import(/* webpackChunkName: "road-monza-6" */ "./monza-6/road-profile.json"),
  "monza-7": () => import(/* webpackChunkName: "road-monza-7" */ "./monza-7/road-profile.json"),
  "nurburgring-3": () => import(/* webpackChunkName: "road-nurburgring-3" */ "./nurburgring-3/road-profile.json"),
  "nurburgring-4": () => import(/* webpackChunkName: "road-nurburgring-4" */ "./nurburgring-4/road-profile.json"),
  "sepang-1": () => import(/* webpackChunkName: "road-sepang-1" */ "./sepang-1/road-profile.json"),
  "shanghai-1": () => import(/* webpackChunkName: "road-shanghai-1" */ "./shanghai-1/road-profile.json"),
  "silverstone-7": () => import(/* webpackChunkName: "road-silverstone-7" */ "./silverstone-7/road-profile.json"),
  "silverstone-8": () => import(/* webpackChunkName: "road-silverstone-8" */ "./silverstone-8/road-profile.json"),
  "spa-francorchamps-2": () => import(/* webpackChunkName: "road-spa-francorchamps-2" */ "./spa-francorchamps-2/road-profile.json"),
  "spa-francorchamps-4": () => import(/* webpackChunkName: "road-spa-francorchamps-4" */ "./spa-francorchamps-4/road-profile.json"),
  "spielberg-3": () => import(/* webpackChunkName: "road-spielberg-3" */ "./spielberg-3/road-profile.json"),
  "suzuka-1": () => import(/* webpackChunkName: "road-suzuka-1" */ "./suzuka-1/road-profile.json"),
  "suzuka-2": () => import(/* webpackChunkName: "road-suzuka-2" */ "./suzuka-2/road-profile.json"),
  "valencia-1": () => import(/* webpackChunkName: "road-valencia-1" */ "./valencia-1/road-profile.json"),
  "yas-marina-1": () => import(/* webpackChunkName: "road-yas-marina-1" */ "./yas-marina-1/road-profile.json"),
  "yas-marina-2": () => import(/* webpackChunkName: "road-yas-marina-2" */ "./yas-marina-2/road-profile.json"),
  "yeongam-1": () => import(/* webpackChunkName: "road-yeongam-1" */ "./yeongam-1/road-profile.json"),
};

/** The loader of a circuit's road profile (a promise of the JSON module), or null when it has none. */
export const roadProfileLoader = (splineId) => loaders[splineId] || null;

export const roadProfileIds = Object.keys(loaders);
