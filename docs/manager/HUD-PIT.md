# HUD-PIT — HUD onboard con batería, panel de decisiones, alerones móviles, entrada al pit y parada animada

Fecha: 07/12/2026. Rama de partida: `wp/overtake-ai` (sobre `3d883210`). Fuente: petición del usuario del 07/12/2026
(texto literal en §0), análisis multiagente del vídeo de F1 Manager 24 en Shanghái ya usado en `F1M24-CHINA.md` (seis
tramos leídos fotograma a fotograma, §1) y exploración del código en cinco frentes (§2-§6). Complementa a `SRS.md`,
`SIM-FISICA.md`, `F1M24-GAMEPLAY.md`, `F1M24-CHINA.md` y `OVERTAKE-AI.md`; no los sustituye.

**Rutas.** Relativas a `overcut/frontend/src/modules/overcutManager/` salvo las que empiezan por `overcut/frontend/`,
`tools/` o `docs/`. Los ficheros marcados con `*` no existen todavía.

**Notación.** V = visto en el vídeo o medido en el código; S = fuente secundaria; NV = valor de diseño sin medir o escrito
de memoria (entra en datos con `status: "pending"`); M = medido (`status: "measured"`, con `source`). Tiempos de vídeo en
mm:ss. «Referencia» = F1 Manager 24, solo como fuente de **ideas de información y comportamiento**.

**Regla dura (CLAUDE.md, SRS §7.3).** De F1 Manager 24 se toman solo ideas, comportamiento y estructura de datos: qué
información se muestra, con qué jerarquía, cuándo aparece y cómo reacciona. **Nunca** sus assets, texturas, iconos,
fuentes, textos o rótulos exactos, maquetas copiadas al píxel ni código. Todo lo que aquí se describe se dibuja con la
marca de OverCut: oro/navy/hueso, Archivo y Chivo Mono, esquina `--mn-cut`. Los rótulos de este documento son nuestros.

---

## 0. Petición y alcance

Petición literal del usuario (07/12/2026): *"Mejora drásticamente el HUD y los gráficos de los datos de la cámara
onboard (y pon una batería que se llena o vacía para el kers y el ERS y el boost y overtake mode). También, haz que en
época DRS el alerón trasero tenga la animación de abrirse, y en el reglamento 2026 en el modo recta el alerón delantero y
trasero. El HUD de las tomas de decisiones debes mejorar, hacerlo más claro y conciso y agradable a la vista para el
usuario, tomando de referencia el comportamiento en el video de la carrera del f1 manager24 para tipo de conducción del
piloto en cada momento, uso del combustible y la batería, estrategia etc. Finalmente, mira cómo los coches entran por el
carril de entrada al pit lane correctamente en el circuito y los modelos 3d y animaciones para cambiar de neumáticos en
una parada en boxes, ESO debe estar en nuestro juego."*

Cinco frentes, cada uno un paquete, más un paquete de contrato común que va primero:

| Paquete | Frente | Requisitos principales |
|---|---|---|
| HP-0 | Contrato motor → vista (campos del rastro, modelo de energía compartido) | RF-SIM-01, RF-SIM-05, RF-SIM-12, RF-SIM-15, RNF-02, RNF-05, RNF-07 |
| HP-1 | Banda onboard rediseñada con batería por era | RF-3D-04, RF-SIM-05, RF-SIM-08, RNF-02, RNF-07, RNF-08, RNF-09, SRS 6.2, criterio 7.2 |
| HP-2 | Panel de decisiones (tarjeta de piloto) | RF-CMD-01, RF-CMD-02, RF-CMD-03, RF-CMD-04, RF-SIM-13, RNF-07, RNF-08, RNF-09, criterio 7.2 |
| HP-3 | Alerones móviles (DRS 2011-2025, aero activa 2026) en coches GLB y en sesiones | RF-3D-01, RF-3D-05, RF-3D-06, RF-SIM-08, SRS 6.2 (aero activa 2026), RNF-02, RNF-03, RNF-04, ADR-001 |
| HP-4 | Entrada al pit por el carril real | RF-SIM-01, RF-SIM-12, RF-SIM-10, RF-3D-03, RF-SIM-15, RNF-05, criterio 7.2 **Capa 2 y capa 1 completa (07/12/2026, rama `wp/pit-lane-real`, sin push; aprobada por el usuario).** **Capa 1**: `assets.config.json review.pit` en 15 circuitos más (Baréin, Austin, Hockenheim-4, Hungaroring-3, Interlagos-2, Estambul, Melbourne, Mónaco-6, Montreal-6, Monza-7, Nürburgring-3/4, Spa-2, Suzuka-2, Yeongam; Shanghái ya estaba): puntos de control (s, d) cada 10 m de la calle automática suavizada en el plano y ajustados al centro de la cinta, extremos en el borde del lado del pit 50 m antes/después de la separación (`startAtEdge`/`endAtEdge`), boxes delante de la fila de garajes (`boxFromM`/`boxToM` donde la detección se iba a la carretera de salida: Hockenheim 215..400 m, Estambul -330..30, Melbourne -45..235, Suzuka -265..50, Nürburgring-3 -240..10, Nürburgring-4 -140..95, Yeongam -230..200). Mónaco a mano con la rejilla de clases (la automática iba por la carretera de servicio detrás de los garajes, a 45 m de la recta; el motor usaba el carril procedural): calle a 12 m del eje bajo la cubierta, -346..216 m. Monza con el marco del eje del motor enderezado (`extract_pitlane.py engine_frame`: con la spline alineada la entrada quedaba a 15 m de la pista y meshPitLane caía al procedural). `extract_pitlane.py` busca la fila solo hacia delante. Nueva `blender/review_pitlane.py` (etapa `pitlane`): `<caché>/pitlane/<id>.review.png` 2x2 (toda la calle, entrada, boxes o `--focus s0:s1`, salida) con eje y bordes del motor, carril, boxes, marcas y rejilla (s, d); revisadas a ojo las 16. **Sin hacer** (`review.pitPending` con la razón): Sepang (la meta de la spline está en la recta de atrás: la calle real no cruza la meta del motor; antes `startShiftM` ≈ +760 m, cambia parrilla, sectores y 7.2), Spa-4, Yas Marina-1 e Imola-3 (revisar antes la spline) y Silverstone-7 (sin garajes en la malla). **Capa 2** (`race-pit.json pitLane.entryApproach.enabled` true, `approachMetres` 450, pending; fuera `edgeMarginM`/`maxLatRate`/`liftKmh`/`holdLineM`, que nadie leía): `stepRace.js callPit` toma la decisión del muro (`pitDecision`, flujo `pits`) en el punto de aproximación y `enterPit` la ejecuta (la llamada tardía del jugador y una penalización posterior se siguen atendiendo, sin aproximación); `lateral.js` carril `PIT` con objetivo en el borde del espacio lateral y `steer` que sigue el borde aunque la trazada se mueva; un coche llamado no ataca; `intoLane` deja la primera instantánea en los metros reales; cada equipo en su caja (`race.js boxSlot`) sobre toda la fila de garajes, también tras la meta (la parada pasa a la vuelta de salida); reincorporación desde la velocidad del final de la calle con la ley `accel` de la calle (`rejoinV`; antes 21 → 80 m/s en un paso) y el mismo tiempo cargado al modo rápido (`pitLane.js rejoinTailLoss`, `rejoinMaxMetres`). Con 300 m el coche llegaba a la entrada a 0,85-4,6 m del borde; con 450 m y el seguimiento del borde, < 0,5 m (test). **Pérdida de pit lane** (pitLossFor verde, 80 km/h; 60 en Mónaco; antes → después, con extraLoss): Baréin 20,54 → 19,62 s (sin recalibrar), Shanghái 19,96 → 20,64 s (+0,68: la cola de reincorporación; sin dato de `calibration`), Mónaco 20,92 (carril procedural) → 22,48 s (+1,56: calle real; sin dato de `calibration`, f1db da 24,8-25,4 s de tiempo de pit lane entre líneas de cronometraje con la parada, que no es la misma magnitud). `extraLoss` recalibrado con los residuos frente a `calibration` (pérdida real − parada − mediana): Monza 1,2, Baréin -2,4 (era -3,3), Hungaroring -0,6 (era -1,8), Suzuka 1,7 s; los cuatro a ≤ 0,05 s de la real. **Capa 3**: fuera la aproximación propia de la vista (`pitApproachOf`, `pitBoundOf`, `approachOffsetOf`, `view.lane.approachM`) y la estimación `firstLaneMetres`; las calles revisadas se dibujan suavizadas con desplazamiento ≤ `view.lane.reviewedMaxDevM` (1 m) para que el coche quede recto en su caja (Baréin ≤ 1,5° contra ±15 m). **Tests**: patrón `pitEntry|pitLane|calibratedCircuit|raceClock|trackGeometry|equivalence|raceGolden|raceWorker.hudPit|tactics.scaffold|commands` en verde salvo GS-01 de `raceClock.test.js` (rojo previo, 10,23 m); `pitEntry.test.js` nuevo describe de capa 2 (Baréin, Shanghái, Mónaco 2024: lane PIT, borde a < 0,5 m en la entrada, primeros metros > 0,5 m, caja del equipo dentro de la fila, aceleración ≤ ley + 0,6 m/s por paso) y continuidad en las 16 calles revisadas (≤ 5 cm; en Shanghái y Yeongam, que salen en curva, residuo a lo largo de la calle ≤ 0,6 m a 30 fps); `equivalence.test.js` (SRS 4.2) en verde. Golden (`WRITE_GOLDEN=1`) y huellas (`raceWorker.hudPit` RECORDED, `stepRace.tactics-off.hash.json`) regenerados en commit aparte. Capturas en `validation/hud-pit/pitlanereal/` (Baréin 2024: aproximación al lado del pit, entrada a la calle, caja delante del garaje con los mecánicos, salida). **Pendiente**: validación 7.2 no repetida; Sepang y las 4 sin calle; el modo rápido (`raceClock.carAt`) y las sesiones siguen con la caja antes de la meta (`lineAt × (0.22 + 0.7 × boxSlot)`); medir `approachMetres` con OpenF1 location; carpeta stray `C:/pitlane/real/` (render de prueba con ruta relativa) por borrar a mano. |
| HP-5 | Mecánicos y cambio de neumáticos sincronizados con las etapas del motor | RF-SIM-12, RF-STF-07, RF-3D-02, RF-3D-04, RF-3D-06, RNF-02, RNF-03, RNF-04, RNF-05, RNF-07, ADR-001 |

Estos mismos IDs van en las cabeceras de los tests y en los mensajes de commit de cada paquete (CLAUDE.md). HP-2 no cita
RF-WKD-07: la tarjeta es un panel en carrera, no una pantalla post-sesión. HP-4 no cita RF-3D-04 porque no toca
`pitCameras.js`; si llegara a tocarlo, lo añade. La aero activa de 2026 no tiene RF propio (solo la tabla 6.2): ver la
enmienda a RF-SIM-08 en §9.3.

Fuera de alcance: cinemáticas de garaje, repeticiones nuevas, pantalla de estrategia a pantalla completa (planes A-F
editables, RF-SIM-13 completo) y el editor de librea de los mecánicos.

---

## 1. Observaciones de la referencia (solo ideas)

Vídeo: F1 Manager 24, GP de China 2024, 1280×720, un fotograma leído cada 4 s (los tiempos tienen ±4 s). Se describen
información, jerarquía y comportamiento; ningún rótulo ni aspecto se transcribe.

| Tiempo | Frente | Idea que se toma |
|---|---|---|
| 01:16-01:20 | Decisiones | Una tarjeta por piloto en las esquinas inferiores con un **título de estado** de la fase del coche (en garaje, saliendo, vuelta de salida, vuelta lanzada, vuelta de entrada) y una fila de cabecera con posición, color, nombre, cámara y chip DRS |
| 02:08 | Decisiones | En garaje el cuerpo de la tarjeta se sustituye por dos acciones grandes; una acción no disponible se ve apagada y lo pendiente lleva un punto |
| 03:44 | Decisiones | Los detalles se abren **hacia arriba** desde la tarjeta, que nunca cambia de sitio |
| 06:32, 08:40, 10:12 | Onboard | La referencia **no dibuja** velocidad, marcha, pedales ni batería sobre la imagen onboard: solo la pantalla del volante 3D y, en la tarjeta, el chip DRS. La banda de OverCut va más allá (no hay nada que copiar) |
| 06:32, 08:40 | Onboard | Al pasar a onboard la interfaz adelgaza: las tarjetas se pliegan a su cabecera |
| 14:08 | Decisiones | Carrera: la tarjeta tiene **tres columnas** (neumático y ritmo · combustible · energía), cada una con un dato clave, un dato de salud y la orden vigente |
| 14:32 | Batería | La batería pasa de lleno a 80 % en unos 16 s tras la salida y la barra se mueve con el número |
| 15:04-15:56 | Batería | Dentro de una vuelta la carga oscila ±25 % (baja en rectas, sube en frenadas) |
| 15:56-16:04 | Decisiones | Pasar el ratón por una columna enseña un gráfico pasivo (desgaste por tandas con la ventana de parada); pulsar abre la lista de órdenes con **dos efectos por opción** (tiempo por vuelta y desgaste) como flechas, y la orden se aplica en el acto |
| 16:04-16:08 | Decisiones | Cada orden se confirma con una tarjeta de radio sobre la tarjeta del piloto; unos 4 s después responde el piloto |
| 27:16-27:20 | Decisiones | La ventana de parada aparece como un chip de estado en la cabecera (cerrada / abierta / óptima) con rango de vueltas y compuesto siguiente |
| 28:16 | Decisiones | Lista de combustible con tres modos y sus efectos en tiempo y consumo por vuelta, con la curva de combustible hasta el final |
| 32:08-32:40 | Pit (entrada) | El coche frena en la horquilla, se aparta de la trazada **de forma gradual** hacia el lado del pit al final de la última curva y entra en una calle con muros a ambos lados que corre paralela a la pista hasta la recta de meta |
| 32:08-32:56 | Pit (tiempos) | Desde la línea de entrada: ~2 s en la calle de acceso, ~10 s ya en el pit con limitador, ~17,5 s parado en el box, ~2 s parado, ~22 s sale del box, ~31 s en la línea de salida |
| 32:08-32:40 | Decisiones | Durante el pit la tarjeta se convierte en un **cronómetro**: tiempo en el pit → tiempo de parada resaltado → al salir, las dos cifras → total, y vuelve la tarjeta normal |
| 32:24, 37:20 | Parada | Vistos solo desde la cámara delantera: gato delantero ante el morro, un pistolero arrodillado en cada rueda delantera, mecánicos de quitar y poner al lado y uno o dos en cada extremo del alerón delantero; el volante marca N |
| 35:36 | Parada | La pantalla de opciones de parada desglosa la parada en **ocho pasos** (elevar, aflojar, quitar, poner, apretar, alerón opcional, bajar, soltar) con tiempo y riesgo por paso, y una barra de fatiga del equipo. Nuestro motor ya tiene sus propias etapas (`pitStop.js STAGES`, siete: marks, jackUp, wheels, wing, refuel, jackDown, release) y el tiempo de cada rueda por separado; **no se adopta el desglose de la referencia**, y HP-2/HP-5 usan solo las etapas del motor |
| 37:04 | Pit (entrada) | Desde la cámara del rival: el coche que entra se desplaza a la derecha al empezar la recta y desaparece tras el muro; no hay salto |
| 38:48 | Batería | Detalle de energía: energía desplegada en la vuelta frente a su límite, recuperada frente a su límite y almacén en el centro |
| 41:04-41:36 | Pit | Doble parada: el segundo coche entra ~4 s detrás y su cronómetro arranca al cruzar la línea |
| 42:24 | Batería | Lista de modos de energía con el cambio neto de energía por vuelta de cada modo y una casilla de ayuda automática en la pelea |
| 45:36 | Alerones | Hay cámara sobre la toma de aire que mira al alerón trasero, pero en ningún fotograma se ve abrirse el flap (la referencia no da evidencia de la animación) |
| 47:44 | Decisiones | El chip DRS se enciende solo en el coche que persigue y salta de uno a otro al cambiar el orden |
| 58:16 | Batería | Con la batería a 0 el modo pasa solo a recuperar y una radio avisa |

Lo que la referencia hace y **no** se toma: la pantalla del volante como único dato onboard (la banda propia sustituye esa
carencia), los iconos de pestañas sin texto (RNF-09 exige palabra junto a cada color) y el bloqueo del juego en pausa para
las opciones de parada (ya existe `PitDialog` con `pitDialog.pauseOnOpen`).

---

## 2. HP-1 — Banda onboard con batería por era

### 2.1 Estado actual (V)

- `components/BroadcastHud.js:86-232` (`TelemetryBand`): una placa SVG de tamaño fijo en código (`W=440`, `H=148`,
  `GEO`, `PEDAL` en las líneas 67-70, contra RNF-07) con arco de revoluciones (`rpmScaleOf`, `race-powertrain.json`),
  km/h y mph, marcha, rpm, pedales de 8 px y una fila de chips HTML.
- Repinta por `useTelemetryBus`/`useFrame` con escrituras directas al DOM cuando cambia `frame.key` (RNF-02, test
  `broadcastHud.test.js:227`).
- Chips por era en `broadcastModel.js:103-114` (`chipsOf`): `aero` + `overtake` en 2026, `drs` en 2011-2025, `energy`
  (KERS/ERS) como barra de 40×4 px (`broadcast.css:201-216`).
- **Error V:** en 2026 `LiveRace.js:908` pasa `energyEra()` = `"ers2026"` y `chipsOf` solo acepta `"kers"` o `"ers"`:
  el coche de 2026 **no muestra energía** en la app. El test no lo ve porque usa su propio `eraEnergy`.
- El chip de adelantamiento se enciende con `ersMode === "overtake"` (orden del muro), no con
  `car.overtakeArmed`/`overtakeActive` (`stepRace.js:1440-1441`, estado real).
- `deployKw` incluye `mguhDirectKw` (40 kW, 2014-2025, `stepRace.js:2589`): "desplegando" se enciende en cada momento a
  fondo aunque el almacén no despliegue.
- KERS: el almacén se rellena entero en cada línea (`stepRace.js:907`): es la **asignación por vuelta** (0,4 MJ), no una
  carga.
- La batería solo llega por tick del worker (`energyLive`); el rastro por paso solo lleva `hv` (0/1): una barra fluida
  necesita campos nuevos (HP-0).
- El alerón delantero (`pose.frontWingOpen`) llega a la vista y la banda no lo usa.
- El turbo *boost* 1977-1988 (`engine/turboBoost.js`) solo se ve como lámpara del volante (`cameras.json:206`).

### 2.2 Diseño (propio)

La banda pasa de una placa a **tres módulos** que se leen de izquierda a derecha y comparten una base navy con la esquina
`--mn-cut`:

| Módulo | Contenido | Notas |
|---|---|---|
| Pedales y fuerzas | Freno y acelerador como columnas altas (no 8 px) con su %; punto de fuerzas g (lateral × longitudinal) con estela corta | Fuerzas desde `pose.lonG/latG` (ya en el rastro) |
| Núcleo | Arco de revoluciones con zona de cambio por era, velocidad grande (km/h; mph secundaria si `units` la pide), marcha, y en la base el chip de alerón: DRS (2011-2025) o recta/curva (2026) con **delantero y trasero** por separado | El chip tiene tres estados: no disponible · disponible · abierto, cada uno con su palabra. **La vista no calcula la disponibilidad**: lee la bandera `drsEligible` (2011-2025) o `aeroAvailable` (2026) que publica HP-0 desde `rules.js drsOpen` / `aero.js wingsOf` (incluye lluvia, vueltas 1-2, reinicio tras SC, amarilla en la zona y SC/VSC/roja en 2026) |
| Energía | Indicador de batería vertical o en arco (forma en datos) que **se llena y se vacía** cada fotograma, con flecha de sentido (recuperando / desplegando / neutro), marca de recorte (*clipping*) y dos barras finas: desplegado en la vuelta / límite y recuperado en la vuelta / límite | Ver tabla 2.3 por era |

La banda se ensancha solo si las zonas lo permiten (`hudLayout.js` y tests de zonas 265-300); tamaños y geometría
pasan a `hud.json broadcast.telemetry` (fin de las constantes de `BroadcastHud.js:67-70`).

El combustible entra como una línea secundaria del módulo de energía (kg a bordo y consumo de la vuelta,
`fuelLive.kg`/`lapKg`) solo en las eras sin repostaje con modo de mezcla; en eras de repostaje muestra kg a bordo.

### 2.3 Batería por era (SRS 6.2; nada fuera de su era)

Dos ejes independientes. **Eje 1, sistema de energía** (`rules.energy.system`, ordenado por valor; los años son
orientativos, manda la regla del pack o de `era-defaults.json`):

| `rules.energy.system` | Años orientativos | Qué muestra el indicador | Fuente del valor | Rótulo (ES/EN, propio) |
|---|---|---|---|---|
| `none` | hasta 2008, 2010 | Nada de batería | — | — |
| `kers` (con `optOut` en 2009) | 2009, 2011-2013 | Asignación de la vuelta (0,4 MJ) que se vacía al desplegar y **se rellena en la línea**; sin KERS (`battery` nulo) no hay indicador | `energyLive.soc / storeMJ` | "KERS · vuelta" |
| `ers` | 2014-2025 | Carga del almacén (4 MJ) + desplegado/4 MJ y recuperado/2 MJ en la vuelta; recorte | `energyLive.{soc, share, lapDeploy, lapHarvest, clipping}`, límites de `ersSpecOf(rules)` | "ERS" |
| `ers2026` | 2026 | Carga del almacén + recuperado en la vuelta/8,5 MJ (+0,5 con modo adelantamiento); segmento de **modo adelantamiento** con estado *disponible* (`overtakeArmed`) y *activo* (`overtakeActive`). **Sin barra de desplegado**: el reglamento no fija límite de despliegue por vuelta, así que `lap.deployLimit` es `null` y la barra se oculta | idem + flags de HP-0 | "Batería" y "Adelantamiento" |

**Eje 2, boost del turbo** (capa por coche, no es un valor de `energy.system`, que es `none` en esos años): visible solo
si `commandsFor(rules, car).boost` no está vacío **y** el coche es turbo (`boostOfCar`, `rules.js:420`; `car.boost`
definido). Niveles de `race-powertrain.json turboBoost.eras[].levels`, ya recortados por `popOffBar` en 1987-88. Muestra
el nivel de boost (no batería), rótulo "Boost". Un atmosférico de cualquier año (Tyrrell 1985, 3.5 l de 1988) no lo
tiene.

Regla de `energyGaugeOf` (HP-0): `kind: "boost"` cuando hay niveles de boost y el coche es turbo; si no, según el
sistema (`kers` → `allowance`, `ers`/`ers2026` → `charge`, `none` → `null`). Nunca un `switch` sobre años.

El *boost* del piloto en 2026 (despliegue extra distinto del modo adelantamiento) **no existe en el motor** (§9.1,
pregunta abierta).

Los tamaños de almacén y límites por vuelta salen siempre de `race-energy.json` vía `ersSpecOf`, nunca de la vista.

### 2.4 Ficheros

| Fichero | Propiedad |
|---|---|
| `components/BroadcastHud.js`, `components/broadcastModel.js`, `components/styles/broadcast.css`, `components/broadcastTexts.js`* (rótulos nuevos ES/EN, no inline) | HP-1 (exclusivos) |
| `components/hudLayout.js`: solo `zones()` y la rama `centre` | HP-1 (`cardOpenOf` es de HP-2) |
| `components/energyGauge.js` (esqueleto con firma fijada en HP-0) | HP-1 rellena el cuerpo; HP-2 solo lo importa |
| `three/wheelDisplay.js` (lámpara de adelantamiento disponible/activo) | HP-1 |
| `data/balance/hud.json` claves `broadcast.*` y `layout.blocks.centre`; `engine/packs/schema/hud.schema.json` ramas `properties.broadcast` (línea ~732) y `properties.layout.properties.blocks.properties.centre` | HP-1 (propiedad por clave, §8.2) |
| `components/LiveRace.js` | No lo toca: el arreglo de `ers2026` va en `broadcastModel.js` (acepta el sistema crudo vía el modelo de HP-0) |

Tests de HP-1 (solo los edita HP-1): `broadcastHud.test.js`, `energyGauge.test.js`, `energyModel` (casos de vista),
`hud4.test.js`, `hudC2.test.js` (casos de banda y zona `centre`). Si uno de estos mezcla casos de tarjeta, se parte en la
ola 0 (§7). Patrón: `"broadcastHud|energyGauge|energyModel|hud4|hudC2"`.

### 2.5 Claves de datos (RNF-07)

| Clave | Valor inicial | Estado |
|---|---|---|
| `hud.json broadcast.telemetry.layout.{widthPx, heightPx, modules[]}` | 560, 180, `["pedals","core","energy"]` | pending |
| `broadcast.telemetry.core.{cx, cy, r, arcDeg, speedPx, gearPx}` | desde las constantes actuales (220, 168, 150, 150…) | measured (código actual) |
| `broadcast.telemetry.pedals.{heightPx, widthPx, gTrailFrames, gMax}` | 60, 14, 12, 5 | pending |
| `broadcast.telemetry.energy.{shape: "bar"\|"arc", heightPx, lapBarsPx, clipMarker, lowShare, emptyShare}` | `"bar"`, 96, 4, true, 0,15, 0,02 | pending |
| `broadcast.telemetry.energy.dirDeadbandKw` | 5 | pending |
| `broadcast.telemetry.aeroChip.states` | `["off","available","open"]` | measured (contrato) |
| `broadcast.telemetry.fuel.{eras, show}` | sin repostaje: `lapKg`; con repostaje: `kg` | pending |
| `broadcast.telemetry.boost.{levelsFrom}` | `"race-powertrain.turboBoost"` | measured |

Cada clave nueva se añade a `hud.schema.json` (`broadcast` es `additionalProperties:false`, línea 732).

### 2.6 Tests y aceptación

Tests (`broadcastHud.test.js`, `energyGauge.test.js`*):

1. Tabla de eras ampliada: 1976, 1985 turbo (boost, sin batería), 1985 atmosférico (nada), 1988 turbo (niveles
   recortados por `popOffBar`), 1988 atmosférico (nada), 1990 (nada), 1995, 2008, 2009 con y sin KERS, 2010, 2012,
   2016, 2025, 2026 — **pasando por `energyEra()`** para cubrir el error de `"ers2026"`, y con el boost sacado de
   `commandsFor(rules, car)`/`boostOfCar`, nunca de un rango de años.
2. El indicador repinta desde el bus sin render de React (atributos/estilo), con `soc` interpolado del rastro.
3. Sentido: `storeDeployKw > dirDeadbandKw` → desplegando; `harvestKw > dirDeadbandKw` → recuperando; el MGU-H directo
   no enciende "desplegando".
4. 2026: el segmento de adelantamiento sigue `overtakeArmed`/`overtakeActive`, no `ersMode`; `lap.deployLimit` es
   `null` y la barra de desplegado no se pinta.
5. Chip de alerón: 2011-2025 solo trasero; 2026 delantero y trasero; nunca antes de 2011. El estado "disponible" sale
   solo de `drsEligible`/`aeroAvailable`: casos vuelta 1-2 (no disponible), pista mojada (no), reinicio tras SC (no) y
   2026 con SC (alerones cerrados, no disponible).
6. Esquema de `hud.json` válido; zonas sin solape en las resoluciones probadas con la banda nueva.
7. Accesibilidad: `aria-label` con valores en palabras; ningún estado solo por color.
8. Cada rótulo nuevo de `broadcastTexts.js` tiene ES y EN (RNF-08).
9. Continuidad de la batería: con un rastro sintético a 60 fps, `|Δsoc|` entre fotogramas consecutivos ≤
   `(storeDeployKw + harvestKw)·dt / storeMJ + 0,5 %`.

Aceptación: en Shanghái 2024 a bordo, la batería baja en la recta trasera y sube en la horquilla cumpliendo el test 9;
en 2026 se ven batería y adelantamiento; en 2012 la asignación KERS se vacía y se rellena en la línea con el rótulo de
asignación; en 1985 un coche turbo enseña boost y uno atmosférico nada; captura con el script Playwright de §8.3.

Dependencias: HP-0.

---

## 3. HP-2 — Panel de decisiones

### 3.1 Estado actual (V)

`DriverCard` (`components/LiveRace.js:1418-1818`, con `DamageRow` en la l. 1438, que usa la tarjeta) es todo el panel: cuatro pestañas (estado, tácticas, telemetría, pit)
con hasta ocho filas de texto cada una, más la caja de parada. Lo que la referencia enseña de un vistazo (ritmo,
combustible, batería, neumático, ventana) está repartido en pestañas distintas. Problemas medidos:

- Batería y plan se excluyen (`hasBattery ? battery : plan`, línea 1601).
- `Dots` (`Broadcast.js:462`) enciende todos los puntos hasta la selección: correcto para el ritmo (escala), engañoso
  para categorías (defensa, modo de energía, mezcla).
- Sin ventana de parada (`car.plan.window` no lo rellena ningún código; `hud.json driverPanel.stopWindow` pending).
- Sin huecos delante/detrás ni estado de pelea, aunque `car.gapAhead/gapBehind` y `snapshot.battle` existen.
- El 2026 tiene un chip "Aero" estático y el modo adelantamiento es solo un cuarto punto.
- El turbo boost no se puede ordenar: `setBoost` falta en `COMMANDS` del worker (`raceSession.js:40`) y en
  `QUICK_COMMANDS` (`LiveRace.js:196`).
- Botones largos de texto ("Box esta vuelta · Medio · 12 v · cancelar").

### 3.2 Diseño (ideas de §1, aspecto propio)

**Tarjeta compacta, siempre visible** (una por coche del jugador, esquinas inferiores):

1. **Título de estado** de la fase: en pista · atacando · defendiendo · en tren · vuelta de entrada · en el pit · saliendo
   del pit · safety car (de `snapshot.battle`, `pit.phase`, `lane`, `vsc`/`sc`).
   Cada título tiene un predicado sobre el snapshot (`driverCardModel.stateTitleOf`), evaluado en el orden de
   `driverPanel.stateTitle.order`; los umbrales en segundos van en `driverPanel.stateTitle.gapSec` (1,0):
   - `pit`: `pit.phase` en carril o box (desde la línea de entrada hasta la de salida, sin `pitExit`);
   - `pitExit`: `pit.phase === "exit"` o `lane` de salida hasta la línea de salida;
   - `sc`: `snapshot.sc` o `snapshot.vsc` activos;
   - `attacking`: `battle.role === "attacker"` y `gapAhead < gapSec`;
   - `defending`: `battle.role === "defender"` y `gapBehind < gapSec`;
   - `train`: `gapAhead < gapSec` y `gapBehind < gapSec` sin duelo abierto;
   - `inLap`: parada pedida para esta vuelta (`pit.requested` en la vuelta actual);
   - `running`: en otro caso.
2. **Cabecera:** posición, franja de color, nombre, botón de cámara, chip de **ventana de parada** (cerrada / abierta /
   óptima), chip de alerón (DRS u Aero 2026 con tres estados; "disponible" leído de `drsEligible`/`aeroAvailable` de
   HP-0, nunca calculado en la vista), aviso de daño y plegar.
3. **Cuerpo: tres columnas**, cada una con dato clave, dato de salud y orden vigente:

| Columna | Dato clave | Dato de salud | Orden vigente |
|---|---|---|---|
| Neumático y ritmo | Compuesto y vida % | Temperatura con tendencia (frío / ventana / caliente, `tyreTempHud.js`) | Ritmo: escala de 5 (la única que sigue como escala), con palabra |
| Combustible | Delta frente al objetivo en kg (signo y palabra) o margen en vueltas | Consumo de la vuelta (`fuelLive.lapKg`) | Mezcla (3 categorías, una sola marcada) o kg a cargar en eras de repostaje |
| Energía (solo si la era la tiene) | `energyGauge` compartido con HP-1 en tamaño mini | Desplegado/recuperado en la vuelta | Modo (categoría, una sola marcada; adelantamiento 2026 con disponible/activo) |
| Boost (en lugar de energía, solo si `commandsFor(rules, car).boost` no está vacío y el coche es turbo; nunca por rango de años) | Nivel de boost | — | Nivel (escala con los niveles que da `commandsFor`, ya recortados por `popOffBar` en 1987-88) |

4. **Fila de pelea** (una línea): hueco al de delante y al de detrás con su tendencia de 3 vueltas.

**Ventanas emergentes hacia arriba** (la tarjeta no se mueve):

- *Pasar por encima* de una columna: gráfico pasivo (vida del neumático por tandas con líneas de parada y marca de vuelta
  actual; curva de combustible; carga de batería de la vuelta).
- *Pulsar*: lista de órdenes de esa columna. Cada opción con **dos efectos** como barras de 0-2 segmentos con palabra
  (p. ej. "más rápido · más desgaste"; RNF-09) (ritmo: tiempo y desgaste;
  mezcla: tiempo y consumo; energía: tiempo y MJ netos por vuelta) leídos del motor (`race-eras.json modes`,
  `fuel.mixes`, `energy.*.modes`, `race-energy.json`), nunca escritos en la vista. La orden se aplica al elegir y la
  ventana se cierra.
- **Neumático y ritmo** reúne el ritmo y la táctica del piloto. La comparación enseña la variación estimada por
  vuelta frente al ritmo normal en segundos y en puntos porcentuales de desgaste. Cada fila permite fijar una
  excepción o volver a **Auto**. **Vincular todas** devuelve las excepciones al ritmo sin tocar el modo del
  combustible, la selección de energía ni el coche del compañero.
- En las carreras y sprints dirigidos, los cinco perfiles de `race-sim.json → paceTactics` se revisan con el
  ritmo vigente, también cuando lo elige el ingeniero. Se consideran el juego montado, el calor, el desgaste,
  los daños en el fondo, la humedad, la neutralización, el tráfico y el margen con el rival de la misma vuelta.
  En directo se usa la carga disponible del KERS/ERS. Los años sin sistema de recuperación omiten esa fila.
  El motor solo recibe la clave que modifica el jugador. Guarda las excepciones en `car.tacticPins` y las
  libera con `followPace`. La vista previa y la simulación sin dirigir conservan su política automática.
- **Órdenes de equipo** sigue siendo un control de los dos pilotos y aparece cuando lo permite la temporada.
  **Libres** permite luchar y cancela el intercambio pendiente. **Mantener** evita la pelea interna y conserva
  la defensa frente a terceros. **Intercambiar** conserva quién debe ceder aunque la clasificación cambie.
  La tarjeta indica la espera por tráfico, diferencia de vuelta, distancia, boxes o neutralización.
  Los umbrales viven en `race-sim.json → teamOrders`. Al quedar juntos y a 2,5 s o menos, el primero puede
  levantar en recta con espacio. Se reserva una trayectoria de paso al llegar a 0,3 s y solo se anuncia
  el intercambio una vez que el segundo lidera por al menos 6 m. La orden vuelve a **Libres** al completarse.
  Si el orden ya se invirtió o se retira un piloto, se cancela sin anunciar un adelantamiento ficticio.

**Pit dentro de la tarjeta:** al cruzar la línea de entrada, el cuerpo pasa a cronómetro (tiempo en el pit → tiempo de
parada resaltado en oro → saliendo: dos cifras → total apagado unos segundos → tarjeta normal), leyendo `pitPhase`,
`pitStage` y el reloj de parada de HP-0. Si se enseña un desglose, son las etapas del motor (`STAGES`), no los ocho pasos
de la referencia. La tarjeta convive con los controles de velocidad y salto (RF-CMD-04): no los tapa y el cronómetro
sigue el reloj de la simulación a cualquier velocidad. Sustituye la parte de `PitTimer` que hoy se superpone a la imagen solo para el
coche enfocado (el widget queda para coches rivales).

**Radio:** cada orden genera una tarjeta de radio sobre la tarjeta del piloto (orden del ingeniero; respuesta del piloto
a los `radio.replyDelaySec`), y los avisos del ingeniero (ventana abierta, batería vacía, temperaturas) usan el mismo
canal (RF-CMD-03, `radioNowOf`).

**Plegado:** en cámaras onboard y en repeticiones las tarjetas se pliegan a título + cabecera (`layout.cards.foldIn`,
aplicado en `hudLayout.js cardOpenOf`, que pasa a ser de HP-2).

**Diferencias de forma con la referencia** (decisiones propias y comprobables; cada idea de §1 por separado está
permitida, pero el conjunto no puede ser la maqueta de la referencia):

1. Columnas en orden y proporción distintos: neumático y ritmo ocupa el 40 %, combustible y energía el 30 % cada una;
   el dato clave va arriba a la izquierda con la orden a su derecha (no en tres filas apiladas).
2. Efectos como barras de segmentos con palabra (RNF-09), no flechas.
3. Cabecera con el corte `--mn-cut` en la esquina superior derecha y la franja de color como barra vertical a la
   izquierda del bloque completo.
4. Todas las cifras en Chivo Mono; rótulos en Archivo; paleta oro/navy/hueso.
5. La fila de pelea (huecos con tendencia) es propia y no existe en la referencia.
6. El cronómetro de parada usa la tipografía y el oro de `BroadcastHud`, no un panel aparte.

La revisión con Playwright (§8.3) incluye una casilla "sin parecido al píxel" frente a los fotogramas de §1, revisada
por una persona. **No se guardan fotogramas del vídeo en el repo**; solo las capturas de nuestra app.

### 3.3 Ventana de parada

Hoy no hay ventana del estratega (RF-SIM-13 parcial). Propuesta en dos niveles:

1. **HP-2 (vista):** ventana derivada del plan, `[stop − halfLaps, stop + halfLaps]`, rotulada como "plan", con estados
   cerrada / abierta / óptima (`optimalLaps`). Pura, sin tocar el motor.
2. **Pregunta abierta (§9.2):** que el estratega del motor publique `car.plan.window {open, optimal, close}` (afecta a
   `race.js strategyCall` y al golden; queda fuera de este documento).

### 3.4 Ficheros

| Fichero | Propiedad |
|---|---|
| `components/DriverCard.js`* (extraído de `LiveRace.js:1418-1818`, `DamageRow` incluido; los `data-testid` migran en el mismo commit), `components/driverCardModel.js`* (puro: título de estado, columnas, ventana, efectos), `components/OrderPopover.js`*, `components/styles/driverCard.css`* | HP-2 (exclusivos) |
| `components/LiveRace.js` | HP-2: solo sustituir el cuerpo de `DriverCard` por el import y añadir `setBoost` a `QUICK_COMMANDS` (opciones desde `commandsFor(rules, car)`). HP-1 y HP-5 no lo tocan |
| `components/texts.js` | HP-2 (los rótulos nuevos de HP-1 van en `broadcastTexts.js`, no inline; §9.9) |
| `components/hudLayout.js`: función `cardOpenOf` (regla `foldIn`) | HP-2 (`zones()` y `centre` son de HP-1) |
| `components/Broadcast.js` (`Dots` gana modo categoría) | HP-2 |
| `components/tacticsHud.js`, `components/tyreTempHud.js` | HP-2 |
| `components/energyGauge.js` | Solo lo importa (esqueleto de HP-0, cuerpo de HP-1) |
| `data/balance/hud.json` claves `driverPanel.*`, `layout.cards.*`, `layout.blocks.cards`, `radio` (si cambia); `hud.schema.json` ramas `properties.driverPanel`, `properties.layout.properties.cards` y `properties.layout.properties.blocks.properties.cards` | HP-2 (propiedad por clave, §8.2) |
| `engine/worker/raceSession.js` `COMMANDS` += `setBoost` | Lo hace HP-0 |

Tests de HP-2 (solo los edita HP-2): `driverCard*.test.js`, `hud3`, `hud6`, `hud7`, `hudC1`, `hudC3` y `raceView.test.js`.
Patrón: `"driverCard|hud3|hud6|hud7|hudC1|hudC3|raceView"`.

### 3.5 Claves de datos

| Clave | Valor inicial | Estado |
|---|---|---|
| `hud.json driverPanel.compact.columns` | `["tyrePace","fuel","energy"]` (energía → `boost` en turbo, se oculta sin sistema) | measured (contrato) |
| `driverPanel.stateTitle.order` | `["pit","pitExit","sc","attacking","defending","train","inLap","running"]` (predicados en §3.2) | pending |
| `driverPanel.stateTitle.gapSec` | 1,0 | pending |
| `driverPanel.stopWindow.{source:"plan", halfLaps, optimalLaps, enabled}` | `"plan"`, 3, 1, true | pending |
| `driverPanel.effects.levels` | 2 | measured (contrato) |
| `driverPanel.effects.thresholds.{lapSec, wearPerLap, fuelKgLap, mjLap}` (cada uno `[umbral 1 segmento, umbral 2 segmentos]` sobre el valor absoluto de la diferencia frente a la opción neutra) | `[0,1, 0,3]` s, `[0,2, 0,5]` %, `[0,05, 0,15]` kg, `[0,3, 1,0]` MJ | pending |
| `driverPanel.fuel.targetSource` | `"fuelSpec.kgPerLap"` (delta = a bordo − objetivo × vueltas que faltan) | pending |
| `driverPanel.gaps.{trendLaps, show}` | 3, true | pending |
| `driverPanel.pitCard.{holdTotalSec, stopAccent}` | 4, `"--mn-gold"` | pending |
| `driverPanel.hoverDelayMs` | 250 | pending |
| `layout.cards.foldIn` | `["onboard","replay"]` | pending |
| `layout.blocks.cards.{widthPct, maxWidthPx, foldedHeightPx, openMaxHeightPct}` | 30, 460, 40, 40 (sin cambio salvo medida) | measured |

### 3.6 Tests y aceptación

Tests (`driverCard.test.js`*, actualizar `hud3/hud6/hud7/hudC1/hudC3/raceView.test.js`; `hud4` y `hudC2` son de HP-1):

1. `driverCardModel` por era: energía solo con KERS/ERS/ers2026 (2009 sin KERS → sin columna), boost solo si
   `commandsFor(rules, car).boost` no está vacío y el coche es turbo, mezcla solo sin repostaje, carga de combustible
   solo con repostaje, órdenes de equipo ocultas si `teamOrdersBanned`, VSC desde 2015, chip DRS 2011-2025 y Aero 2026
   (criterio 7.2: recorrido de todas las temporadas sin nada fuera de su era).
2. Ventana de parada desde el plan: cerrada/abierta/óptima en las vueltas correctas; batería y plan **conviven**.
3. Efectos: con los umbrales iniciales de §3.5 y la escala de ritmo de `race-eras.json modes`, las dos opciones
   extremas dan 2 segmentos en tiempo y la neutra 0; lo mismo para mezcla (`fuel.mixes`) y energía; ningún número de
   balance en la vista. Títulos de estado: un caso por predicado de §3.2.
4. `Dots` en modo categoría marca una sola opción.
5. Pit en la tarjeta: secuencia de estados con `pitPhase`/`pitStage` y el reloj de HP-0; desglose solo con `STAGES`.
6. Las órdenes salen solo por `command` (worker o setters rápidos); la columna y las opciones de `setBoost` salen de
   `commandsFor(rules, car)`/`boostOfCar`: 1985 turbo (sí), 1985 atmosférico (no), 1988 turbo (niveles recortados por
   `popOffBar`), 1988 atmosférico (no), 1990 (no).
7. Textos ES/EN (RNF-08); cada color con palabra o `aria-label` (RNF-09); zonas con `freeOneCard 0,5`.
8. Los `data-testid` que usan los tests actuales (`damage-row`, `damage-tag`, `damage-advice`, `vsc-delta`, `pit-*`) se
   conservan o se migran en el mismo commit.

Aceptación: con la tarjeta plegada se lee ritmo, combustible, batería, neumático y ventana sin abrir pestañas; cambiar
de ritmo son dos clics con el efecto visible antes de elegir; en una parada la tarjeta enseña el cronómetro de principio
a fin; revisión visual con el script Playwright de §8.3 en 1080p y 1366×768, con la casilla "sin parecido al píxel".

Dependencias: HP-0 (reloj de parada, modelo de energía, `setBoost`, esqueleto de `energyGauge.js` con firma fijada).
HP-2 importa `energyGauge.js` y no crea ningún sustituto: si HP-1 no ha llegado, se ve el esqueleto de HP-0.

### 3.7 Desenlace del Mundial

[Galería de validación del Mundial](validation/mundial/index.html) · [Previa](validation/mundial/01-previa.png) · [Directo](validation/mundial/03-mundial-pilotos.png) · [Doble corona](validation/mundial/08-doble-corona.png) · [Salida en mojado](validation/mundial/15-australia-lluvia.png) · [Órdenes](validation/ordenes/04-intercambio.png)

La ventana comprende los tres últimos Grandes Premios, incluido el actual, aunque se personalice el calendario. El juego evalúa pilotos y constructores por separado. Muestra la categoría si un candidato del equipo aún puede ganar y evita volver a celebrar un título cerrado en otra prueba. Un sprint y su GP cuentan como una sola ronda.

- En **Estrategia**, «Simular desenlace» toma la parrilla de la sesión. Al mover un coche, desplaza los que quedan entre ambas posiciones. Admite abandonos y vuelta rápida cuando puntúa. Restablecer, cerrar o salir descarta el supuesto. No modifica la semilla, la estrategia ni la clasificación guardada.
- En **Carrera**, el trofeo abre el Mundial. La tabla compara puntos de partida, incremento neto de la sesión, total y variación de posiciones. Calcula la proyección a partir del orden visible y la vuelta rápida de la retransmisión, sin adelantar el estado del trabajador de simulación. El resultado sigue siendo provisional hasta que se apliquen las decisiones oficiales. Se puede minimizar para recuperar la banda de telemetría.
- **Objetivos** mueve solo un monoplaza cada vez, de la última plaza posible hacia la primera. Indica el peor puesto suficiente para ganar el título o, si todavía no se puede sentenciar, alcanzar el liderato. Los rivales conservan el orden relativo. Los objetivos de dos pilotos son dos hipótesis independientes. Hay que usar el simulador para modificarlos conjuntamente.
- En **Resultado**, el sistema relee la clasificación oficial. Si se gana uno o ambos títulos, abre la celebración correspondiente. La secuencia de exhibición usa los modelos disponibles del equipo y del año en una recta nocturna propia. Se salta el giro si el coche no acabó la sesión. Admite pausa, salto a foto y repetición. El modo de movimiento reducido empieza en la foto y los equipos sin WebGL usan una composición estática.

La puntuación se comparte con `engine/standings.js`. Los cálculos de `engine/titleRace.js` y `engine/titleScenario.js` tienen en cuenta la lista de inscritos, el corte de parrilla, bajas, puntos de sprint ya obtenidos, descartes por tramos, reglas de mejor coche, vuelta rápida, pole personalizada y finales de puntuación doble. En igualdad de puntos se comparan las victorias, los segundos puestos y así sucesivamente. Si todo sigue igual, el panel provisional espera el resultado oficial.

Pruebas reproducibles en `engine/titleRace.test.js`, `engine/titleScenario.test.js`, `components/TitleRace.test.js` y `three/celebration/titleMotion.test.js`.

### 3.8 Neumáticos de salida

La previsión inicial de lluvia es informativa. La estrategia de salida usa el agua en pista al formarse la parrilla de esa partida. Los planes se ajustan a las transiciones previstas, el alcance del combustible y el desgaste. Si se exige lluvia extrema detrás del coche de seguridad, se bloquea la elección de salida y se muestra la primera vuelta de cambio prevista. La carrera reevalúa las condiciones reales al reanudarse.

Para validar, comparar la ficha de parrilla, el gráfico de tandas, el editor de estrategia y el compuesto de la primera vuelta en directo y en simulación rápida. Los casos con pista seca, intermedios, lluvia extrema, repostaje y salida neutralizada están en `engine/gridWeather.test.js`.

---

## 4. HP-3 — Alerones móviles

### 4.1 Estado actual (V)

La animación existe de punta a punta pero **solo mueve el coche procedural**:

- Motor: `engine/sim/aero.js wingsOf` da `{wingOpen, frontWingOpen}` (DRS 2011-2025 solo trasero; 2026 delantero y
  trasero en rectas a fondo ≥ 400 m, cerrados con SC/VSC/roja y en el pit); rastro `wo`/`fwo`; `raceClock.js:343-349`.
- Vista: `Race3D.js:794-805` suaviza con `flapStep` y llama `setAero` solo si cambia; `three/aeroFlaps.js`;
  `cameras.json aeroFlaps` (huecos 50/85 mm y ángulo delantero 0,14 rad, todo `pending`).
- Coche GLB: `assetCar.js flapNodesOf` lee `asset.flapNodes`, pero **0 de 157** entradas de `manager-assets.json` lo
  tienen y nada lo rellena desde un fichero lateral (a diferencia de `car-steering.json`). Al cargar el GLB el
  procedural se oculta y el alerón se queda quieto.
- `normalize_car.py` une todo lo que no es rueda en un `body`: los nombres se pierden; solo ~3 coches tienen materiales
  con nombre de alerón. La detección tiene que ser **geométrica**.
- `engine/sessionSim` no emite `wingOpen`: en libres y clasificación los alerones no se abren nunca.

### 4.2 Pipeline sin conexión (ADR-001)

`tools/assets/blender/split_flaps.py`* sobre el modelo de `split_steering.py` (y las utilidades de `find_steering.py`):

1. **Entrada:** el LOD0 con volante separado (`<id>.lod0.steer.glb` si está al día, si no `<id>.lod0.glb`). La salida
   `<id>.lod<k>.aero.glb` encadena las dos separaciones; el sello `<id>.aero.json` guarda estado, *digest* de la entrada
   (incluido el del volante) y triángulos. `lod_source` (`build_assets.py:344`) elige `.aero.glb` > `.steer.glb` >
   plano; **`lod_source` es propiedad exclusiva de HP-3**.
2. **Trasero (2011-2026):** triángulos del `body` detrás del eje trasero (`z > rearHub`), por encima de ~0,7 m y entre
   las placas laterales; agrupar en elementos (`loose_parts`, `plane_of`); el flap es el elemento superior y más
   retrasado con cuerda a lo largo de z. **Se corta por volumen** (regla de `split_steering` "triángulos dentro de V",
   con V = el espacio entre placas) para no arrastrar placas, cuello de cisne ni actuador. Bisagra en el borde de salida
   en el eje del coche; nodo vacío con el origen en la bisagra y marco local explícito; se guarda `chordM` real.
3. **Delantero (solo 2026):** elementos tras el plano principal, por delante del eje delantero, fuera del morro; un nodo
   por lado (o por elemento); bisagra en el borde de ataque.
4. **Materiales `TAG_DRS_ON`** (2016 Red Bull, 2020 Mercedes, 2021 Alpine, 2021 Red Bull, 2023 Mercedes, 2025 Alpine):
   inspeccionar antes; si hay geometría duplicada abierta/cerrada, la copia abierta se oculta en la posición cerrada o el
   coche queda como `fallback` razonado.
5. LOD1/2 con `decimate` encadenado; `compress(..., keep_nodes=True)`.
6. **Aceptación automática por coche** (sin revisión humana en el agente; umbrales en `assets.config.json
   flaps.split`): `chordM` entre 0,15 y 0,45 m; bisagra detrás del eje trasero y a más de 0,7 m del suelo; número de
   triángulos separados entre `minTriangles` y `maxTriangles`; flap entero dentro del volumen entre placas; ningún
   triángulo de placa (normal dominante ±X) en el nodo. Si cumple todo → `split`; si no → `fallback` automático con la
   razón del primer criterio que falla (`chord`, `hinge`, `triangles`, `volume`, `endplate`). Se generan **renders de
   revisión** por coche (sección lateral con el flap cerrado y abierto, flap en rojo, y vista 3/4 trasera) para una
   revisión visual humana **posterior** (fila en §10); sus correcciones van a `assets.config.json flaps.review.<id>`
   (`reject`, `hinge`, `axis`, `volume`) y se aplican en la siguiente ejecución.
7. `write_flaps` escribe `data/car-flaps.json`* (generado, no se edita a mano): `cars.<id>.{status: split|fallback,
   reason, modified, rear{node, axis, sign, chordM, hingeM}, front[{node, axis, sign}], triangles}`. `stage_manifest`
   toma los triángulos de los LOD nuevos.

**Invocación.** `build_assets.py` llama al script con `blender(..., strict=True)`, es decir `blender -b
--python-exit-code 1 --python split_flaps.py -- <args>`, como los cascos, para que un fallo pare la build. Banderas:
`--dry` solo mide y escribe `car-flaps.json` (estado, razones, `chordM`, bisagra) sin exportar GLB ni renders;
`--only <regex>` limita los coches por id; `--renders` genera los renders de revisión.

**Licencias (RF-3D-06, criterio 7.2).** `split_flaps.py`/`write_flaps` leen `license` y `allowRecolor` de cada entrada
del manifiesto: cualquier licencia `ND` (o `allowRecolor=false`) da `status: "fallback", reason: "licence-ND"` sin
tocar el GLB; es una regla del pipeline, no una cifra puntual. Los coches separados son una modificación de un GLB
CC-BY: se marcan `modified: true` en `car-flaps.json` y en su entrada de `manager-assets.json`, y el showroom enseña
"modificado" junto al autor y la licencia (como el casco de Miopass).

Reconstruir cambia el sha256 de los LOD y el hash del manifiesto (RNF-04: los clientes vuelven a descargar). **Subir de
nuevo las releases requiere el permiso del usuario.**

### 4.3 Runtime

- `assetCar.js levelFrom` rellena `asset.flapNodes` desde `car-flaps.json` cuando `status === "split"` (igual que
  `steeringNode`); `fallback` → sin nodos (el GLB se ve con el alerón fijo, como hoy).
- `aeroFlaps.js rearFlapAngle` usa el `chordM` del modelo; el procedural deja de usar `rw.chord*0.4` y usa la cuerda del
  elemento superior.
- Sesiones: `engine/sessionSim` (`stepSession`) publica `wingOpen`/`frontWingOpen` **por paso** con la misma función
  `wingsOf`; el `sample` que `SessionLive.js` arma por paso (y pasa a `Race3D`, `SessionLive.js:610`) los copia a la
  pose. La regla de DRS en sesiones (libre en libres y clasificación 2011-2012 y en zonas desde 2013 — NV; 2026 recta en
  todas las sesiones) **no** va en `sessions.json`: va en `data/seasons/curated/era-defaults.json` como tramos
  `{from, to, value}` con `status: "pending"` y una entrada en `_amendments` (enmienda §9.3), y se lee con `rulesFor`
  (p. ej. `rules.drs.sessions.{practice, quali}`).
- Showroom (RF-3D-06): enseña `modified` junto al autor y la licencia de cada coche.

### 4.4 Ficheros

| Fichero | Propiedad |
|---|---|
| `tools/assets/blender/split_flaps.py`*, `data/car-flaps.json`*, `engine/packs/schema/car-flaps.schema.json`*, `three/aeroFlaps.js`, `three/aeroFlaps.test.js`, `three/carBody.js` (cuerda trasera), `three/assets/assetCar.js` | HP-3 (exclusivos) |
| `engine/sessionSim/*` (emisión de alas en `stepSession`), `components/SessionLive.js` (copia al `sample`) | HP-3 |
| `data/seasons/curated/era-defaults.json` (tramos de DRS en sesiones y su `_amendments`), `engine/rules.js` (lectura en `rulesFor`) | HP-3 (solo esas claves) |
| `components/Showroom.js` (columna "modificado") | HP-3 (HP-5 añade la sección de mecánicos en la ola 2) |
| `data/balance/cameras.json` bloque `aeroFlaps`, `cameras.schema.json` | HP-3 (HP-1 toca `cameras.json` solo si cambia filas del volante: propiedad por clave) |
| `tools/assets/build_assets.py`: entrada `flaps` del diccionario `STAGES` (hueco de HP-3) y `lod_source` | HP-3 |
| `tools/assets/assets.config.json` (`flaps.*`), `tools/assets/README.md` (sección HP-3) | HP-3 (sección propia, §8.2) |
| `data/manager-assets.json` | **generado**: HP-3 lo regenera en la ola 2 solo para los coches (§8.1) |

Patrón de tests: `"aeroFlaps|carFlaps|assetCar|stepSession|session"`.

### 4.5 Claves de datos

| Clave | Valor inicial | Estado |
|---|---|---|
| `cameras.json aeroFlaps.{openSec, closeSec}` | 0,35, 0,25 | pending (verificar con imágenes de TV) |
| `aeroFlaps.byEra[2011-2018].rear.gapMm` | 50 | pending (FIA Reglamento técnico art. 3.18, verificar) |
| `aeroFlaps.byEra[2019-2025].rear.gapMm` | 85 | pending |
| `aeroFlaps.byEra[2026-2100].{rear.gapMm, front.angleRad}` | 85, 0,14 | pending (NV) |
| `assets.config.json flaps.split.{rearMinHeightM, endplateMarginM, minChordM, maxChordM, frontAheadOfAxleM, minTriangles, maxTriangles}` | 0,7, 0,02, 0,15, 0,45, 0,1, 50, 20000 | pending |
| `assets.config.json flaps.review.<id>` | por coche | measured (revisión) |
| `era-defaults.json drs.sessions.{practice, quali}` (tramos `{from, to, value}`: `free` 2011-2012, `zones` 2013-2025, `straight` 2026) | — | pending (verificar contra el reglamento deportivo FIA; `_amendments` §9.3) |

### 4.6 Tests y aceptación

1. `aeroFlaps.test.js`: fila `split` de `car-flaps.json` rellena `flapNodes` en `levelFrom`; `fallback` no; 2026 da
   trasero + delantero, 2011-2025 solo trasero; ninguna temporada < 2011 tiene nodos.
2. `carFlaps.test.js`*: cada coche 2011-2026 del manifiesto es `split` o `fallback` con razón; `chordM` en 0,15-0,45 m;
   ángulo máximo < 25°; bisagra detrás del eje trasero y por encima de las ruedas; todo coche con licencia `ND` o
   `allowRecolor=false` es `fallback` con `reason: "licence-ND"` (caso sintético en el test); todo `split` lleva
   `modified: true`. `car-flaps.json` valida contra `car-flaps.schema.json`.
3. `setAero` gira el nodo sobre su eje local `rest + sign·maxAngle·flapEase(share)` sin reservar memoria por fotograma.
4. Sesiones: `stepSession` emite `wingOpen`/`frontWingOpen` por paso y el `sample` de `SessionLive` los copia; alerones
   solo en sus años según `rulesFor` (`era-defaults.json drs.sessions`) y nunca antes de 2011 (recorrido de todas las
   temporadas, criterio 7.2 "ninguna regla fuera de su era").
5. Las huellas de §7 sin cambios (la emisión en sesiones es nueva salida, no nuevas tiradas).
6. Pipeline: `split_flaps.py --dry` sobre todos los coches deja `car-flaps.json` con estados y razones; Playwright
   (§8.3): un 2012 GLB abre el DRS en la recta de Shanghái y un 2026 abre delantero y trasero en la recta trasera y los
   cierra con SC.
7. Showroom: cada coche separado enseña autor, licencia y "modificado" (RF-3D-06).

Aceptación: ≥ 80 % de los 71 coches DRS y los 5 de 2026 en `split` **según los criterios automáticos del paso 6**; el
resto `fallback` con razón; LOD ≤ 8 MB (RNF-03). La revisión visual humana de los renders queda como paso posterior
(§10) y puede pasar coches a `fallback` con `flaps.review.<id>.reject`.

Dependencias: de HP-0 solo el pre-commit de `build_assets.py` (diccionario `STAGES`) y el entorno de §8.3; los campos
`wo`/`fwo` ya existen. El script Blender puede empezar en la ola 0 sobre ese pre-commit.

---

## 5. HP-4 — Entrada al pit por el carril real

### 5.1 Estado actual (V)

- **Sin aproximación:** el coche sigue su trazada hasta `pitEntryTau` y en un paso entra en el carril (`stepRace.js:1787`
  `enterPit` → `intoLane`). `LANE.PIT` (`lateral.js:49`) está definido y nunca se asigna.
- **El carril empieza en el eje:** `meshPitLane` (`trackGeometry.js:658-725`) ancla el primer punto en el eje de la pista;
  `buildPitLane` (procedural) mezcla en 8 muestras; `extract_pitlane.py` añade 20 m de transición al eje.
- **Salto en la vista:** al pasar a `inPit`, `raceClock.js laneAt` devuelve el punto del eje, `onRacingLine` deja de
  sumar el desplazamiento de trazada y `Race3D.js:727` lleva `entry.lateral` a 0 a 1,6/s: el coche salta
  `|lineOffset + lat|` y luego cruza en diagonal. El guardián de continuidad GS-01 solo lo convierte en "catchUp".
- La línea pintada de entrada (`splines.json pit.entryLine`) es solo una marca; `pitLineOffence("pitEntryLine")` no se
  llama.
- **Motor y vista no coinciden en el carril:** el motor usa metros `s`; la vista reparte la distancia por índice de punto
  (`pitPoseAt`); `pitCameras.js` por longitud de arco. Box, limitador y línea pueden dibujarse desplazados (sin medir).
- **Shanghái no tiene bloque `pit`** en `splines.json` (el extractor falló, `tools/assets/README.md:383-384`): usa el
  carril procedural, que entra en la cuota 0,91 (salida de la T14) en lugar de ~0,953 (T16, `F1M24-CHINA.md:272`), y con
  el GLB cargado la cinta procedural se oculta (`Race3D.js:478-483`): el coche conduce por una calle invisible. Lo mismo
  en Spa-4, Silverstone-7, Yas Marina-1 e Imola-3.
- **Licencia del GLB de Shanghái:** su entrada de `manager-assets.json` tiene `riskRipped: true` (SidewalkNZ, sacado de
  F1 2010 de Codemasters). SRS §3.3/§7.3 exige excluirlo de las builds públicas; allí se usa el carril procedural, así
  que el arreglo **no puede depender del GLB**.

### 5.2 Diseño

Tres capas, en este orden:

1. **Geometría (sin conexión, ADR-001).** Bloque `pit` de Shanghái extraído de nuevo o revisado a mano en
   `assets.config.json review.pit.shanghai-1` (puntos de la calle de acceso entre muros, `entryShare` ≈ 0,953 a medir en
   la malla, `side`, `entryLine`). El primer punto del carril pasa a ser el **borde de la pista del lado del pit** en el
   punto de separación (no el eje). Después, los demás circuitos sin bloque.
   La geometría medida de la entrada (`entryShare`, `side`, `entryLine`) se guarda en `splines.json` (bloque `pit`) y en
   `assets.config.json review.pit`, **no** solo en el GLB: `buildPitLane` (carril procedural) la lee también, de modo
   que una build pública sin el GLB `riskRipped` entra igualmente en la T16 (≈ 0,953) y no en la 0,91.
   **Cómo se ejecuta:** HP-4 añade una etapa `pitlane` nueva al diccionario `STAGES` de `build_assets.py` (hueco de
   HP-4) que llama a `extract_pitlane.py` sobre el GLB de circuito **ya preparado** en la `.cache` principal, sin rehacer
   la etapa `circuits`; `stage_circuits` (líneas 473-477) no se modifica. Después, `build_assets.py splines` reescribe
   `data/splines.json`.
2. **Aproximación en el motor (con bandera).** Un coche con parada pedida esta vuelta entra en el carril lateral `PIT`
   `approachMetres` antes de la separación: objetivo lateral en el borde del lado del pit, sin cruzar la línea pintada,
   con prioridad de paso; frena en pista según `race-pit.json pitLane.entryApproach`. El paso a `inPit` ocurre cuando el
   coche **ya está** en el borde. El rastro lleva `laneS` (HP-0, sacado de `lane.cars.s`) y la vista coloca al coche en
   el carril por **longitud de arco** con los metros del motor (la misma parametrización que `pitCameras.js`, que no se
   toca).
3. **Vista.** `raceClock.js laneAt` usa `laneS` y la longitud de arco; el suavizado lateral del pit sale de `Race3D` al
   gancho `pitLanePose(entry, pose)` que HP-0 extrae (§7) y HP-4 rellena en `three/pitLanePose.js`* (una sola
   corrección). Test de continuidad: ningún salto mayor que el desplazamiento físico del
   fotograma.

La capa 2 cambia geometría de duelos y orden de tiradas: va detrás de `race-pit.json pitLane.entryApproach.enabled`
(`false` deja las huellas de §7 idénticas byte a byte). Encenderla exige regenerar el golden, repetir `equivalence.test.js` y la
validación 7.2, y coordinarse con OVT-3 (que toca `stepRace.js`, `lateral.js` y `duel.js`).

### 5.3 Ficheros

| Fichero | Propiedad |
|---|---|
| `engine/sim/lateral.js` (carril `PIT` de aproximación), `engine/sim/pitLane.js` (entrada, `pitLineOffence` de entrada cuando sus años se fijen), `engine/trackGeometry.js` (`meshPitLane`, `buildPitLane`, `pitPoseAt` por arco), `engine/trackData.js` | HP-4 (exclusivos en esta tanda; **conflicto con OVT-3** en `lateral.js`) |
| `engine/sim/stepRace.js` (`enterPit`, condición de entrada) | **compartido** con HP-0 (sección snapshot) y OVT-3 |
| `components/raceClock.js` (`laneAt`) | **compartido** con HP-0 (HP-0 añade campos; HP-4 cambia `laneAt`) |
| `three/pitLanePose.js`* (cuerpo del gancho `pitLanePose`) | HP-4 (exclusivo). `three/Race3D.js` no se toca en la ola 1 |
| `tools/assets/blender/extract_pitlane.py`, `assets.config.json review.pit.*` (sección HP-4), entrada `pitlane` del diccionario `STAGES` de `build_assets.py` | HP-4 |
| `data/splines.json` (generado con `build_assets.py splines`) | HP-4 lo commitea en su rama (ola 1) |
| `data/balance/race-pit.json` bloque `pitLane.entryApproach` y `data/balance/race-pit.schema.json` (este esquema vive en `data/balance/`, no en `engine/packs/schema/`) | HP-4 (exclusivos; HP-5 usa `pit-crew.json` propio) |

Patrón de tests: `"pitEntry|pitLane|calibratedCircuit|raceClock|trackGeometry"`.

### 5.4 Claves de datos

| Clave | Valor inicial | Estado |
|---|---|---|
| `race-pit.json pitLane.entryApproach.enabled` | false | measured (contrato) |
| `pitLane.entryApproach.{approachMetres, edgeMarginM, maxLatRate, liftKmh, holdLineM}` | 300, 0,8, 1,5, 0, 80 | pending |
| `splines.json splines["shanghai-1"].pit.{points, entryShare, exitShare, side, entryLine, limitFrom, limitTo, boxFrom, boxTo, exitBlend, marksSource, confidence}` | extracción + revisión | pending → measured tras revisión |
| `assets.config.json review.pit.<circuito>.{entryShare, startAtEdge, straighten}` | Shanghái primero | measured (revisión) |
| `race-eras.json penalties.offences.pitEntryLine.years` | sin fijar | pending (sin tirada hasta fijarlo, `pitLane.test.js:625`) |

### 5.5 Tests y aceptación

1. `pitEntry.test.js`*: con la bandera encendida, en los últimos `approachMetres` el coche que para está en el lado del
   pit (`lateral` con el signo de `pit.side`, a ≤ `edgeMarginM` del borde); el que no para no se desvía.
2. Continuidad: salto dibujado ≤ desplazamiento físico del fotograma + 5 cm en la transición pista → carril, en vistas a
   30 y 60 fps.
3. `laneS` del motor frente a la posición dibujada: ≤ 0,5 m en todo el carril (box, limitador, línea).
4. Shanghái: `entryShare` en 0,953 ± 0,005; el carril sigue la calle de acceso de la malla (≤ 2 m, criterio 7.2 con la
   revisión manual de la enmienda de CLAUDE.md).
5. `calibratedCircuit.test.js:288-289` se cambia en el mismo commit: el extremo del carril queda a ≤ 0,5 m del **borde
   del lado del pit**, no del eje (§9).
6. `previewPit` sigue igual al cronómetro (PIT-C1: ≤ 0,5 s en verde, ≤ 1,5 s con SC) con el carril nuevo.
7. Bandera apagada: huellas de §7 idénticas; encendida: golden regenerado en commit aparte con la recalibración escrita
   en el `$comment` y la validación 7.2 repetida.
8. GLB excluido (`riskRipped`, build pública): con el carril procedural de Shanghái, la entrada está en la T16
   (`entryShare` 0,953 ± 0,005, desde `splines.json`/`review.pit`) y la transición pista → carril pasa el test 2 sin
   salto.

Aceptación: Playwright (§8.3) en Shanghái con el GLB y sin él (procedural): el coche se abre a la derecha al final de la
T16, entra en la calle y llega al pit sin saltar ni cruzar hierba; tiempo línea a línea dentro de ±1 s de la pérdida de
pit lane medida para Shanghái (`race-pit.json`/f1db), no del valor del vídeo.

Dependencias: HP-0 (`laneS`). Capa 1 (geometría) y 3 (vista) pueden empezar ya; la capa 2 después de OVT-3 o en
acuerdo con quien lo lleve.

---

## 6. HP-5 — Mecánicos y cambio de neumáticos

### 6.1 Estado actual (V)

- **Motor completo:** `engine/sim/pitStop.js` (`STAGES` marks, jackUp, wheels, wing, refuel, jackDown, release; `ROLES`;
  `planStop` con tiempos sembrados por era, tiempo propio de cada rueda `stages[].wheels`, ala y repostaje en paralelo,
  parada solo de combustible sin gatos, un error por parada como máximo; `stageInfoAt`, `stopEvents`). Datos en
  `race-pit.json pitStop.eras` (1950-81 … 2019-26). El sonido ya sigue `stopEvents` (`three/audio/ambience.js:157-243`).
- **Contrato parcial:** el snapshot ya publica `pitStage: {name, t}` (`stepRace.js:2971`; `pitStageOf` calcula `inStop`,
  el tiempo desde que el coche paró), `laneStateOf` expone `s` del carril y `ambience.js:195` ya lee
  `pitStage.events`/`pose.pitEvents`. Falta el plan completo: las ventanas de cada rueda, el error y si se cambian
  ruedas o se reposta (HP-0, §7).
- **Vista estática:** `Race3D.js:239-254 buildCrew` crea 12 cápsulas con geometría nueva por coche, posiciones literales en
  código (contra RNF-07), sin roles, herramientas ni movimiento; el coche nunca se eleva y las ruedas no salen.
- Las ruedas ya son nodos separados (`wheel_fl…rr` en GLB, `userData.wheels` en el procedural).
- Hay pipeline de figura humana reutilizable: `tools/assets/blender/build_driver_human.py` (malla MPFB CC0, código GPL
  solo sin conexión, ranuras de tinte, LOD, *sockets*) y el patrón de poses sin `AnimationMixer` de `three/steeringRig.js`.

### 6.2 Diseño

**Modelos propios (sin conexión, ADR-001).** `tools/assets/blender/build_pit_crew.py`* sobre `build_driver_human.py`:
una figura de mecánico de pie con mono de ranuras de tinte (color del equipo), casco con visera y guantes, y
**herramientas** como GLB aparte: gato delantero, gato trasero, pistola, rueda de recambio con manta, piruleta, pórtico
de semáforo, manguera y boquilla de repostaje, extintor. Nada de terceros sin licencia. Origen de cada pieza (fijo):

| Pieza | Origen | Licencia |
|---|---|---|
| Cuerpo | Malla base MakeHuman hm08 vía MPFB (el código GPL de MPFB solo corre sin conexión) | CC0 |
| Mono y guantes | Modelados en el propio pipeline (`build_pit_crew.py`) sobre la malla; no se usa ropa de la comunidad MakeHuman | Propia del proyecto |
| Casco con visera | Propio, modelado en el pipeline. Si se decide reutilizar la base "F1 Helmet ZhouGuanyu 24" de Miopass, va con su atribución CC-BY 4.0 y `modified: true`, igual que en `manager-helmets.json base` | Propia, o CC-BY 4.0 (Miopass) con atribución |
| Herramientas | Modeladas en el pipeline | Propia del proyecto |

**Un solo manifiesto:** `data/pit-crew-assets.json`* (generado) con esquema
`engine/packs/schema/pit-crew-assets.schema.json`*: por pieza `{id, file, lod[], sha256, license, author, source,
modified}`, versionado por hash (RNF-04). No se toca `manager-assets.json`. El showroom (o la página de créditos) enseña
autor, licencia y "modificado" de cada pieza (RF-3D-06).

**Entorno de MPFB.** Antes de `build_pit_crew.py` hay que tener MPFB instalado: `python tools/assets/setup_mpfb.py`, que
deja la instalación bajo `tools/assets/.cache/` y fija `BLENDER_USER_RESOURCES` (lo usa `build_assets.py`, líneas 106 y
989). En un worktree se reutiliza la del checkout principal apuntando `BLENDER_USER_RESOURCES` y
`OVERCUT_ASSETS_CACHE` a ella (§8.3); no se reinstala.

**Formato de figura y poses.** Un GLB de figura con un esqueleto de 15 huesos con nombre (`root`, `pelvis`, `spine`,
`chest`, `head`, `upperArm.L/R`, `foreArm.L/R`, `hand.L/R`, `thigh.L/R`, `shin.L/R`) y una tabla JSON de poses
(`pit-crew.json poses.<rol>.<pose> = {hueso: [x, y, z, w]}`, cuaternios locales por hueso). Poses por rol:

| Rol | Poses clave |
|---|---|
| Pistolero | espera, afloja, aprieta, brazo arriba |
| Quitar rueda | espera, agarra, tira, aparta |
| Poner rueda | espera con rueda, encaja, suelta |
| Gato delantero / trasero | espera, mete gato, eleva, saca |
| Estabilizador | espera, sujeta |
| Alerón delantero | espera, ajusta |
| Piruleta / semáforo | abajo, arriba |
| Repostaje (boquilla, manguera, extintor) | espera, engancha, suelta |

Presupuesto por fichero: figura ≤ 300 KB en LOD0; cada herramienta ≤ 60 KB.

**Respaldo procedural (ADR-001, RF-3D-02).** Los GLB viven en `public/manager-assets/` (ignorado por git) y pueden
faltar. Si falta el GLB de la figura o de una herramienta (o `pit-crew-assets.json` está vacío), `pitCrewRig.js` usa las
cápsulas actuales de `buildCrew` (geometría compartida) con los roles y posiciones de `pit-crew.json` y la misma
`crewPoseAt` (raíz y altura por pose; los huesos se ignoran). Con coche procedural, la animación de ruedas usa
`userData.wheels` y eleva la carrocería procedural igual que el GLB.

**Plantilla por era (datos).** Roles y posiciones relativas al coche (marco del coche, metros) en
`data/balance/pit-crew.json`*. Las filas de era **no codifican el repostaje ni la parada sin ruedas**:

- El equipo de repostaje (boquilla, ayudante de manguera, extintor) se monta solo cuando `rules.refuelling` es verdadero
  para ese año según `rulesFor` (contrato `refuelRig.requires`), lo que sigue al pack o a `era-defaults.json` (incluida
  la enmienda de 1982-83, si se acepta).
- La parada sin ruedas (solo combustible, p. ej. 2005) sale del plan de `planStop` (`tyres === false`): sin pistolas ni
  ruedas, y sin gatos si el plan no los usa.

| Era (NV, verificar) | Roles de ruedas y salida | Notas |
|---|---|---|
| 1977-2009 | gato delantero y trasero, 4 × (pistola + rueda), piruleta | Tamaño de equipo pending; repostaje según `rules.refuelling` |
| 2010-2026 | gatos, 4 × (pistola, quitar, poner), 2 estabilizadores, alerón delantero ×2, piruleta o semáforo | Semáforo frente a piruleta por equipo y año: pending |

**Animación pura** `three/pitCrew.js`* (`crewPoseAt(stopPlan, stopT, era) → transformaciones por rol`): función del reloj
de parada del motor (HP-0), sin estado propio, igual en repeticiones y saltos, sin `Math.random`:

| Fase / etapa del motor | Qué se ve |
|---|---|
| `BOX_APPROACH` (desde `crewLeadSec`) | El equipo sale del garaje a sus marcas; ruedas nuevas en el suelo con su compuesto |
| `marks` | Coche entra en las marcas; gato delantero listo |
| `jackUp` | Gatos bajo morro y trasera; la carrocería sube `liftHeightM` |
| `wheels` (por rueda, su `start`/`duration`) | Pistola afloja → rueda vieja sale `wheelPullM` → rueda nueva entra → pistola aprieta → brazo arriba; en el instante de `gunOn` el neumático visible cambia al compuesto nuevo |
| `wing` | Ajuste (giro del flap delantero) o cambio (alerón sale y entra) |
| `refuel` | Boquilla enganchada durante su duración (solo eras de repostaje) |
| `jackDown` | Gatos fuera, coche baja |
| `release` | Piruleta arriba o semáforo verde; el coche sale |
| Error del motor (`mistake`) | La rueda/etapa errónea se alarga: pistolero que repite, brazo sin levantar, gato que tarda; retención por salida insegura con piruleta abajo |

Las ruedas: se mueve el nodo de rueda o, si en ese GLB el nodo arrastra disco y mangueta, una **copia** del neumático
(lista por coche en `pit-crew.json wheelSwap.useProxy`). Modo rápido: sin plan por etapas, se usa un plan genérico de la
era con la duración total (`stopTotal` de HP-0).

**Rendimiento (RNF-02).** Geometrías y materiales compartidos entre todos los equipos; un `InstancedMesh` por pieza y por
pose o figuras con huesos posados a mano como `steeringRig.js`, sin `AnimationMixer` por coche; cero reservas de memoria
en el bucle; equipo completo solo para coches a menos de `fullCrewM` de la cámara, siluetas o nada más lejos.

### 6.3 Ficheros

| Fichero | Propiedad |
|---|---|
| `tools/assets/blender/build_pit_crew.py`*, `data/pit-crew-assets.json`* (generado), `engine/packs/schema/pit-crew-assets.schema.json`*, `data/balance/pit-crew.json`*, `engine/packs/schema/pit-crew.schema.json`*, `three/pitCrew.js`*, `three/pitCrewRig.js`* (cuerpo del gancho `pitCrewRig.update` de HP-0, con el respaldo de cápsulas), `three/pitCrew.test.js`* | HP-5 (exclusivos) |
| `three/Race3D.js` | No se toca en la ola 1: HP-0 deja el gancho `pitCrewRig.update(entry, pose, stopPlan)` en el lugar de `buildCrew` y su uso (l. 239-256, 826-840) y del movimiento de ruedas |
| `three/audio/ambience.js` (leer `stopPlan.events` de HP-0) | HP-5 |
| `data/balance/broadcast.json sequences.pitStop` (tiros a los mecánicos) | HP-5 |
| Entrada `crew` del diccionario `STAGES` de `build_assets.py`, sección `crew` de `assets.config.json` y de `tools/assets/README.md` | HP-5 |
| `components/Showroom.js` (sección de mecánicos con autor/licencia/modificado) | HP-5, en la ola 2 tras HP-3 |
| `data/manager-assets.json` | No lo toca (manifiesto propio `pit-crew-assets.json`) |

Patrón de tests: `"pitCrew|ambience"`.

### 6.4 Claves de datos

| Clave | Valor inicial | Estado |
|---|---|---|
| `pit-crew.json eras[].{from, to, roles[], positions.<rol>.{x, z, yaw}, crewSize}` | tabla §6.2 | pending (S: reglamento deportivo y fuentes con marca S/V/NV) |
| `pit-crew.json release.{byTeamYear[], default: "lollipop"}` | piruleta por defecto | pending |
| `pit-crew.json lift.{liftHeightM}` | 0,08 | pending |
| `pit-crew.json wheelSwap.{wheelPullM, useProxy[]}` | 0,6, [] | pending |
| `pit-crew.json poses.<rol>.<pose>` (cuaternios locales por hueso, 15 huesos de §6.2) | generado por `build_pit_crew.py` | measured (pipeline) |
| `pit-crew.json keyframes.<rol>[] = {stage, at, pose}` (`at` = fracción 0-1 de la etapa o de la ventana de la rueda, nunca segundos; `pose` = nombre de la tabla de poses) | por rol, poses de §6.2 | pending |
| `pit-crew.json lod.{fullCrewM, silhouetteM}` | 60, 150 | pending |
| `pit-crew.json refuelRig.{requires: "rules.refuelling"}` | — | measured (contrato) |
| `broadcast.json sequences.pitStop.crewLeadSec` | 1,5 (existente) | measured |

Las duraciones de las etapas salen **solo** de `planStop` (`race-pit.json pitStop.eras`), nunca de la vista.

### 6.5 Tests y aceptación

1. `pitCrew.test.js`*: coche elevado solo entre el fin de `jackUp` y el de `jackDown`; cada rueda fuera y dentro dentro de
   su propia ventana; compuesto nuevo visible desde `gunOn`; la rueda del error tarda más; misma pose al saltar a un
   instante que al llegar reproduciendo. Repostaje: recorrer las temporadas con `rulesFor` y comprobar que el equipo de
   repostaje aparece exactamente cuando `rules.refuelling` es verdadero, con casos explícitos 1981, 1982 y 1983 (siguen
   la regla del pack o de `era-defaults.json`), 1984, 1993, 1994, 2005, 2009 y 2010. Parada sin ruedas: con un plan de
   `planStop` con `tyres === false` (p. ej. 2005) no hay pistolas ni ruedas.
2. Esquemas de `pit-crew.json` y `pit-crew-assets.json`; cobertura de eras (piruleta/semáforo por año, ningún rol fuera
   de su era).
3. Los eventos que ve la vista coinciden con `stopEvents` del sonido (mismos instantes).
4. Las huellas de §7 sin cambios (HP-0 solo añade salida).
5. Respaldo: parada con `pit-crew-assets.json` vacío (sin errores; poses aplicadas a las cápsulas) y parada con coche
   procedural (la carrocería sube y las ruedas de `userData.wheels` salen y entran).
6. Rendimiento: 22 coches con un pit masivo bajo SC a ≥ 50 fps en 1080p con LOD medio (RNF-02), medido con el script
   Playwright de §8.3 y el contador de la vista.
7. Playwright (§8.3): parada en Shanghái, cámara de box: gatos, ruedas, piruleta y salida en orden.

Aceptación: en una parada de 2024 se ven los roles de §6.2 moverse con las etapas del motor y la parada dura lo que dice el
cronómetro de la tarjeta; en 2008 aparece la boquilla y en 2010 no.

Dependencias: HP-0 (reloj y plan de parada, gancho `pitCrewRig.update`, `STAGES` de `build_assets.py`). El pipeline
Blender puede empezar en la ola 0 sobre el pre-commit de `build_assets.py`.

---

## 7. HP-0 — Contrato motor → vista (primero, corto)

**Salida nueva más una orden nueva expuesta** (`setBoost` por el worker). Sin órdenes, ningún cambio en tiradas ni
estado del motor: las huellas de la lista de abajo quedan idénticas byte a byte. `setBoost` sí cambia la simulación
cuando se usa (`stepRace.js setBoost` → retimed), por eso lleva su propio test de determinismo.

| Campo | Dónde | Formato | Para |
|---|---|---|---|
| `soc` (cuota del almacén ×1000), `dk` (kW de despliegue **del almacén**, sin `mguhDirectKw`), `hk` (kW recuperados) | rastro por paso (`raceSession.js shot`), interpolado en `raceClock.js` | enteros compactos como `wo`/`fwo` | HP-1, HP-2 |
| `energy.{storeDeployKw, overtakeArmed, overtakeActive, storeMJ, deployLimitMJ, harvestLimitMJ}` (`deployLimitMJ = null` en `ers2026`: el reglamento no fija límite de despliegue por vuelta) | `snapshot` (`energySnapshot`, `stepRace.js:2936`) | objeto | HP-1, HP-2 |
| `drsEligible` (2011-2025) / `aeroAvailable` (2026) | rastro por paso y snapshot, calculados con `rules.js drsOpen` / `aero.js wingsOf` (lluvia, vueltas 1-2, reinicio tras SC, amarilla en zona, SC/VSC/roja, pit) | 0/1 | HP-1, HP-2 (la vista solo la lee) |
| `laneS` (metros en el carril ×10) | rastro por paso en el pit, **sacado de `lane.cars.s`** (`laneStateOf`, ya existe) | entero | HP-4 |
| `stopT` (s desde que el coche paró) y `stopTotal` | rastro por paso en `STATIONARY`; `stopT` **sacado de `inStop`** (`pitStageOf`, que ya alimenta `pitStage: {name, t}`, `stepRace.js:2971`) | entero ms | HP-2, HP-5 |
| `stopPlan` (`stages[]` con `start/duration`, `wheels[]`, `mistake{stage, role, wheel, delay}`, `tyres`, `refuelSec`, `wing`, `compound`, `events` = `stopEvents(plan)`) | **una vez por parada** en el parche de coche, no por paso. `stopPlan.events` **unifica** `pitStage.events`/`pose.pitEvents` (que `ambience.js:195` ya lee): misma fuente para sonido y vista | objeto | HP-5, sonido |
| `setBoost` en `COMMANDS` | `raceSession.js:40`; se rechaza si `commandsFor(rules, car).boost` está vacío (coche atmosférico o año sin boost) | — | HP-2 |
| `components/energyModel.js`* (puro: `energyGaugeOf(rules, car, pose)` → `{system, kind: allowance\|charge\|boost\|null, share, dir, clipping, lap{deploy, deployLimit, harvest, harvestLimit}, overtake{armed, active}, aero{eligible, open}}`; regla de `kind` en §2.3) | nuevo | — | HP-1 y HP-2 (una sola fuente, no pueden discrepar) |

**Pre-commits de estructura en la ola 0** (para que la ola 1 no edite las mismas líneas):

1. `tools/assets/build_assets.py`: `main()` pasa de la tupla literal de etapas y la cadena de `if` a un diccionario
   `STAGES = {name: fn}` con un hueco comentado por paquete (`# HP-3: flaps`, `# HP-4: pitlane`, `# HP-5: crew`) en
   líneas distintas, y el docstring "Etapas:" dividido en un párrafo por etapa. Sin cambio de comportamiento. Además
   generaliza `OVERCUT_ASSETS_OUT`/`OVERCUT_ASSETS_CACHE` a todas las etapas (§8.3).
2. `three/Race3D.js`: dos ganchos vacíos que delegan en módulos propios: `pitLanePose(entry, pose)` alrededor de la
   l. 727 (`three/pitLanePose.js`*, comportamiento actual) y `pitCrewRig.update(entry, pose, stopPlan)` en el lugar de
   `buildCrew` y su uso (l. 239-256, 826-840) y del movimiento de ruedas cerca de `setAero` (l. 797-805)
   (`three/pitCrewRig.js`*, con las cápsulas actuales). HP-4 y HP-5 rellenan solo su módulo; `Race3D.js` no se toca en
   la ola 1.
3. `components/energyGauge.js`: esqueleto con la firma fijada `<EnergyGauge model={energyGaugeOf(...)} size="band" |
   "mini" busKey={...} />` y `paint(el, model)` para escritura directa al DOM desde el bus (RNF-02), más un test de
   contrato (`energyGauge.contract.test.js`). HP-1 rellena el cuerpo; HP-2 solo lo importa.
4. Partir los tests que mezclan banda y tarjeta (si `hud4`/`hudC2` tienen casos de tarjeta, o `hud3`/`hud6`/`hud7`/
   `hudC1`/`hudC3` casos de banda) para que cada fichero sea de un solo paquete (§2.4, §3.4).
5. Script Playwright y entorno del worktree (§8.3).

Ficheros (exclusivos de HP-0 durante su ventana corta): `engine/worker/raceSession.js`, `components/raceClock.js`,
`engine/sim/stepRace.js` (solo `energySnapshot`, `snapshot`, banderas de alerón y publicación del plan),
`components/energyModel.js`*, `components/energyGauge.js` (esqueleto), `three/Race3D.js` (ganchos),
`three/pitLanePose.js`*/`three/pitCrewRig.js`* (esqueletos), `tools/assets/build_assets.py` (estructura),
`engine/worker/raceWorker.test.js`, `raceClock.test.js`, `overcut/frontend/scripts/playwright/hudPit.mjs`*.

Tests:

1. Huellas sin cambios byte a byte: `raceGolden.test.js` (modo rápido), `equivalence.test.js`, `commands.test.js`,
   `tactics.scaffold.test.js`, `tacticsDamage.test.js` y `raceWorker.test.js` (modo por pasos). "Golden idéntico" solo
   no basta: `raceGolden` no cubre `stepRace`.
2. Nuevo: hash del estado del motor (sin los campos nuevos del rastro) en una carrera por pasos con semilla fija, igual
   antes y después de HP-0.
3. RNF-05/RF-SIM-15: misma semilla y misma secuencia con `setBoost` por el worker da la misma salida byte a byte;
   `setBoost` se rechaza cuando `commandsFor` no la ofrece (coche atmosférico de 1985; 1990).
4. Los campos existen en `STATIONARY`/pit y son nulos fuera; `soc` interpolado sin saltos entre pasos; `storeDeployKw` = 0
   a fondo sin despliegue en 2014-2025; `drsEligible` = 0 en vueltas 1-2, en mojado y tras reinicio con SC;
   `aeroAvailable` = 0 con SC en 2026; `deployLimitMJ` = `null` en 2026.
5. `build_assets.py` refactorizado: mismas etapas aceptadas y mismo orden de ejecución (test de humo con `--help`/lista
   de etapas).
6. Tamaño del mensaje por paso medido antes y después (≤ +10 %); RNF-01 sin empeorar.

Patrón: `"raceWorker|raceClock|raceGolden|equivalence|commands|tactics|energyModel|energyGauge.contract"`.

---

## 8. Orden de trabajo, propiedad de ficheros y fusiones

### 8.1 Olas

| Ola | Paquetes en paralelo (un agente y un *worktree* cada uno) | Condición de cierre |
|---|---|---|
| 0 | HP-0 (contrato, pre-commits de estructura, Playwright y entorno de §8.3) | Huellas de §7 idénticas, suite verde, fusionado |
| 1 | HP-1 · HP-2 · HP-3 (pipeline + runtime + sesiones) · HP-4 capas 1 y 3 · HP-5 (pipeline + `pitCrew.js` + rig) | Cada uno con su patrón de tests, build y captura Playwright |
| 2 | Fusión en orden **HP-4 → HP-3 → HP-5** (más HP-1 y HP-2, que no generan datos), desde el checkout principal; cada paso regenera solo su parte (abajo) | Suite completa, build, esquema de `hud.json` con `--testPathPattern "hud\|broadcastHud"` |
| 3 | HP-4 capa 2 (aproximación en el motor, bandera encendida) tras OVT-3 | Golden regenerado aparte, 7.2 repetida |
| — | Subida de releases de GLB (coches con alerones, mecánicos, circuitos) | **Con permiso del usuario** |

Regeneración en la ola 2 (comandos exactos, desde el checkout principal ya fusionado):

1. HP-4: `python tools/assets/build_assets.py pitlane splines` → `data/splines.json` (HP-4 ya lo commiteó en su rama en
   la ola 1; aquí solo se repite si la fusión lo pide).
2. HP-3: `python tools/assets/build_assets.py cars manifest --keep-circuits` → LOD con alerones y
   `data/manager-assets.json` solo para coches (no reescribe las splines del motor).
3. HP-5: `python tools/assets/build_assets.py crew` → GLB de mecánicos y `data/pit-crew-assets.json`; no toca
   `manager-assets.json`.

HP-3 y HP-5 pueden arrancar su parte de Blender en la ola 0, sobre el pre-commit de `build_assets.py` de HP-0.

### 8.2 Ficheros compartidos y cómo se fusionan

| Fichero | Paquetes | Regla |
|---|---|---|
| `data/balance/hud.json`, `engine/packs/schema/hud.schema.json` | HP-1: `broadcast.*` y `layout.blocks.centre` (esquema: `properties.broadcast`, línea ~732, y `properties.layout.properties.blocks.properties.centre`); HP-2: `driverPanel.*`, `layout.cards.*` y `layout.blocks.cards` (esquema: `properties.driverPanel`, `properties.layout.properties.cards`, `properties.layout.properties.blocks.properties.cards`) | **Propiedad por clave**, no por bloque de primer nivel; validar esquema en la ola 2 con `--testPathPattern "hud\|broadcastHud"` |
| `components/hudLayout.js` | HP-1: `zones()` y la rama `centre`; HP-2: `cardOpenOf` (regla `foldIn`) | Funciones distintas, tests separados |
| `components/LiveRace.js` | HP-2 (extracción de `DriverCard` l. 1418-1818, `QUICK_COMMANDS`) | Solo HP-2 lo edita |
| `components/energyGauge.js` | HP-0 (esqueleto y firma), HP-1 (cuerpo), HP-2 (solo import) | Nadie más lo crea: sin conflicto add/add |
| `components/raceClock.js` | HP-0 (campos), HP-4 (`laneAt`) | HP-0 primero; HP-4 rebasa |
| `engine/sim/stepRace.js` | HP-0 (snapshot), HP-4 capa 2 (`enterPit`), OVT-3 | HP-0 en ola 0; HP-4 capa 2 en ola 3 |
| `engine/sim/lateral.js` | HP-4 capa 2, OVT-3 | Secuencial, nunca a la vez |
| `three/Race3D.js` | HP-0 (ganchos `pitLanePose` y `pitCrewRig.update`) | Solo HP-0 en la ola 0; en la ola 1 HP-4 rellena `pitLanePose.js` y HP-5 `pitCrewRig.js`, y nadie toca `Race3D.js` |
| `data/balance/race-pit.json`, `data/balance/race-pit.schema.json` | HP-4 (`pitLane.entryApproach`) | Exclusivos de HP-4; HP-5 usa `pit-crew.json` propio |
| `data/seasons/curated/era-defaults.json` | HP-3 (`drs.sessions` y su `_amendments`) | Solo esas claves |
| `data/balance/cameras.json` | HP-3 (`aeroFlaps`), HP-1 (filas del volante, si hace falta) | Por clave |
| `components/Showroom.js` | HP-3 (coches: "modificado"), HP-5 (sección de mecánicos) | HP-5 rebasa sobre HP-3 en la ola 2 |
| `tools/assets/build_assets.py` | HP-0 (diccionario `STAGES`), HP-3 (entrada `flaps` y `lod_source`), HP-4 (entrada `pitlane`), HP-5 (entrada `crew`) | Cada paquete añade una línea en su hueco del diccionario y su función; `lod_source` es solo de HP-3; `stage_circuits` no se toca |
| `tools/assets/assets.config.json`, `tools/assets/README.md` | HP-3, HP-4, HP-5 | Una sección por paquete; el README dice además en qué subcarpeta de la `.cache` principal escribe cada uno (§8.3) |
| `data/splines.json` | HP-4 | Generado con `build_assets.py splines`, commiteado en la rama de HP-4; nunca a mano |
| `data/manager-assets.json` | HP-3 | Generado con `manifest --keep-circuits` en la ola 2; nunca a mano |
| `data/pit-crew-assets.json` | HP-5 | Generado con `crew`; nunca a mano |
| `CLAUDE.md` | todos | Una línea al cerrar la tanda, en la fusión |

**Esquemas.** Un test (`dataSchemas.hudPit.test.js`*, de HP-0 con un caso por paquete que cada uno rellena) valida contra
su esquema cada fichero nuevo (`car-flaps.json`, `pit-crew.json`, `pit-crew-assets.json`) y los bloques nuevos de
`hud.json`, `cameras.json` y `race-pit.json`.

**Tests por paquete.** Para iterar, cada paquete ejecuta solo su patrón:

| Paquete | `--testPathPattern` |
|---|---|
| HP-0 | `"raceWorker\|raceClock\|raceGolden\|equivalence\|commands\|tactics\|energyModel\|energyGauge.contract"` |
| HP-1 | `"broadcastHud\|energyGauge\|energyModel\|hud4\|hudC2"` |
| HP-2 | `"driverCard\|hud3\|hud6\|hud7\|hudC1\|hudC3\|raceView"` |
| HP-3 | `"aeroFlaps\|carFlaps\|assetCar\|stepSession\|session"` |
| HP-4 | `"pitEntry\|pitLane\|calibratedCircuit\|raceClock\|trackGeometry"` |
| HP-5 | `"pitCrew\|ambience"` |

En Git Bash: `CI=true npx react-scripts test --watchAll=false --testPathPattern "<patrón>"`. En PowerShell:
`$env:CI='true'; npx react-scripts test --watchAll=false --testPathPattern "<patrón>"`. La suite completa
(`--testPathPattern overcutManager`) queda solo para el cierre de cada paquete y la ola 2.

Cada paquete se cierra con: suite del Manager en verde, `npm run build`, huellas de §7 sin regenerar (salvo HP-4 capa 2,
en commit aparte), capturas con el script Playwright de §8.3, fila en §10 y commit que cite los requisitos de §0.

### 8.3 Entorno del worktree

`build_assets.py` resuelve `CACHE = tools/assets/.cache` (RAW, OUT, `ktx/bin`, `geo/f1-circuits.geojson`) relativo al
propio checkout, y `.gitignore` excluye `tools/assets/.cache/`, `tools/assets/node_modules/` y
`overcut/frontend/public/manager-assets/`. Un worktree nuevo no tiene LOD de origen (`<id>.lod0.steer.glb`), GLB de
circuito preparados, `toktx` ni `gltf-transform`. Hoy solo la etapa steering admite `OVERCUT_ASSETS_OUT` (`CARS_IN`,
línea 73), y solo para lectura. Reglas:

1. **Caché principal en solo lectura.** HP-0 generaliza `OVERCUT_ASSETS_OUT` y `OVERCUT_ASSETS_CACHE` a todas las
   etapas (RAW, OUT, KTX_BIN, GEO). Cada worktree los apunta a `C:/Users/hugoe/Documents/Proyectos/OverCut/tools/assets/.cache`
   y no escribe en sus carpetas existentes.
2. **Salidas en subcarpeta propia de la caché principal:** HP-3 en `.cache/flaps/`, HP-4 en `.cache/pitlane/`, HP-5 en
   `.cache/crew/` (y MPFB reutilizado desde la instalación de `setup_mpfb.py` del principal vía
   `BLENDER_USER_RESOURCES`). Cada paquete lo deja escrito en su sección del README. Así las salidas no se pierden al
   fusionar.
3. **Dependencias de Node:** `npm install --legacy-peer-deps` en `tools/assets` y `overcut/frontend` del worktree, o una
   unión de directorio (`mklink /J`) a los `node_modules` del principal.
4. **Generación final desde el principal:** la ola 2 ejecuta los comandos de §8.1 (`build_assets.py pitlane splines`,
   `cars manifest --keep-circuits`, `crew`) desde el checkout principal ya fusionado, leyendo las subcarpetas de la regla
   2.
5. **Playwright.** HP-0 añade `overcut/frontend/scripts/playwright/hudPit.mjs`* con `playwright-core` como
   devDependency de `tools/assets`. Argumentos: ruta (por defecto `http://localhost:<PORT>/#/careerMode/manager`), año,
   equipo, cámara y escenario (onboard, parada, entrada al pit, sesión); guarda capturas en
   `docs/manager/validation/hud-pit/<paquete>/`. Arranque: `npm start` en el `overcut/frontend` del worktree con un
   `PORT` distinto por agente (HP-1 3001, HP-2 3002, HP-3 3003, HP-4 3004, HP-5 3005). `public/manager-assets/` del
   worktree es una unión de directorio al del checkout principal (los GLB no están en git). Nunca se guardan fotogramas
   del vídeo de referencia.

---

## 9. Contradicciones con el SRS y enmiendas propuestas

1. **RF-SIM-05 y tabla 6.2 (2026).** El SRS dice "modo de adelantamiento manual" y el motor solo tiene `harvest /
   balanced / deploy / overtake`. El usuario pide batería para "boost" además de "overtake mode". Si se refiere al botón
   de despliegue extra del reglamento 2026 distinto del modo adelantamiento, **no existe en el motor** y añadirlo exige
   enmendar la 6.2 (columna Energía 2026: *"modo adelantamiento a < 1 s y despliegue extra a voluntad del piloto"*),
   datos en `rules.js ENERGY_MODES`, `race-energy.json` y `era-defaults.json`, y regenerar el golden. Fuente ya en el
   repo: `race-energy.json` cita el reglamento técnico FIA 2026, Section C, Issue 18 (art. C5.2.8: recarga por vuelta de
   8,5 MJ + 0,5 MJ con modo adelantamiento, sin límite de despliegue por vuelta), por eso `deployLimit` es `null` en
   `ers2026`. Falta verificar el reglamento deportivo FIA 2026, Section B, art. B7.2 (uso de la energía a voluntad del
   piloto), que es donde estaría el "boost". Mientras no se decida, "boost" se muestra solo como el turbo de los coches
   turbo (`boostOfCar`).
2. **RF-SIM-05 (KERS).** El motor modela KERS como asignación por vuelta rellenada en la línea (`stepRace.js:907`), no
   como carga. Enmienda: *"KERS: energía por vuelta limitada (400 kJ) que se repone cada vuelta"*; el indicador lo rotula
   como asignación. Cambiar a carga física toca la calibración y el golden.
3. **RF-SIM-08.** El SRS dice "desactivado en las dos primeras vueltas", no habla de sesiones ni nombra la aero activa
   de 2026 (que ningún RF cubre; solo la tabla 6.2, "Aero activa en lugar de DRS"). Enmienda: *"DRS de 2011 a 2025 con
   zonas por circuito y regla de 1 s; desactivado con lluvia, en las dos primeras vueltas, tras un reinicio con SC y con
   amarilla en la zona. En 2026, aero activa (alerón delantero y trasero) en las rectas designadas, cerrada con SC, VSC y
   bandera roja. En libres y clasificación, DRS libre en 2011-2012 y en zonas desde 2013; aero activa 2026 en todas las
   sesiones"* (NV). La parte de sesiones entra en `era-defaults.json drs.sessions` con `status: "pending"` y una entrada
   en `_amendments`, no en `sessions.json`.
4. **RF-SIM-13.** El SRS pide ventana A-F del estratega y el motor no publica `plan.window`. HP-2 usa una ventana
   derivada del plan rotulada como tal; enmienda o paquete de motor aparte (pregunta abierta).
5. **Criterio 7.2 y `calibratedCircuit.test.js`.** El contrato "extremos del carril sobre el eje" choca con una entrada
   realista. Enmienda: *"los extremos del carril de boxes coinciden (≤ 0,5 m) con el borde de la pista del lado del pit en
   el punto de separación, medido contra la línea pintada o el trazado real con revisión manual"* (amplía la enmienda de
   CLAUDE.md sobre escapatorias).
6. **RF-STF-07** es prioridad C (*pit crew* con entrenamiento y fatiga). HP-5 solo da modelos y animación; la fatiga ya
   está en `planStop` (`crewFactor`). Sin cambio de prioridad.
7. **SRS §4.3 (GLB desde GitHub Releases).** Los GLB procesados se sirven desde nginx y se respaldan en el repo privado
   de releases; ya está escrito en CLAUDE.md, se mantiene.
8. **RNF-09.** Los alerones y los mecánicos son 3D: su equivalente 2D es el chip de alerón (tres estados con palabra) y
   el cronómetro de parada de la tarjeta, presentes también sin 3D.
9. **RNF-08.** El SRS pide "todo texto por `react-intl`"; el módulo usa `t(es, en)` de `texts.js` (ningún componente usa
   react-intl). Se mantiene esa convención en esta tanda (HP-2 en `texts.js`, HP-1 en `broadcastTexts.js`, ninguno
   inline, con test de ES y EN por rótulo) y se propone enmendar RNF-08 ("todo texto con versión ES y EN en un fichero de
   textos del módulo") o migrar a react-intl más adelante.
10. **Repostaje 1982-83 y plantilla del pit crew.** `era-defaults.json _amendments` y CLAUDE.md recogen que repostar era
    legal en 1982-83 (enmienda propuesta `refuelling=true`). HP-5 no codifica el repostaje por años: lo lee de
    `rules.refuelling`, así que sigue a la enmienda cuando se acepte.
11. **SRS §3.3/§7.3 (`riskRipped`).** El GLB de Shanghái es `riskRipped`; HP-4 guarda la geometría de la entrada en
    `splines.json`/`review.pit` para que el carril procedural la use en builds públicas.

---

## 10. Estado

| Paquete | Estado | Notas |
|---|---|---|
| HP-0 | Hecho (07/12/2026, sin push) | Rastro `soc`/`dk`/`hk` (solo en eras con sistema), `drsEligible`/`aeroAvailable` (solo en su era; `stepRace.js aeroFlagsOf` con `duel.js drsAllowed` y la regla de `aero.js wingsOf`), `laneS`/`stopT`/`stopTotal` (solo con algún coche en el pit; `pitClockOf`), interpolados en `raceClock.js contractAt`; `snapshot.energy.{storeDeployKw, overtakeArmed, overtakeActive, storeMJ, deployLimitMJ, harvestLimitMJ}` (nuevo array `en.storeKw` solo de lectura); `stopPlan` una vez por parada en el parche del coche (`stopPlanOf`, `events = stopEvents(plan)`; null en *drive-through*/*stop-go*) y `pose.stopPlan`/`pose.pitEvents`; `setBoost` en `COMMANDS` con rechazo previo por `commandsFor(rules, car)` (**`rules.js commandsFor` gana el segundo argumento opcional `car`**: sin turbo, `boost: []`); `components/energyModel.js` + `energyGauge.js` (esqueleto) con sus tests; ganchos `three/pitLanePose.js` y `three/pitCrewRig.js` (cápsulas de antes; `Race3D.js` ya no construye equipo); `build_assets.py` con `STAGES`, `--list-stages`, `--help`, `OVERCUT_ASSETS_CACHE`/`OVERCUT_ASSETS_OUT` en todas las etapas (`tools/assets/test_build_assets_stages.py`); tests partidos (`driverCard.flag`, `driverCard.pit` para HP-2; `broadcastHud.zones` para HP-1); `hudPit.mjs` (flujo verificado hasta la carrera en directo, capturas en `validation/hud-pit/HP-0/`); `dataSchemas.hudPit.test.js` con `it.todo` por paquete. Huellas: hash del estado del motor (2024, 2012, 2026) idéntico antes y después; mensaje por paso +6,5-7,3 %. Notas: (1) no hay pack de 1985: los casos "1985" de §2.6/§3.6/§7 usan 1988 (turbo y atmosféricos) y 1990; (2) el `soc` del ERS salta de verdad en la línea (el almacén se fija al libro de la vuelta) y en la defensa con energía de OVT-2 (`energyDefendOf` gasta la recta de golpe): el test 9 de HP-1 tiene que excluir esos instantes o suavizarlos; (3) `dirDeadbandKw` se lee de la clave de HP-1 `broadcast.telemetry.energy.dirDeadbandKw` y vale 0 hasta que exista; (4) `careerMode/components/driverCard*.test.js` (otro módulo) también casa con el patrón de HP-2. Suite del Manager al cerrar: 2136 verdes, 25 rojos en 13 ficheros, **todos rojos ya antes de HP-0** (comprobado con `git stash`: OVT-1/OVT-2 de `tactics.*`, `lateral*`, `duelGeometry`, `viewOverlap1988`, `orderWatch`, `safetyCar` SIM-5, `stepRace` SIM-4, `speeds` PT-2/PT-C1, `pitStop` mediana, `session` SES-1, `raceClock` GS-01 10,23 m) salvo RNF-01 de `stepRace.test.js`, que pasa solo y falla únicamente por carga con la suite entera; `npm run build` en verde. **Revisión independiente (07/12/2026)**: contrato de la tabla de §7 comprobado campo a campo (`dk` = `en.storeKw` sin `mguhDirectKw`, `stopT` con la fórmula de `inStop` de `pitStageOf`, `laneS` de `lane.cars.s`, `deployLimitMJ` null en `ers2026` desde `race-energy.json`, `drsEligible` con `duel.js drsAllowed` → `drsOpen` y `aeroAvailable` con la regla de `wingsOf`), los 5 pre-commits, `Race3D.js` con el mismo comportamiento (equipo y desplazamiento lateral movidos sin cambios; en el original no había movimiento de ruedas junto a `setAero`, nada que mover) y `build_assets.py` con las mismas etapas en el mismo orden (`test_build_assets_stages.py` en verde). Hashes del estado del motor reproducidos en un checkout limpio de `a51686be` con el test de HP-0: idénticos. Patrón de HP-0 ejecutado: solo los rojos previos (`raceClock` GS-01, `tactics.defence` OVT-2, `tactics.geometry` OVT-1). Arreglo: `energyGauge.js` pinta `aria-valuenow` ya en el render (antes solo en el efecto: aviso jsx-a11y y medidor sin valor en el primer pintado, RNF-09). Notas para la ola 1: `drsEligible` sigue al motor, que no cierra el DRS por amarilla en la zona (§7 lo enumera; si se quiere, es cambio de motor, no de la vista); `pitLanePose` recibe un objeto nuevo por coche y fotograma (HP-4 puede reutilizarlo) |
| HP-1 | Hecho (07/12/2026, sin push; rama `wp/hudpit-hp-1`) | Banda onboard en tres módulos (`BroadcastHud.js TelemetryBand`, `bandGeometryOf`): pedales altos con su % y punto de fuerzas g con estela (`pose.latG/lonG`) · núcleo (arco de la era, velocidad, marcha) con el chip de alerón al pie (DRS trasero 2011-2025; aero del. y tras. 2026; tres estados con palabra, "disponible" leído solo de `drsEligible`/`aeroAvailable`) · energía: cuerpo de `energyGauge.js` (KERS "· vuelta" como asignación, ERS con desplegado/límite y recuperado/límite y marca de recorte, 2026 "Batería" con recuperado/límite y segmento de adelantamiento disponible/activo desde `overtakeArmed/overtakeActive`, sin barra de desplegado; boost con la escalera de niveles de `commandsFor(rules, car)`; tamaños `band` y `mini` para HP-2; `paint` repinta en el sitio y omite modelos iguales) y línea de combustible por `rules.refuelling`. **Arreglo `ers2026`** en `broadcastModel.js bandRulesOf` (resuelve las reglas con `rulesFor` y acepta el sistema crudo de `energyEra`); `telemetryFrameOf` usa el modelo único `energyGaugeOf` (adiós a `chipsOf`). Textos en `broadcastTexts.js` (ES/EN, test). `hud.json broadcast.telemetry.{layout, core, pedals, energy, aeroChip, fuel, boost}` + esquema; `hudLayout.js zones()` lee `telemetry.layout` y la banda no invade la columna de la radio al apartarse de una tarjeta abierta. Lámpara del volante (`wheelDisplay.js`): OVT con estado armado (contorno) / activo (relleno) y ERS/KERS desde `pose.storeDeployKw`, barra desde `pose.soc`. Tests: `broadcastHud.test.js` (§2.6 tests 1-9), `energyGauge.test.js`, caso HP-1 de `dataSchemas.hudPit.test.js`. Capturas en `validation/hud-pit/HP-1/` (2026, 2012, 1988 turbo; 1080p y 1366×768). **Desviaciones:** (1) banda de 600 px (energía 160 px) y batería de 64 px de alto en lugar de 560/96: con 96 px y 120 px el módulo no cabía en los 180 px de la zona (medido en captura; `pending`); se añadió `layout.moduleWidthPx` y `layout.chipRowPx`; `core.cx` = 275 (recentrado en el módulo). (2) `arcDeg`, `widthPx` y `heightPx` de `telemetry` pasan a `core`/`layout`. (3) Sin pack de 1985: los casos "1985" usan `rulesFor(1985)` en tests y la captura turbo es 1988 (McLaren-Honda). (4) El test 9 usa un rastro sintético sin los saltos reales de la línea y de la defensa con energía (nota 2 de HP-0). **Pendiente:** `three/Race3D.js:808` no pasa `overtake` a `wheelFrameOf` (fichero vedado en la ola 1): en la fusión añadir `overtake: car.energyLive && { armed: car.energyLive.overtakeArmed, active: car.energyLive.overtakeActive }`; hasta entonces la lámpara OVT sigue la orden del muro como "armado". `hudPit.mjs` (HP-0) busca "Ir al GP" y la app dice "Ir al <nombre del GP>" en 2026/2012/1988: las capturas se hicieron con una copia temporal con el regex `^Ir al ` (no commiteada); arreglarlo en `hudPit.mjs`. En un worktree bajo `.claude/` jest no encuentra tests sin `--testMatch "**/src/**/*.test.js"` (el `\` de la ruta de Windows escapa el punto). Revisión visual humana de la banda. **Comprobación al cerrar (07/12/2026):** patrón de HP-1 7/7 ficheros y 128/128 verdes; suite del Manager 2167 verdes, 28 rojos en 16 ficheros: los 12 de antes de HP-0 (§10 HP-0) más `managerRender`, `calibratedCircuit`, `audio`/`audioC3` y `stepSession`, que pasan solos (172/172) y fallan solo por carga con la suite entera; `npm run build` en verde |
| HP-2 | Hecho (07/12/2026, rama `wp/hudpit-hp-2`, sin push) | `DriverCard` sale de `LiveRace.js` a `components/DriverCard.js` (con `DamageRow`; `data-testid` `damage-row/-tag/-advice`, `vsc-delta`, `tyre-temp`, `pit-estimate` conservados) + `driverCardModel.js` (puro: `stateTitleOf`, `columnsOf`, `fuelOf`, `stopWindowOf`, `paceOptions/mixOptions/energyOptions/boostOptions` con `effectOf`/`segmentsOf`, `aeroChipOf`, `pushGap/gapsOf`, `pitCardOf`, radio `sayOrder/watchCalls/radioOf`, `mirrorBattle`) + `OrderPopover.js` (`EffectBars`, `OrderList`, `OrderPopover`, `PeekChart`) + `styles/driverCard.css`. Tarjeta sin pestañas: título de estado, cabecera con chip de ventana «plan» y chip de alerón (DRS trasero / Aero 2026 delantero y trasero; off/disponible/abierto leído de `drsEligible`/`aeroAvailable` vía `energyGaugeOf`), tres columnas 40/30/30 (neumático y ritmo · combustible · energía o boost) con dato clave arriba a la izquierda y orden a su derecha, salud debajo; pasar el ratón → gráfico pasivo; pulsar → lista de órdenes con dos efectos en barras de segmentos con palabra; «Más órdenes» (defensa y riesgo con `Dots mode="category"`, conmutadores de `setTactics`) y «Parada» (plan, retrasar/quitar, ventana, consejo de daños, compuestos) se abren hacia arriba; fila de pelea con huecos y tendencia de 3 vueltas; cronómetro de parada dentro de la tarjeta (fase y etapa del motor, `pose.stopT` de HP-0, solo `STAGES`), el widget `PitTimer` queda para coches sin tarjeta en marcha; radio sobre la tarjeta (orden del ingeniero, «recibido» a los `radio.replyDelaySec`, avisos de ventana abierta, batería vacía y neumático fuera de ventana). Plegado `layout.cards.foldIn` en `hudLayout.cardOpenOf` (+ `foldKeyOf`: el pliegue del espectador en onboard/repetición se guarda aparte; onboard solo con 3D). `setBoost` en `QUICK_COMMANDS`; columna y niveles desde `commandsFor(rules, car)`. `Broadcast.js`: `Dots` con `mode`, `stageWord` exportado. Textos en `texts.js` (`CARD_WORDS` [es, en], `cardWord`, `BOOST`). Datos: `hud.json driverPanel.{compact, stateTitle, stopWindow, effects, fuel.targetSource/evenKg, gaps, pitCard, radio, hoverDelayMs}` y `layout.cards.foldIn` con su esquema (`tabs`/`defaultTab` retirados: la tarjeta ya no tiene pestañas). Tests: `driverCard.test.js` (42), `hud3/hud6/hud7` adaptados, caso HP-2 de `dataSchemas.hudPit.test.js`. Desviaciones: (1) con los umbrales iniciales de §3.5 la mezcla da 1 segmento (no 2) en tiempo y consumo (lean 0,24 s, rich 0,18 s, ±7 % de consumo): el test lo comprueba como ≥ 1 y sentidos opuestos, los umbrales siguen `pending`; (2) el estado de pelea `snapshot.battle` (SIM-4) no llegaba al espejo de la vista: `mirrorBattle` lo copia en `LiveRace` (sin tocar el worker); sin él los títulos «atacando/defendiendo» no salen y queda «en tren» por huecos; (3) la radio de la tarjeta usa segundos reales (legible a ×16), el cronómetro sigue el reloj de la simulación; (4) el gráfico de neumático es una proyección lineal con el desgaste medio de la tanda actual (el historial no guarda la vida por vuelta) y el de batería marca la carga actual y la posición en la vuelta (sin historial por vuelta). Playwright (puerto 3002): capturas en `validation/hud-pit/HP-2/` a 1920×1080 y 1366×768 (tarjeta, órdenes de ritmo, más órdenes; escenario `pit-stop` capturado sin el coche en el pit en ese instante: el cronómetro solo se ve en el test). Pendiente: revisión humana «sin parecido al píxel»; a 1366×768 la cifra de combustible se corta un poco cuando la orden de mezcla ocupa su derecha; calibrar umbrales de efectos y `gapSec` |
| HP-3 | Hecho (07/12/2026, rama `wp/hudpit-hp-3`, sin push) | **Pipeline**: `tools/assets/blender/split_flaps.py` (`--dry`, `--renders`; `--only <regex>` en `build_assets.py flaps`), entrada `flaps` en `STAGES`, `lod_source` aero > steer > plano, `stage_manifest` con los triángulos nuevos y `modified: true` (no se ha regenerado `manager-assets.json`: ola 2), `assets.config.json flaps.*`, sección del README; salidas en `.cache/flaps/` de la caché principal (LOD `.aero.glb`, sellos, `renders/<id>.flaps.png`, `public/` comprimidos). Ejecutado sobre los 76 coches (71 DRS + 5 de 2026): **72 split (94,7 %)**, 4 fallback razonados (2013 Sauber y 2013 Toro Rosso `volume`: la placa detectada es una cerca interior y el flap sale del volumen; 2025 Alpine `volume`: placa mal detectada; 2025 Aston Martin `elements`: plano principal y flap soldados en una pieza); los LOD aceptados se han comprimido y copiado a `public/manager-assets/cars/` (local, sin subir), todos ≤ 8 MB. `data/car-flaps.json` + `engine/packs/schema/car-flaps.schema.json`. **Runtime**: `three/assets/carFlaps.js` (`carFlapsOf`, `flapNodesFrom`, `modifiedOf`, guarda ND), `assetCar.js levelFrom` rellena `flapNodes` desde `car-flaps.json`, `aeroFlaps.js rearFlapAngle` con la `chordM` medida y el procedural con la cuerda del elemento superior. **Sesiones**: `era-defaults.json drsSessions` (free 2011-2012, zones 2013-2025, straight 2026, `pending`) + `_amendments` §9.3, `rules.drs.sessions`, `stepSession.js sessionAeroOf/sessionWingsOf` (mismo `wingsOf` de `aero.js` sobre las tablas del motor), `session.js sessionWingsAt`, copia al `sample` de `SessionLive.js`. **Showroom**: «modificado» junto a autor y licencia. **Desviaciones (decididas lo más fiel al spec)**: (1) tope `cameras.json aeroFlaps.maxRearAngleRad` = 0,43 rad (`pending`): las cuerdas reales de los modelos (0,08-0,44 m) y el elemento superior del procedural de 2026 harían asin(hueco/cuerda) de hasta 67°, contra el «< 25°» de §4.6; (2) umbrales iniciales ajustados con las medidas (siguen `pending`): `minChordM` 0,15 → 0,07 (los flaps de los modelos 2011-2025 miden 0,08-0,15 m; por debajo de 0,07 solo salen gurneys), `minTriangles` 50 → 24 (flaps de 30-46 triángulos en los modelos low-poly), `frontAheadOfAxleM` 0,1 → 0,3 (a 0,1 entraban trapecios de suspensión); umbrales de detección propios (`endplateNormal`, `wholePieceShare`, `volumeToleranceM`…) en la misma sección; (3) en alerones de tres elementos (2026) se mueven juntos los dos de arriba, como el procedural, en vez de solo el superior; (4) `drsSessions` queda fuera de las `regulations` de carrera y `rules.drs.sessions` no es enumerable: el estado de carrera lleva sus reglas y el hash del estado del motor de HP-0 (§7) no puede moverse; (5) motivos extra `elements`, `size`, `review`, `error`; (6) materiales `TAG_DRS_ON`: el material existe en los 6 GLB normalizados pero ningún triángulo lo usa (sin copia abierta duplicada); queda la detección de flaps gemelos por si aparece; (7) las alas en sesión se evalúan en el instante exacto del `sample` (no cuantizadas al paso de 0,5 s): son función pura del registro de vuelta del motor. **Playwright** (`validation/hud-pit/HP-3/`): libres de 2012 con Red Bull (`session-*-s2012-*`: RB8 y MP4-27 separados cargan y se ven enteros en cámara exterior y TV, sin errores de página), arranque de 2026 (`setup-*-s2026-*`) y showroom 2026 con «modificado»; el script no sabe cambiar de coche seguido en sesión (el clic en la torre no lo cambia) ni ir a Shanghái, así que el caso de §4.6.6 (DRS abierto en la recta de Shanghái 2012, 2026 abre y cierra con SC) queda sin captura y cubierto solo por `sessionWings.test.js` y `aeroFlaps.test.js`. **Pendiente**: revisión humana de los renders (fila de abajo), captura de §4.6.6 (añadir al script la elección de GP y de coche seguido), regenerar en la ola 2 `cars manifest --keep-circuits` (hero y manifiesto) y subir releases solo con permiso; verificar contra la FIA `drsSessions`, los huecos y el tope de ángulo. **Cierre**: patrón de HP-3 108/109 (rojo solo SES-1 de `session.test.js`, previo); suite del Manager 2147 verdes y 34 rojos en 18 ficheros, todos de la lista previa de HP-0 salvo `managerRender`, `calibratedCircuit` RNF-01, `audio`, `audioC3` y `tactics.scaffold` (presupuesto), que fallan por carga de la máquina (otras suites en paralelo) y pasan solos (181/181); `npm run build` en verde. Tests en este worktree con `--testMatch "**/*.test.js"` (la ruta `.claude` rompe el glob por defecto de CRA en Windows) |
| HP-4 | Capas 1, 2 y 3 hechas (07/12/2026; capa 2 y capa 1 completa en `wp/pit-lane-real`, sin push) | **Capa 1 (geometría).** `extract_pitlane.py --review` (puntos de control `[s, d]` revisados a mano, ajuste al centro de la cinta en el marco de la propia calle con `snapM`/`snapFromM`/`snapToM`/`darkMax`, extremos en el **borde de la pista del lado del pit** con `startAtEdge`/`endAtEdge` sacado de `wl`/`wr` del motor, boxes de `boxFromM`/`boxToM` o de los garajes; `--dump-grid` para medir) y etapa `pitlane` en `STAGES` de `build_assets.py` (lee el GLB ya preparado de la caché principal, no rehace `circuits`; escribe solo en `.cache/pitlane/`; `splines`/`manifest` la prefieren a la automática). `assets.config.json shanghai-1.review.pit` con su nota; `data/splines.json` regenerado con `build_assets.py splines` (solo cambia `shanghai-1.pit`; las otras 20 splines idénticas). Shanghái: calle de 768 m que deja el borde exterior de la última curva en s = -364 m, sube por la carretera de acceso entre muros (horquilla con piano a d ≈ -74 m), pasa bajo el primer puente, sigue la cinta de boxes (d ≈ -19 m) y se funde con la pista en +348 m; boxes -76..+238 m; validada a ojo con vistas cenitales con rejilla (s, d) sobre la malla (≤ 2 m, enmienda de CLAUDE.md con revisión manual). **Desviación: `entryShare` medido = 0,933, no ≈ 0,953**: la 0,953 de F1M24-CHINA.md:272 es una zona de cámara del vídeo; en la malla la carretera de acceso se separa en la última curva (T16), 364 m antes de la meta; el test 4 de §5.5 se escribe contra la medida (0,933 ± 0,005). `trackGeometry.js`: `meshPitLane` respeta `startAtEdge`/`endAtEdge` (pone los extremos en el borde del motor: centro + `entryEdgeM`/`exitEdgeM`, no en el eje) y expone `entryEdgeM`/`exitEdgeM`; `buildPitLane` lee un bloque `pit` sin puntos (`entryShare`, `exitShare`, `side`, bordes: `measuredEntry`) para el carril procedural; `sideSign` ("right" = +1 en el plano glTF del motor, comprobado contra las 16 calles de malla). Build pública: el motor no depende nunca del GLB (`circuitFor` solo lee `splines.json`), así que Shanghái entra en la 0,933 con o sin el GLB `riskRipped`. `calibratedCircuit.test.js` con la enmienda §9.5 en el mismo commit (extremo a ≤ 0,5 m del borde del lado del pit) y un caso aparte para las calles automáticas anteriores, que **siguen con los extremos en el eje**: moverlas cambiaría la calle del motor de Baréin/Melbourne (rondas 1 del golden); cada una pasa al borde cuando tenga `review.pit`. **Capa 3 (vista).** `trackGeometry.pitPoseAtMetres`/`pitLaneAlong` (longitud de arco sobre la misma polilínea que `laneGeometry`); `raceClock.laneAt(circuit, d, laneS)` (exportada) coloca el coche en los metros `laneS` del motor (sin `laneS`, mapea `d` a metros como el motor); `pitPoseAt` conserva su parametrización por índice porque `pitCameras.js` (que HP-4 no toca) convierte él mismo metros a índice. `three/pitLanePose.js`: en el fotograma en que la pose cambia de pista a calle (o al revés) conserva la posición dibujada como desplazamiento lateral y lo cierra a max(`minLatRateMps`, `latPerSpeed`·v); garaje, aparcado y saltos > `carryMaxM` sin transición. Datos: `race-pit.json pitLane.entryApproach` (`enabled: false` measured; `approachMetres`… pending; `view` pending) con esquema cerrado; ningún módulo del motor lo lee (test). Tests `engine/sim/pitEntry.test.js` (29) y caso HP-4 de `dataSchemas.hudPit.test.js`: carril sintético a 30/60 fps y 20-80 m/s ≤ paso físico + 5 cm (en el fotograma del cambio, √((v·dt)² + (latRate·dt)²)); `laneS` ↔ punto del motor ≤ 0,5 m en Shanghái y Baréin (boxes, limitador, línea). **Pendiente / límites.** (1) En calles reales con la capa 2 apagada la vista solo absorbe la parte lateral del hueco: la parte a lo largo de la calle sigue siendo un salto (Shanghái con el coche en la trazada interior: 12 m → 5,6-6 m; Baréin 4,3 m → 0,2-1,7 m; test «al menos la mitad»); desaparece con la capa 2, que lleva el coche al borde antes del cambio. (2) GS-01 de `raceClock.test.js` (rojo previo, 10,23 m) mide poses crudas sin el gancho: ahora 10,30 m. (3) `previewPit` = cronómetro (PIT-C1, 8 circuitos con Shanghái) en verde con la calle nueva; `pitLane.test.js` entero en verde. (4) Spa-4, Silverstone-7, Yas Marina-1 e Imola-3 **sin hacer**: Spa-4 tiene una calle automática a 518-1054 m de la meta (no es la de boxes) y su spline se sale de la recta tras la Bus Stop; Yas Marina e Imola tienen la spline fuera del asfalto junto a la meta (79 % y 70 %); Silverstone 1999 no tiene garajes en la malla: cada uno necesita su `review.pit` (y las tres primeras, revisar la spline antes). (5) `race-eras.json penalties.offences.pitEntryLine.years` sin fijar. (6) Playwright: Shanghái 2012 (McLaren, tras simular Australia y Malasia) con parada pedida: capturas en `validation/hud-pit/HP-4/` (`shanghai2012-pit-entry-access-road-t19/t20`: el coche por la carretera de acceso entre muros a 149 y 130 km/h, «Tu coche entra en boxes»; t21-t25 calle, parada y salida); no se capturó la build pública sin GLB ni se midió el tiempo línea a línea contra la pérdida de Shanghái en la app (sí en `pitLane.test.js`). (7) Ejecutar los tests desde un worktree bajo `.claude/` exige `--testMatch "**/src/**/*.test.js"`: CRA construye el `testMatch` con la ruta de Windows y `\.claude` queda como escape. (8) Cierre: patrón de HP-4 en verde salvo GS-01 (rojo previo); `build_assets.py splines` reproduce `splines.json` byte a byte; `npm run build` en verde. Suite del Manager: 2167 verdes, 28 rojos en 16 ficheros: los 13 de HP-0 (previos) más `managerRender`, `audio`/`audioC3`, `tactics.scaffold` y `calibratedCircuit` (RNF-01), que fallan solo por carga con la suite entera y pasan solos, y **un rojo nuevo de HP-4: SES-8 de `stepSession.test.js`** («error con tráfico < sin tráfico»: 0,0613 frente a 0,0603). Las sesiones usan la calle de boxes, y la de Shanghái es ahora la real (768 m): solo cambian las tres rondas de Shanghái de la muestra (2012 0,448 → 0,409; 2019 0,438 → 0,369; 2024 0,631 → 0,583 de IQR Q1→Q2 con tráfico), las otras 69 son idénticas. No se toca el balance de sesiones desde HP-4 (no es suyo): queda para la ola 2 recalibrar `sessions.json traffic` o revisar el margen de SES-8 con la calle nueva. **Arreglo de la entrada (07/12/2026, rama `wp/pit-entry-fix`, sin push; solo vista, motor intacto).** Causas medidas con una carrera por pasos de Baréin 2024 a través del worker: (a) «En el pit» con el coche aún en pista: la vista cambiaba de pose en la instantánea más cercana, el motor deja la primera instantánea del carril en `laneS` 0 (el coche parado 0,125 s y luego a 70 m/s) y el coche dibujado seguía en la trazada mientras el carril de Baréin arranca en el eje con ~30° de ángulo; (b) coche «cruzado» en el box: la calle automática de Baréin trae ruido de extracción (±3 m de lado, periodo ~60 m) y la dirección en los boxes va de −17° a +8° respecto a los garajes; (c) la investigación es del motor y legítima: `unsafeRelease` (un coche bajando por el carril rápido a < 35 m del box y el fallo del equipo, `crewMissChance`) o `pitSpeeding`; se mide en metros del motor, nunca con la pose dibujada (sondas: 12 carreras, 6 `unsafeRelease` y 3 `pitSpeeding`, todos con un coche real viniendo). Defecto teórico anotado sin tocar (es `stepRace.js carComing`, de OVT-3): cuenta como «viniendo» a un coche que para en un box anterior. **Arreglos**: `three/pitLanePose.js pitViewLaneOf/pitViewPoseAt` (la calle que dibuja la vista a los metros del motor: suavizado gaussiano solo en calles automáticas, desplazamiento ≤ `smoothMaxDevM`, y tramos de entrada/salida que nacen del borde del lado del pit) y `approachOffsetOf` (el coche que para esta vuelta se abre al lado del pit en los últimos `approachM` m, a velocidad lateral física); `raceClock.js`: `laneAt` sobre esa calle con `pitLeadIn`, `pitBoundOf`, `pitApproachOf`, `laneCrossingAt` (una coordinada en metros a través de la instantánea de entrada/salida: `inPit` se enciende donde el coche dibujado cruza) y `firstLaneMetres` (estimación de la primera instantánea del carril); `DriverCard.js`: el título «En el pit» espera a que el coche deje el borde (`pitLeadIn`), hasta entonces «Vuelta de entrada»; el cronómetro sigue siendo el de línea a línea del motor (PIT-C1). Datos `race-pit.json pitLane.entryApproach.view.lane` + esquema (pending). Medidas: boxes de Baréin ≤ 2,1° frente a la cuerda de garajes (motor 17,4°); sonda de 60 fps sin salto > paso + 5 cm en la entrada. **Capa 1 no tocada**: mover el primer punto al borde (`startAtEdge`) en Baréin, Melbourne, Suzuka, Montreal, Hungaroring, Monza, Interlagos o Austin cambia la calle del motor (y `pitLossFor` del modo rápido: golden y 7.2); revisadas, todas con el extremo a 0-6 m del eje y ruido de 1,3-3,4°/segmento; queda para la capa 2. **Pendiente (motor)**: velocidad de la calle que oscila 34-48 m/s en la entrada por la curvatura del ruido; reincorporación a ritmo de carrera (21 → 80 m/s en un paso); Melbourne con los boxes del motor en 23-73 m (antes de la línea, sobre la curva de entrada); el modo rápido (`carAt`) y las sesiones siguen con `pitPoseAt`. Huellas `raceGolden|raceWorker.hudPit` idénticas; patrón en verde salvo GS-01 (previo, 10,30 m); build en verde. Capturas en `validation/hud-pit/entryfix/`. **Carril rápido / de trabajo y calles de Albert Park (07/12/2026, rama `wp/pit-working-lane`, sin push; queja del usuario en Albert Park 2012).** (1) *El coche iba por la línea de las cajas y atravesaba a los mecánicos de otros equipos*: la calle del motor es una sola línea (el centro del asfalto en las calles revisadas) y la vista dibujaba coches y equipos sobre ella. Arreglo solo de vista (`three/pitLanePose.js workingLaneOf/pitLaneSideOffset/pitBoxPoseOf/stopsThisPass`, `raceClock.laneAt(circuit, d, laneS, {car, stopping})` en directo y en el modo rápido): a lo largo de los garajes el coche va por el carril rápido (fastShare × anchura hacia la pista) y el que para pasa al de trabajo (workShare × anchura, al menos minSeparationM del rápido) en los últimos shiftInM antes de su box, para recto delante de su garaje y vuelve en shiftOutM; fuera de los garajes, la línea de la calle. Anchura y holgura a muros por circuito medidas en la malla (`race-pit.json pitLane.entryApproach.view.workingLane.byCircuit`: widthM de extract_pitlane, trackRoomM/garageRoomM con rayos horizontales a lo largo de los garajes; en Spa y Mónaco la propia línea va pegada al muro y el rápido se aparta hacia los garajes). Huellas y golden idénticos con este cambio. (4) *Muro y poste a la salida*: la calle revisada de Albert Park pasaba entre s 361 y 414 por encima del muro entre la franja de salida y el vial de servicio (y junto a los postes del puente de s ≈ 398), y la entrada salía del borde de la pista en -99 m cruzando el muro del pit: la carretera de acceso real se separa en s ≈ -400 por el interior de la T16. `assets.config.json melbourne-1.review.pit` corregido (mapas de alturas y materiales de la malla en (s, d)), `review.pit.limitLeadM` nuevo en `build_assets.py splines` y `splines.json` regenerado (solo melbourne-1.pit; 566 → 845 m, pérdida en verde 13,66 → 12,91 s): cambio de motor, golden y huellas de 2012 regenerados en commit aparte. Comprobación de la calle dibujada contra la malla de los 16 circuitos con calle revisada (rayos horizontales a 0,35/0,8 m desde el coche): Albert Park limpia (un poste publicitario a 0,87 m en s ≈ 196). Pendiente de revisar su `review.pit` (no tocado en esta tanda; metros de la calle con vallas, muros o barreras de neumáticos a menos de medio coche de la línea dibujada): Monza-7 en la entrada (171-266) y la salida (604-709); Montreal-6 430-458, 600-604 y la salida 739-808; Baréin-1 la salida 708-767; Estambul-1 23-48, 403-407 y 523-577; Nürburgring-4 la entrada 0-58; Hockenheim-4 entrada y salida (108-164, 519-864); Yeongam-1 entrada (43-270) y salida (933-983); Spa-2 0-17 y la salida 420-504; Nürburgring-3 22-37 y 461-493; Suzuka-2 14-19 y 443-455 (semáforo de salida); Interlagos-2 14-20 y 854-859; Austin-1 51-55 y 298-307; Hungaroring-3 y Mónaco-6 dan muchos contactos con piezas de suelo elevado (`drs_floor_*`) y voladizos del pórtico (`mon_gantry_overhang`) que pueden ser falsos positivos del método. Método (scripts sin commitear): volcado de la calle dibujada a metros del motor y rayos horizontales en Blender sobre el GLB preparado. |
| HP-5 | Hecho (07/12/2026, sin push; rama `wp/hudpit-hp-5`) | **Pipeline**: `tools/assets/blender/build_pit_crew.py` (etapa `crew` de `build_assets.py`, MPFB de la caché principal vía `BLENDER_USER_RESOURCES`, salidas en `<caché>/crew/`): figura MakeHuman de pie con mono propio y casco de la base de Miopass ya preparada (`1980.lod1.blend`, CC-BY 4.0, `modified: true`, atribución en `pit-crew-assets.json`), esqueleto de 15 huesos con reposo identidad (reescritura de nodos e IBM del GLB), 9 herramientas propias; medido: figura 72 KB lod0 / 39 KB lod1 (6.597 / 2.200 triángulos), herramientas 3-11 KB. GLB copiados a `public/manager-assets/crew/` local (sin subir releases). `pit_crew_poses.py` (puro) calcula las poses (cuaterniones locales y `rootY` por cinemática directa con las articulaciones medidas) desde las definiciones en grados de `assets.config.json crew.poses`. **Datos**: `data/balance/pit-crew.json` + esquema (eras 1950-2009 y 2010-2100, `refuelRig.requires`, piruleta/semáforo por año, keyframes por etapa en fracciones, todo `pending`), `data/pit-crew-assets.json` + esquema. **Runtime**: `three/pitCrew.js` (`crewPoseAt` puro, `crewLayoutFor`/`crewPoseInto` sin reservas por fotograma, `genericStopPlan` para el modo rápido, `crewEventsOf` = `stopEvents`) y `three/pitCrewRig.js` (figuras con huesos posados a mano o cápsulas de geometría compartida como respaldo, coche elevado, ruedas fuera y dentro en su ventana sobre los pivotes del procedural o los nodos del GLB, compuesto nuevo al último gunOn, piruleta/semáforo, LOD por distancia con una sonda de cámara, equipo que espera `crewLeadSec` y se queda `lingerM`). `ambience.js` lee `pose.stopPlan.events` con el reloj `stopT`; `broadcast.json sequences.pitStop`: el plano `BOX_APPROACH` de la cámara `garage` (entra `crewLeadSec` antes) es el de los mecánicos y cubre toda la parada hasta `RELEASE`; no se añade un plano `STATIONARY` aparte porque cambiaría la secuencia fijada por `pitSequence.test.js` (CAM-3), queda documentado en su `note`. Tests: `pitCrew.test.js` (18), `ambience.pitPlan.test.js` (3), caso HP-5 de `dataSchemas.hudPit`, `test_build_assets_stages.py` (acepta las etapas de paquete). Playwright: paradas de 2024 (Baréin) y 2008 (Melbourne) en `validation/hud-pit/HP-5/`. Desviaciones: (1) la plantilla 1977-2009 se extiende a 1950 (1976 es jugable y no tiene fila propia); (2) en el coche procedural el compuesto cambia de golpe en el último gunOn (`setCompound` es de todo el coche; por rueda exigiría tocar `carModel.js`); (3) la rueda que vuelve es el propio nodo (no una copia) y `useProxy` oculta el nodo y mueve una rueda genérica; (4) un *stop-go* del modo por pasos (sin plan) no tiene trabajo del equipo; (5) `pitHooks.contract.test.js` de HP-0 ya no cuenta las 24 mallas de las cápsulas fijas. **Pendiente**: sección del showroom (ola 2, tras HP-3); medir los ≥ 50 fps con 22 coches en pit masivo bajo SC (test 6, no ejecutado); revisión humana de poses y posiciones en el juego; verificar tamaños de equipo, piruleta/semáforo por equipo y lado de la boca de repostaje (todo `pending`); `jest` no encuentra tests desde una ruta con `.claude` (hay que pasar `--testMatch "**/src/**/*.test.js"`). **Cierre (07/12/2026)**: patrón `pitCrew|ambience` (+ `dataSchemas.hudPit`, `pitHooks`) en verde (26 + 4 todo); `test_build_assets_stages.py` en verde; suite del Manager 2158 verdes, 26 rojos en 14 ficheros: los 13 de HP-0 más `managerRender` («simulate up to the race»), que solo cae con la máquina cargada (suite o build a la vez; `findByRole` con 1 s) y pasa solo tres veces en la rama y en `0b2e9de3`; `npm run build` en verde (avisos previos de otros módulos) **Mecánicos (07/12/2026, rama `wp/pit-working-lane`, sin push; queja del usuario en Albert Park 2012).** (2) *Mecánicos dentro del coche y de la cámara a bordo*: en los coches GLB `userData.wheels` son proxies de ángulo en el origen (`assetCar.js wheelProxies`) y `pitCrewRig carGeometryOf` montaba el equipo sobre un coche sin batalla ni vía: los de las ruedas quedaban junto a la cabina. Ahora lee `userData.asset.metrics` (batalla, vías, radios). Además, con la cinemática directa de cada pose (esqueleto nominal de `pit_crew_poses.py`) contra el coche procedural de cada era se apartan los puestos que entraban en la caja del coche o en el monocasco (pistola, quitar/poner, estabilizadores, alerón, boquilla; `pit-crew.json clearance`). (3) *El equipo se quedaba con las ruedas en el carril*: tras la suelta camina `retreat.walkM` hacia el garaje según se aleja el coche (`retreatInto`) y desaparece a `lod.lingerM`; el repostaje va del lado de los garajes (`refuelRig.side: "garage"`), el gato trasero espera a un lado hasta que el coche para (`offsets.jackWait`) y `stow`/`wingClear` ya no sacan a nadie al carril rápido. Tests: `pitCrew.test.js` (cinemática por era 1976-2026: cuerpo fuera de la caja del coche, manos fuera del monocasco, nada a menos de 0,6 m de una cámara a bordo; geometría GLB; retirada; repostaje del lado del garaje) y `pitLaneWorking.test.js` (parada masiva de 12 equipos: ningún coche en movimiento —pasando o entrando y saliendo de otra caja— a menos de `clearance.laneMarginM` de un mecánico en Albert Park, Interlagos, Mónaco, Spa, Hungaroring, Montreal y Baréin). Pendiente: ≥ 50 fps con parada masiva (sin medir), revisión humana de las poses; el segundo coche de un doble apilamiento espera a medio camino entre carriles (`queueReachM` 0). |
| Ola 2 (fusión) | Hecha (07/12/2026, sin push) | Fusión en `wp/overtake-ai` en el orden HP-4 → HP-3 → HP-5 → HP-1 → HP-2 (conflictos solo en §10, `dataSchemas.hudPit.test.js`, `build_assets.py` y `test_build_assets_stages.py`, resueltos sumando los dos lados). Arreglos de integración: la lámpara de adelantamiento del volante lee `energyLive.overtakeArmed/Active` (`Race3D.js`), `hudPit.mjs` entra al GP con `^Ir al `, la tarjeta muestra solo la celda del medidor mini (la cabecera de HP-1 tapaba «carga») y el chip de alerón 2026 dice una sola palabra cuando delantero y trasero coinciden. Regenerado desde el principal: `build_assets.py cars manifest --keep-circuits` (157 coches, 72 `modified`, circuitos y splines del motor sin cambios) y `crew` (11 GLB). Suite del Manager: 2285 verdes, 25 rojos en 15 ficheros; nuevo frente a HP-0 solo **SES-8** (`stepSession.test.js`: con la calle real de Shanghái, de 768 m, el error con tráfico 0,0613 s superaba al de sin tráfico 0,0603 s), **arreglado** el mismo día con `sessions.json traffic.impeding.lossSec.p75` 0,5 → 0,8 s (barrido en el `$comment`; error con tráfico 0,0543 s, SES-1 sigue con su rojo previo en 2008-2009) y `managerRender` por carga (pasa solo). Build en verde. Capturas en `validation/hud-pit/ola2/` (a bordo 2026, 2012 y 1988; tarjeta 2024). Pendiente: captura de la parada de punta a punta con el script (se queda en la vuelta 2), ≥ 50 fps con pit masivo, releases con permiso |
| Revisión humana de renders de alerones | Pendiente | Tras HP-3; correcciones en `flaps.review.<id>` |
| Revisión humana "sin parecido al píxel" | Pendiente | Tras HP-2, sobre las capturas de `docs/manager/validation/hud-pit/` |

Abierto antes de empezar: OVT-3 pendiente en la misma rama (toca `stepRace.js`, `lateral.js`, `duel.js`); todas las cifras
de era (huecos del flap, tamaños de equipo, piruleta/semáforo, DRS en sesiones) están `pending` hasta verificarlas con la
FIA o fuentes con marca S/V/NV.

### 10.1 Preguntas para el usuario

1. "Boost" en el HUD: ¿el turbo de los coches turbo (existe; `boostOfCar`), o un modo de despliegue extra de 2026 distinto del modo
   adelantamiento (no existe; exige enmienda §9.1)?
2. KERS: ¿basta con rotularlo como asignación por vuelta, o se quiere carga física (cambia calibración y golden)?
3. Ventana de parada: ¿vale la derivada del plan en esta tanda, o se abre un paquete de motor para el estratega (A-F)?
4. ¿Permiso para reconstruir y volver a subir las releases de coches (alerones), mecánicos y circuitos (Shanghái)?
5. HP-4 capa 2 mueve el golden y la validación 7.2: ¿se hace después de OVT-3 o se pausa OVT-3?
6. Casco de los mecánicos: ¿modelo propio, o reutilizar la base CC-BY de Miopass con su atribución?
7. ¿Se aceptan las enmiendas de §9.3 (RF-SIM-08 con aero activa 2026 y DRS en sesiones) y §9.9 (RNF-08 con `t(es, en)`)?

### 10.2 Respuestas del usuario (07/12/2026)

1. **Boost**: el turbo de los coches turbo (1977-88, `boostOfCar`) y, en 2026, el modo adelantamiento (armado / activo).
   No se crea ningún botón de despliegue extra de 2026: la enmienda §9.1 queda descartada.
2. **KERS** (2009, 2011-2013): batería como **asignación por vuelta** (se vacía al desplegar y se rellena en la línea).
   Sin carga física: ni calibración ni golden cambian.
3. **Entrada al pit (HP-4)**: capas 1 (geometría) y 3 (vista) en esta tanda; la capa 2 (motor) **después de OVT-3**.
4. **Releases de GLB** (coches con alerones, mecánicos, Shanghái): **de momento no se suben**; se generan y verifican
   solo en local (`public/manager-assets/`). Volver a preguntar antes de subir nada.

Respuestas del 07/12/2026 (segunda tanda):

5. **Ventana de parada (HP-2)**: la derivada del plan, rotulada «plan» (§3.3 nivel 1). Sin paquete de motor A-F en esta
   tanda; golden y 7.2 intactos.
6. **Casco de los mecánicos (HP-5)**: la base "F1 Helmet ZhouGuanyu 24" de Miopass (CC-BY 4.0) ya preparada para los
   pilotos, con su atribución en `pit-crew-assets.json` y en el showroom, y `modified: true`.
7. **Enmiendas §9.3 y §9.9 aceptadas** como propuestas: RF-SIM-08 ampliado (aero activa 2026, DRS en sesiones) en
   `era-defaults.json _amendments` con `status: "pending"`; RNF-08 con `t(es, en)` de los ficheros de textos del módulo.

No queda ninguna pregunta abierta: se lanzan las olas de §8.1.

---

## 11. Mecánicos, puesto de boxes y parada por época (31/12/2026)

RF-SIM-12, RF-SIM-04, RF-3D-01/02/04/05/06, RF-DEV-08, RF-CAR-06, RF-FIN-05, RNF-02/03/05/07, SRS §6. Sustituye los
modelos y la vista de §6. Las etapas y los tiempos siguen saliendo del motor (`planStop`).

| Pieza | Dónde |
| --- | --- |
| Puesto, marcas del suelo, brazos y mangueras | `three/pitBox.js` |
| Cuerpo: pies apoyados y manos en la herramienta | `three/pitCrewBody.js`, `three/pitCrewWork.js` |
| Vestuario con los colores del equipo, sin patrocinadores | `three/crewLook.js`, `three/ownKit/` |
| Quién hace qué y cuándo | `three/pitCrew.js`, `three/pitCrewRig.js` |
| Puestos, épocas, distancias y niveles de detalle | `data/balance/pit-crew.json` y su esquema |

- **Ruedas.** La vieja sale con quien la quita y la nueva entra en manos de quien la trae. Hasta 1981 lo hace una persona por rueda.
- **Alerón delantero.** Solo cuando el plan trae `wing: "change"`: se retira el dañado y se monta el nuevo.
- **Combustible.** Solo si el reglamento del año permite repostar (1982-1983 y 1994-2009). La manguera va del equipo a la boca del coche.
- **2005.** `pitStopTime` pasaba `undefined` a `planStop`, que lo tomaba por un cambio de ruedas. Las paradas previstas
  vuelven a ser solo de combustible. Cambian las cuatro carreras de 2005 de la referencia (`quickRace.golden.json`); las
  otras 44 no. Validación 7.2 de 2005 con 400 simulaciones: Renault campeón más probable (82 %), Spearman 0,942.

### 11.1 Comprobado

En el juego: 1983 (Brasil), 2005 y 2008 (Melbourne) y 2024 (Baréin). En el banco: 1976, 1978, 1983, 1990, 2005 y 2024, con
cambio de alerón y repostaje. La vista marcó entre 45 y 60 fps a 1600×900 en el equipo de desarrollo, con varias
partidas abiertas a la vez.

Los 23 GLB están en la release privada `crew-20261231` de `heg15220/overcut-manager-assets`, con `SHA256SUMS.txt`. La
realización de TV de la parada está en [TV-DIRECTOR §10](TV-DIRECTOR.md).

### 11.2 Pendiente

- Sin verificar (NV): número de mecánicos en 1976-1980 y 1982-1993, lado de la boca de llenado, año de entrada del gato
  giratorio, de los brazos, de las marcas pintadas y de los semáforos, año en que se generalizó el casco y
  reparto del gato lateral con repostaje.
- Cambio de alerón y paradas de 1976-1980 y 1984-1993 sin ver dentro del juego.

### 11.3 Fuentes

- https://www.motorsportmagazine.com/archive/article/january-1981/35/formula-one-trend-design/
- https://www.motorsportmagazine.com/archive/article/march-1980/57/formula-one-trend-design/
- https://automobilist.com/blogs/stories/the-pit-stop-revolution
- https://silodrome.com/history-of-the-pit-stop-interview-with-gordon-murray
- https://jalopnik.com/1949825/formula-1-in-race-refueling-ban
- https://www.crash.net/f1/feature/45644/1/pit-stop-equipment
- https://media.toyota.co.uk/?p=37838
- https://en.wikipedia.org/wiki/Pit_stop
- https://www.formula1.com/en/latest/article/anatomy-of-a-pit-stop-how-do-f1-teams-service-their-cars-in-less-than-two.5p9LNdd8XJdvP4mRsXoGsB
- https://www.crash.net/f1/news/63815/1/ferrari-ditch-traffic-lights-pit-stop-system
- https://www.autosport.com/f1/news/72621/ferrari-to-bring-light-system-back
- https://www.autosport.com/f1/news/how-pitstops-evolved-into-an-f1-art-form/6684240/
