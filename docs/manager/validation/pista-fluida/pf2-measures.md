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
