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
pases pasos / rápido 0,963 (base 0,967). Pendiente de investigar.
