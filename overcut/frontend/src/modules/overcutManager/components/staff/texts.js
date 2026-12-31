/** The words of the engineers' screen (RF-STF-01, RNF-08). */

import { t } from "../texts";

export const JOB = {
  "technical-director": () => t("Director técnico", "Technical director"),
  "deputy-technical-director": () => t("Subdirector técnico", "Deputy technical director"),
  "chief-designer": () => t("Diseñador jefe", "Chief designer"),
  "deputy-designer": () => t("Diseñador jefe adjunto", "Deputy chief designer"),
  designer: () => t("Diseñador", "Designer"),
  "head-of-aero": () => t("Jefe de aerodinámica", "Head of aerodynamics"),
  "deputy-aero": () => t("Adjunto de aerodinámica", "Deputy head of aerodynamics"),
  aerodynamicist: () => t("Aerodinamista", "Aerodynamicist"),
  structures: () => t("Jefe de estructuras", "Head of structures"),
  rnd: () => t("Jefe de I+D", "Head of R&D"),
  engine: () => t("Responsable de motores", "Head of engines"),
  electronics: () => t("Jefe de electrónica", "Head of electronics"),
  "chief-engineer": () => t("Ingeniero jefe", "Chief engineer"),
  "race-engineer": () => t("Ingeniero de carrera", "Race engineer"),
  "race-strategist": () => t("Estratega", "Strategist"),
  performance: () => t("Jefe de rendimiento", "Head of performance"),
  engineer: () => t("Ingeniero", "Engineer"),
  "sporting-director": () => t("Director deportivo", "Sporting director"),
  "team-manager": () => t("Jefe de operaciones", "Team manager"),
  "team-principal": () => t("Jefe de equipo", "Team principal"),
  "chief-mechanic": () => t("Jefe de mecánicos", "Chief mechanic"),
  adviser: () => t("Asesor técnico", "Technical adviser"),
};
export const SPECIALITY = {
  concept: () => t("Concepto del coche", "Car concept"), structures: () => t("Estructuras", "Structures"), suspension: () => t("Suspensión", "Suspension"),
  transmission: () => t("Transmisión", "Transmission"), project: () => t("Gestión de proyectos", "Project management"),
  tunnel: () => t("Túnel de viento", "Wind tunnel"), cfd: () => t("Simulación de fluidos", "Fluid simulation"), frontwing: () => t("Alerones", "Wings"),
  floor: () => t("Suelo y difusor", "Floor and diffuser"), correlation: () => t("Correlación", "Correlation"),
  strategy: () => t("Estrategia", "Strategy"), tyres: () => t("Neumáticos", "Tyres"), setup: () => t("Puesta a punto", "Set-up"), data: () => t("Datos", "Data"), simulation: () => t("Simulador", "Simulator"),
  pitstops: () => t("Paradas en boxes", "Pit stops"), logistics: () => t("Logística", "Logistics"), reliability: () => t("Fiabilidad", "Reliability"), people: () => t("Equipo humano", "People"), budget: () => t("Presupuesto", "Budget"),
  sponsors: () => t("Patrocinadores", "Sponsors"), events: () => t("Eventos", "Events"), partners: () => t("Socios técnicos", "Technical partners"), brand: () => t("Marca", "Brand"), contracts: () => t("Contratos", "Contracts"),
};
export const POST_SHORT = {
  technical: () => t("Técnica", "Technical"), aero: () => t("Aerodinámica", "Aerodynamics"), engineering: () => t("Ingeniería", "Engineering"), operations: () => t("Operaciones", "Operations"), commercial: () => t("Comercial", "Commercial"),
};
export const OFFER = {
  low: () => t("Pide más.", "They want more."), boss: () => t("Es su propio equipo: no se va.", "It is their own team: they stay."),
  refuse: () => t("Tu equipo está muy por debajo del suyo.", "Your team is far below theirs."), closed: () => t("Este año no quiere más ofertas tuyas.", "No more offers from you this year."),
  busy: () => t("Ese puesto ya está apalabrado.", "That post is already agreed."), money: () => t("No hay dinero para la indemnización del actual.", "Not enough money for the current holder's severance."),
  gone: () => t("Ya no está disponible.", "No longer available."), invalid: () => t("Oferta no válida.", "Invalid offer."), full: () => t("El seguimiento está lleno.", "Your shortlist is full."),
};
