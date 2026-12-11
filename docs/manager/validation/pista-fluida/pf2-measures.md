# PF-2 — medidas antes/después (11/12/2026)

«Antes» = fc02eaab (copia con `git archive`, `--modules`); «después» = rama `wp/pf-sessions`. Sesión de clasificación
completa, coches del jugador en piloto automático, semilla `pf2` (tráfico) o `qsim` (vuelta lanzada), pista seca.

## (a) Vuelta lanzada desde la última curva

`node tools/assets/session_trace.mjs --year Y --circuit C --seconds 330` (60 fps, coche del jugador enviado en t = 0).
`prep` = v/vtraza media desde `pushFromOf` (frenada de la última curva) hasta la meta en la vuelta de preparación;
`push` = lo mismo en la lanzada; `escalón` = mayor cambio de velocidad dibujada entre dos fotogramas en ±5 fotogramas del
cruce de meta; `tirón` = mayor |a| (0,1 s centrado) ahí; entre paréntesis lo mismo con la velocidad del motor (metros
de vuelta, sin la geometría del dibujo). Detalle en `flying-lap-after.txt` y `trace-*.json`.

| Q1 | prep antes → después | push | escalón antes → después (m/s) | tirón antes → después (m/s²) |
| --- | --- | --- | --- | --- |
| Baréin 2024 | 0,822 → 0,980 | 1,005 | 6,85 → 0,15 | 79 → 2,1 |
| Mónaco 2013 | 0,791 → 0,954 | 0,957 | 10,87 → 2,78 (motor 0,10) | 114 → 32 (motor 3,4) |
| Monza 2008 | 0,808 → 0,992 | 0,992 | 8,62 → 0,14 | 86 → 1,7 |
| Interlagos 1995 | 0,740 → 0,974 | 0,973 | 5,80 → 0,88 | 95 → 44 (frenada real de la S de Senna tras la meta) |
| Shanghái 2024 | 0,836 → 0,981 | 1,000 | 34,86 → 2,29 (motor 0,15) | 351 → 40 (motor 4,0) |

Lo que queda en Mónaco y Shanghái es el rizado de `poseAt` (Catmull-Rom entre puntos de la línea central desigualmente
espaciados): `node tools/assets/pose_ripple.mjs --year 2024 --circuit shanghai [--line]` da 0,27 % rms en la línea
central (2,7 % máx. cerca de la meta) y 1,2 % rms con la trazada (picos de 15-18 % donde `lineAt` recorta la trazada al
asfalto). Es geometría de la vista común a la carrera (PF-4), no del motor de sesiones.

Vuelta lenta tras la lanzada (enfriamiento o entrada): antes bajaba de golpe a su crucero en la meta (Baréin 89 → 70,
Shanghái 82 → 64 m/s en un fotograma); ahora sale a la velocidad de la lanzada y levanta a `liftMps2`. Las vueltas de
enfriamiento (1,2) y entrada (1,24), más rápidas que las curvas a `cornerShare` 0,8 (1,25), eran la traza entera escalada
(frenar y acelerar en todas partes); ahora tienen crucero (`cruiseRoom`): entrada de Baréin `steady` 15 % → 51 %.

## (b) Tráfico

`node tools/assets/session_traffic.mjs --year Y --circuit C [--modules <antes>]` (5-10 fps, todos los coches colocados
como Race3D antes de la pasada de seguridad de la vista). Sumas de Q1-Q3 (Interlagos 1995: dos sesiones de una hora).
«Atraviesa» = adelantamientos en pista en los que los centros quedan a menos del ancho del coche de la era.

| Sesión | adelantamientos que atraviesan | episodios de solape | estorbos (sin sitio) | movimientos en frenada/curva |
| --- | --- | --- | --- | --- |
| Baréin 2024 | 111/124 → 10/131 | 115 → 41 | 15 → 12 (8) | 0 |
| Mónaco 2013 | 180/183 → 46/197 | 180 → 94 | 22 → 76 (68) | 2 de 384 |
| Monza 2008 | 126/133 → 29/170 | 130 → 45 | 9 → 27 (22) | 3 de 392 |
| Interlagos 1995 | 315/324 → 64/314 | 324 → 127 | 34 → 77 (68) | 4 de 671 |
| Shanghái 2024 | 148/154 → 25/159 | 148 → 47 | 14 → 30 (24) | 0 |

Estorbos por sesión (20 clasificaciones y 20 libres de 2023-2024, diez primeras rondas): clasificación 17,85 → 38,45
(31,85 sin sitio), libres 28,5 → 63,45; anotados por dirección de carrera 1,00 → 0,92 por clasificación con `noteShare`
recalculado (OpenF1 0,915). SES-8 (dispersión Q1 → Q2, mismas 12 rondas por era): error medio 0,035 s (sin tráfico
0,052; antes de PF-2 0,027), todas las eras a ≤ 0,06 s de f1db.

«Movimientos en frenada/curva»: comprobados en el instante en que empiezan (muestra de 5 puntos del movimiento en el
motor; los que caen justo en el borde de una zona).

## Segunda vuelta (11/12/2026): pase planificado, retenido sin atravesar, coste y abortar

Mismas herramientas y semillas; tabla de tráfico completa en `traffic-after-r2.txt`. Sumas de Q1-Q3.

| Sesión | atraviesan (antes → r1 → r2) | episodios de solape | estorbos |
| --- | --- | --- | --- |
| Baréin 2024 | 111/124 → 10/131 → 10/127 | 115 → 41 → 33 | 15 → 12 → 5 |
| Mónaco 2013 | 180/183 → 46/197 → 17/200 | 180 → 94 → 44 | 22 → 76 → 36 |
| Monza 2008 | 126/133 → 29/170 → 14/155 | 130 → 45 → 26 | 9 → 27 → 6 |
| Interlagos 1995 | 315/324 → 64/314 → 50/342 | 324 → 127 → 120 | 34 → 77 → 40 |
| Shanghái 2024 | 148/154 → 25/159 → 13/164 | 148 → 47 → 57 | 14 → 30 → 15 |

Estorbos por sesión (20 clasificaciones y 20 libres de 2023-2024): clasificación 17,85 (antes de PF-2) → 38,45 (r1) →
**16,05** (r2; 9,75 sin sitio); libres 28,5 → 63,45 → **39,65**; anotados 1,20 por clasificación (OpenF1 0,915).
SES-8: error medio **0,022 s** (antes de PF-2 0,027; r1 0,035), todas las eras a ≤ 0,05 s de f1db.

Coste (una clasificación entera sin vista, Baréin 2024, máquina libre): antes de PF-2 ≈ 0,10-0,16 s, sin tráfico 0,09 s,
r1 0,70 s, **r2 0,34 s** (caché de posiciones del GPS por coche entre pasos, alcances por bisección, coches sin nada que
hacer revisados cada `scanSteps` pasos, sin colocar los que están en el garaje).

Abortar una lanzada: antes la velocidad caía a 1/`abortRest` (0,8) en un fotograma (≈ 15 m/s); ahora se mantiene el ritmo
y se levanta con rampas de `impeded.rampSec` (test: < 2 m/s entre fotogramas).

Lo que queda atravesando (7-15 % de los adelantamientos): trenes de varios coches juntos (Mónaco, Interlagos 1995 con
una hora de sesión), coches en vuelta de entrada cerca de la entrada al pit y la incorporación desde la salida del pit
(zona de PF-1); la pasada de seguridad de la vista los aparta.

En la app (r2, mismo guion, puerto 3112): 25 s a ×1 por la última curva y la lanzada, 1942 fotogramas, 0 saltos, punta
327 km/h, mayor cambio entre fotogramas 1,85 m/s; capturas en `r2/`.

## En la app

Servidor propio en el puerto 3112, `node overcut/frontend/scripts/playwright/hudPit.mjs --scenario setup --steps-file
docs/manager/validation/pista-fluida/steps-pf2-q1.json` (Baréin 2024, Q1, LEC enviado a pista, ×1 desde la última curva
de la vuelta de salida; `window.__ocDrawTrace`, posición dibujada del coche enfocado): 25 s de sesión a ×1 (última curva,
meta y primera mitad de la lanzada), 1999 fotogramas, 0 saltos, punta dibujada 327 km/h, mayor cambio de velocidad
entre dos fotogramas 1,2 m/s. Capturas `after-setup-1920x1080-0*.jpg` (vuelta de salida, última curva, lanzada, tráfico).

Coste: una clasificación entera sin vista (Baréin 2024, `runSessionToEnd`) 0,19 s → 0,70 s.

## Tercera vuelta (12/12/2026): lo que se DIBUJA en la app

Informe del usuario (11/12 23:42): «en clasificación o libres las vueltas rápidas siguen sin estar bien». Esta vez se
mide en la app y no en el motor: servidor propio en el puerto 3112, Chromium sin ventana con
`overcut/frontend/scripts/playwright/hudPit.mjs --steps-file docs/manager/validation/pista-fluida/r3/steps-r3-*.json`,
gancho de desarrollo `window.__ocDrawAllOn` en `three/Race3D.js` (todas las poses dibujadas de todos los coches, con
cabeceo, balanceo, dirección y velocidad del motor; ≈ 75 fotogramas/s en la máquina sin ventana) y análisis con
`node tools/assets/pf2_app_analyze.mjs <draw.json> --year Y --circuit C` (por tramo de pista: velocidad dibujada
frente a la traza de la era, escalones, rumbo, lateral, saltos del cuerpo por fotograma). Capturas TV, «Cámara» y
ráfagas (una selección; el guion las rehace todas) en `r3/` (`before-2012-*` sin los arreglos, `race-2012-*` la carrera por pasos en el mismo circuito,
`after-2024-*` con el primer arreglo, `fix-2012-*` y `fix-2008-*` con todos). Los JSON de poses no se
versionan (18 MB cada uno); se rehacen con el guion.

La velocidad de la vuelta lanzada ya era la buena (Albert Park 2012: velocidad dibujada / traza 0,98-1,01, ruido entre
fotogramas 0,1 m/s, frenadas sobre la traza, empuje desde la última curva). Lo que estaba mal era todo lo demás:

| # | Discrepancia (dibujada en la app) | Antes | Causa | Después |
| --- | --- | --- | --- | --- |
| 1 | El cuerpo y el volante de las sesiones los adivinaba la vista: balanceo a su tope de 4,3° en cada curva (`before-2012-*-q-flying-cam-8.jpg`), cabeceo nervioso; sin velocidad, marcha, rpm ni pedales del motor para HUD y sonido | cabeceo p99 0,17-0,18°/fotograma, balanceo p99 0,11°/fotograma, balanceo máx. 4,3° (carrera en el mismo circuito: 0,04-0,05°, ~2°); pose sin `v` | `sessionCarAt` solo daba posición | `sessionDriveAt` (motor: v, marcha, rpm, pedales, cabeceo y balanceo de `bodyOf`, dirección de `steerSnapshotAt`, como la carrera): cabeceo y balanceo p99 ≈ 0,06°/fotograma, balanceo máx. ≈ 2,0°; Baréin 2024 0,02-0,05°, máx. ≈ 1° |
| 2 | Caída de velocidad al acabar la línea blanca de salida | 39 → 30 m/s en un fotograma (Melbourne) | la vuelta de salida empezaba a la velocidad de crucero de la forma, no a la de la salida del pit | la forma empieza en la incorporación a la velocidad con que sale (`steadyShapeOf startAt`, `sessions.json laps.shape.joinMinMps`): 39,1 → 39,5 → 38,1 |
| 3 | Salto al final de la calle de boxes (todo coche que sale) | 5,6 m en un fotograma (≈ 340 m/s) | el final de la calle dibujada y el principio de la línea blanca no coincidían | el hueco se funde en `live-view.json session.exitBlendM` (60 m) medido desde donde el coche dejó la calle (`past` del motor) y con la misma pose de calle (carril rápido) que el tramo de calle |
| 4 | Doble salto calle → línea blanca que quedaba en la app (no en el motor) | 2,3-2,7 m en el segundo fotograma (150-235 m/s; 48 fotogramas > 120 m/s con todo el campo en Node); `vmax` dibujada de las vueltas de salida 521-845 km/h en `fix-2012` previo | el guardián de continuidad (`raceClock.movedMetres`) comparaba la pose de calle con la pose de pista en su eje, sin la trazada (5,4 m de diferencia): retenía un fotograma y soltaba el siguiente | compara donde se dibuja cada una (`onRacingLine`) y, si corrige, lo hace en ese espacio: 0 correcciones, 0 fotogramas > 120 m/s; `vmax` de las salidas 188-289 km/h |
| 5 | Con todo el campo en pista a la vez (cola de salida del pit), coches marcha atrás y saltando | líneas de tiempo hacia atrás hasta 125 m/s y saltos de 500 m (hasta 31 km/s) en un fotograma (Node, Melbourne 2012, 24 coches) | levantadas del GPS (r2) que se solapaban sumaban más de la velocidad del coche, y levantadas puestas antes de que el coche estuviese en pista | la suma nunca baja de `sessions.json traffic.yield.minPaceShare` (0,09) y ninguna levantada empieza antes de que el coche esté en pista: 0 hacia atrás, máx. < 110 m/s |

Medido después (app, `fix-2012`, clasificación Q1 Albert Park 2012): vueltas de salida con velocidad dibujada / traza
0,71-0,84 y ningún escalón > 3 m/s salvo en la meta; lanzadas 0,98-1,01, `vmax` 301-320 km/h, cabeceo y balanceo p99
≈ 0,06°/fotograma. Albert Park 2008 (`fix-2008`, V8 con repostaje): lanzadas 0,99-1,01, punta 325-332 km/h, vueltas de salida ≤ 295 km/h sin saltos. Baréin 2024 (libres, `after-2024`): lanzadas 0,93-0,98, punta 313-323 km/h, sin saltos al salir.
Estorbos por sesión: clasificación 17,45 (r2 16,05; antes de PF-2 17,85), libres 36,45 (r2 39,65); SES-8 error medio
0,032 s (r2 0,022; puerta ≤ 0,05).

Abierto (r3): un pico de 3-5 m/s en un fotograma al cruzar la meta al empezar y acabar la lanzada (≈ 7 cm; ya anotado
en r1); un giro del rumbo de hasta ~10° por fotograma a pocos fps donde la fusión de PF-1 (`exitMergeM`) vuelve del
borde a la trazada; `raceView.test` WP9 en rojo antes de esta vuelta (carrera, no sesiones).
