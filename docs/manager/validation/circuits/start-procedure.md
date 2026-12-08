# Procedimiento de salida: coches que no se atraviesan, parrilla en sus casillas y plano frontal (2026-12-08)

Requisitos: RF-3D-03, RF-3D-04, RF-SIM-01, RF-SIM-10, RNF-05, RNF-07, criterio 7.2. Rama `wp/start-procedure`.

Petición del usuario (2026-12-08): (1) captura de Albert Park 2013, vuelta 1, entrada de T1, cámara de TV, a las
19:35 (antes de fusionar f8ba7461): el pelotón dibujado de 5-6 en fondo, coches metidos unos en otros y varios en la
hierba por fuera; (2) todos los coches en sus casillas pintadas en cada circuito con parrilla en la malla, con la pole
en su lado; (3) el plano de la salida, desde las luces hasta el apagado, fijo al final de la recta y con tele: el
pórtico arriba y la primera fila debajo.

## 1. Coches que se atraviesan en la primera curva

### Medida

`three/liveViewWatch.js` (test `three/liveStartView.test.js`) repite sin navegador lo que hace la vista: el protocolo
del worker (`engine/worker/raceSession.js` con `preStart`, `raceClient.js` mirror), `raceClock.liveCarAt` a 60
fotogramas por segundo de carrera (progreso Hermite, lateral monótono, casilla hasta el primer paso), la guardia de
continuidad, la trazada (`onRacingLine`), el giro dibujado (Race3D: hacia la dirección del movimiento, suavizado) y la
pasada de seguridad (`three/viewOverlap.js`). En cada fotograma mide las cajas de la era donde se dibujan: parejas
que se meten más de la tolerancia de la pasada (0,05 m), antes y después de la pasada, con el rumbo de la carretera y
con el giro dibujado; el ángulo entre el giro dibujado y la carretera; los coches dibujados fuera de la raya pintada
(el centro, y el coche entero: hierba). 16 semillas (`st1`-`st16`) × 4 carreras, primer minuto de carrera.

`START_VIEW_SEEDS=16 START_VIEW_TABLE=1` (después) y además `START_VIEW_LEGACY=1` (antes: la vista como dibujaba
hasta esta rama, sobre los mismos datos y motor):

| Carrera | Antes: solapes en pantalla (pareja·fotograma) / máx (m) | Antes: giro − carretera máx | Antes: coches en la hierba / máx fuera (m) | Después: solapes en pantalla | Después: giro − carretera máx | Después: en la hierba |
| --- | --- | --- | --- | --- | --- | --- |
| Melbourne 2013 | 7.531 / 1,92 | 102,4° | 2 / 0,90 | 0 | 9,5° | 0 |
| Baréin 2024 | 13.377 / 2,50 | 103,6° | 22 / 1,24 | 0 | 22,9° | 0 |
| Mónaco 2013 | 5.312 / 1,65 | 101,0° | 38 / 2,52 | 0 | 10,1° | 0 |
| Monza 2013 | 16.474 / 2,17 | 97,9° | 32 / 1,15 | 0 | 12,1° | 0 |

(«En la hierba»: coche·fotograma con el centro más de media anchura fuera de la raya pintada; antes de la pasada eran
0 en todos: los ponía la pasada. «Lado a lado» máximo 6-10 coches en un largo de coche a lo largo de la vuelta, igual
antes y después: es el motor en la arrancada, no la vista.)

Antes de f8ba7461 (la vista en c6db04a6 con el módulo entero de esa revisión, 4 semillas): 1.488 / 4.163 / 1.544 /
5.769 parejas solapadas en pantalla, giros de 96-104° y 7-17 coches en la hierba. **f8ba7461 no lo arreglaba**: la
captura limpia con el código actual fue suerte de semilla; con la vista de antes y los datos de hoy sigue habiendo
miles de solapes (tabla).

### Causa

1. **El giro dibujado.** Race3D gira cada coche hacia su dirección de movimiento (`atan2` de lo que se movió). El
   motor (`engine/sim/lateral.js`) mueve el lateral a su ritmo (`maxRate`) aunque el coche vaya casi parado: en el
   atasco de T1 (un coche que frena a 0-5 m/s detrás de otro) y al salir de la casilla, coches a 0-5 m/s hacia delante
   y 3-7 m/s de lado. El coche se dibujaba girado 60-104° (de lado) y su caja barría a los vecinos: son los coches
   metidos unos en otros de la captura. En las cajas del motor no hay solape (lo comprobado: 0 en `sim.P/sim.lat`).
2. **La pasada de seguridad probaba otras cajas.** `overlapPass` recibía el rumbo de la carretera, no el giro con el
   que se dibuja el coche: no veía esos solapes.
3. **La pasada empujaba a la hierba.** Sus empujones de lado (hasta 2,5 m por fotograma) no miraban el borde: los
   coches en la hierba por fuera de la captura (antes de la pasada, 0).

Además hay solapes antes de la pasada con el rumbo de la carretera (2.700-6.600 parejas·fotograma, hasta 3,3 m en
Mónaco): el motor separa las cajas en su marco (a lo largo de la línea central, de lado) y la vista las dibuja sobre la
trazada; en curvas cerradas no es lo mismo (ya documentado en `viewOverlap2024.test.js`). La pasada los corrige todos.

### Arreglo (en la vista; el motor no cambia)

- `three/drawnYaw.js drawnYawTarget`: el giro sigue al movimiento, pero en pista nunca a más de
  `broadcast.json viewSafety.yaw.maxSlipDeg` (6°) del rumbo de la trazada en la pose; en el pit lane y aparcado como
  antes. Race3D lo usa.
- La pasada recibe el giro dibujado y, por coche, el sitio de la carretera (`engine/trackData.js roadRoomAt`, los
  mismos límites con los que `lineAt` sujeta la trazada: media anchura menos el margen, o el piano con una rueda en
  pista): un empujón de lado nunca saca el centro de ahí; lo que la carretera no da, el coche lo recupera retrocediendo
  (hasta tres largos y, si nada queda libre, el sitio que menos se mete).
- Abierto (motor): el lateral sin límite ligado a la velocidad hacia delante deja coches que se deslizan de lado casi
  parados (ahora sin girarse); y un coche que en el atasco pasa a v = 0 durante un paso. Para el carril SIM.

## 2. Parrilla en sus casillas pintadas

### Medida

`node tools/assets/grid_slots.mjs`: para cada spline con parrilla (`data/splines.json grid`), la casilla k pintada en
el mundo sobre la spline de 2 m en la que se midió (raya delantera a `poleM − k·slotPitchM`, centro del coche
`carToFrontLineM` detrás, columna sobre su normal) frente a dónde dibuja la vista al coche que sale k+1-ésimo
(`gridSlotOf` + `positionAt`). Error máximo a lo largo / a lo ancho en las 26 primeras casillas; tolerancia
`race-sim.json grid.slotTolerance` (1,0 m / 0,75 m). `engine/gridPaint.test.js` comprueba lo mismo sobre los datos
versionados (los puntos sin suavizar de `splines.json`).

| Spline | Antes: máx a lo largo / a lo ancho (m) | 26 dentro | Después | 26 dentro | Pole | Lado bien |
| --- | --- | --- | --- | --- | --- | --- |
| monza-7 | 1,38 / +11,45 | NO | 0,18 / −0,10 | sí | izquierda | sí |
| interlagos-2 | 2,35 / −0,34 | NO | 0,09 / −0,15 | sí | derecha | sí |
| montreal-6 | 1,09 / −5,87 | NO | 0,25 / +0,05 | sí | izquierda | sí |
| monaco-6 | 4,67 / −2,83 | NO | 0,10 / +0,08 | sí | derecha | sí |
| silverstone-8 | 1,30 / +0,08 | NO | 0,07 / +0,05 | sí | izquierda | sí |
| catalunya-6 | 0,56 / −0,12 | sí | 0,08 / +0,06 | sí | izquierda | sí |
| melbourne-1 | 1,48 / −0,02 | NO | 0,05 / +0,05 | sí | izquierda | sí |
| austin-1 | 1,77 / −0,04 | NO | 0,06 / −0,05 | sí | derecha | sí |
| yas-marina-1 | 3,26 / +0,05 | NO | 0,05 / +0,05 | sí | derecha | sí |
| yas-marina-2 | 1,33 / −0,13 | NO | 0,12 / −0,04 | sí | derecha | sí |
| marina-bay-1 | sin parrilla (por defecto) | - | 0,06 / −0,06 | sí | derecha | sí |
| istanbul-1 | 3,49 / −1,71 | NO | 0,44 / −0,05 | sí | izquierda | sí |
| yeongam-1 | 0,77 / +0,03 | sí | 0,11 / −0,06 | sí | derecha | sí |
| valencia-1 | 2,01 / +0,15 | NO | 0,10 / −0,05 | sí | izquierda | sí |
| spielberg-3 | 0,31 / −0,03 | sí | 0,09 / +0,05 | sí | izquierda | sí |
| hockenheimring-4 | 1,57 / +0,47 | NO | 0,13 / +0,11 | sí | derecha | sí |
| imola-3 | 2,23 / −8,09 | NO | 0,42 / +0,22 | sí | izquierda | sí |

Antes 3 de 16 parrillas con las 26 casillas dentro; después 17 de 17. La pole estaba ya en su lado en todas.

### Causas y arreglo

1. **A lo ancho (Monza, Imola, Montreal, Mónaco).** La spline del motor va por un lado de la recta y la anchura medida
   (wl/wr) no llegaba a las casillas: `fitColumns` desplazaba las columnas 2,8-11,4 m. Ahora `build_assets.py
   grid_room` (etapa `gridroom`, parámetros `assets.config.json trackData.gridRoom`) ensancha wl/wr en el tramo de las
   26 casillas lo justo para que cada columna quepa en el sitio del motor (más 1,0 m de holgura por la diferencia entre
   la línea suavizada y la medida), con rampas de 60 m; nunca estrecha y la trazada no cambia. 14 splines cambian
   (Monza +11,4 m a la izquierda, Imola +6,8, Montreal +5,8, Marina Bay +3,6, Mónaco +2,6; el resto, unos decímetros).
2. **A lo largo (todas).** Los metros pintados se pasaban al circuito del motor multiplicando por la razón de las dos
   longitudes, y las dos curvas difieren un 0,2-1,5 % de forma desigual: hasta 4,7 m (Mónaco). `engine/trackData.js
   engineMetresOf` los lleva por el índice de los puntos (el punto i del motor es el de i·6 m de la spline) con la vuelta
   medida como la mide `extract_grid.py` (el segmento de cierre: `splines.json lengthM` deja fuera 1,8-2,1 m y una
   parrilla detrás de la meta caía desplazada eso).
3. **La línea central suavizada.** `venue.circuitFor` suaviza los puntos en su sitio: junto a la meta (segmento de
   cierre corto) la línea se mueve ~1,4 m y en Imola y Estambul 1,4-1,7 m a lo ancho. `paintedOnEngine` proyecta cada
   casilla pintada sobre la línea del motor (metro y desplazamiento lateral propios); `gridSlotOf` usa la casilla de
   cada posición (`gridOf().slots`, `race-sim.json grid.maxSlots`) y el desplazamiento de la trazada sin recortar.
4. El golden del modo rápido no cambia (el modo rápido no usa la parrilla ni wl/wr).

### 2.ª pasada: la vista movía 2,3 m a la derecha a todos menos a la pole (2026-12-08, 21:37)

El usuario vio, con lo anterior ya en su app, los coches aún fuera de las casillas. `grid_slots.mjs` y
`gridPaint.test.js` medían la posición del **motor** (`gridSlotOf` + `positionAt`), que sí estaba en la casilla. Mirado
desde arriba en la app (cámara de depuración solo en desarrollo, `window.__ocDebugCam`, carrera en pausa con el GLB
cargado: `grid-before-melbourne-2013/`), cada coche salvo la pole estaba ~2,3 m a la derecha de su casilla, las dos
columnas por igual: la columna derecha contra el muro.

Causa: `Race3D.js` aparta de la estela del coche de delante, en la repetición del modo rápido, a todo coche sin lateral
propio (`pose.lateral` indefinido) que vaya a menos de `viewSafety.quickReplay.wakeMetres` (9 m), `pullOutMetres`
(2,3 m) hacia el lado con más pista. Antes de las luces la carrera por pasos dibuja a todos desde su casilla
(`raceClock.carAt` → `gridPose`), sin lateral y a 8 m del de delante: el apartado se aplicaba a toda la parrilla.
Arreglo: `three/viewOverlap.js wakePullOuts` (puro, lo usa Race3D) no aparta nunca a un coche en su casilla, aparcado, en
el garaje, en el pit lane o parado, ni a uno detrás de ellos. La comprobación nueva de `engine/gridPaint.test.js` sigue
la cadena de la vista (carAt → onRacingLine → wakePullOuts → x − sin h · lateral) contra la casilla pintada y, con el
código anterior, falla con «2,30 m across» en todas las parrillas.

Capturas desde arriba (40 m, 26° de campo, arriba = sentido de la carrera): `grid-before-melbourne-2013/` (antes) y
`grid-after-melbourne-2013/`, `grid-after-interlagos-1995/`, `grid-after-bahrain-2006/` (después; `top-front` las cuatro
primeras posiciones, `top-mid` la 9-12, `top-back` la 17-20). Baréin 2006 no tiene parrilla pintada medida (por defecto).

### Parrillas que no estaban activadas

- **Marina Bay**: activada. La «duda» (dos filas a distinta altura lateral) era el escalonado normal; `extract_grid.py`
  cortaba la cadena en +11 m porque la spline tuerce ~1 m en +17 m. En dos tramos y revisado en el recorte: 26 casillas,
  pole a la derecha en +99,3 m, columnas 7,5 / 1,2 m.
- **Barcelona 2007-2020** (catalunya-4): renderizada de nuevo (antes fallaba): la recta no tiene casillas pintadas.
- **Jerez**: las «columnas» a −14/−9 m eran los cheurones de la escapatoria. **Hockenheim 1982-91**: una carretera de
  servicio con un rectángulo. **Suzuka 1987-2002**: un objeto blanco sobre la recta. **Monza 1976-99, Jeddah,
  Indianápolis**: sin cadena de casillas. Todas marcadas `status: none` en `review.grid` con la nota: parrilla por
  defecto (`race-sim.json grid`).
- **Magny-Cours** sigue sin activar: la malla tiene dos superficies superpuestas en la recta (grid-height.md §4).
- **Spa 2007-2021** (spa-francorchamps-4) tiene casillas, pero su spline se sale de la recta tras la Bus Stop
  (revisión del 29/11): sin activar hasta rehacer la spline.

## 3. Plano de la salida: frontal desde el final de la recta

`broadcast.json sequences.start` abre ahora con `startEnd` (antes `startFront`, junto al pórtico mirando la parrilla),
desde la primera luz hasta el apagado más `holdShotSec`; después `startHigh` y la ráfaga hacia T1 como antes, con las
reglas de ritmo de corte de `three/cutPacing.js` (clase `start`, sin cambios).

- **Colocación** (`three/cameras.js startEndPlacement`, calculada por circuito y cacheada): la recta acaba donde la
  línea central gira más de `straight.maxDeviationDeg` (3°) del rumbo de la línea de salida o se separa más de
  `maxOffAxisM` (3 m) del eje; la cámara queda `backoffM` (15 m) antes, entre `minM` (120 m) y `maxM` (420 m) de la
  línea, en el eje de la primera fila (por el centro de la pole y P2), a `height` (4 m) del suelo; en un circuito GLB
  retrocede hacia la parrilla hasta ver al poleman y las luces sobre la malla (`field.sight`).
- **Objetivo** (`startEndShot`): el centro de las luces a `frame.lightsY` (0,5) y las ruedas de la primera fila a
  `frame.rowY` (−0,72) de la altura de la imagen (normalizada, −1 abajo, 1 arriba), y ancho para los dos coches y las
  luces con `rowPadM`, al aspecto de la vista; si la primera fila pide más campo, las luces se quedan en su sitio y la
  fila sube. Nunca bajo `fovMinDeg`. Sale un tele de 1-5° de campo. (Primera versión: el borde de arriba a 1,5 m de las
  luces: el pórtico quedaba pegado al borde superior.)
- **Lo que hay entre la cámara y las luces** (2.ª pasada, 2026-12-08, con el GLB cargado): el sitio debe ver además el
  borde de arriba del cuadro (`topAboveLightsM` sobre las luces: el puente de Rolex de Albert Park; ed6b4fb7) y, cuando
  la cámara está en el aire, la vista lanza un rayo a cada luz contra la malla (`Race3D.js`, `gantryShiftFor`,
  `gantryDropFor`): si una pieza de la malla está a menos de `gantry.occluderSearchM` (25 m) delante de las luces es el
  pórtico propio del circuito (Albert Park: su viga y su panel de luces 19,3 m por delante de la línea pintada; Baréin:
  el puente de Gulf Air, 12,4 m), y el pórtico procedural se adelanta hasta quedar `occluderClearanceM` delante de ella
  y solo enseña sus luces, sobre la estructura de la malla; si algo más lejos las tapa, se bajan de 0,25 en 0,25 m (nunca
  bajo `minHeightM`; Interlagos: 0,5 m). El encuadre se rehace sobre las luces movidas.
- **Pórtico** (`gantryLayoutOf`): sobre una parrilla pintada cuelga sobre el centro de la primera fila y sus postes
  quedan `postClearanceM` (2 m) fuera del asfalto medido (antes, centrado en la spline: en Monza y Montreal las luces
  quedaban 7-10 m a un lado de la parrilla y un poste en la recta real).
- **Nivel de detalle**: a 150-420 m los coches GLB caían al LOD más ligero aunque llenaran la pantalla;
  `three/assets/assetCar.js lensZoomOf` elige el nivel por la distancia equivalente al campo de referencia
  (`cameras.json lodRefVfovDeg` 50°); un objetivo más abierto no cambia nada.
- Tests: `three/startEnd.test.js` (8 circuitos: por delante de la línea, mirando atrás, fijo; tele; las 5 luces en la
  parte de arriba y la primera fila debajo a 16:9, 21:9 y 4:3), `camC4`, `raceScripts`, `directorState`, `cutPacing`.

## 4. Capturas

En `start-procedure/` (servidor propio en el puerto 3031, `scripts/playwright/hudPit.mjs --scenario setup`). La
herramienta solo llega a la primera carrera de cada temporada: Melbourne 2013, Interlagos 1995 y Baréin 2006 (Baréin 2024
es de noche y la salida sale negra). La carrera se pone en pausa al entrar (`.lv-play__toggle`), se esperan 40 s a que
carguen el GLB y su campo de alturas (`loaded`) y se reanuda: `sNN` = segundos reales desde la reanudación. Las capturas
de la primera pasada se hicieron con el trazado procedural (el GLB aún no había cargado) y no enseñaban el problema del
GLB: se han sustituido.

- `glb-melbourne-2013/`: `s05` y `s07` **frontal** (las cinco luces en la viga del pórtico de la malla, en la parte de
  arriba, la primera fila abajo, nada entre medias; `data-start-end`: a 249 m, sitio libre, pórtico adelantado 19,96 m),
  `s10`, `s18` vuelta 1.
- `glb-interlagos-1995/`: `s05` **frontal** (luces bajo las de la malla, 0,5 m más bajas; la parrilla en sus dos
  columnas), `s07`-`s18` vuelta 1.
- `glb-bahrain-2006/`: `s05` **frontal** (luces en el puente de Gulf Air, adelantado 13,06 m), `s07` apagado.

En Interlagos la cámara salía además bajo la malla (el suelo buscado con referencia 0 m en un circuito elevado: ahora
con la altura de la carretera del motor, `world.heightAt`) y debajo de un puente (`straight.overheadM`). No se capturaron
Mónaco, Montreal, Imola ni Monza: no son primera carrera de ninguna temporada; sus parrillas están medidas en §2 y su
plano en `three/startEnd.test.js` (sin malla: los rayos contra el GLB solo se comprueban en la app).

## 5. Tests

`three/liveStartView`, `drawnYaw`, `viewOverlap`, `viewOverlap2024`, `viewOverlap1988`, `startEnd`, `camC4`,
`cutPacing`, `components/raceClock`, `director/raceScripts`, `director/directorState`, `engine/gridPaint`,
`engine/gridMesh`, `engine/raceGolden`, `engine/packs/*`, `three/assets/assetCar`: en verde.
`engine/sim/lateral.test.js` «GS-07: la pasada no corrige nada» falla con 43 correcciones **también sin esta rama**
(medido sobre 1cf21275). `three/cameras.test.js` ya fallaba (21 zonas frente a 35 splines, grid-height.md).

## 6. Abierto

- Motor: lateral a velocidad completa con el coche casi parado; un paso a v = 0 en el atasco de T1.
- Spa 2007-2021 y Magny-Cours: parrilla pintada sin activar (spline / malla).
- `maxSlipDeg`, distancias y márgenes del plano frontal: diseño propio, `pending` de comparar con retransmisiones FOM.
- `gridroom` acumula (nunca estrecha): si se cambian sus parámetros a la baja hay que regenerar wl/wr con `splines`.
