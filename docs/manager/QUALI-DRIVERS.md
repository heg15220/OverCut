# QUALI-DRIVERS — modelo de pilotos entrenado, HUD de clasificación y simulación de sesiones (2026-12-10)

Requisitos: RF-STF-02, RF-STF-03, RF-SIM-02, RF-WKD-01, RF-WKD-02, RF-WKD-03, RF-WKD-07, RF-SIM-01, RF-SIM-12,
RF-3D-03, RF-3D-04, RNF-05, RNF-07, RNF-08, RNF-09, criterio 7.2.

Petición del usuario (2026-12-10): (1) entrenar un modelo para que el juego dictamine las medias de los pilotos y su
nivel de pilotaje, y que el piloto extraiga algo más (o menos) de lo que da el coche según las estadísticas de la gráfica
«Breakdown de rendimiento» de F1Hub; (2) un HUD propio de la clasificación, distinto del de carrera; (3) arreglar la
simulación de las clasificaciones: los pilotos no salen bien del pit lane, en algunos circuitos la línea de meta está en la
**recta equivocada** (el usuario insiste) y en la vuelta de salida y en la lanzada el piloto acelera y frena constantemente.

Rutas relativas a `overcut/frontend/src/modules/overcutManager/` salvo `tools/`, `docs/`, `overcut/`, `f1Hub/`.

## 1. Referencia: la gráfica Breakdown de F1Hub

Vive en la rama `origin/feature/NewMiniGames` (no en `wp/overtake-ai`): `f1Hub/src/main/java/com/overcut/f1hub/model/
service/AdvancedStatsServiceImpl.java getDriverPerformanceBreakdown2`, `rest/dtos/DriverPerformanceBreakdownDTO.java`,
`f1Hub/frontend/src/modules/charts/components/ChartCardPerformanceBreakdown2.js` (leer con `git show`). Por piloto y año:
fuerza del equipo 0-1 desde el hueco en segundos al mejor coche (carrera + clasificación, escala robusta p90, curva con
codo), posición esperada con esa fuerza (y la trayectoria del constructor), **residuo** = posScore − esperado (lo que el
piloto saca por encima del coche), ritmo en clasificación frente al compañero (desde 2003), duelos ganados al compañero
(con penalización por perderlos), consistencia (desviación de la posición), cuota de podios del equipo, tasa de llegadas
y un residuo frente a lo esperado por el compañero; índice 0-100 combinado. Se toman sus **ideas y componentes**, no su
código Java (el motor es JS y el pipeline Python).

## 2. Paquetes

| Paquete | Contenido | Toca | Puerta |
|---|---|---|---|
| **DRV-ML** Modelo de pilotos | Modelo entrenado sin conexión sobre f1db (`overcut/src/main/resources/scripts/*.json`): descomposición coche/piloto por carrera (efectos de coche-temporada y de piloto-temporada sobre huecos de clasificación en segundos y posiciones de carrera, con suavizado entre temporadas del piloto y regularización), validada en datos apartados (temporadas o carreras fuera del entrenamiento) frente a una línea base (el índice del Breakdown y los atributos actuales). Salidas por piloto y año: **media** 0-100 (la que ve el juego), nivel de pilotaje, y **extracción** del coche (cuánto por encima o por debajo del coche rinde, en segundos o fracción de ritmo) con su incertidumbre. Generador Python reproducible (semilla), datos en los packs o en `data/` con esquema (RNF-07); los packs no se editan a mano. Motor: la media y la extracción entran en el ritmo (`car.js`/`skills.js`/`race.js`, ambos modos y sesiones) sin cambiar la media del campo. UI: la media y los componentes del breakdown en la ficha del piloto y el mercado | `tools/` o `overcut/src/main/resources/scripts/`, `driver_attributes.py`, generadores de packs, `data/balance/driver-attributes.json`, `engine/drivers/*`, `engine/car.js`, `engine/race.js`, `engine/sessionSim/*`, componentes de piloto | métricas de validación del modelo; criterio 7.2 (≥ 34/38, Spearman ≥ 0,9; antes 35/38 y 0,918); golden regenerado a propósito; tests |
| **Q-HUD** HUD de clasificación | HUD propio de las sesiones de clasificación (Q1-Q3, shootout, vuelta única, sesiones antiguas por era; libres pueden compartirlo) que no sea el de carrera: torre por mejor vuelta con hueco a P1, zona de eliminación y línea de corte, sectores morado/verde/amarillo, estado de cada coche (en boxes, vuelta de salida, lanzada, vuelta de enfriamiento, abortada), reloj de la sesión y bandera a cuadros (vuelta en curso tras el reloj), delta en directo de la vuelta lanzada frente a la mejor propia y a la pole, rótulo de «nueva pole»/«eliminado», neumático y juegos restantes. Con la skill **unslop** y la dirección de DESIGN.md (oro/marino/hueso, Archivo + Chivo Mono, corte a 45°), coherente con HUD-R2 pero reconocible como clasificación. Textos por `texts.js` (RNF-08), contraste (RNF-09), datos en `hud.json` | `components/SessionLive.js`, `tower.js`, `Broadcast*`, `hudLayout.js`, `styles/*`, `texts.js`, `hud.json`, `DESIGN.md` | tests del HUD; capturas 1920 y 1366 en la app |
| **Q-SIM** Simulación de sesiones | (a) **Salida del pit lane** en sesiones: el coche sale del box por la calle de boxes real (como en carrera, `race-pit.json`, `review.pit`) hasta incorporarse a la pista. (b) **Línea de meta**: auditar en todos los circuitos (35 GLB + procedurales) que la cuota 0 del motor y del cronometraje esté en la recta de meta real (junto a la calle de boxes, pórtico/parrilla) en carrera y en sesiones; donde no, corregir el dato (spline/`review` en `tools/assets/assets.config.json`, nunca a mano en `data/splines.json`) — Sepang ya se sabía con la meta en la recta de atrás; buscar los demás con una medida (meta fuera del tramo de la calle de boxes, lejos del pórtico/parrilla pintada) y revisar con render. (c) **Ritmo en la vuelta de salida y en la lanzada**: el coche no debe acelerar y frenar constantemente; vuelta de salida a ritmo de salida estable (calentando, con la separación), lanzada a fondo con la traza física de la era (`physics.js`) igual que en carrera | `engine/sessionSim/*`, `engine/sim/pitLane.js`, `engine/trackData.js`, `engine/venue.js`, `tools/assets/*`, `data/balance/sessions.json` | tests de sesiones; velocidad sin oscilaciones (medida), meta en su recta en todos los circuitos (test), salida de boxes por la calle; capturas en la app |

Los tres en paralelo. Cada paquete: commit en español citando requisitos, fila en §3, tests citados.

## 3. Estado

| Paquete | Estado | Notas |
|---|---|---|
| DRV-ML | Hecho (2026-12-10, `wp/drv-ml`; 7.2 completo sin confirmar) | **Qué**: `overcut/src/main/resources/scripts/driver_model.py` (numpy/scipy, determinista) entrena sobre f1db (1958-2026, 1105 GP, 14.976 duelos de clasificación y 6.411 de carrera) efectos de piloto-temporada sobre los duelos con el compañero (clasificación en % de vuelta en la sesión común más profunda, sin la Q3 con combustible de 2006-2009; carrera en puntuación normal del puesto), con previa entre temporadas (novatos encogidos al campo, paseo aleatorio; s0/rw por validación con la regla de 1 SE), Huber por IRLS y desviación a posteriori; coche con piloto medio y fuerza con la curva del Breakdown; media apilada por regresión logística sobre duelos apartados (clasificación 1,05, carrera 0,67, abandonos propios 0,10). Salidas por piloto y año en los packs 2.2.0 (`ratings.drivers[].model`, esquema): `media`, `pace` (nivel de pilotaje), `tier`, `extractionPct/Sec` ± `extractionSdPct`, `racecraft` y componentes del Breakdown (fuerza del coche, vs compañero y duelos, constancia, llegadas, residuo, índice). Motor: la media es el rating de los pilotos de pack (`packWorld.js`) y la extracción entra en el ritmo de `race.js` (modo rápido, paso a paso vía `car.pace`, clasificación y sesiones vía `qualifyingPaceOf`) centrada en el campo (`engine/drivers/model.js`, `data/balance/driver-model.json` con esquema). UI: panel «Rendimiento real» en la ficha de Pilotos y del Mercado (`DriverModelPanel.js`, textos ES/EN en `texts.js`). **Medido** (`docs/manager/validation/driver-model/report.md`): fuera de muestra (5 pliegues por GP) acierto en duelos de clasificación 0,726 (actual `teammateIndex` 0,703, Breakdown 0,690), de carrera 0,654 (0,631 / 0,629); Spearman del orden de clasificación por GP 0,814 (coche + hueco al compañero 0,784, coche solo 0,724); hacia delante empata (0,600 frente a 0,602). Criterio 7.2: antes 35/38 y 0,918 (informe del 2026-11-30; la ejecución completa de referencia sobre 8763c466 se detuvo antes de acabar); con ratingShare 0,6 y extractionShare 0,5 las 38 temporadas (200 ejecuciones) dieron **33/38, Spearman 0,922** (1998 y 2010 cambiaban de campeón); con el valor fijado, **extractionShare 0,15**, solo siete temporadas de riesgo (1994, 1997, 1998, 2010, 2012, 2013, 2026; 200 ejecuciones): **6/7, Spearman 0,945**; proyectado 35/38 pero **no confirmado en las 38** (ejecución detenida por decisión del usuario). Golden del modo rápido regenerado y hashes 2012/2026 de `raceWorker.hudPit.test.js` re-grabados a propósito; tests de packs, drivers, golden y hudPit en verde. **Desviaciones**: f1db no tiene vueltas de carrera (el ritmo de carrera es el puesto entre clasificados); el Breakdown recalculado no usa la trayectoria carrera a carrera ni la regla «sin ritmo de clasificación antes de 2003»; el rating visible del juego sale de atributos repartidos alrededor de la media (±≈2, `deriveAttributes`); la extracción de un piloto fichado se queda en la de su temporada de pack. `skills.test.js` «aire limpio» elegía coches por índice de la parrilla: ahora toma dos rivales consecutivos. **Abierto**: 7.2 completo (1000 ejecuciones) con extractionShare 0,15; SES-1 (evolución Q 2008-09) y SES-2 (garaje Bahréin) ya fallaban en 8763c466; capturas de la UI en la app |
| Q-HUD | Hecho (2026-12-10, rama `wp/q-hud`, fusionado en c46c00c2) | HUD propio de las sesiones (DESIGN.md §6.6, skill unslop en modo completo: «tenso, exacto, a contrarreloj»; firma: el corte de 45° del logo como pestaña de la línea de corte). `components/qualiModel.js` (puro, solo lee la instantánea del motor de sesiones: variante por formato knockout/final/shootout/vuelta única/sesión abierta/libres, estado de cada coche en garaje/sale/salida/prepara/lanzada/enfría/aborta/entra/calle, luces de sector morado/verde/amarillo de la vuelta en curso y de la recién hecha, **delta en directo** exacto en cada línea de sector y repartido entre líneas con la traza del circuito, a su mejor y a la pole, con el puesto que vale la vuelta, torre con corte y zona de eliminación, plegado que siempre enseña el corte, reloj con tensión y bandera a cuadros con coches en vuelta, banners de pole provisional/mejora/anulada/eliminados, juegos de neumáticos), `components/QualiHud.js` (`QualiTower`, `QualiPlate`, `QualiBanner`, `TyreSets`, `SectorLights`), `styles/qualiHud.css`, `SessionLive.js` (clasificación, shootout y libres usan el HUD nuevo; tarjetas de tanda con el mismo lenguaje y los juegos que quedan), `hud.json quali` con esquema (RNF-07), textos ES/EN (RNF-08). La carrera no cambia. Ningún campo nuevo del motor. Tests: `components/qualiHud.test.js` (26) y las 23 suites del HUD (395/395). Capturas antes/después a 1920×1080 y 1366×768 en `docs/manager/validation/q-hud/`. **Abierto**: shootout no capturado en la app (mismo código que knockout, cubierto por tests); el delta entre líneas depende de que los sectores del motor coincidan con `circuit.sectors`; el rótulo inferior de la carrera tampoco tenía nombre (`airCar.name`), corregido solo en la placa de clasificación. |
| Q-SIM | Hecho (10/12/2026, rama `wp/q-sim`) | Ver §3.3. (a) salida de boxes por la calle real con el perfil del motor; (b) meta movida a la recta de boxes en Sepang, Silverstone 1997-2009 y Spa 1983-2002 (auditoría de los 35 GLB + 88 procedurales); (c) vueltas lentas a ritmo estable y sin saltos al cruzar la línea. Abierto en §3.3.5 |

### 3.3 Q-SIM (10/12/2026)

Requisitos: RF-WKD-01, RF-WKD-02, RF-SIM-01, RF-SIM-12, RF-3D-03, RNF-05, RNF-07, criterio 7.2. Medidas con
`node tools/assets/session_trace.mjs --year Y --round R [--legacy] [--race]` (la Q1 tal como la dibuja la vista, a
60 fps, con el coche del jugador enviado a pista en t = 0; `--legacy` = la vista de antes; `--race` = el mismo coche en
la carrera por pasos, vueltas 2-4) y `node tools/assets/finish_line_audit.mjs` (tabla completa en
`validation/q-sim/finish-line-audit.md`).

#### 3.3.1 (a) Salida del pit lane

**Causa.** El motor de sesiones ya tenía la salida física (`pitLane.garageExitProfile`, límite de la era, cola en el
semáforo), pero la vista de sesiones (`SessionLive.js`) dibujaba con `raceClock.carAt`, la lectura del modo rápido: el
registro entero de la vuelta de salida repartido sobre la traza desde el box. El coche bajaba la calle a la velocidad de
la recta (Baréin 2024: 107 m/s ≈ 385 km/h con límite de 80) y salía a pista a los 6 s, cuando el motor lo incorporaba a
los 26 s; y entre el final de una vuelta y el paso que empieza la siguiente (hasta 0,5 s) la vista lo ponía en el garaje.

**Arreglo.** `engine/sessionSim/session.js sessionPlaceAt` (solo lectura) dice dónde tiene el motor al coche: garaje,
sacándolo (`rollOutSec`), en la calle (metros `s` del perfil de salida o del de entrada hasta su box) o en pista (cuota de
distancia de la vuelta). `components/sessionClock.js sessionCarAt` lo dibuja con la calle de la carrera
(`pitViewPoseAt`, carril rápido/de trabajo `pitLaneSideOffset`) y el garaje frente al box del motor
(`live-view.json session`, esquema). El coche se incorpora donde acaba el perfil (fin de la línea blanca de salida,
`pitLinesFor`), no al final del carril: `state.lane.exitDistance`. Tras una vuelta que no acaba en boxes, hasta que el
paso empieza la siguiente, sigue desde la línea al ritmo y con la forma de la vuelta que viene. En `SessionLive.js` solo
cambia la función que dibuja (dos líneas).

| Baréin 2024, Q1 | Antes | Después |
| --- | --- | --- |
| Velocidad dibujada en la calle (máx.) | 385 km/h (y saltos de 3.000 m/s al salir del garaje) | ≤ límite (80 km/h) en la zona limitada; acelera después de la línea |
| Coche en pista (s tras la orden) | 6,2 | 26,0 (= `trackAt` del motor) |
| Saltos al garaje en cada cruce de línea | 1 por vuelta (hasta 0,5 s) | 0 |

#### 3.3.2 (b) Línea de meta: auditoría y circuitos corregidos

**Medida.** `finish_line_audit.mjs` construye el circuito del motor de las 35 splines y de las 88 versiones de
`layouts.js` y mide: tramo de la calle de boxes que usa el motor (entrada y salida en metros desde la meta), distancia de
la meta a la calle, parrilla pintada / línea de salida (sobre la que cuelga el pórtico, `gantryShareOf`), metros a T1 y
desde la última curva y, con `--geo`, dónde cae el primer punto del trazado real de bacinger ajustado por Procrustes
(solo una pista: en Mónaco empieza a 885 m de la meta). Revisión de cada GLB a ojo sobre la vista cenital de la malla
con la meta, el sentido, los primeros 400 m y la calle de boxes, contra el trazado real (sentido de giro de T1, recta de
los garajes). Ninguna meta quedaba fuera del tramo de la calle (por construcción), pero tres estaban en otra recta:

| Circuito | Antes | Comprobado con | Después | Calle de boxes |
| --- | --- | --- | --- | --- |
| sepang-1 (1999-2026) | Recta de atrás (T14 → horquilla T15); calle «de la malla» bajo la tribuna, a 53 m de la meta | Vista cenital: edificio de garajes junto a la recta principal; T1 a derechas al final de ella; bacinger (ajuste 5 m) empieza 1.078 m más allá de la meta antigua | Recta principal frente al centro de los garajes (`review.startNear`, s = +1.000 m); bacinger a 85 m | La de los garajes, sacada de nuevo de la malla (confianza alta), a 20 m de la meta |
| silverstone-7 (1997-2009) | Salida de Abbey, camino de Bridge | Recta de boxes antigua: Woodcote → Copse (garajes antiguos); en la malla, casillas pintadas y edificio en esa recta | Mitad de Woodcote-Copse (s = +1.900 m) | Sacada de la malla junto a los garajes (antes no había: procedural) |
| spa-francorchamps-2 (1983-2002) | Bajada de La Source a Eau Rouge (donde estaba hasta 1980) | Wikipedia «Circuit de Spa-Francorchamps»: la meta pasa a la recta antes de La Source en 1981 y los boxes de F1 de 1983 están entre la Bus Stop y La Source; en la malla, casillas y boxes en esa recta y la calle de resistencia en la bajada | Mitad de la recta Bus Stop-La Source (s = -562 m) | Procedural (`review.pitProcedural`) hasta revisar la de esa recta; la revisada el 07/12 era la de resistencia (queda nota `pitDescent`) |

El resto (32 GLB y los 88 procedurales, cuyo primer tramo es por convención la recta de meta) tiene la meta en la recta de
boxes. Excepciones revisadas y aceptadas: Silverstone 2010-2026 usa en 2010 la meta del Wing (la de 2011 en adelante;
en 2010 aún era la de Woodcote-Copse: una carrera); varias parrillas pintadas están 120-230 m antes de la meta
(Interlagos, Montreal, Imola, Estambul, Yas Marina): son líneas de salida distintas de la de meta, ya medidas
(start-procedure.md).

**Arreglo en la fuente.** `tools/assets/assets.config.json` (`review.startNear`, `review.finishLine` con la nota, Spa
`pitProcedural`) → `build_assets.py circuits --only <id>` con una caché propia (copia de los ficheros de esos tres
circuitos; la del checkout principal no se toca) → `tools/assets/splice_splines.py` (nuevo: rehace en
`data/splines.json` solo esas splines con `engine_spline`; `build_assets.py splines` reescribiría las 35 desde la caché, y
la de Melbourne no coincide con la versionada). Regenerados para esos tres: `data/circuits/<id>/kerbs.json`
(`extract_kerbs.py`), `road-profile.json` (`road_profile.mjs`), `camera-zones.json` (`camera_zones.mjs`) y sus gradas en
`data/crowd-stands.json` (`build_assets.py crowd --only`). Ningún GLB ni fichero de `public/` cambia (el GLB preparado no
depende de la meta). Carrera y sesiones usan el mismo circuito construido (`venue.circuitFor`): cronometraje, sectores,
parrilla por defecto, pórtico y orden de boxes salen de la nueva meta en los dos.

Vistas antes/después en `validation/q-sim/finish-<id>-before.jpg` (meta en magenta, primeros 400 m en azul, calle en
verde) y `finish-<id>-after-pit.jpg` (vista cenital de la malla con la meta en blanco y la calle del motor).

#### 3.3.3 (c) Ritmo en la vuelta de salida y en la lanzada

**Causa.** Cada vuelta se dibujaba con la traza de la vuelta lanzada (física de la era, `physics.js`) estirada a su
tiempo: una vuelta de salida 1,3 veces más larga frenaba a fondo en cada curva a 0,6 de la velocidad y aceleraba a fondo
al salir, sin tramos estables; y en cada cruce de línea el coche saltaba al garaje y volvía (la guardia de continuidad lo
convertía en un frenazo y un acelerón).

**Arreglo.** `engine/sessionSim/lapShape.js`: las vueltas lentas (`sessions.json laps.shape.kinds`: salida,
enfriamiento, entrada) van a una velocidad de crucero, solo por debajo de ella donde la traza × `cornerShare` es más
lenta, con el crucero resuelto para que la vuelta dure su tiempo; la de salida y la de enfriamiento, desde el vértice de
la última curva, se funden en la traza (cruzan la línea a la velocidad de la lanzada). El registro guarda su forma
(`record.shape`, `shapePrep`); todo lo que leía la traza con la cuota de tiempo de un registro (entrada al pit, salida,
tráfico, alerones, PUSH_PREP, metros a la entrada) pasa por la forma de su vuelta. La lanzada sigue la traza de la era,
como la carrera. Medida de suavidad: `engine/sessionSim/traceMetrics.js` (parte de la distancia a velocidad estable,
|a| medio, cambios acelerar/frenar por km, saltos).

| Q1, coche del jugador (60 fps) | Salida: estable antes → después | Salida: \|a\| (m/s²) | Lanzada: \|a\| antes → después | Carrera por pasos: \|a\| | Saltos por vuelta lanzada |
| --- | --- | --- | --- | --- | --- |
| Baréin 2024 | 18 % → 46 % | 4,1 → 4,1 | 9,1 → 9,1 | 8,6 | 1 → 0 |
| Mónaco 2013 | 14 % → 38 % | 3,9 → 4,0 | 18,5 → 9,5 | 10,2 | 1 (42.000 km/h) → 0 |
| Monza 2008 | 36 % → 47 % | 3,1 → 3,8 | 22,6 → 7,3 | 7,3 | 1 (100.000 km/h) → 0 |
| Interlagos 1995 | 10 % → 32 % | 4,1 → 4,2 | 14,9 → 6,9 | - | 1 → 0 |

(«Estable»: |a| ≤ 1 m/s² con la aceleración centrada en ±0,25 s. La lanzada «antes» incluye el salto al garaje.) La
lanzada queda a 1,00 ± 0,04 de la velocidad de la traza (Baréin) y su |a| a pocos por ciento del de la carrera por pasos.

#### 3.3.4 Tests

`engine/sessionSim/qsim.test.js` (nuevo: salida por la calle con el límite y a su hora en tres eras, sin saltos en
pista, vuelta de salida estable frente a la de antes, lanzada sobre la traza, forma exacta, determinismo al trocear el
tiempo de la vista), `engine/sessionSim/finishLine.test.js` (nuevo: los 35 GLB y las 88 versiones procedurales, calle que
abarca la meta y a ≤ 30 m de ella, meta donde la dejó la auditoría `__fixtures__/finish-lines.json`, parrilla y pórtico en
su recta, mismo circuito en carrera y sesión). Suites (`--testPathPattern "engine/sessionSim|engine/sim/(stepRace|pitLane|
pitEntry|safetyCar|crash|equivalence|orderWatch)|raceGolden|engine/worker|three/liveStartView|components/raceView|
calibratedCircuit|gridMesh|gridPaint|engine/packs|physics|raceClock"`): en verde `qsim`, `finishLine`, `stepSession`,
`sessionWings`, `weekendFlow`, `safetyCar`, `crash`, `equivalence`, `orderWatch`, `raceGolden` (el golden del modo
rápido no cambia: no usa esos tres circuitos), `worker/*`, `liveStartView`, `raceView`, `raceClock*`, `gridMesh`,
`gridPaint`, `packs/*`, `physics`, `calibratedCircuit` (solo; con la máquina cargada su límite de 150 ms da 150,8).
Rojos que ya estaban en 8763c466 (medido en un worktree aparte): `session.test.js` SES-1 evolución y SES-2 «garage ->
track in Bahrain», `pitLane.test.js` PIT-C1 (dos), `pitEntry.test.js` HP-4 Baréin; además `stepRace` RNF-01 (tiempo,
conocido) y `wakePhysics` (rebufo en Monza 2010: ni el motor de carrera ni la spline de Monza cambian aquí).
**SES-8 recalibrado**: con la salida al final de la línea blanca y las vueltas lentas estables, la dispersión Q1→Q2 de
2010-2013 quedaba en 0,393 frente a 0,515 (fuera por 0,002 s): `sessions.json traffic.impeding.lossSec.p75` 0,8 → 1,0 s
(barrido y filas en su `$comment`; error medio 0,027 s frente a 0,058 sin tráfico).

En la app (servidor propio en el puerto 3103, `hudPit.mjs --scenario setup --steps-file
validation/q-sim/steps-q1-run.json`, Baréin 2024, Q1, LEC enviado a pista a ×1 y luego ×4; gancho de desarrollo
`window.__ocDrawTrace` en `Race3D.js` con la posición dibujada del coche enfocado): en la calle 80 km/h de máximo y de
p95 (antes hasta 385), en pista 0 saltos y 0 vueltas al garaje en 117 s de sesión (fin de la vuelta de salida, cruce de
línea y vuelta lanzada), punta dibujada 327 km/h. Capturas `validation/q-sim/after-setup-1920x1080-0*-q1-*.png` (garaje,
salida, calle, vuelta de salida, lanzada). El plano de TV en la calle queda tapado por un muro de la malla (realizador,
fuera de este paquete).

#### 3.3.5 Abierto

- Calle de boxes de Spa 1983-2002 en la recta Bus Stop-La Source (`review.pit`): ahora procedural, cruza La Source.
- Parrillas pintadas sin activar en Silverstone 1997-2009 y Spa 1983-2002 (se ven en las vistas nuevas).
- Sepang: la calle nueva es automática (confianza alta): revisarla a mano (`review.pit`); la de Silverstone 1997-2009,
  confianza baja (sale 28 m tras la meta).
- `cornerShare` (0,8) NV; la vuelta de entrada entra en la calle a velocidad de crucero y el perfil de la calle arranca
  a la de carrera (un escalón de velocidad, sin salto de posición). En el carril de trabajo la posición dibujada oscila
  ±0,15 m por fotograma (rumbo de `pitViewPoseAt` × desplazamiento; también en carrera).
- Validación 7.2 y golden del modo rápido sin repetir (la meta de tres circuitos cambia sectores, parrilla y DRS en
  Malasia 1999-2017, Gran Bretaña 1997-2009 y Bélgica 1983-2002).

### 3.4 Ritmo de las vueltas lanzadas (13/12/2026)

RF-WKD-02/03/05, RF-SIM-01/02/07/10/12/15, RNF-05/07 y SRS §7.2.

En clasificación y en la clasificación del sprint, la IA toma el estilo de `programmes.quali.style`.
El piloto del jugador que recibe la orden «Al límite» usa el mismo perfil. Siguen disponibles
«Normal» y «Sin riesgos». En libres se conservan los perfiles de cada programa.

`qualifyingTraceOf` calcula la velocidad media en los 1,25 s anteriores y posteriores a cada muestra.
La recuperación en un mínimo estrecho llega como máximo al 18 % antes de normalizar la vuelta.
En las chicanes lentas con vértices opuestos dentro de esa ventana conserva ambos mínimos y la
aceleración intermedia. Si ajustar la vuelta a la pole excedería la punta del modelo de potencia
y resistencia, redistribuye el tiempo con un límite progresivo. Los sectores siguen en el mismo sitio.

Para el ataque, el motor multiplica el tiempo base del conjunto coche y piloto por la razón entre
el tiempo integrado de ataque y el de referencia. Los factores de frenada y vértice son parámetros
de simulación. El combustible, los neumáticos, la evolución de pista y las incidencias se contabilizan
aparte. La última curva de preparación, el GPS y el cronometraje comparten el perfil. El coche lento
da prioridad al piloto en vuelta lanzada y puede levantar una sola vez cuando pasa un grupo.

`sessionClock.js` reconstruye los cambios en pasos de tiempo fijos a partir de la distancia recorrida.
Conserva la marcha al volver al gas y evita reducciones innecesarias mientras el motor pueda
recuperar desde la marcha superior. Las rpm y la marcha se pueden consultar en cualquier instante
de la vuelta. Los desarrollos fijos desde 2014 se ajustan a la punta del modelo actual de menor carga.

**Comparación con la versión anterior** · Semilla `test`, seco, Ferrari como equipo del jugador,
primer intento de la primera IA sin tráfico. Vettel en 2013 y Verstappen en 2024. Muestreo de
`sessionCarAt` a 60 Hz. La entrada se mide 55 m antes del primer vértice geométrico, redondeando
su posición al metro. El mínimo se busca entre el inicio y el fin de esa curva. Los cambios se
cuentan en toda la vuelta. Las flechas muestran el valor anterior y el actual.

| Circuito | Entrada (km/h) | Mínimo (km/h y marcha) | Cambios | Vuelta (s) |
|---|---:|---:|---:|---:|
| Baréin 2024 | 149 → 162 | 62,3 en 1.ª → 69,9 en 3.ª | 112 → 58 | 89,982 → 89,379 |
| Hungaroring 2024 | 161 → 176 | 85,5 en 1.ª → 94,4 en 3.ª | 115 → 44 | 76,157 → 75,549 |
| Silverstone 2024 | 235 → 249 | 162,6 en 3.ª → 189,1 en 6.ª | 105 → 42 | 87,135 → 86,507 |
| Monza 2024 | 175 → 192 | 90,8 en 1.ª → 87,5 en 3.ª | 77 → 40 | 80,105 → 79,710 |
| Sepang 2013 | 118 → 126 | 86,4 en 2.ª → 87,2 en 2.ª | 98 → 48 | 97,964 → 97,216 |

El contraste con OpenF1 usa las vueltas de 2024 del archivo `engine/sim/__fixtures__/openf1-powertrain.json`.
En Baréin y Hungría la muestra registra 71 y 95 km/h en tercera. En la primera chicane de Monza
la simulación conserva 88 y 79 km/h en tercera frente a 83 y 73 km/h en segunda en la muestra de Norris.
Son referencias de vueltas concretas. La simulación conserva diferencias por piloto, coche y condiciones.

En las 40 curvas que identifica el juego en esos tres circuitos, el error absoluto medio de velocidad
en el punto más lento pasó del 14,3 % al 11,1 %. La marcha quedó a una posición o menos de la registrada
en 40 de 40 curvas, frente a 23 anteriormente. Cumplen a la vez el margen de una marcha y el 10 % de
velocidad 20 curvas, frente a 9 anteriormente. El ensayo `flying laps against OpenF1 poles` de
`engine/sim/speeds.test.js` alinea las distancias de cada vuelta por el perfil de velocidad completo.
La correspondencia es aproximada cuando no hay un mínimo identificable en la vuelta registrada.

El banco de **carrera** de Shanghái mantiene tres fallos reproducibles en la versión anterior.
Las curvas 9 y 12 de 2024 y la 12 de 2013 quedan por debajo de la velocidad esperada. La punta del
grupo con DRS y rebufo en 2024 excede el margen. La comparación de 2013 usa datos de 2024 escalados.
Los controles siguen activos sin excepciones nuevas.

`engine/sessionSim/vueltaEstilo.test.js` comprueba frenada, vértices, salida, marchas, sectores y punta.
`session.test.js` y `stepSession.test.js` contrastan la evolución entre rondas con f1db y la frecuencia
de amarillas e impedimentos con las mediciones de OpenF1 del repositorio.

### 3.5 Medias de los pilotos coherentes con su temporada (26/12/2026)

RF-STF-02, RF-STF-03, RNF-05, RNF-06, RNF-07. La media salía solo de los duelos con el compañero y el juego la volvía a
sortear al repartirla en seis atributos con un ruido fijo por nombre (Prost 1989: 81,2 en los datos y 77,3 en pantalla;
campeón real fuera de los tres mejores en 14 de 51 temporadas según los datos). Ahora:

- la media suma duelos con el compañero, resultados de la temporada descontando el coche y palmarés reciente
  (`driver_model.py results_scores`, `driver-model.json results`), en escala 72 ± 9;
- el rating del juego es la media exacta; los seis atributos toman su forma de los doce reales (`world.js profileAttributes`);
- los doce atributos comparten esa escala, se encogen hacia el nivel del piloto y no hacia el piloto medio, y en curva y
  frenada cuentan el nivel del compañero (`driver_attributes.py`); guardado v8 con migración que conserva su z;
- salarios: `finance.json driverSalary.ratingSlope` 0,13 → 0,108, el mismo reparto con la escala más ancha.

Campeón real entre los tres mejores en 49 de 51 temporadas (fuera: Vettel 2010, 4.º; Antonelli 2026, 5.º). Los resultados
entran en la media, así que esa cifra comprueba la coherencia, no predice nada.

**Descuento del coche (26/12/2026, packs 2.3.1).** `results.carDiscount` pasa de 0,3 a 0,6: la media reconocía poco lo que un
piloto sacaba de un coche flojo. Alonso 2023 (Aston Martin, fuerza 0,29) sube de 81,7 a 84,5 y pasa del 3.º al 2.º; ningún
piloto se mueve más de 2,9 puntos y la masa salarial queda igual (−0,1 %). A cambio, el campeón real está entre los tres mejores
en 48 de 51 temporadas (fuera: Hamilton 2008, 4.º; Vettel 2010, 5.º; Antonelli 2026, 5.º). Con un descuento de 1 serían ocho
o más las temporadas fuera. Los guardados conservan las medias con las que se crearon. El mercado se
recalibra contra f1db con `market.json retention.mateEdge` 0,07 → 0,08, y la referencia de carreras rápidas se regenera. Efecto
secundario: 2009, con los coches muy igualados, queda con su parrilla 2,8 puntos por encima del centro de la escala (antes 1,4).

**Lluvia (RF-SIM-11).** El agua encogía también la ventaja del piloto (0,6 en mixto y 0,4 en mojado): Senna 1993 sacaba a su
compañero 6,9 puntos de ritmo en seco y 4,5 en mojado. Ahora iguala los coches pero no a los pilotos: la parte del piloto
vale 1,35 veces la de seco, igual en mixto que en mojado (`driver-model.json engine.wetDriver`, NV; `drivers/model.js`,
`race.js mixedAsWet`), y Senna saca 11,1. En carrera, con siete coches de prueba, el efecto es moderado: el agua también
trae paradas, errores y coches de seguridad.

### Dónde retomar

El objetivo pendiente es reducir el error de paso por curva conservando las diferencias de coche,
piloto, época y condiciones. En la rama `wp/overtake-ai`, empezar por el ensayo `flying laps against
OpenF1 poles` y contrastar las curvas medias y rápidas de Hungría, Monza y Baréin con los datos
de `openf1-powertrain.json`. Comprobar la alineación de los vértices antes de tocar los parámetros
de agarre. Repetir después el control de punta y de avance continuo del GPS en el calendario de 2024.
En la comprobación del 13/12 pasaron los 24 trazados en seco, con un rival aislado y muestreo a 60 Hz.

Para el modo carrera, reproducir por separado los tres fallos de Shanghái en `engine/sim/speeds.test.js`
con `PTC1_PRINT=1`. Revisar el emparejamiento con la telemetría y la velocidad con rebufo y DRS.
En el HUD, validar en partida el aviso con los cascos de los participantes durante 15 segundos
reales a ×1 y ×16 y la vista de piloto al cambiar de coche. Se mantiene la duración del vídeo.
La [especificación del VPS](SPEC-VPS-MANAGER.md) sigue pendiente de integración. Para retomar los modelos
consultar el [registro del Atlas](ATLAS-REANUDAR.md).
