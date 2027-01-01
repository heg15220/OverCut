# OverCut — instrucciones para Claude

Para retomar Quiz IA, consultar [el estado del entrenamiento y la entrega del 1 de enero de 2027](tools/quiz-ai/REANUDAR.md).

## OverCut Manager: la especificación manda

Para retomar el trabajo del mánager, leer [el cierre de TIA, publicidad y HUD del 18 de diciembre de 2026](docs/manager/REANUDAR.md).

Todo trabajo sobre el modo Manager (simulación, gestión, datos de temporadas, 3D, assets) se rige por la
especificación de requisitos completa, que se carga entera aquí:

@docs/manager/SRS.md

y por la decisión de pila 3D:

@docs/manager/ADR-001-pila-3d.md

Reglas:

- Antes de diseñar o cambiar algo del Manager, localizar los requisitos afectados (RF-xxx-nn, RNF-nn, criterios
  7.2) y citarlos en el plan, en los tests y en el mensaje de commit.
- Trabajar siempre y solo en este repo (OverCut). No editar `BackUp-OverCutServer` ni otras carpetas; el
  backup solo fue la fuente de la fase 0.
- Seguir el orden de fases del SRS §7.4. Fase 0 hecha el 2026-11-22: el módulo vive en
  `overcut/frontend/src/modules/overcutManager/` (portado del commit `0748b33` del backup), con rutas
  `/careerMode`, `/careerMode/deep`, `/careerMode/trayectoria` y `/careerMode/manager`. Se amplía, no se reescribe.
- Fase 1 (datos) hecha el 2026-11-22 para 2005, 2008 y 2012: packs en
  `overcut/frontend/src/modules/overcutManager/data/seasons/` (ver su README), generados con
  `overcut/src/main/resources/scripts/generate_season_packs.py` desde f1db v2026.20.0; validador y cargador en
  `engine/packs/`. Los packs no se editan a mano. RF-CAR-02 hecho el 2026-11-22: `engine/packs/packWorld.js` (`worldForSeason`) construye el mundo desde el pack cuando el año lo tiene (inscritos por GP, sustitutos reales, equipos parciales no elegibles, calendario, reglamento y puntos vía `eraOf`); los coeficientes de rating están en `data/balance/pack-world.json` (RNF-07). Los packs se cargan en `createContext(bootstrap, reference, packs)`. Fase 3 (en curso, 2026-11-22): `race.js` ya no decide reglas por año; todo sale de `engine/rules.js` (`rulesFor(era)`, `commandsFor`, `drsOpen`) con el pack o `data/seasons/curated/era-defaults.json`, y el balance por era en `data/balance/race-eras.json`. Dirección de carrera (RF-SIM-10) y energía por era (RF-SIM-05) en `race.js`. Simulación por pasos de 0,25 s en `engine/sim/` (RF-SIM-01/06/07/15; balance en `data/balance/race-sim.json`); `race.js` queda como modo rápido. Enmiendas propuestas a la tabla 6.2: sin DRS en 2026 (aero activa y modo adelantamiento), repostaje legal en 1982-83, KERS opcional en 2011-12, procedimiento de bandera roja y años de cada tipo de sanción (pendientes en era-defaults.json).
  Enmienda propuesta al SRS 6.2: en 2010–2013 los diez primeros salen con el neumático de Q3 (no Q2).
- Fase 2 (assets) hecha el 2026-11-22: pipeline offline en `tools/assets/` (ver su README: Blender 5.2 headless +
  gltf-transform/KTX2; `python tools/assets/build_assets.py`). Genera `data/manager-assets.json` (66 coches de 2005,
  2007, 2008, 2010, 2012, 2013, 2014; 8 circuitos) y `data/splines.json` (motor), versionados; los GLB van a
  `overcut/frontend/public/manager-assets/` (ignorado por git, servido por nginx). Runtime en `three/assets/`
  (manifiesto, cargador con Cache Storage, LOD, adaptador de ruedas); `venue.circuitFor` usa la spline calibrada.
  Una spline entra solo si cumple el criterio 7.2 o tiene `review.approved` en `tools/assets/assets.config.json`.
  Enmienda propuesta al criterio 7.2: en circuitos con escapatorias de asfalto el "centro de la malla" no es el centro
  de la pista; medir contra líneas pintadas o trazado real y exigir revisión manual.
- Fase 4 (gestión) hecha el 2026-11-22: coche por piezas e I+D en `engine/development/` (`data/balance/development.json`),
  instalaciones en `engine/hq/`, finanzas/techo de gasto/patrocinios en `engine/finance/`, junta en `board.js`
  (`data/balance/{hq,finance,sponsors,board}.json`); guardado v3 con migraciones v1→v2→v3 en `save.js`. Pendiente de
  calibrar en fase 5: junta demasiado dura con los grandes y dinero excesivo de los equipos punteros.
- Fase 5 (cobertura) hecha el 2026-11-22: packs de las 38 temporadas jugables (schema v2, carga bajo demanda en
  `seasonPacks.js` `ensureSeasonPack`), 238 eventos históricos con fuente y anclas fijas en `engine/history/`
  (Indianápolis 2005, McLaren 2007, ausencias), modo estricto/libre (`career.mode`, guardado v4) con anclas por carrera
  (`data/balance/historical-anchors.json`) y banco de validación 7.2 (`overcut/frontend/scripts/validateSeasons.js`,
  informe en `docs/manager/validation/`): 35/38 temporadas con el campeón real como más probable, Spearman 0,93 (repetido el 2026-11-23 tras la física).
- Fin de semana jugable (2026-11-22): sesiones interactivas de libres/clasificación/shootout en `engine/sessionSim/` (pasos de 0,5 s, órdenes del jugador, formatos por era, balance en `data/balance/sessions.json`, pendiente de verificar contra la FIA); órdenes de carrera de 5 ritmos y parada con combustible/retrasar/saltar. Assets: nivel `hero` (texturas 2048) solo para primeros planos; carga diferida por LOD, caché `three/assets/cacheStore.js` y shaders en segundo plano (`compileGate.js`).
- Física de simulación (2026-11-23, `docs/manager/SIM-FISICA.md`, estado en su §7): traza física por era y circuito
  (`engine/sim/physics.js`, `data/balance/race-physics.json` con esquema), presupuesto del modo rápido repartido por
  bandas (punta y mínimas reales), aire sucio por banda, pit lane físico con límite por era y parada por etapas
  (`engine/sim/pitLane.js`, `pitStop.js`, `data/balance/race-pit.json`), errores con tipo, paradas por GP calibradas con
  las reales de f1db (pack `calendar[].pitStops`, `race.js strategyScales`) y vista que lee del motor velocidad, lateral
  y fase de boxes. Equivalencia SRS 4.2 en `engine/sim/equivalence.test.js` (32 semillas). Tramos de spline mal
  extraídos se enderezan a mano en `tools/assets/assets.config.json` `review.track.straighten` (Monza);
  `tools/assets/engine_loader.mjs` deja cargar el motor desde Node.
- Bloques de realismo (2026-11-23, filas en SIM-FISICA §7), todos construidos desde cero y calibrados con f1db,
  ERA5/OpenF1 y reglamento FIA: sonido sintetizado (`three/audio/`), IA de mercado (`engine/marketAI.js`), incidentes
  y fiabilidad (`engine/incidents.js`), clima y mojado (`engine/weather/`), motor y marchas (`engine/sim/powertrain.js`),
  energía y combustible (`engine/energy.js`), doce atributos de piloto desde f1db (`driver_attributes.py`, packs 2.1.0,
  guardado v5) e IA de carrera (`engine/drivers/skills.js`). Del repo Pitwall (sin licencia) solo ideas, nunca código.
- Plan F1M24-GAMEPLAY (2026-11-25, `docs/manager/F1M24-GAMEPLAY.md`, estado por paquete en su §5): ocho olas fusionadas
  (SC/VSC físicos, holgura lateral, pit lane con líneas, sesiones por pasos, realizador, repeticiones, HUD, sonido);
  revisión independiente: suite y build en verde, validación 7.2 baja a 34/38 y Spearman 0,918 (1994 cambia de campeón);
  abiertos SIM-8 (pases invertidos y contactos), CAM-3 (cajas medidas sobre el eje central, no la trazada) y la amarilla
  duplicada (`era-defaults.json yellowLapDeleted` frente a `sessions.json yellow.laps`).
- Plan F1M24-CHINA (2026-11-28, `docs/manager/F1M24-CHINA.md`, estado por paquete en su §5): cinco olas fusionadas
  (trazada única y hueco en tiempo, pase con DRS en recta, histéresis y vigilante de orden, SC y salida en mojado por era,
  spray y evacuación, goma y pista por el sol, `previewPit` igual al cronómetro, zonas de Shanghái, FOV horizontal,
  realizador con prioridades, cielo/post/lluvia/chispas por era, volante con LED, HUD por zonas, licencias y avance
  rápido del sonido); validación 7.2 en 35/38 y Spearman 0,9185 tras la ola 3 (objetivo 0,92 de SIM-C3 sin cumplir);
  **7.2 tras las olas 4 y 5 pendiente** (SIM-C4 regeneró el golden); ningún Playwright ejecutado; parciales GS-02,
  GS-11 y otros en su §5.4.
- HUD de retransmisión (2026-11-30): `components/BroadcastHud.js` + `broadcastModel.js` (`data/balance/hud.json broadcast`):
  banda onboard por era (arco de vueltas de `race-powertrain.json`, velocidad km/h y mph, marcha, pedales, chips DRS
  2011-2025 / aero activa y adelantamiento 2026 / KERS-ERS con su carga) solo con la pose del motor por pasos; rótulo
  inferior en TV y exteriores con cronómetro contra la VR (carrera) o el P1 (sesiones); placa de radio. Zonas `centre` y
  `radio` en `hudLayout.js`. Diseño propio con la marca (oro/navy/hueso, Archivo/Chivo Mono, esquina `--mn-cut`).
- Cascos y piloto (2026-11-30, `docs/manager/helmets/`: contrato `DESIGN-SCHEMA.md` y `SOURCES.md`): 291 pilotos desde
  1980 (`data/helmets/drivers-1980.json`) con 788 diseños en `data/helmets/designs-<desde>-<hasta>.json` (solo hechos:
  colores y disposición con su URL y confianza S/V/NV; nunca imágenes, logos ni marcas; 41 respaldos con la bandera
  marcados `fallback`), esquema y reglas en `engine/packs/helmetDesigns.js`. Pipeline `python tools/assets/build_assets.py
  helmets` (librea propia `helmet_livery.py`, carcasa por época `data/helmet-shells.json`: HANS desde 2003, Zylon
  2011-2018, 8860 desde 2019; cuerpo genérico por época) → 873 GLB × 2 LOD (≤ 300 KB) y `data/manager-helmets.json`;
  runtime `three/assets/helmetPick.js` y `helmets.js` (`driver-figure.json`). La muestra es fixture de tests
  (`three/assets/__fixtures__/helmet-designs-sample.json`). Los `driverId` son los de los packs (el
  test de `helmetDesigns.test.js` exige que ningún piloto de un pack desde 1980 caiga en los colores del equipo).
  Desde el 2026-12-02 todos los cascos se construyen sobre el GLB "F1 Helmet ZhouGuanyu 24" de Miopass (CC-BY 4.0,
  modificado; atribución en `manager-helmets.json base`, showroom y `SOURCES.md`). Origen en
  `tools/assets/.cache/sources/helmet-base/` (ignorado por git). `blender/prepare_helmet_base.py` le quita la librea
  de Zhou, le da una UV nominal calibrada a su abertura real y saca las variantes por época
  (`data/helmet-base.json`, `helmet-shells.json`). Pendiente: todas las épocas usan la carcasa moderna 8860; solo
  cambian las piezas (alerón, tomas, HANS, Zylon) y el borde superior de la abertura. Fidelidad (2026-12-04): los 291 pilotos revisados contra fotos reales y réplicas, con revisión independiente aprobada en los 30 lotes; altura del piloto en el cockpit por coche (`data/car-cockpit.json`, `driver-figure.json seat.headAboveRimM`, alturas por época aún `pending`).
- HUD-PIT (2026-12-07, `docs/manager/HUD-PIT.md`, estado en su §10): contrato motor → vista (`energyModel.js`, rastro `soc/dk/hk`, `drsEligible/aeroAvailable`, `laneS`, `stopT`, `stopPlan`, `setBoost`), banda onboard en tres módulos con batería por era (`BroadcastHud.js`, `energyGauge.js`), tarjeta de decisiones (`DriverCard.js`, `driverCardModel.js`, ventana «plan»), alerones móviles en 72/76 GLB (`split_flaps.py`, `data/car-flaps.json`, DRS en sesiones en `era-defaults.json drsSessions` pendiente de la FIA), calle de boxes real de Shanghái desde el borde (`review.pit`, capa 2 de motor tras OVT-3) y mecánicos animados con las etapas de `planStop` (`build_pit_crew.py`, `pit-crew.json`, `pitCrew.js`, casco de Miopass CC-BY). Releases de GLB sin subir. SES-8 recalibrado (`sessions.json traffic.impeding.lossSec`). Abierto: revisión humana de renders y capturas. En worktrees bajo `.claude/` los tests necesitan `--testMatch "**/src/**/*.test.js"`.
- Pit, circuitos y público (2026-12-07): el coche entra por la calle de boxes real hasta la caja de su equipo y sale acelerando, en el motor (`race-pit.json pitLane.entryApproach` en 450 m, `review.pit` revisado en 16 circuitos; Sepang, Spa-4, Yas-1, Imola-3 y Silverstone-7 pendientes). 35 trazados GLB, 450 de 697 GP (`tools/assets/circuit_coverage.mjs`, `docs/manager/validation/circuits/coverage.md`; guías a mano en `tools/assets/guides/`). Marcas del compuesto por época en `data/balance/tyre-markings.json`. Ingeniero automático de los coches del jugador (`driver-attributes.json effects.engineer`, `setAuto`). Público en las gradas con sonido por grada (`three/crowd/`, `data/crowd-stands.json` de `build_assets.py crowd`, `data/balance/crowd.json` con asistencia NV). Pianos de los circuitos nuevos con `extract_kerbs.py`, salvo `trackKerbs.js KERBLESS`.
- Coche de seguridad (2026-12-09, `docs/manager/validation/safety-car.md`): GLB "Mercedes SLS Safety Car" de Dave Love
  (CC BY 4.0, modificado, `riskRipped: true`: fuera de las builds públicas) con librea propia pintada en 3D (azul y dorado
  del logo con corte diagonal, logo en capó y maletero, «SAFETY CAR» en Archivo) y sin marcas de terceros; etapa
  `python tools/assets/build_assets.py safetycar` (`safetyCar` en `assets.config.json`, original en `<caché>/sources/`),
  `data/safety-car.json` y `three/assets/safetyCarAsset.js` (el procedural queda de respaldo). Release `safety-car-20261209`.
- Tests del Manager: `CI=true npx react-scripts test --watchAll=false --testPathPattern overcutManager`.
  `npm install` necesita `--legacy-peer-deps` (conflicto previo de react-vis con React 18).
- Ningún valor de balance en código (RNF-07): va a los packs de temporada con esquema JSON.
- Coherencia histórica (SRS §6): nada fuera de su era (p. ej. DRS en 2008, repostaje en 2012); inscritos y
  calendario reales por GP; regla de sensibilidad RF-HIS-00 (accidentes mortales nunca simulados).
- Los datos de la tabla 6.2 y el recuento de equipos de la 3.1 están escritos de memoria: verificarlos contra
  f1db (`overcut/src/main/resources/scripts/*.json`) o el reglamento FIA antes de fijarlos en un pack.
- 3D: three.js en el navegador; Blender solo en el pipeline de assets sin conexión (ADR-001).
- De F1 Manager 24 solo se toman ideas y estructura de datos: ningún asset, texto ni código suyo.
- Si un cambio contradice el SRS, avisar y proponer la enmienda en vez de desviarse en silencio.
  Fuente original editable: https://claude.ai/artifact/2ZaMbCs2RJZtKSwU1Hugi4 (PDF en `docs/manager/`).

- Atlas de circuitos (2026-12-13). El [estado de reconstrucción y los pasos de reanudación](docs/manager/ATLAS-REANUDAR.md) y la [guía de Blender](tools/assets/atlas/README.md) documentan 155 sedes y variantes geográficas, 154 disponibles para carrera personalizada. La geometría del Atlas se versiona por separado de las splines históricas. La etiqueta de código y la release privada de modelos comparten el nombre `atlas-20261213-grand-prix`. Retomar en «Dónde retomar» del registro del Atlas.

- Circuitos urbanos y entorno de pista (2026-12-24, rama `wp/urban-rebuild`). Edición local `atlas-20261224-permanent` sin publicar. De 160 modelos, 159 admiten carreras. Los 66 permanentes de asfalto de tipo `road` usan `tools/assets/atlas/trackside/permanent.json` y `data/balance/atlas-kerbs.json`. Los 15 urbanos se reconstruyen con las fichas de `tools/assets/atlas/fieldwork/` y las instalaciones de `venues/city/`. Valencia (163) cubre el GP de Europa 2008–2012. Sochi (162) sigue fuera del Atlas por decisión del usuario. Consultar [estado y límites](docs/manager/ATLAS-REANUDAR.md) y [exportación en Blender](tools/assets/atlas/README.md).

- Atlas completo (2026-12-26, `atlas-20261226-history`): 278 modelos, 198 sedes y 80 trazados históricos desde 1950. Sedes que dejaron el calendario en `tools/assets/atlas/periods/courses/`, versiones de época en `periods/layouts/` (se construyen en `.cache/atlas-mirror/`, con enlaces: no borrar de forma recursiva) y muros medidos con láser en `trackside/`. Estado y límites en [ATLAS-REANUDAR](docs/manager/ATLAS-REANUDAR.md). Las temporadas usan el Atlas por defecto y los pianos llevan colores de su época (`atlas-20261226-kerbs`, incremental de 95 modelos, `trackside/kerb_sheets.json`). Tras reconstruir modelos, ejecutar `trackside/kerb_zones.py`.

- Dirección de carrera, neumático gastado y depósito vacío (2026-12-26): `engine/raceControl.js`, valores en `race-eras.json` (`raceControl.response`, `tyres.worn`). Tras bandera roja se sale siempre desde la parrilla. Estado, enmienda y pruebas pendientes en [DIRECCION-CARRERA](docs/manager/DIRECCION-CARRERA.md).

- Mi equipo (2026-12-27, RF-CAR-06): equipo propio con estudio, logotipo, librea, piezas y rediseño gratis cada temporada (`engine/ownTeam/`, `components/ownTeam/`, `three/ownCar/`). Quince coches propios, uno por normativa, con ocho piezas y tres diseños cada una, instalados; falta la crítica por pieza. Retomar en [MI-EQUIPO, «Dónde retomar»](docs/manager/MI-EQUIPO.md).

- Cámaras de TV sin obstáculos (2026-12-26): el director lee qué tramo ve cada cámara (`three/cameras.js viewOf`) y hay torres de apoyo (`reliefTowers`), con valores en `broadcast.json zonesPolicy.view` y `relief`. Medición en [TV-DIRECTOR §9](docs/manager/TV-DIRECTOR.md).

- Mecánicos y puesto de boxes por época (2026-12-31): modelos propios, ruedas, alerón y repostaje según las etapas de `planStop`. Estado, fuentes y pendientes en [HUD-PIT §11](docs/manager/HUD-PIT.md). Modelos en la release privada `crew-20261231`. Realización de TV de la entrada, la parada y la salida en [TV-DIRECTOR §10](docs/manager/TV-DIRECTOR.md).

- Duración de las carreras (2026-12-31): 5 vueltas, 25 %, 50 % o completa al crear cualquier partida (`engine/raceLength.js`, `data/balance/race-length.json`). Una carrera recortada lleva `fullLaps`; lo calibrado con la carrera real lee `fullLapsOf`. Ver [DURACION-CARRERA](docs/manager/DURACION-CARRERA.md).

- Estrategia con repostaje (2026-12-31): en 1982-83 y 1994-2009 los rivales recalculan en carrera cuántas paradas quedan y cuánto cargan (`race.js refuelPlansFrom`, `race-strategy.json refuel`). Al crear la partida se puede elegir depósito completo (`engine/refuelling.js`). Valores pendientes y medición en [ESTRATEGIA-REPOSTAJE](docs/manager/ESTRATEGIA-REPOSTAJE.md).

- Fábrica, instalaciones y técnicos (2026-12-31): sede en 3D con once edificios (`three/campus/`), fábrica con taller, túnel y CFD (`three/factory/`), diseños con informes tras cada GP (`engine/development/programme.js`) y catálogo de 528 técnicos reales con fuente (`data/staff/`, generado, no se edita a mano). Estado y pendientes en [FABRICA-SEDE-TECNICOS](docs/manager/FABRICA-SEDE-TECNICOS.md).

- Para preparar la integración del Manager en `BackUp-OverCutServer`, consultar la [especificación de despliegue y capacidad del VPS](docs/manager/SPEC-VPS-MANAGER.md). Mantener el coste adicional en 0 €, verificar las condiciones de cada servicio y registrar los resultados de las pruebas en el acta de la especificación.

- Manager · punto de reanudación del 13/12/2026 en `wp/overtake-ai`. El objetivo es que la IA aproveche el coche en vuelta lanzada y que los cambios, la posición y el cronómetro coincidan. Los [resultados y el trabajo pendiente](docs/manager/QUALI-DRIVERS.md#dónde-retomar) incluyen la comparación con 40 curvas de OpenF1. El aviso de repetición con cascos ofrece 15 s reales y se ha corregido la vista desde el casco. La entrega de modelos del Atlas sigue en `atlas-20261213-grand-prix`.

- Manager · monoplazas de F1 · 15/12/2026. Al retomar, leer el [último cierre de Studio 3](docs/manager/MONOPLAZAS-REANUDAR.md). La entrega incremental `formula-20261215-2015-2026-studio-3`, índice `9f904e620f4160cf`, actualiza 91 coches de 2015–2026. El usuario quiere la misma calidad para los 93 chasis nuevos de 1998–2009. Tienen trabajo parcial en Blender y conservan la versión jugable Studio 2. Retomar por el F2004M de 2005, los morros, pontones y el conjunto trasero según el registro. Conservar los 153 originales y los cascos. Mantener en pausa las dos pruebas de boxes.

## Proyecto

- Backend: Java 17, Spring Boot 3.1 (Maven multi-módulo: `f1Hub`, `overcut`, `overcutPredictions`). `mvn spring-boot:run` en `overcut` (puerto 8080).
- Frontend: React 18 (CRA) en `overcut/frontend`: `npm start`, `npm test`, `npm run build`.
- Datos históricos de f1db en `overcut/src/main/resources/scripts/`.
