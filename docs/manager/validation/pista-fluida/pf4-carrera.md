# PF-4 · Carrera fluida y luchas — medidas (11/12/2026, rama `wp/pf-race`)

Requisitos: RF-SIM-01, RF-SIM-06, RF-SIM-07, RF-3D-03, RF-3D-04, RNF-02, RNF-05, RNF-07. Antes = `fc02eaab` (base de la
rama); después = `wp/pf-race`. Herramientas nuevas: `three/drawnFlow.js` + `scripts/overtake/flow.js` (pose dibujada a
60 fps por la misma cadena que Race3D), `engine/sim/liftWatch.js` + `scripts/overtake/lifts.js` (levantadas y frenadas en
recta), `scripts/overtake/passCount.js` (pases por celda), `scripts/overtake/overlaps.js` (cajas solapadas en el motor).

## (a) Saltitos: pose dibujada a 60 fps

Baréin 2024, semillas `flow-1`, `flow-2`, ventana 150-210 s. «Tirón» = fotograma con sacudida > 1500 m/s³ (25 m/s² de
cambio de aceleración en 1/60 s); un coche real no pasa de ≈ 300 m/s³.

| Contexto | Tirones / 1000 fotogramas antes → después | Sacudida p95 (m/s³) antes → después | p99 |
|---|---|---|---|
| Recta | 77,6 → 6,4 | 1718 → 461 | 5439 → 1084 |
| Curva | 83,2 → 10,3 | 2312 → 722 | 10673 → 1520 |
| Lucha | 119,8 → 60,4 | 3512 → 1700 | 21544 → 4545 |
| Peor fotograma | 864 870 m/s³ (paso por la línea) | ≈ 100 000 (lucha, empuje de la pasada) | |

1988 (2 carreras, antes → después, medido antes del último ajuste de la vista): recta 18,6 → 0,6, curva 108,8 → 54,4,
lucha 62,0 → 16,4.

Causas encontradas (por orden de peso):

1. **Vista, `raceClock.easedProgress`**: la cúbica de cada paso usaba como tangentes la velocidad *media* del paso anterior
   reescalada al paso; a los dos lados de cada instantánea la velocidad dibujada era distinta (7,5 m/s en un fotograma al
   empezar a frenar, 45 g). Ahora `quinticThrough`: quíntica C2 por las posiciones del motor con derivadas de tres
   puntos (velocidad y aceleración continuas en cada instantánea); el lateral igual con velocidades de Fritsch-Carlson.
   La vista va un paso por detrás del motor (`LiveRace` `limit`) para tener siempre la instantánea siguiente.
2. **Trazada en decímetros** (`data/splines.json`): escalera de 0,1 m cada 2-3 muestras → bamboleo lateral y de rumbo cada
   0,15 s. `trackData.smoothLine` (gaussiana `race-physics.json lateral.line.smoothMetres` 9 m, recortada al espacio).
3. **Rumbo de la línea central** interpolado linealmente (`trackGeometry.poseAt`): con 3-5 m de desvío el coche saltaba
   0,4 m/s en cada muestra de una curva. Ahora Catmull-Rom, como la posición.
4. **Espacio de los pianos** (`trackData.roomBetween`): el extra del piano se enciende en todo el segmento → hasta 0,7 m
   de lado en un fotograma para un coche que el motor tiene más allá de ese espacio. Mezclarlo a lo largo del segmento
   lo quitaba, pero cambia la colocación del motor (`positionAt`) y dejó 4 fotogramas de coche en la hierba en las
   salidas de `liveStartView.test.js`: retirado, queda abierto (fuente «clamp» de los tirones en lucha).
5. **Paso por la línea**: la vista frenaba el coche en la meta hasta recibir el cruce del historial (300 000 m/s³);
   ahora tolera un paso de recorrido.
6. **Pasada de seguridad** (`viewOverlap.createSafetyPass`): el empuje aparecía y desaparecía de golpe (hasta 1,8 m);
   ahora muelle críticamente amortiguado (`broadcast.json viewSafety.overlap.smoothOmega` 18, `smoothRateMps` 6).
7. **Motor, ritmo por paso** (ver b): el filtro de ritmo quita los escalones de velocidad del propio motor.

Probado y descartado: dejar que la vista use el límite de pista del motor (borde + alcance del piano) en vez del
espacio con pianos: quitaba los tirones de las luchas (63 → 26) pero subía los pases un 47 % en Monza 2022 (los coches
dibujados más fuera dejan pasar la compuerta de cajas dibujadas): retirado.

En la app (puerto 3114, Baréin 2024, coche seguido, ≈ 1450 fotogramas, `window.__ocDrawTrace`): 0 fotogramas con
sacudida > 1500 m/s³, 2 con aceleración > 80 m/s². 187 fotogramas con el reloj parado: el motor no llegaba (máquina con
tres baterías de pruebas a la vez; Chromium sin GPU a ≈ 11 fps). Capturas `after-onboard-*.jpg`.

## (b) Minifrenadas en recta

Baréin 2024, 2 carreras × 8 vueltas, recta = celdas a fondo de la traza (`fullBin`).

| | Antes | Después |
|---|---|---|
| Rectas con levantada (> 2 m/s² de deceleración sin que la traza frene) | 29,7 % | 13,3 % |
| Rectas con frenada (más que el arrastre y el freno motor) | 7,7 % | 2,4 % |
| Deceleración p90 / máx. | 54 / 72 m/s² | 22 / 60 m/s² |
| Causa de las frenadas | sin etiqueta (escalones del ritmo) ≈ 60 %, coste de maniobra a 0,8 ≈ 33 %, tráfico | aire sucio del de delante (filtrado) 90 %, tráfico |

Causas: (1) **coste de maniobra** (`duel.tactics.costs`, cubrir, dive, lado a lado) cobrado como levantada a 0,8 en el
mismo paso, en plena recta antes de frenar → ahora se paga fuera del gas a fondo (`trace.pace.costOffThrottle`);
(2) **ritmo a escalones**: bandas del presupuesto que cambian en el borde de cada curva (una curva a fondo, T3 de Baréin,
contaba como curva), aire sucio muestra a muestra, banderas azules, fin del rebufo → filtro de ritmo de dos etapas
(`trace.pace.filterSec` 0,35 s, conserva la media) y curvas a fondo como recta para el ritmo (`trackTables.sensStep`;
`sens` no cambia: lo leen el combustible y la pérdida de boxes del modo rápido); (3) el ataque de un intento subía la
velocidad del atacante hasta un 25 % en un paso (`claimMult`) → `claim.edgeAccel` 6 m/s².

Probado y descartado: quitar el aire sucio donde la traza va a fondo (`trace.pace.dirtyOffThrottle`, queda en `false`):
bajaba las levantadas al 5,4 % y las frenadas al 0,6 % pero subía los pases un 40 % en Baréin (quitaba la pérdida de
seguir calibrada en `wake.physics`). Probado y descartado: acercamiento suave al tope de tráfico (Gipps): el de detrás
levantaba con el de delante frenando 100 m más adelante (34 % de rectas con levantada).

## (c) Luchas

- El ataque ya no salta: `claim.edgeAccel` (la ventaja hacia el solape se gana a 6 m/s² sobre la velocidad propia).
- Tirones de lucha a la mitad (119,8 → 60,4 por 1000 fotogramas) por (a).
- `lateral.smooth.test.js` (Baréin 2024, rojo en la base) pasa.
- Ruedas fuera de pista (`trackLimits.test.js`, rojo en la base con 10): las de ahora (28 en 2 carreras de Baréin) son
  todas de coches en un episodio de INC-1 (`crash.off`, deslizando fuera); ninguna de un coche en lucha (regla
  [[kerbs-in-fight]] intacta).
- Cajas solapadas en el motor (`lateral.test.js` SIM-2, rojo en la base): las 7 de 6 carreras de 2024 son todas con un
  coche en un episodio de INC-1 (fuera de control, `crash.off`): la desviación (4) conocida de INCIDENTS §8, no de las
  luchas.
- Dive T4 de Baréin (`tactics.dive.test.js`): intentos 16/15, curva ganada 6/16 con el planificador frente a 4/16 sin él
  (base 12/3): el atacante ya no salta un 25 % de golpe.

Pases por carrera (16 carreras, semillas `pc-*`, antes → después; error típico ≈ 7-9 %):

| Celda | Antes | Después | Cociente |
|---|---|---|---|
| Baréin 2024 | 54,4 | 52,6 | 0,97 |
| Monza 2022 | 49,6 | 52,5 | 1,06 |
| Monza 2010 | 40,9 | 48,1 | 1,17 |
| 1988 (primer GP) | 59,1 | 56,1 | 0,95 |
| 2005 (primer GP) | 32,8 | 33,4 | 1,02 |

Monza 2010 queda fuera de ±10 %: lo mueve `costOffThrottle` (12 carreras: 41,8 con él apagado frente a 42,9 de la
base). El defensor que cubre paga su coste en la frenada en vez de en la recta, justo donde se decide el intento.
Pendiente: recalibrar `duel.tactics.classes.cellFactor` con `scripts/measureOverlap.js --compare --write --residual`
(OVERTAKE-AI §10.6).

## Pruebas (selección, 11/12/2026)

En verde: `raceGolden` (modo rápido idéntico), `equivalence` (SRS 4.2), `raceClock` (+2 de PF-4), `raceClockIncidents`, `drawnFlow` (nuevo),
`paceFlow` (nuevo), `lateral.smooth` (rojo en la base), `tactics.dive`, `liveStartView`, `raceWorker`,
`raceWorker.hudPit` (hashes regrabados a propósito), `crash`, `wakePhysics`, `physics`, `circuits`, `viewOverlap*`.
Rojos que ya estaban en la base: `stepRace` RNF-01 (tiempo), `trackLimits` (coches en episodio INC-1), `tactics.scaffold`
OVT-0 (hashes con banderas apagadas), `speeds` PT-2/PT-C1, `lateral`/`lateral1988` SIM-2 (los solapes son de coches en episodio INC-1), `duelGeometry` SIM-C2 (2 de los 4 de la base pasan ahora),
`tactics.defence`. Nuevo rojo: `orderWatch` (Baréin 2024, 32 carreras): 2 cambios de orden sin duelo (`gs5-21`, `gs5-31`,
parejas a 0,4 m y 0,01 m con un tercero en duelo) y 2 pases contados con el atacante muy detrás (`gs5-7`, `gs5-27`);
pases pasos / rápido 0,963 (base 0,967). Resuelto en la segunda ronda (abajo).

## Segunda ronda (11/12/2026, tras fusionar PF-3 de `wp/overtake-ai` 58c6fbdc)

**Fusión**: sin conflictos de código (solo la tabla §3); la quíntica, la vista un paso por detrás y el muestreo del SC por
fotograma (`scSample`, `liveSafetyCarAt`) conviven. `safetyCar`, `hud5`, `raceClock`, `drawnFlow`, `raceWorker.hudPit`
(sin regrabar) y `raceGolden` en verde.

**`orderWatch`** (rojo de la primera ronda):
- `gs5-21`, `gs5-31`: tres de frente. Un coche que sube al lado del de delante (A1, «hasta la par, nunca más allá») pasaba
  al coche que iba a la par de ese (más lento, fuera de la trazada, en duelo con el de en medio) sin duelo propio: el tope
  «a la par» solo miraba al coche inmediatamente delante. Ahora también hasta la par del siguiente (`stepRace.js advance`).
- `gs5-7`, `gs5-27`: el atacante hizo un trompo (episodio INC-1) entre el pase y su línea de cronometraje, 26 s después; el
  vigilante ya descontaba un coche *en* el episodio en `confirmedAt` pero no uno que había vuelto. Ahora descarta la
  confirmación si cualquiera de los dos tuvo un incidente entre medias (`orderWatch.js`).

**Costes de maniobra y Monza 2010**: pagados solo fuera del gas a fondo pasaban el coste del defensor al ataque (Monza 2010
1,17 de antes). Probado pagarlos también en la salida (a 0,95 de la velocidad, gas más suave y más largo): Monza 2010 y
Baréin dentro de ±10 %, pero el pasado contraatacaba y volvía a pasar en las mismas dos vueltas tres veces más a menudo
(`orderWatch` VIEW-09: 13 parejas con 3 cambios en 2 vueltas frente a 4 de la base, `scripts/overtake/repass.js`).
Retirado: los costes siguen fuera del gas a fondo, y Monza 2010 se recalibra en su propia fila de era
(`duel.tactics.eras[2010].stepScaleFactor` 1,512 → 0,9, la palanca de OVERTAKE-AI §4.5; solo 2010): 40,0 pases por carrera
frente a 40,9 de la base (0,98), con 4 parejas de repase como la base.

**Tirones en lucha por el piano**: la vista dibuja línea + lateral dentro del límite de pista del motor (`lineAt(…,
trackLimit)` solo desde `three/racingLine.js`; la colocación del motor, `positionAt`, sigue con el espacio con pianos):
la fuente «clamp» de los tirones en lucha pasa de 6,9 a 0,2 por 1000 fotogramas. El total en lucha depende mucho de las
luchas de cada carrera: 26-55 por 1000 fotogramas en Baréin 2024 (semilla `flow-1` 29, las dos semillas juntas 55; antes
de PF-4 120); recta 6,3, curva 9,8. Lo que queda: el lateral del motor en la pelea (16,5), la trazada en curva (11) y la
pasada de seguridad (8,7).

**Luchas** (`scripts/overtake/smooth.js`, Baréin 2024, 4 carreras × 12 vueltas, base → ahora): zigzags 3,12 → 2,43 por
minuto de lucha, sacudida lateral p95 90 → 76 m/s³, objetivos deshechos 1,78 → 1,16, inversiones a la par 0,38 → 0,34
por segundo (topes `lateral.smooth.limits`: 3 / 120 / 1,5 / 0,6).


**Consolidar el pase a la par en el vértice** (petición del usuario, transmitida el 11/12: mantener toda la complejidad de
OVERTAKE-AI y que un pase con el atacante a la par o algo por delante en el vértice se pueda completar; el defensor puede
seguir peleando). Por qué era imposible: (1) un intento que la tirada daba por defendido pero que llegaba al vértice a la
par o delante terminaba allí («look») con el atacante echándose atrás desde delante, y después los topes del tráfico (sin
duelo) le mantenían detrás; (2) un reclamo a la par sin dueño por las reglas FIA (por dentro entre 0,3 y 0,7 largos, por
fuera hasta el morro con morro) solo podía convertirse en `SIDE_BY_SIDE`, que se resuelve a la salida con recta o tras
`sbs.maxCorners`. Ahora (`duel.js apexCheck`, `race-physics.json duel.tactics.claim.consolidate`): un reclamo con 0,6
largos o más de solape en el vértice sin dueño FIA se queda la curva con probabilidad `chance` 0,55 + `perLength` 0,4 por
largo (tirada del flujo tactics), × `outsideNextFactor` 0,5 si el defensor va por fuera con la curva siguiente cerca y al
otro lado (tendrá el interior de esa); si no, lado a lado como antes. El intento defendido por la tirada que llega a la
par o delante ya no se echa atrás: sigue lado a lado hasta la curva siguiente, donde `SIDE_BY_SIDE` lo puede resolver en
pase (`heldShare`, completarlo ya en el vértice, queda en 0: con 0,25 los pases de 1988 subían un 15 %). Con la curva suya,
a la salida basta con que su morro siga a la altura del defensor (`exitOverlap` 0). Contraataque (D8, D8b), repase y lado a
lado siguen. Baréin 2024, 6 carreras, reclamos con 0,6-1,25 largos de solape en el vértice: antes 15 pases de 44 (34 %),
21 lado a lado, 8 defendidos; ahora 39 de 79 en el mismo vértice (49 %; 8 consolidados), 35 lado a lado (que siguen a la
curva siguiente), 5 defendidos. Prueba `tactics.consolidate.test.js` (más del 35 % y menos del 95 % ya en el vértice).
Pases por carrera (16 carreras, después / antes de PF-4): Baréin 2024 0,99, Monza 2022 1,11, Monza 2010 1,11, 1988 1,03,
2005 1,01 (error típico de cada celda ≈ 8 %). `orderWatch` y `tactics.dive` en verde.
La coreografía visual (frenar los dos tarde a la par, dive que cierra la puerta, por fuera completando a la salida) usa la
mecánica de OVT-1/2/3 que ya había (`sbsBrakingStep`, `diveStep`, `claimOwner`); PF-4 no añade otra.

Pruebas de la segunda ronda: `orderWatch` (0 cambios sin causa), `tactics.dive` (15/14 intentos, 10/3 curvas ganadas con /
sin planificador), `paceFlow`, `drawnFlow`, `raceGolden`, `raceClock`, `safetyCar`, `hud5`, `raceWorker`,
`raceWorker.hudPit` (hashes de la primera ronda, sin regrabar) en verde. Rojos heredados: `liveStartView` Monza 2013
(desvío de rumbo 96-99°, ya en `wp/overtake-ai` 58c6fbdc con PF-3), `wakePhysics` Monza 2010 (rebufo 3,96 > 4 km/h, de
los conocidos), los de la primera ronda.


**Celdas de OVERTAKE-AI §10.6** (`scripts/measureOverlap.js`, 48 carreras por celda, pases por carrera del modo por pasos
de `wp/pf-race` frente a `wp/overtake-ai` 58c6fbdc con las mismas semillas): antes de recalibrar, 7 de 23 celdas fuera de
±10 % (urbanas 2022, 2026, 1998-2008, 2009-16, 2023-25 entre 0,73 y 0,89; potencia y equilibrado 2022 1,14 y 1,12).
`duel.tactics.classes.cellFactor` movido en esas celdas por (antes / después)^2 (la ganancia 2 de §10.6), dos pasadas:
urbano 2022 0,166 → 0,21 (0,91), urbano 2026 0,612 → 0,771 (0,95), urbano 2009-16 0,329 → 0,459 (0,95), urbano 2023-25
0,176 → 0,268 (0,92), potencia 2022 0,007 → 0,006 (1,07), equilibrado 2022 0,091 → 0,055 (1,08), equilibrado 1976-82
0,045 → 0,037 (1,07), potencia 1976-82 0,093 → 0,044 (1,13 en la última medida, con el factor ya bajado otra vez).
Urbano 1998-2008 queda en 0,79 con el factor en su tope 3 (ya estaba en el tope en §10.6).

## Tercera ronda (12/12/2026): «imposible adelantar por dentro en la frenada»

Prueba del usuario (11/12, Albert Park 2012, Rosberg por dentro de Vettel en la frenada; coches dibujados uno dentro del
otro). Fusionados antes `wp/overtake-ai` 9248f876 y luego 8e7f67e6 (PF-1).

**Causa, medida** (`scripts/overtake/inside.js`, `insideScenario.js`; Albert Park 2012, T3 a derechas, 136 m de frenada):
el intento defendido por la tirada pero con solape es un *look*: va a su solape (`claimMult`) y solo se retira cuando el
vértice dice de quién es la curva. Pero su duelo acababa por tiempo (`duelUntil` = `passMaxSeconds`/2 = 3 s desde el punto
de ataque), a mitad de una frenada larga: el atacante frenaba en su punto y llegaba al vértice por detrás. Traza de un
caso: a la par (solape 1,0, sujeto a la altura por LEVEL) hasta 1-2 pasos antes del giro, el duelo acaba, solape en el
vértice -0,28, curva del defensor. 4 carreras: 566 de 595 reclamos por dentro juzgados en el vértice eran «defendidos».
Otros frenos medidos, secundarios: el coche al que están pasando no puede lanzar su propio dive (`busyDefending`, 138 de
145 esperas), el tope LEVEL en frenada a la par (28 % de los pasos), los enfriamientos.

**Arreglo** (sin quitar ninguna táctica): `stepRace.js settleDuels` no acaba por tiempo un look cuyo reclamo va camino del
vértice (tope `race-physics.json duel.tactics.claim.lookUntilApexSec` 4 s); `claim.consolidate.heldShare` 0 → 0,25 (el
intento defendido que llega a la par al vértice completa el pase con un cuarto de la probabilidad de consolidación; con
0,5 Monza 2022 subía un 28 %). Probado y retirado por no aportar: cajas en vez de `minGapMetres` para el reclamo, geometría
del dive en el punto de ataque, dejar luchar al coche que está siendo pasado, soltar al retenido.

**Prueba de escenario** `tactics.insideDive.test.js`: T3 de Albert Park 2012, el de detrás con el morro en la rueda trasera
y por el interior, 24 semillas × 2 huecos: lo intenta en 38 de 48 y gana la curva en 25 (antes del arreglo 6), no siempre.
Reclamos por dentro juzgados en el vértice (4 carreras): pases 28 → 41.

**Avería encontrada de paso** (INC-1, `crash.js`): un coche que se para fuera de pista en WIDE_BACK (vs = vy = 0) no volvía
nunca y la carrera no terminaba (2012 pc-4: 85.000 pasos); ahora pasa a DRIVE tras `rejoin.maxEpisodeSec`, como SLIDE.

**Coches dibujados uno dentro del otro**: en el motor no hay solapes de cajas en lucha (2012, 4 carreras: 3 pasos-pareja,
episodios de choque y uno neutralizado). En la app (puerto 3114, Albert Park 2012, tras la salida, ≈ 3500 fotogramas) la
vista sí: 142 fotogramas con dos coches cruzándose a 2,5-4 m (p. ej. el pase de Rosberg a Glock). Causa: el muelle de la
pasada de seguridad de la primera ronda (`smoothRateMps` 6 m/s) debía el empuje; con el empuje inmediato, 0. Ahora el
muelle nunca debe más de `broadcast.json viewSafety.overlap.maxOwedMetres` 0,05 m. Capturas en `r3/` (`r3b-` antes,
`r3c-` con el empuje inmediato, `r3d-` con el arreglo). En la pasada `r3d-` (otra carrera) quedan 235 fotogramas de 3619,
todos con un coche que no está en la pasada de seguridad: Grosjean, abandonado en la primera vuelta y dibujado en pista
(Glock, Pic y De la Rosa lo atraviesan a 2-4 m con lateral 0), y una pareja De la Rosa-Petrov sin explicar. **Abierto**
(INC-1/vista): el coche retirado dibujado sobre la trazada.

**Pases por carrera** (16 carreras, después / antes, frente a 8e7f67e6 con las mismas semillas): Baréin 2024 1,11,
Monza 2022 1,22, Monza 2010 1,05, 1988 1,16, 2005 0,97, Mónaco 2016 1,02, 2019 1,11, Albert Park 2012 1,08 (error típico
de cada cociente ≈ 8-10 %). Cuatro celdas por encima de +10 %: son los pases por dentro que antes eran imposibles.
`classes.cellFactor` apenas los mueve (potencia 2022 0,006 → 0,0037 y equilibrado 1983-97 0,162 → 0,093 solo bajaban
Monza 2022 1,28 → 1,25 y 1988 1,32 → 1,27: el pase se decide ahora en el vértice, no en la tirada de ejecución), ni
`consolidate.chance` 0,4: se dejan sin tocar. Decisión del coordinador (12/12): se aceptan por ahora. **Abierto** (tarea aparte):
recalibrar las 23 celdas contra la tirada del vértice.

Pruebas: `orderWatch`, `tactics.consolidate` (42 en la banda, 18 pases), `tactics.insideDive`, `tactics.dive`,
`tactics.scaffold`, `raceGolden` (idéntico), `equivalence`, `drawnFlow`, `paceFlow`, `raceWorker`, `crash`, en verde;
`raceWorker.hudPit` 2012 y 2026 regrabados a propósito (2024 igual).
