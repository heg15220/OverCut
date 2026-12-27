/**
 * What the "miEquipo" lane puts on the desk (GESTION-VIVA §9.1, §13) - factory and own team: Factory, Facilities, Ownership.
 *
 * bodies: { "<section>": () => import("../Screen"), "<section>/<tab>": () => import("../Screen") }. The screen is a default
 *   export that receives { params }; until one is here the current screen opens (desk/sections.js FALLBACK).
 * counts: { "<section>": (career) => number of things there that need the player and are not already in mattersOf }.
 */
const lane = { bodies: {}, counts: {} };
export default lane;
