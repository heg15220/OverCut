/**
 * What the "negocio" lane puts on the desk (GESTION-VIVA §9.1, §13) - business: Budget, Sponsors, Board, and the site (Facilities).
 *
 * bodies: { "<section>": () => import("../Screen"), "<section>/<tab>": () => import("../Screen") }. The screen is a default
 *   export that receives { params }; until one is here the current screen opens (desk/sections.js FALLBACK).
 * counts: { "<section>": (career) => number of things there that need the player and are not already in mattersOf }.
 */
const lane = {
  bodies: {
    factory: () => import(/* webpackChunkName: "manager-factory" */ "../../factory/Factory"),
    facilities: () => import(/* webpackChunkName: "manager-facilities" */ "../../facilities/Facilities"),
  },
  counts: {},
};
export default lane;
