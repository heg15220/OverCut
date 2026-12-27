/** What the paddock says about an own team (RF-CAR-06, RF-INB-01, RNF-08): one line per kind of news the engine files. */
import { AMBITION, MILESTONE, REBRAND, TROPHY, t } from "./texts";

const FIRST = {
  points: (name, who, race) => t(`${name} suma sus primeros puntos: ${who}, en el ${race}`, `${name} score their first points: ${who}, at the ${race}`),
  podium: (name, who, race) => t(`Primer podio de ${name}: ${who}, en el ${race}`, `First podium for ${name}: ${who}, at the ${race}`),
  pole: (name, who, race) => t(`Primera pole de ${name}: ${who}, en el ${race}`, `First pole for ${name}: ${who}, at the ${race}`),
  win: (name, who, race) => t(`${name} gana su primera carrera: ${who}, en el ${race}`, `${name} win their first race: ${who}, at the ${race}`),
};

export const ownTeamNews = {
  rebrand: (name, item) => (item.from !== item.to
    ? t(`${item.from} pasa a llamarse ${item.to}`, `${item.from} are now called ${item.to}`)
    : t(`${name} cambia de imagen: ${item.groups.map((group) => REBRAND[group]().toLowerCase()).join(", ")}`, `${name} have a new look: ${item.groups.map((group) => REBRAND[group]().toLowerCase()).join(", ")}`)),
  "team-milestone": (name, item, race) => (item.milestone === "title"
    ? t(`${name} gana su primer título: ${TROPHY[item.title]()}`, `${name} win their first title: ${TROPHY[item.title]()}`)
    : (FIRST[item.milestone] ? FIRST[item.milestone](name, item.name, race) : MILESTONE[item.milestone]?.() || "")),
  "team-anniversary": (name, item) => (item.of === "years"
    ? t(`${name} cumple ${item.count} años`, `${name} turn ${item.count}`)
    : t(`${name} llega a ${item.count} Grandes Premios`, `${name} reach ${item.count} Grands Prix`)),
  "ambition-done": (name, item) => t(`Objetivo cumplido en ${name}: ${AMBITION[item.ambition].name().toLowerCase()}`, `${name} reach a goal: ${AMBITION[item.ambition].name().toLowerCase()}`),
  "ambition-failed": (name, item) => t(`${name} no llega a tiempo a su objetivo: ${AMBITION[item.ambition].name().toLowerCase()}`, `${name} miss a goal: ${AMBITION[item.ambition].name().toLowerCase()}`),
};
