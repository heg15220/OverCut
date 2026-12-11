# PISTA-FLUIDA — boxes, vuelta lanzada, tráfico, coche de seguridad y luchas fluidas (2026-12-11)

Petición del usuario tras su prueba manual del 11/12/2026 sobre `wp/overtake-ai` (d3294ee4):

1. En varios circuitos los coches **no salen de boxes por la calle hacia la pista: atraviesan el muro**.
2. En clasificación la **vuelta lanzada no es fluida, natural ni a máximo rendimiento**. El empuje a fondo empieza
   **en la última curva antes de la línea de meta** (la vuelta de preparación termina ahí).
3. **Tráfico (libres y clasificación)**: un «GPS» que todas las IA consultan. Un coche en vuelta lenta (salida,
   enfriamiento, entrada, sin tirar) que tiene detrás, a cierta distancia, a un coche en vuelta lanzada **sale de la trazada
   ideal y frena si hace falta** para no estorbarle.
4. **Garaje**: en la escena del box los coches atraviesan la geometría (captura del usuario del 11/12: Ferrari 2012 frente
   al garaje y el coche del box de al lado metido en las pilas de neumáticos y la pared).
5. **Coche de seguridad**: el movimiento del SC debe ser el de ese vehículo (Mercedes SLS: masa, aceleración, frenada,
   paso por curva, balanceo y cabeceo), realista, natural y fluido.
6. **Luchas en carrera**: hay que seguir puliendo los paralelos en frenada, el ataque por el interior y el adelantamiento
   por fuera. Hoy el movimiento de los coches en recta y en curva va a **saltitos** en pantalla en vez de rodar fluido por
   el asfalto, y hay **minifrenadas al final de las rectas** yendo a fondo antes de llegar al punto de frenada.

Requisitos: RF-SIM-01, RF-SIM-06, RF-SIM-07, RF-SIM-10, RF-SIM-12, RF-SIM-15, RF-WKD-01, RF-WKD-02, RF-WKD-03,
RF-3D-03, RF-3D-04, RF-3D-05, RNF-02, RNF-05, RNF-07, criterio 7.2.

## 1. Punto de partida (léelo antes de tocar nada)

- QUALI-DRIVERS.md §3.3 (Q-SIM): `sessionPlaceAt`/`sessionCarAt`, `lapShape.js` (vueltas lentas a crucero y fundido en
  la traza desde el vértice de la última curva), `traceMetrics.js`, `tools/assets/session_trace.mjs`,
  `finish_line_audit.mjs`, tráfico `sessions.json traffic.impeding`. Abierto en §3.3.5.
- HUD-PIT.md §10 y la nota del 07/12 de CLAUDE.md: calle de boxes real desde el borde (`review.pit` en
  `tools/assets/assets.config.json`, `race-pit.json pitLane.entryApproach`), `pitLanePose.js`, `pitViewPoseAt`,
  `pitLaneSideOffset`, garaje (`live-view.json session`), mecánicos (`pitCrew.js`).
- OVERTAKE-AI.md (§4, §5.3-5.6, §5.4.1, §10.x) e INCIDENTS.md: tácticas, duelo, rebufo físico, `lateral.js`,
  `stepRace.js`, `crash.js`, contrato motor → vista (§3).
- `docs/manager/validation/safety-car.md`, `engine/sim/safetyCar.js`, `three/safetyCarView.js`,
  `three/assets/safetyCarAsset.js`.
- Ningún valor de balance en código (RNF-07): todo en `data/balance/*.json` con su esquema. El modo rápido no cambia
  (`raceGolden` idéntico). Si cambian los hashes del modo por pasos (`raceWorker.hudPit.test.js` y similares), se regraban
  a propósito y se dice en el commit.

## 2. Paquetes

| Paquete | Contenido | Toca | Puerta |
|---|---|---|---|
| **PF-1** Boxes: salida y garaje | (a) **Auditoría de la salida de boxes** en todos los circuitos con calle real (`review.pit`) y en los procedurales, en carrera y en sesiones: el camino del coche (calle → línea blanca de salida → incorporación) no puede cruzar muros, barreras ni la hierba fuera de la calle y la pista. Medida automática (p. ej. muestrear la pose dibujada cada metro y comprobar que cae dentro del corredor de la calle o de la pista, y contra la malla de muros del GLB cuando se pueda), con una tabla por circuito antes/después. Arreglo en la fuente (`review.pit`/guías en `tools/assets/`, perfil de salida en `pitLane.js`, unión calle → pista con curva suave y velocidad creíble), nunca a mano en `data/splines.json`. (b) **Garaje**: coches que atraviesan la geometría del box (el suyo y el de al lado), en sesiones y en carrera; colocación por box y por circuito según la malla (ancho del box, fondo, pared, pilas de neumáticos), sin solapes. Capturas antes/después en la app | `engine/sim/pitLane.js`, `engine/sessionSim/session.js` (solo lo de la calle), `components/sessionClock.js`, `three/pitLanePose.js`, `three/pitCrew*.js`, garaje en `three/`, `tools/assets/*`, `data/balance/race-pit.json`, `live-view.json` | test de la auditoría en todos los circuitos (0 cruces); test de garaje sin solapes; capturas |
| **PF-2** Sesiones: lanzada y tráfico | (a) **Vuelta lanzada a máximo rendimiento y fluida**: la vuelta de preparación (salida) acaba en la **última curva antes de la meta**; desde ahí, a fondo con la traza física de la era, sin oscilaciones acelerar/frenar, sin pérdidas raras, con la misma suavidad que la carrera por pasos (medir con `traceMetrics.js` y `session_trace.mjs` en varias eras y circuitos). Revisar también lo dibujado (pose, rumbo, lateral) a 60 fps. (b) **GPS de tráfico** en libres y clasificación: todo coche en vuelta lenta conoce la posición, el estado y el hueco en tiempo de los coches que vienen detrás; si uno en lanzada llega a menos de X (en tiempo o metros, por era y circuito, en `sessions.json`), **se aparta de la trazada** hacia el lado que no estorba (fuera de la línea de la curva siguiente), **levanta o frena** si hace falta y vuelve a la línea cuando ha pasado; nunca se aparta en una zona de frenada en medio de la trazada. El que viene en lanzada solo pierde tiempo cuando el otro no puede apartarse (y entonces se registra como estorbo, `traffic.impeding`, con su posible investigación). La vista dibuja el desplazamiento lateral real del motor | `engine/sessionSim/*`, `data/balance/sessions.json` (+ esquema), vista de sesiones (`components/sessionClock.js`, `SessionLive.js`) | tests de sesiones; medidas de suavidad; estorbos por sesión antes/después; SES-8 sigue dentro; capturas |
| **PF-3** Coche de seguridad físico | El SC se mueve con la física de **su** vehículo (SLS AMG: masa, potencia, frenada y agarre de un GT de calle preparado), no como un coche de F1 ralentizado: velocidad por curva por agarre lateral, aceleración y frenada limitadas, transiciones suaves, salida de boxes y entrada creíbles, apagado de luces y entrada al pit; en la vista, rumbo, balanceo, cabeceo y ruedas que giran con su velocidad, sin saltos. Datos en `data/balance/*.json` con esquema y fuentes (fichas técnicas públicas, NV donde haga falta). Los coches detrás se ordenan y mantienen la distancia de forma natural | `engine/sim/safetyCar.js`, `three/safetyCarView.js`, `three/assets/safetyCarAsset.js`, su balance | `safetyCar.test.js`; medida de aceleraciones (|a| longitudinal y lateral dentro de los límites del coche, sin saltos a 60 fps); capturas |
| **PF-4** Carrera fluida y luchas | (a) **Saltitos**: medir a 60 fps la pose dibujada de los coches (posición, lateral, rumbo) en recta, curva y lucha, y encontrar la causa de los saltos (interpolación entre pasos de 0,25 s, cambios bruscos de carril en `lateral.js`, rumbo, guardias de continuidad, orden o hueco que se corrige de golpe). Movimiento continuo en posición, velocidad y lateral (jerk acotado). (b) **Minifrenadas al final de las rectas** antes del punto de frenada (reglas de seguimiento, cajas de separación, `minGapMetres`, rebufo físico, levantar en tow): ningún coche levanta yendo a fondo si no le toca frenar o no tiene un coche encima. (c) **Luchas**: paralelos en frenada (los dos frenan tarde, uno al lado del otro, sin atravesarse), ataque por el interior (se lanza, cierra la puerta en el vértice), adelantamiento por fuera (trazada más larga, sale por fuera), con tirones creíbles y contacto solo cuando toca. Mantener las reglas: pianos en lucha con al menos una rueda en pista ([[kerbs-in-fight]]); duelos por OVERTAKE-AI | `engine/sim/stepRace.js`, `lateral.js`, `tactics.js`, `duel.js`, `wakePhysics.js`, `data/balance/race-physics.json` (+ esquema), interpolación de la vista (`components/raceClock*`, `three/Race3D.js`, `drawnYaw.js`, `racingLine.js`) | medida de saltos y jerk antes/después; minifrenadas por recta antes/después; `orderWatch`, `equivalence`, `crash`, `tactics.*`, `stepRace` en verde; capturas o vídeo de la app |

Los cuatro paquetes van en paralelo. Ficheros compartidos: PF-3 y PF-4 tocan `stepRace.js`. PF-3 deja allí solo lo mínimo
(su lógica en `safetyCar.js`). PF-1 y PF-2 tocan `sessionClock.js`/`session.js`: PF-1 solo la calle y el garaje, PF-2 la
pista. Cada paquete: commit en español citando requisitos, fila en §3, tests citados y capturas en
`docs/manager/validation/pista-fluida/`.

## 3. Estado

| Paquete | Estado | Notas |
|---|---|---|
| PF-1 | Pendiente | |
| PF-2 | Pendiente | |
| PF-3 | Pendiente | |
| PF-4 | Hecho (11/12/2026, rama `wp/pf-race`, sin fusionar) | Medidas en `validation/pista-fluida/pf4-carrera.md`. **Saltitos** (pose dibujada a 60 fps, `three/drawnFlow.js`, Baréin 2024): tirones por 1000 fotogramas recta 77,6 → 6,4, curva 83,2 → 10,3, lucha 119,8 → 60,4; sacudida p95 en recta 1718 → 461 m/s³. Causas: tangentes de la cúbica de `raceClock.easedProgress` (velocidad media del paso reescalada: 7,5 m/s en un fotograma al frenar) → quíntica C2 `quinticThrough` y la vista un paso por detrás del motor; trazada de `splines.json` en decímetros → `trackData.smoothLine` (`lateral.line.smoothMetres`); rumbo lineal de `poseAt` → Catmull-Rom; freno en la línea de meta; empuje de la pasada de seguridad → `createSafetyPass` con muelle (`viewSafety.overlap.smoothOmega/smoothRateMps`). **Minifrenadas** (`engine/sim/liftWatch.js`, Baréin 2024): rectas con levantada 29,7 → 13,3 %, con frenada 7,7 → 2,4 %; causas: coste de maniobra a 0,8 en la recta (`trace.pace.costOffThrottle`), ritmo a escalones (filtro `trace.pace.filterSec`, curvas a fondo como recta en `trackTables.sensStep`), salto del 25 % del atacante (`claim.edgeAccel`); lo que queda es tráfico y aire sucio del de delante (filtrado). Golden rápido idéntico; hashes de `raceWorker.hudPit.test.js` regrabados a propósito. Pases (16 carreras, después / antes): Baréin 2024 0,97, Monza 2022 1,06, 1988 0,95, 2005 1,02, **Monza 2010 1,17 (fuera de ±10 %, por `costOffThrottle`: recalibrar `cellFactor`)**. Nuevo rojo en `orderWatch` (2 cambios sin causa, 2 pases contados con el atacante detrás). Abierto: tirones en lucha (piano encendido en todo el segmento en `roomBetween`: mezclarlo rompía `liveStartView`; pasada de seguridad), aire sucio en curvas a fondo (`dirtyOffThrottle` apagado: +40 % de pases), solapes del motor con coches en episodio INC-1, reloj parado cuando el motor no llega (app con la máquina cargada), 1988 curva 54 tirones/1000 |
