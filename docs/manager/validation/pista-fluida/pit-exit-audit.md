# PF-1 — Auditoría de la salida y la entrada de boxes, y de los garajes (11/12/2026)

PISTA-FLUIDA.md §2 PF-1. Requisitos: RF-SIM-12, RF-3D-03, RF-3D-05, RF-WKD-02, RNF-05, RNF-07, criterio 7.2.
Queja del usuario (prueba manual del 11/12/2026): «en varios circuitos los pilotos no salen de boxes por la calle hacia
la pista: atraviesan el muro» y, en la escena del garaje, coches metidos en la geometría (Ferrari 2012 delante de un
pilar y el del box de al lado dentro de las pilas de neumáticos).

## 1. Cómo se mide

`three/pitPathAudit.js` dibuja sin sesión ni carrera, fotograma a fotograma (60 fps), las mismas poses que dibuja la
vista para un coche del primer, el central y el último box de cada circuito (`live-view.json pitAudit`):

| Camino | Qué dibuja |
| --- | --- |
| session-exit | garaje → sacado a su box (`rollout`) → calle con el perfil `garageExitProfile` del motor (`lane`, con `blend` en los metros donde la calle dibujada se une al borde de la pista) → línea blanca (`exitLine`) → vuelta de salida (`merge`); poses de `components/sessionClock.js sessionPoseOfPlace`, trazada (`onRacingLine`) y gancho calle ↔ pista (`pitLanePose`) como `Race3D.js` |
| race-exit | desde la parada en su box por `raceClock.laneAt` (carril rápido y de trabajo) y de vuelta a la pista por el lado del pit `pitExit.holdMetres` (lateral.js PIT_EXIT) y a la trazada |
| race-entry | la aproximación por el lado del pit (`approach`, race-pit.json `entryApproach.approachMetres`, lane PIT) y la calle hasta su box |
| session-entry | la vuelta de entrada en la pista y la calle hasta su box |
| lane-raw | la línea de la calle del motor (`circuit.pit.path`), sin nada de la vista: dice si un cruce es de la calle o del dibujo |

Dos medidas:

- **Corredor** (Node, en el test): el centro del coche fuera de la pista (anchura medida `wl/wr` o el alcance de un
  piano, como `roadRoomAt`) y fuera de la calle (su polilínea con la anchura medida y los carriles que dibuja la vista)
  más de 0,5 m. 123 circuitos: las 35 splines y todas las versiones de los trazados procedurales.
- **Malla** (Blender, `tools/assets/blender/audit_pit_paths.py` sobre el GLB preparado, solo los 35 GLB): rayos entre
  puntos seguidos (cada 0,5 m) a 0,35 y 0,8 m sobre el suelo de la malla. **Cruce**: el rayo del centro del coche toca
  algo (muro, barrera, edificio, poste, isleta). **Roce**: solo los laterales (±0,85 m) tocan (valla, muro del pit,
  piano alto). Vistas cenitales de los cruces con `--preview`.

## 2. Causas encontradas y arreglos

1. **La vuelta de salida de sesión se dibujaba en la trazada nada más acabar la calle** (y la de entrada desde la
   trazada hasta el principio de la calle). El gancho calle ↔ pista cerraba ese hueco en diagonal a 1,5-7 m/s, por
   encima de lo que hubiera entre el final de la calle y la trazada (Shanghái: 5,3 m fuera de la calle y de la pista,
   en la hierba de la entrada). Ahora la vista de sesiones hace lo que el motor de carrera (lateral.js PIT/PIT_EXIT):
   por el borde del lado del pit a lo largo de la línea blanca, vuelta a la trazada en `live-view.json
   session.exitMergeM` (150 m) tras el final de la línea, y hacia el borde en los `approachMetres` (450 m) antes de la
   entrada (`components/sessionClock.js pitSideShareOf`, con `outLap`/`inLap` de `sessionPlaceAt`). El borde es la
   anchura medida menos el margen, nunca el alcance de un piano (`three/pitLanePose.js pitSideLateralAt`).
2. **Los fundidos de la calle dibujada con el borde de la pista cortaban la isleta** entre la pista y la calle
   (Shanghái 1,3 m fuera de ambos). `pitViewLaneOf` devuelve hacia la línea de la calle cualquier punto del fundido que
   no esté ni en la pista ni dentro de la media anchura de la calle, y suaviza esos puntos (sin quiebro de rumbo:
   `pitEntry.test.js` HP-4 en verde, también el de Baréin que estaba en rojo).
3. **El carril rápido pisaba el muro del pit** donde el muro está más cerca que el `trackRoomM` único del circuito
   (Montreal). `measure_garages.py` mide ahora, cada metro de la calle, el sitio libre a cada lado a la altura de un
   coche (`data/pit-garages.json roomTrack/roomGarage`, generado); `laneRoomOf` aparta la calle dibujada del muro del lado
   de la pista y `pitLaneSideOffset` no deja que el carril rápido se acerque más que medio coche y el margen, sin
   acercarlo al carril de trabajo menos de `minSeparationM` (los mecánicos). El lado de los garajes mantiene su diseño.
   Donde la propia línea de la calle atraviesa un obstáculo (muros cerca a los dos lados) no se mueve nada: es la calle.
4. **Garajes.** Todos los coches se dibujaban a 11,5 m de la calle, de morro, en su box del motor, fuera lo que fuera
   eso en la malla: dentro del edificio cerrado (Melbourne: persianas a 7,9 m; Montreal 7,2; Baréin 9,7), contra un
   pilar o en el garaje del vecino; con 20 equipos en los 127 m de Silverstone 1997-2009, unos encima de otros. Ahora
   `measure_garages.py` mide la fachada y los garajes abiertos con fondo para un coche (`data/pit-garages.json`) y
   `three/pitGarages.js` coloca: dentro de un garaje abierto (de morro, emparejados en orden con su box), o aparcado en
   paralelo a la fachada (si está cerrada o no hay sitio), separados para que ninguna huella se solape; sacarlo a su
   box va recto fuera del garaje y gira hacia la calle. Sin medida válida (calle procedural, fachada fuera de 6-20 m)
   queda la colocación de antes, también separada.

## 3. Lo que no se arregla aquí (fuente)

La mayoría de los cruces que quedan están en la **calle del motor** (columna «calle del motor contra la malla»): en
11 GLB la calle es la procedural (Spa 1983-2002 y 2007-2026, Yas Marina, Valencia, Hockenheim 1982-1991, Ímola,
Magny-Cours, Cataluña 2023-2026, Jeddah, Indianápolis, Jerez), paralela a la pista a través de edificios y muros; y
en las revisadas la línea pisa el muro del final de la calle de salida (Montreal: sobre la barrera de neumáticos que
separa la salida de la pista), las carpas y árboles de Mónaco (la línea va pegada a los garajes) o los postes de la
isleta. Se arreglan con `review.pit` en `tools/assets/assets.config.json` (puntos de control `[s, d]`), la etapa
`pitlane`, `splines` y volver a medir (`pit_garages.mjs`, `pit_exit_audit.mjs --fixture`). El test exige que, donde la
calle del motor no cruza nada, la vista tampoco cruce nada en la calle.

Los tramos de pista (aproximación, línea de salida en carrera, vuelta a la trazada) van sobre las anchuras medidas del
motor: en los circuitos urbanos (Marina Bay, Jeddah) esa anchura llega al muro y el centro del coche en el borde lo
toca; es del motor (lateral.js PIT_EXIT, `splines.json wl/wr`), fuera de PF-1.

## 4. Resultados

Antes: el código de fc02eaab (los mismos caminos dibujados con la vista de antes, medidos con la misma herramienta).
Después: rama `wp/pf-boxes`. Malla: cruces del centro del coche, sumados en los cuatro caminos y las tres cajas.

### 4.1 Resumen por circuito

| Circuito | Calle del motor | Corredor antes | Corredor despu…s | Malla antes | Malla despu…s | Calle del motor contra la malla |
| --- | --- | --- | --- | --- | --- | --- |
| monza-7 | mesh (revisada) | 0 | 0 | 65 | 67 | 6 |
| spa-francorchamps-4 | procedural | 3 | 0 | 98 | 99 | 23 |
| silverstone-7 | mesh | 0 | 0 | 69 | 69 | 12 |
| shanghai-1 | mesh (revisada) | 6 | 0 | 6 | 8 | 3 |
| hungaroring-3 | mesh (revisada) | 0 | 0 | 109 | 106 | 15 |
| interlagos-2 | mesh (revisada) | 3 | 0 | 17 | 13 | 4 |
| montreal-6 | mesh (revisada) | 0 | 0 | 51 | 40 | 13 |
| bahrain-1 | mesh (revisada) | 0 | 0 | 41 | 34 | 7 |
| monaco-6 | mesh (revisada) | 12 | 0 | 329 | 255 | 57 |
| suzuka-2 | mesh (revisada) | 0 | 0 | 33 | 38 | 6 |
| nurburgring-4 | mesh (revisada) | 0 | 0 | 21 | 36 | 0 |
| silverstone-8 | mesh | 0 | 0 | 40 | 43 | 5 |
| catalunya-4 | mesh | 3 | 0 | 10 | 7 | 2 |
| catalunya-6 | procedural | 0 | 0 | 75 | 75 | 14 |
| melbourne-1 | mesh (revisada) | 0 | 0 | 3 | 1 | 0 |
| austin-1 | mesh (revisada) | 3 | 0 | 32 | 47 | 5 |
| sepang-1 | mesh | 7 | 0 | 20 | 20 | 2 |
| yas-marina-1 | procedural | 3 | 0 | 154 | 124 | 30 |
| yas-marina-2 | procedural | 0 | 0 | 36 | 133 | 3 |
| marina-bay-1 | mesh | 0 | 0 | 34 | 24 | 0 |
| istanbul-1 | mesh (revisada) | 3 | 0 | 49 | 52 | 10 |
| yeongam-1 | mesh (revisada) | 0 | 0 | 45 | 39 | 3 |
| valencia-1 | procedural | 3 | 0 | 192 | 188 | 37 |
| spielberg-3 | mesh | 0 | 0 | 64 | 40 | 5 |
| hockenheimring-4 | mesh (revisada) | 0 | 0 | 109 | 111 | 17 |
| hockenheimring-2 | procedural | 0 | 0 | 414 | 416 | 73 |
| monza-6 | mesh | 0 | 0 | 68 | 38 | 6 |
| spa-francorchamps-2 | procedural | 0 | 0 | 341 | 356 | 67 |
| suzuka-1 | mesh | 2 | 0 | 42 | 57 | 26 |
| imola-3 | procedural | 0 | 0 | 392 | 380 | 89 |
| magny-cours-3 | procedural | 0 | 0 | 379 | 334 | 59 |
| jeddah-1 | procedural | 6 | 0 | 6 | 48 | 2 |
| indianapolis-2 | procedural | 0 | 0 | 105 | 85 | 10 |
| nurburgring-3 | mesh (revisada) | 0 | 0 | 44 | 42 | 3 |
| jerez-2 | procedural | 0 | 0 | 0 | 0 | 0 |
| monaco | procedural | 3 | 0 | - | - | - |
| silverstone@…-1990 | procedural | 3 | 0 | - | - | - |
| silverstone@1991-2009 | procedural | 3 | 0 | - | - | - |
| silverstone@2010-… | procedural | 3 | 0 | - | - | - |
| spa@…-1970 | procedural | 3 | 0 | - | - | - |
| nurburgring@1984-… | procedural | 3 | 0 | - | - | - |
| interlagos@1990-… | procedural | 3 | 0 | - | - | - |
| red_bull_ring@1997-… | procedural | 3 | 0 | - | - | - |
| hockenheimring@…-2001 | procedural | 3 | 0 | - | - | - |
| hockenheimring@2002-… | procedural | 3 | 0 | - | - | - |
| zandvoort | procedural | 3 | 0 | - | - | - |
| suzuka | procedural | 3 | 0 | - | - | - |
| catalunya | procedural | 3 | 0 | - | - | - |
| albert_park | procedural | 3 | 0 | - | - | - |
| rodriguez@…-1992 | procedural | 3 | 0 | - | - | - |
| rodriguez@1993-… | procedural | 3 | 0 | - | - | - |
| bahrain | procedural | 3 | 0 | - | - | - |
| watkins_glen | procedural | 3 | 0 | - | - | - |
| sepang | procedural | 3 | 0 | - | - | - |
| ricard | procedural | 3 | 0 | - | - | - |
| yas_marina | procedural | 3 | 0 | - | - | - |
| marina_bay | procedural | 3 | 0 | - | - | - |
| estoril | procedural | 3 | 0 | - | - | - |
| americas | procedural | 3 | 0 | - | - | - |
| zolder | procedural | 3 | 0 | - | - | - |
| jarama | procedural | 3 | 0 | - | - | - |
| istanbul | procedural | 3 | 0 | - | - | - |
| mosport | procedural | 3 | 0 | - | - | - |
| baku | procedural | 3 | 0 | - | - | - |
| detroit | procedural | 3 | 0 | - | - | - |
| jerez | procedural | 3 | 0 | - | - | - |
| anderstorp | procedural | 3 | 0 | - | - | - |
| dijon | procedural | 3 | 0 | - | - | - |
| bremgarten | procedural | 3 | 0 | - | - | - |
| essarts | procedural | 3 | 0 | - | - | - |
| montjuic | procedural | 3 | 0 | - | - | - |
| fuji | procedural | 3 | 0 | - | - | - |
| george | procedural | 3 | 0 | - | - | - |
| buddh | procedural | 3 | 0 | - | - | - |
| losail | procedural | 3 | 0 | - | - | - |
| tremblant | procedural | 3 | 0 | - | - | - |
| nivelles | procedural | 3 | 0 | - | - | - |
| las_vegas | procedural | 3 | 0 | - | - | - |
| okayama | procedural | 3 | 0 | - | - | - |
| portimao | procedural | 3 | 0 | - | - | - |
| vegas | procedural | 3 | 0 | - | - | - |
| zeltweg | procedural | 3 | 0 | - | - | - |
| dallas | procedural | 3 | 0 | - | - | - |
| **Total** | | **198** | **0** | **3493** | **3425** | |


Roces (solo los laterales) en total: antes 4431, después 4184.

### 4.2 Cruces con la malla por fase (35 GLB)

| Camino | Fase | Antes | Después |
| --- | --- | --- | --- |
| race-entry | approach | 96 | 132 |
| race-entry | blend | 0 | 119 |
| race-entry | lane | 560 | 450 |
| race-exit | blend | 0 | 75 |
| race-exit | exitLine | 126 | 49 |
| race-exit | lane | 962 | 869 |
| race-exit | merge | 12 | 6 |
| session-entry | approach | 114 | 132 |
| session-entry | blend | 0 | 119 |
| session-entry | lane | 560 | 450 |
| session-exit | blend | 0 | 75 |
| session-exit | exitLine | 18 | 2 |
| session-exit | lane | 965 | 869 |
| session-exit | merge | 12 | 16 |
| session-exit | rollout | 68 | 62 |

En la fase «blend» de antes los fundidos contaban como «lane» (la etiqueta se añadió con el arreglo 2). Los tramos
«approach» de la tabla de después miden 450 m (la aproximación de la carrera) y los de antes 250 m.

### 4.3 Tabla completa, después

| Circuito | Tipo | Años | Calle | session-exit corredor | race-exit corredor | race-entry corredor | session-entry corredor | session-exit malla | race-exit malla | race-entry malla | session-entry malla | calle del motor malla |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| monza-7 | GLB | 2000-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **16** (16 m; 0:rollout@5, 0:lane@454, 0:lane@482) · 13 roces | **15** (15 m; 0:lane@444, 0:lane@473, 0:lane@484) · 12 roces | **18** (19 m; 0:lane@702, 0:lane@704, 0:lane@708) · 21 roces | **18** (19 m; 0:lane@702, 0:lane@704, 0:lane@708) · 21 roces | **6** (3 m; -:lane@384, -:lane@428, -:lane@558) · 15 roces |
| spa-francorchamps-4 | GLB | 2007-2026 | procedural | 0 | 0 | 0 | 0 | **44** (59 m; 0:lane@144, 0:lane@151, 0:lane@520) · 49 roces | **43** (61 m; 0:lane@124, 0:lane@131, 0:lane@500) · 47 roces | **6** (6 m; 0.5:lane@707, 0.5:lane@715, 1:lane@707) · 13 roces | **6** (6 m; 0.5:lane@707, 0.5:lane@715, 1:lane@707) · 13 roces | **23** (13 m; -:lane@448, -:lane@462, -:lane@465) · 38 roces |
| silverstone-7 | GLB | 1997-2009 | mesh | 0 | 0 | 0 | 0 | **24** (19 m; 0:lane@51, 0:lane@53, 0:lane@81) · 33 roces | **21** (17 m; 0:lane@30, 0:lane@32, 0:lane@60) · 60 roces | **12** (10 m; 0.5:lane@920, 0.5:lane@922, 0.5:lane@949) · 22 roces | **12** (10 m; 0.5:lane@920, 0.5:lane@922, 0.5:lane@949) · 22 roces | **12** (6 m; -:lane@254, -:lane@256, -:lane@325) · 11 roces |
| shanghai-1 | GLB | 2004-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **2** (1 m; 0.5:rollout@1, 0.5:rollout@3) | 0 | **3** (4 m; 0:lane@1220, 0.5:lane@1219, 1:lane@1219) · 2 roces | **3** (4 m; 0:lane@1220, 0.5:lane@1219, 1:lane@1219) · 2 roces | **3** (1 m; -:lane@664, -:lane@680, -:lane@683) · 3 roces |
| hungaroring-3 | GLB | 2003-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **10** (8 m; 0:rollout@4, 0:lane@173, 0:lane@176) · 18 roces | **8** (9 m; 0:lane@160, 0:lane@163, 0:lane@210) · 15 roces | **44** (47 m; 0:blend@714, 0:blend@741, 0:lane@772) · 39 roces | **44** (47 m; 0:blend@714, 0:blend@741, 0:lane@772) · 39 roces | **15** (9 m; -:lane@17, -:lane@99, -:lane@110) · 13 roces |
| interlagos-2 | GLB | 1990-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **4** (8 m; 0:blend@981, 0.5:blend@801, 1:rollout@5) · 8 roces | **3** (8 m; 0:blend@970, 0.5:blend@790, 1:blend@553) · 6 roces | **3** (5 m; 0:blend@537, 0.5:blend@537, 1:blend@537) · 6 roces | **3** (5 m; 0:blend@537, 0.5:blend@537, 1:blend@537) · 6 roces | **4** (3 m; -:lane@12, -:lane@16, -:lane@1801) · 7 roces |
| montreal-6 | GLB | 2002-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **17** (22 m; 0:lane@422, 0:lane@511, 0:lane@746) · 52 roces | **17** (22 m; 0:lane@415, 0:lane@504, 0:lane@739) · 52 roces | **3** (4 m; 1:lane@964, 1:lane@1053, 1:lane@1289) · 19 roces | **3** (4 m; 1:lane@964, 1:lane@1053, 1:lane@1289) · 19 roces | **13** (7 m; -:lane@74, -:lane@76, -:lane@78) · 25 roces |
| bahrain-1 | GLB | 2004-2025 | mesh (revisada) | 0 | 0 | 0 | 0 | **16** (17 m; 0:rollout@1, 0:rollout@3, 0:lane@542) · 17 roces | **14** (16 m; 0:lane@532, 0:lane@594, 0:lane@597) · 17 roces | **2** (1 m; 1:lane@1336, 1:lane@1338) · 9 roces | **2** (1 m; 1:lane@1336, 1:lane@1338) · 9 roces | **7** (3 m; -:lane@250, -:lane@254, -:lane@281) · 13 roces |
| monaco-6 | GLB | 2003-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **61** (70 m; 0:lane@22, 0:lane@24, 0:lane@51) · 55 roces | **60** (71 m; 0:lane@14, 0:lane@22, 0:lane@33) · 51 roces | **67** (67 m; 0:blend@571, 0:blend@573, 0:blend@576) · 58 roces | **67** (67 m; 0:blend@571, 0:blend@573, 0:blend@576) · 58 roces | **57** (32 m; -:lane@4, -:lane@9, -:lane@18) · 55 roces |
| suzuka-2 | GLB | 2003-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **11** (15 m; 0:rollout@6, 0:lane@548, 0:lane@551) · 8 roces | **9** (14 m; 0:lane@491, 0:lane@494, 0:blend@731) · 6 roces | **9** (9 m; 0:blend@453, 0:blend@455, 0:lane@498) · 12 roces | **9** (9 m; 0:blend@453, 0:blend@455, 0:lane@498) · 12 roces | **6** (4 m; -:lane@14, -:lane@21, -:lane@83) · 8 roces |
| nurburgring-4 | GLB | 2002-2020 | mesh (revisada) | 0 | 0 | 0 | 0 | 0 | 0 · 3 roces | **18** (15 m; 0:approach@83, 0:approach@441, 0:approach@453) · 15 roces | **18** (15 m; 0:approach@83, 0:approach@441, 0:approach@453) · 15 roces | 0 · 4 roces |
| silverstone-8 | GLB | 2010-2026 | mesh | 0 | 0 | 0 | 0 | **12** (15 m; 0:lane@41, 0:lane@72, 0:lane@559) · 18 roces | **11** (12 m; 0:lane@20, 0:lane@51, 0:lane@537) · 15 roces | **10** (13 m; 0:lane@749, 0:lane@751, 0:lane@754) · 14 roces | **10** (13 m; 0:lane@749, 0:lane@751, 0:lane@754) · 14 roces | **5** (3 m; -:lane@304, -:lane@396, -:lane@1342) · 13 roces |
| catalunya-4 | GLB | 2007-2020 | mesh | 0 | 0 | 0 | 0 | **1** (2 m; 1:rollout@71) · 4 roces | 0 · 1 roces | **3** (4 m; 0:lane@790, 0.5:lane@762, 1:lane@762) · 7 roces | **3** (4 m; 0:lane@790, 0.5:lane@762, 1:lane@762) · 7 roces | **2** (1 m; -:lane@34, -:lane@736) · 6 roces |
| catalunya-6 | GLB | 2023-2026 | procedural | 0 | 0 | 0 | 0 | **18** (19 m; 0:lane@85, 0:lane@697, 0:lane@700) · 22 roces | **17** (19 m; 0:lane@64, 0:lane@676, 0:lane@679) · 20 roces | **20** (17 m; 0:blend@592, 0:blend@595, 0:lane@615) · 30 roces | **20** (17 m; 0:blend@592, 0:blend@595, 0:lane@615) · 30 roces | **14** (8 m; -:lane@54, -:lane@59, -:lane@91) · 20 roces |
| melbourne-1 | GLB | 1996-2019 | mesh (revisada) | 0 | 0 | 0 | 0 | **1** (1 m; 0:rollout@6) | 0 | 0 · 3 roces | 0 · 3 roces | 0 |
| austin-1 | GLB | 2012-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **7** (8 m; 0:rollout@54, 0:rollout@71, 0:rollout@74) · 13 roces | **6** (7 m; 0:exitLine@856, 0:exitLine@858, 0.5:exitLine@619) · 8 roces | **17** (16 m; 0:lane@620, 0:lane@622, 0:lane@950) · 25 roces | **17** (16 m; 0:lane@620, 0:lane@622, 0:lane@950) · 25 roces | **5** (3 m; -:lane@110, -:lane@112, -:lane@614) · 11 roces |
| sepang-1 | GLB | 1999-2026 | mesh | 0 | 0 | 0 | 0 | **7** (7 m; 0:blend@594, 0.5:rollout@3, 0.5:rollout@7) · 10 roces | **3** (3 m; 0:blend@566, 0.5:blend@296, 1:blend@21) · 7 roces | **5** (5 m; 0:lane@819, 0.5:lane@790, 0.5:lane@795) · 9 roces | **5** (5 m; 0:lane@819, 0.5:lane@790, 0.5:lane@795) · 9 roces | **2** (2 m; -:lane@39, -:lane@936) · 4 roces |
| yas-marina-1 | GLB | 2009-2020 | procedural | 0 | 0 | 0 | 0 | **46** (66 m; 0:lane@34, 0:lane@38, 0:lane@49) · 55 roces | **46** (66 m; 0:lane@14, 0:lane@18, 0:lane@29) · 55 roces | **16** (20 m; 0:lane@644, 0:lane@646, 0:lane@648) · 33 roces | **16** (20 m; 0:lane@644, 0:lane@646, 0:lane@648) · 33 roces | **30** (25 m; -:lane@187, -:lane@190, -:lane@193) · 33 roces |
| yas-marina-2 | GLB | 2021-2026 | procedural | 0 | 0 | 0 | 0 | **10** (9 m; 0:rollout@2, 0:lane@914, 0:merge@1091) · 25 roces | **9** (8 m; 0:lane@892, 0:exitLine@1068, 0:exitLine@1318) · 22 roces | **57** (90 m; 0:approach@1, 0:approach@5, 0:approach@8) · 68 roces | **57** (90 m; 0:approach@1, 0:approach@5, 0:approach@8) · 68 roces | **3** (1 m; -:lane@46, -:lane@50, -:lane@1598) · 6 roces |
| marina-bay-1 | GLB | 2008-2012 | mesh | 0 | 0 | 0 | 0 | **3** (2 m; 0.5:rollout@9, 0.5:rollout@11, 1:rollout@4) · 4 roces | **21** (12 m; 0:exitLine@861, 0:exitLine@864, 0:exitLine@879) · 16 roces | 0 | 0 | 0 |
| istanbul-1 | GLB | 2005-2021 | mesh (revisada) | 0 | 0 | 0 | 0 | **17** (23 m; 0:lane@436, 0:lane@625, 0:lane@639) · 36 roces | **9** (11 m; 0:lane@404, 0:lane@593, 0:lane@607) · 23 roces | **13** (18 m; 0:blend@645, 0:blend@647, 0:blend@651) · 13 roces | **13** (18 m; 0:blend@645, 0:blend@647, 0:blend@651) · 13 roces | **10** (6 m; -:lane@6, -:lane@10, -:lane@16) · 12 roces |
| yeongam-1 | GLB | 2010-2013 | mesh (revisada) | 0 | 0 | 0 | 0 | 0 | **3** (4 m; 0:merge@1388, 0.5:merge@1154, 1:merge@922) | **18** (13 m; 0:approach@389, 0:approach@558, 0:approach@608) · 9 roces | **18** (13 m; 0:approach@389, 0:approach@558, 0:approach@608) · 9 roces | **3** (1 m; -:lane@27, -:lane@687, -:lane@900) · 5 roces |
| valencia-1 | GLB | 2008-2012 | procedural | 0 | 0 | 0 | 0 | **65** (72 m; 0:lane@49, 0:lane@62, 0:lane@72) · 72 roces | **67** (72 m; 0:lane@27, 0:lane@40, 0:lane@50) · 73 roces | **28** (31 m; 0:blend@484, 0:blend@486, 0:blend@490) · 49 roces | **28** (31 m; 0:blend@484, 0:blend@486, 0:blend@490) · 49 roces | **37** (23 m; -:lane@41, -:lane@43, -:lane@65) · 50 roces |
| spielberg-3 | GLB | 1997-2026 | mesh | 0 | 0 | 0 | 0 | **7** (8 m; 0:lane@415, 0:lane@417, 0.5:lane@222) · 18 roces | **7** (8 m; 0:lane@402, 0:lane@404, 0.5:lane@210) · 17 roces | **13** (13 m; 0:blend@597, 0:blend@604, 0:blend@609) · 29 roces | **13** (13 m; 0:blend@597, 0:blend@604, 0:blend@609) · 29 roces | **5** (4 m; -:lane@42, -:lane@44, -:lane@861) · 10 roces |
| hockenheimring-4 | GLB | 2002-2019 | mesh (revisada) | 0 | 0 | 0 | 0 | **46** (42 m; 0:rollout@6, 0:rollout@12, 0:lane@366) · 56 roces | **41** (38 m; 0:lane@345, 0:lane@356, 0:lane@558) · 51 roces | **12** (19 m; 0:lane@781, 0:lane@784, 0:lane@811) · 21 roces | **12** (19 m; 0:lane@781, 0:lane@784, 0:lane@811) · 21 roces | **17** (11 m; -:lane@247, -:lane@258, -:lane@261) · 31 roces |
| hockenheimring-2 | GLB | 1982-1991 | procedural | 0 | 0 | 0 | 0 | **203** (167 m; 0:lane@123, 0:lane@372, 0:lane@448) · 230 roces | **199** (164 m; 0:lane@101, 0:lane@350, 0:lane@426) · 227 roces | **7** (7 m; 0.5:lane@732, 1:lane@732, 1:lane@981) · 17 roces | **7** (7 m; 0.5:lane@732, 1:lane@732, 1:lane@981) · 17 roces | **73** (37 m; -:lane@439, -:lane@779, -:lane@898) · 105 roces |
| monza-6 | GLB | 1976-1999 | mesh | 0 | 0 | 0 | 0 | **11** (12 m; 0:lane@30, 0:lane@39, 0:lane@150) · 14 roces | **9** (10 m; 0:lane@10, 0:lane@19, 0:lane@130) · 11 roces | **9** (12 m; 0:lane@782, 0.5:lane@865, 0.5:lane@969) · 19 roces | **9** (12 m; 0:lane@782, 0.5:lane@865, 0.5:lane@969) · 19 roces | **6** (3 m; -:lane@306, -:lane@308, -:lane@487) · 22 roces |
| spa-francorchamps-2 | GLB | 1983-2002 | procedural | 0 | 0 | 0 | 0 | **108** (113 m; 0:lane@20, 0:lane@28, 0:lane@47) · 97 roces | **108** (113 m; 0:lane@1, 0:lane@10, 0:lane@29) · 89 roces | **70** (65 m; 0:blend@465, 0:blend@475, 0:blend@486) · 74 roces | **70** (65 m; 0:blend@465, 0:blend@475, 0:blend@486) · 74 roces | **67** (35 m; -:lane@44, -:lane@53, -:lane@69) · 63 roces |
| suzuka-1 | GLB | 1987-2002 | mesh | 0 | 0 | 0 | 0 | **11** (10 m; 0:lane@35, 0:lane@40, 0:lane@70) · 20 roces | **10** (9 m; 0:lane@14, 0:lane@19, 0:lane@49) · 19 roces | **18** (12 m; 0:lane@814, 0:lane@822, 0.5:lane@673) · 36 roces | **18** (12 m; 0:lane@814, 0:lane@822, 0.5:lane@673) · 36 roces | **26** (15 m; -:lane@39, -:lane@58, -:lane@170) · 45 roces |
| imola-3 | GLB | 2020-2025 | procedural | 0 | 0 | 0 | 0 | **140** (151 m; 0:lane@153, 0:lane@161, 0:lane@170) · 116 roces | **140** (151 m; 0:lane@131, 0:lane@139, 0:lane@148) · 120 roces | **50** (62 m; 0:lane@587, 0:lane@592, 0.5:lane@592) · 32 roces | **50** (62 m; 0:lane@587, 0:lane@592, 0.5:lane@592) · 32 roces | **89** (48 m; -:lane@207, -:lane@209, -:lane@222) · 58 roces |
| magny-cours-3 | GLB | 2003-2008 | procedural | 0 | 0 | 0 | 0 | **87** (78 m; 0:rollout@12, 0:lane@22, 0:lane@30) · 118 roces | **87** (80 m; 0:lane@1, 0:lane@8, 0:lane@11) · 116 roces | **80** (79 m; 0:approach@438, 0:approach@440, 0:approach@442) · 120 roces | **80** (79 m; 0:approach@438, 0:approach@440, 0:approach@442) · 120 roces | **59** (36 m; -:lane@8, -:lane@11, -:lane@14) · 87 roces |
| jeddah-1 | GLB | 2021-2025 | procedural | 0 | 0 | 0 | 0 | 0 | 0 | **24** (23 m; 0:approach@26, 0:approach@28, 0:approach@75) | **24** (23 m; 0:approach@26, 0:approach@28, 0:approach@75) | **2** (1 m; -:lane@35, -:lane@45) · 4 roces |
| indianapolis-2 | GLB | 2000-2007 | procedural | 0 | 0 | 0 | 0 | **13** (10 m; 0:rollout@3, 0:lane@26, 0:lane@39) · 39 roces | **10** (9 m; 0:lane@6, 0:lane@18, 0:lane@64) · 37 roces | **31** (41 m; 0:approach@276, 0:approach@337, 0:blend@481) · 33 roces | **31** (41 m; 0:approach@276, 0:approach@337, 0:blend@481) · 33 roces | **10** (5 m; -:lane@65, -:lane@93, -:lane@152) · 9 roces |
| nurburgring-3 | GLB | 1995-2001 | mesh (revisada) | 0 | 0 | 0 | 0 | **6** (9 m; 0:lane@515, 0:blend@559, 0.5:lane@347) · 12 roces | **6** (9 m; 0:lane@505, 0:blend@549, 0.5:lane@336) · 12 roces | **15** (20 m; 0:approach@489, 0:approach@493, 0:approach@537) · 15 roces | **15** (20 m; 0:approach@489, 0:approach@493, 0:approach@537) · 15 roces | **3** (3 m; -:lane@38, -:lane@964, -:lane@1046) · 11 roces |
| jerez-2 | GLB | 1994-1997 | procedural | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| monza@…-1971 | procedural | …-1971 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| monza@1972-… | procedural | 1972-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| monaco | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| silverstone@…-1990 | procedural | …-1990 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| silverstone@1991-2009 | procedural | 1991-2009 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| silverstone@2010-… | procedural | 2010-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| spa@…-1970 | procedural | …-1970 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| spa@1983-… | procedural | 1983-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| villeneuve | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| nurburgring@…-1976 | procedural | …-1976 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| nurburgring@1984-… | procedural | 1984-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| interlagos@…-1980 | procedural | …-1980 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| interlagos@1990-… | procedural | 1990-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| hungaroring | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| red_bull_ring@…-1987 | procedural | …-1987 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| red_bull_ring@1997-… | procedural | 1997-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| hockenheimring@…-2001 | procedural | …-2001 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| hockenheimring@2002-… | procedural | 2002-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| zandvoort | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| suzuka | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| catalunya | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| imola | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| albert_park | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| rodriguez@…-1992 | procedural | …-1992 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| rodriguez@1993-… | procedural | 1993-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| bahrain | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| galvez | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| watkins_glen | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| kyalami@…-1985 | procedural | …-1985 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| kyalami@1992-… | procedural | 1992-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| indianapolis@…-1960 | procedural | …-1960 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| indianapolis@2000-… | procedural | 2000-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| sepang | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| ricard | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| magny_cours | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| shanghai | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| yas_marina | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| marina_bay | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| brands_hatch | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| estoril | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| americas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| reims | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| adelaide | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| zolder | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jacarepagua | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jarama | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| istanbul | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| mosport | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| long_beach | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| sochi | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| baku | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| detroit | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jerez | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| anderstorp | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| dijon | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| bremgarten | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| essarts | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| aintree | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| valencia | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| charade | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| montjuic | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| fuji | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| yeongam | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jeddah | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| george | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| phoenix | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| buddh | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| losail | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| miami | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| pedralbes | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| boavista | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| tremblant | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| nivelles | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| las_vegas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| okayama | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| portimao | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| vegas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| pescara | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| ain-diab | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| avus | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| monsanto | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| sebring | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| riverside | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| zeltweg | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| lemans | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| dallas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| donington | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| mugello | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |


### 4.4 Tabla completa de malla, antes

| Circuito | Tipo | Años | Calle | session-exit corredor | race-exit corredor | race-entry corredor | session-entry corredor | session-exit malla | race-exit malla | race-entry malla | session-entry malla | calle del motor malla |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| monza-7 | GLB | 2000-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **20** (18 m; 0:rollout@11, 0:lane@459, 0:lane@506) · 32 roces | **9** (8 m; 0:lane@444, 0:lane@492, 0:lane@590) · 12 roces | **18** (21 m; 0:lane@480, 0:lane@482, 0:lane@486) · 21 roces | **18** (21 m; 0:lane@480, 0:lane@482, 0:lane@486) · 21 roces | - |
| spa-francorchamps-4 | GLB | 2007-2026 | procedural | 0 | 0 | 0 | 0 | **43** (59 m; 0:lane@138, 0:lane@146, 0:lane@511) · 53 roces | **43** (62 m; 0:lane@122, 0:lane@130, 0:lane@495) · 52 roces | **6** (5 m; 0.5:lane@510, 0.5:lane@518, 1:lane@510) · 17 roces | **6** (5 m; 0.5:lane@510, 0.5:lane@518, 1:lane@510) · 17 roces | - |
| silverstone-7 | GLB | 1997-2009 | mesh | 0 | 0 | 0 | 0 | **25** (22 m; 0:rollout@7, 0:lane@48, 0:lane@65) · 35 roces | **24** (20 m; 0:lane@30, 0:lane@32, 0:lane@49) · 53 roces | **10** (9 m; 0.5:lane@513, 0.5:lane@515, 0.5:lane@531) · 24 roces | **10** (9 m; 0.5:lane@614, 0.5:lane@616, 0.5:lane@632) · 27 roces | - |
| shanghai-1 | GLB | 2004-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **4** (2 m; 0:rollout@2, 0:rollout@5, 0.5:rollout@4) | 0 | **1** (1 m; 0:lane@886) · 6 roces | **1** (1 m; 0:lane@885) · 6 roces | - |
| hungaroring-3 | GLB | 2003-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **13** (10 m; 0:rollout@5, 0:lane@105, 0:lane@107) · 28 roces | **9** (7 m; 0:lane@91, 0:lane@93, 0:lane@407) · 26 roces | **48** (58 m; 0:approach@321, 0:approach@339, 0:approach@354) · 54 roces | **39** (42 m; 0:lane@402, 0:lane@427, 0:lane@458) · 51 roces | - |
| interlagos-2 | GLB | 1990-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **8** (10 m; 0:lane@986, 0.5:rollout@4, 0.5:rollout@8) · 8 roces | **3** (8 m; 0:lane@970, 0.5:lane@790, 1:lane@553) · 12 roces | **3** (5 m; 0:lane@308, 0.5:lane@308, 1:lane@308) · 6 roces | **3** (5 m; 0:lane@320, 0.5:lane@320, 1:lane@320) · 6 roces | - |
| montreal-6 | GLB | 2002-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **23** (23 m; 0:rollout@7, 0:rollout@10, 0:lane@530) · 59 roces | **20** (22 m; 0:lane@515, 0:lane@521, 0:lane@523) · 58 roces | **4** (4 m; 1:lane@855, 1:lane@860, 1:lane@862) · 21 roces | **4** (4 m; 1:lane@855, 1:lane@860, 1:lane@862) · 11 roces | - |
| bahrain-1 | GLB | 2004-2025 | mesh (revisada) | 0 | 0 | 0 | 0 | **20** (16 m; 0:rollout@7, 0:lane@546, 0:lane@553) · 24 roces | **17** (14 m; 0:lane@531, 0:lane@538, 0:lane@591) · 23 roces | **2** (1 m; 1:lane@1092, 1:lane@1094) · 9 roces | **2** (1 m; 1:lane@1092, 1:lane@1094) · 9 roces | - |
| monaco-6 | GLB | 2003-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **61** (69 m; 0:lane@15, 0:lane@17, 0:lane@44) · 56 roces | **143** (220 m; 0:lane@14, 0:lane@22, 0:lane@33) · 69 roces | **61** (68 m; 0:lane@329, 0:lane@333, 0:lane@379) · 56 roces | **64** (70 m; 0:lane@334, 0:lane@340, 0:lane@369) · 71 roces | - |
| suzuka-2 | GLB | 2003-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **12** (12 m; 0:rollout@5, 0:lane@506, 0:lane@509) · 8 roces | **9** (10 m; 0:lane@491, 0:lane@494, 0:lane@730) · 8 roces | **6** (6 m; 0:lane@259, 0:lane@261, 0.5:lane@259) · 12 roces | **6** (6 m; 0:lane@263, 0:lane@265, 0.5:lane@263) · 12 roces | - |
| nurburgring-4 | GLB | 2002-2020 | mesh (revisada) | 0 | 0 | 0 | 0 | **3** (2 m; 0.5:rollout@8, 1:rollout@4, 1:rollout@9) · 1 roces | 0 · 6 roces | **9** (10 m; 0:approach@191, 0:approach@281, 0:lane@352) · 18 roces | **9** (8 m; 0:lane@338, 0:lane@344, 0:lane@352) · 18 roces | - |
| silverstone-8 | GLB | 2010-2026 | mesh | 0 | 0 | 0 | 0 | **11** (13 m; 0:lane@31, 0:lane@74, 0:lane@552) · 18 roces | **11** (12 m; 0:lane@16, 0:lane@59, 0:lane@537) · 17 roces | **9** (8 m; 0:lane@503, 0:lane@516, 0.5:lane@505) · 10 roces | **9** (8 m; 0:lane@503, 0:lane@516, 0.5:lane@505) · 10 roces | - |
| catalunya-4 | GLB | 2007-2020 | mesh | 0 | 0 | 0 | 0 | **1** (1 m; 1:rollout@15) · 3 roces | 0 · 1 roces | **3** (4 m; 0:lane@472, 0.5:lane@438, 1:lane@438) · 9 roces | **6** (7 m; 0:lane@493, 0:lane@496, 0.5:lane@450) · 6 roces | - |
| catalunya-6 | GLB | 2023-2026 | procedural | 0 | 0 | 0 | 0 | **18** (20 m; 0:lane@79, 0:lane@691, 0:lane@694) · 20 roces | **17** (19 m; 0:lane@63, 0:lane@675, 0:lane@678) · 20 roces | **20** (17 m; 0:lane@347, 0:lane@350, 0:lane@370) · 30 roces | **20** (17 m; 0:lane@347, 0:lane@350, 0:lane@370) · 30 roces | - |
| melbourne-1 | GLB | 1996-2019 | mesh (revisada) | 0 | 0 | 0 | 0 | **3** (3 m; 0:rollout@12, 0.5:rollout@6, 1:rollout@1) · 4 roces | 0 · 2 roces | 0 · 4 roces | 0 · 4 roces | - |
| austin-1 | GLB | 2012-2026 | mesh (revisada) | 0 | 0 | 0 | 0 | **2** (1 m; 0:rollout@1, 0:lane@32) · 1 roces | **7** (8 m; 0:lane@17, 0:exitLine@855, 0:exitLine@857) · 8 roces | **13** (9 m; 0:lane@379, 0:lane@381, 0:lane@709) · 23 roces | **10** (11 m; 0:lane@381, 0:lane@710, 0:lane@722) · 20 roces | - |
| sepang-1 | GLB | 1999-2026 | mesh | 0 | 0 | 0 | 0 | **4** (3 m; 0:lane@581, 0.5:lane@312, 1:rollout@14) · 8 roces | **3** (3 m; 0:lane@565, 0.5:lane@296, 1:lane@21) · 8 roces | **5** (5 m; 0:lane@478, 0.5:lane@455, 0.5:lane@460) · 9 roces | **8** (8 m; 0:lane@482, 0:lane@484, 0.5:lane@461) · 8 roces | - |
| yas-marina-1 | GLB | 2009-2020 | procedural | 0 | 0 | 0 | 0 | **59** (75 m; 0:lane@30, 0:lane@34, 0:lane@45) · 44 roces | **59** (75 m; 0:lane@14, 0:lane@18, 0:lane@29) · 44 roces | **18** (20 m; 0:lane@444, 0:lane@446, 0:lane@448) · 29 roces | **18** (20 m; 0:lane@385, 0:lane@387, 0:lane@389) · 29 roces | - |
| yas-marina-2 | GLB | 2021-2026 | procedural | 0 | 0 | 0 | 0 | **11** (11 m; 0:lane@371, 0:lane@907, 0:merge@1096) · 19 roces | **11** (10 m; 0:lane@355, 0:lane@891, 0:exitLine@1065) · 17 roces | **7** (7 m; 0:lane@282, 0:lane@285, 0.5:lane@282) · 25 roces | **7** (7 m; 0:lane@282, 0:lane@285, 0.5:lane@282) · 7 roces | - |
| marina-bay-1 | GLB | 2008-2012 | mesh | 0 | 0 | 0 | 0 | **4** (2 m; 0.5:rollout@9, 0.5:rollout@11, 1:rollout@5) · 2 roces | **21** (12 m; 0:exitLine@868, 0:exitLine@871, 0:exitLine@886) · 17 roces | **9** (16 m; 0:approach@99, 0:approach@104, 0:approach@127) · 6 roces | 0 | - |
| istanbul-1 | GLB | 2005-2021 | mesh (revisada) | 0 | 0 | 0 | 0 | **10** (10 m; 0:lane@423, 0:lane@605, 0:lane@619) · 27 roces | **9** (10 m; 0:lane@408, 0:lane@590, 0:lane@604) · 26 roces | **15** (17 m; 0:lane@376, 0:lane@378, 0:lane@382) · 18 roces | **15** (15 m; 0:lane@394, 0:lane@397, 0:lane@402) · 16 roces | - |
| yeongam-1 | GLB | 2010-2013 | mesh (revisada) | 0 | 0 | 0 | 0 | 0 | **3** (4 m; 0:merge@1388, 0.5:merge@1154, 1:merge@922) | **18** (13 m; 0:approach@89, 0:approach@259, 0:approach@308) · 15 roces | **24** (16 m; 0:approach@89, 0:approach@174, 0:approach@201) · 27 roces | - |
| valencia-1 | GLB | 2008-2012 | procedural | 0 | 0 | 0 | 0 | **67** (72 m; 0:lane@44, 0:lane@57, 0:lane@67) · 86 roces | **66** (74 m; 0:lane@28, 0:lane@41, 0:lane@51) · 93 roces | **40** (48 m; 0:approach@117, 0:approach@119, 0:approach@122) · 58 roces | **19** (23 m; 0:lane@298, 0:lane@300, 0:lane@362) · 39 roces | - |
| spielberg-3 | GLB | 1997-2026 | mesh | 0 | 0 | 0 | 0 | **13** (10 m; 0:rollout@2, 0:lane@391, 0:lane@413) · 30 roces | **10** (10 m; 0:lane@375, 0:lane@397, 0:lane@404) · 29 roces | **19** (21 m; 0:approach@176, 0:approach@202, 0:approach@234) · 49 roces | **22** (24 m; 0:approach@159, 0:approach@168, 0:approach@193) · 67 roces | - |
| hockenheimring-4 | GLB | 2002-2019 | mesh (revisada) | 0 | 0 | 0 | 0 | **44** (39 m; 0:lane@360, 0:lane@371, 0:lane@573) · 49 roces | **41** (37 m; 0:lane@345, 0:lane@356, 0:lane@558) · 49 roces | **12** (19 m; 0:lane@496, 0:lane@499, 0:lane@526) · 21 roces | **12** (19 m; 0:lane@496, 0:lane@499, 0:lane@526) · 21 roces | - |
| hockenheimring-2 | GLB | 1982-1991 | procedural | 0 | 0 | 0 | 0 | **201** (165 m; 0:lane@114, 0:lane@364, 0:lane@441) · 232 roces | **199** (164 m; 0:lane@98, 0:lane@348, 0:lane@425) · 228 roces | **7** (5 m; 0.5:lane@539, 1:lane@539, 1:lane@788) · 16 roces | **7** (5 m; 0.5:lane@539, 1:lane@539, 1:lane@788) · 16 roces | - |
| monza-6 | GLB | 1976-1999 | mesh | 0 | 0 | 0 | 0 | **17** (18 m; 0:lane@26, 0:lane@35, 0:lane@146) · 18 roces | **15** (16 m; 0:lane@10, 0:lane@19, 0:lane@130) · 17 roces | **18** (19 m; 0:lane@529, 0.5:lane@612, 0.5:lane@626) · 30 roces | **18** (19 m; 0:lane@529, 0.5:lane@612, 0.5:lane@626) · 30 roces | - |
| spa-francorchamps-2 | GLB | 1983-2002 | procedural | 0 | 0 | 0 | 0 | **102** (105 m; 0:rollout@10, 0:lane@13, 0:lane@21) · 93 roces | **99** (104 m; 0:lane@1, 0:lane@10, 0:lane@29) · 88 roces | **70** (65 m; 0:lane@271, 0:lane@281, 0:lane@292) · 76 roces | **70** (65 m; 0:lane@274, 0:lane@281, 0:lane@292) · 76 roces | - |
| suzuka-1 | GLB | 1987-2002 | mesh | 0 | 0 | 0 | 0 | **8** (8 m; 0:lane@30, 0:lane@35, 0:lane@103) · 23 roces | **7** (7 m; 0:lane@14, 0:lane@19, 0:lane@87) · 22 roces | **15** (10 m; 0:lane@468, 0:lane@476, 0.5:lane@394) · 51 roces | **12** (10 m; 0:lane@476, 0.5:lane@406, 0.5:lane@466) · 38 roces | - |
| imola-3 | GLB | 2020-2025 | procedural | 0 | 0 | 0 | 0 | **145** (150 m; 0:lane@149, 0:lane@157, 0:lane@165) · 122 roces | **145** (150 m; 0:lane@133, 0:lane@141, 0:lane@149) · 131 roces | **51** (64 m; 0:lane@387, 0:lane@391, 0.5:lane@391) · 28 roces | **51** (64 m; 0:lane@387, 0:lane@391, 0.5:lane@391) · 28 roces | - |
| magny-cours-3 | GLB | 2003-2008 | procedural | 0 | 0 | 0 | 0 | **86** (77 m; 0:rollout@1, 0:rollout@6, 0:lane@16) · 112 roces | **81** (74 m; 0:lane@1, 0:lane@8, 0:lane@11) · 114 roces | **85** (80 m; 0:approach@232, 0:approach@234, 0:approach@237) · 112 roces | **127** (130 m; 0:approach@105, 0:approach@111, 0:approach@117) · 181 roces | - |
| jeddah-1 | GLB | 2021-2025 | procedural | 0 | 0 | 0 | 0 | 0 | 0 | **3** (3 m; 0:approach@80, 0.5:approach@80, 1:approach@80) | **3** (3 m; 0:approach@79, 0.5:approach@79, 1:approach@79) | - |
| indianapolis-2 | GLB | 2000-2007 | procedural | 0 | 0 | 0 | 0 | **17** (15 m; 0:rollout@3, 0:lane@22, 0:lane@34) · 28 roces | **13** (13 m; 0:lane@6, 0:lane@18, 0:lane@64) · 28 roces | **39** (46 m; 0:approach@77, 0:approach@138, 0:approach@146) · 26 roces | **36** (36 m; 0:approach@83, 0:approach@146, 0:lane@282) · 38 roces | - |
| nurburgring-3 | GLB | 1995-2001 | mesh (revisada) | 0 | 0 | 0 | 0 | **8** (11 m; 0:rollout@5, 0:lane@520, 0:lane@564) · 12 roces | **6** (9 m; 0:lane@505, 0:lane@549, 0.5:lane@336) · 12 roces | **12** (11 m; 0:approach@187, 0:approach@261, 0:lane@386) · 36 roces | **18** (20 m; 0:approach@178, 0:approach@180, 0:approach@193) · 21 roces | - |
| jerez-2 | GLB | 1994-1997 | procedural | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| monza@…-1971 | procedural | …-1971 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| monza@1972-… | procedural | 1972-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| monaco | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| silverstone@…-1990 | procedural | …-1990 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| silverstone@1991-2009 | procedural | 1991-2009 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| silverstone@2010-… | procedural | 2010-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| spa@…-1970 | procedural | …-1970 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| spa@1983-… | procedural | 1983-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| villeneuve | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| nurburgring@…-1976 | procedural | …-1976 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| nurburgring@1984-… | procedural | 1984-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| interlagos@…-1980 | procedural | …-1980 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| interlagos@1990-… | procedural | 1990-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| hungaroring | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| red_bull_ring@…-1987 | procedural | …-1987 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| red_bull_ring@1997-… | procedural | 1997-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| hockenheimring@…-2001 | procedural | …-2001 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| hockenheimring@2002-… | procedural | 2002-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| zandvoort | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| suzuka | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| catalunya | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| imola | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| albert_park | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| rodriguez@…-1992 | procedural | …-1992 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| rodriguez@1993-… | procedural | 1993-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| bahrain | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| galvez | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| watkins_glen | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| kyalami@…-1985 | procedural | …-1985 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| kyalami@1992-… | procedural | 1992-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| indianapolis@…-1960 | procedural | …-1960 | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| indianapolis@2000-… | procedural | 2000-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| sepang | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| ricard | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| magny_cours | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| shanghai | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| yas_marina | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| marina_bay | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| brands_hatch | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| estoril | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| americas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| reims | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| adelaide | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| zolder | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jacarepagua | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jarama | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| istanbul | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| mosport | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| long_beach | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| sochi | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| baku | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| detroit | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jerez | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| anderstorp | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| dijon | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| bremgarten | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| essarts | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| aintree | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| valencia | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| charade | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| montjuic | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| fuji | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| yeongam | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| jeddah | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| george | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| phoenix | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| buddh | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| losail | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| miami | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| pedralbes | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| boavista | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| tremblant | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| nivelles | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| las_vegas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| okayama | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| portimao | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| vegas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| pescara | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| ain-diab | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| avus | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| monsanto | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| sebring | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| riverside | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| zeltweg | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| lemans | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| dallas | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| donington | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |
| mugello | procedural | …-… | procedural | 0 | 0 | 0 | 0 | - | - | - | - | - |


## 5. Capturas

En la app (puerto propio 3111, 2012, Ferrari, libres de Australia, cámara TV): `before-session-*` y `after-session-*`
(04 garaje, 05 sacando el coche, 06 calle, 07 salida, 08 incorporación). Antes: los dos Ferrari dentro del edificio de
boxes cerrado (la cámara del garaje los ve sobre el fondo, sin paredes). Después: aparcados en paralelo a la fachada
cerrada, delante de su box; en la salida, Massa sigue por el lado del pit tras la línea blanca.
Cenitales de Blender (`before-mesh-shanghai-garage.png`, `after-mesh-shanghai-garage.png`): la salida de sesión del box
central de Shanghái; antes el coche salía de dentro del edificio (11,5 m con la fachada a 8,4 m), después de delante de
la fachada.

## 6. Tras fusionar PF-2 y PF-3 (11/12/2026, segunda vuelta)

`wp/overtake-ai` (d2b947f6) y `wp/pf-sessions` (fd690ea4) fusionadas en `wp/pf-boxes`: en sesiones el lateral del GPS
de tráfico de PF-2 es la base y se funde hacia el borde del lado del pit en la línea blanca, la vuelta a la trazada y
la aproximación a la entrada. El apartado de los muros de la calle dibujada se hizo continuo (sin saltos de 2 m en el
carril rápido que daban velocidades dibujadas del doble del límite: `qsim.test.js`). Auditoría repetida y huella
regenerada: corredor 0 en los 123 circuitos; malla (centro del coche) 3.420 cruces (antes de PF-1, 3.493).

Herramientas para la revisión a mano de las calles (`review.pit`): `blender/pit_grid_view.py` (vistas cenitales con
la rejilla (s, d), la calle del motor y los puntos de control, y el marco de cada panel), `pit_px_to_sd.py` (píxeles
leídos en esas vistas → `[s, d]`) y `splice_pits.py` (rehace solo el `pit` de las splines pedidas en
`data/splines.json` desde la caché de la etapa `pitlane`, sin tocar anchuras ni parrilla; comprobado que sin cambios
de review reproduce lo versionado). Un intento automático de apartar la línea de la calle de los obstáculos de la malla
(huecos libres a la altura de un coche a cada lado de cada punto) no bajó los cruces de Montreal (12 → 15) y ondulaba
la calle: los cruces están donde la línea pasa al otro lado de un muro (final del muro del pit, isleta de la entrada,
barrera de la salida), lo que pide dibujar la calle de nuevo con puntos de control, no un apartado local. Descartado.

### 6.1 Tras fusionar PF-4 (wp/overtake-ai ece26163)

PF-4 cambió la geometría dibujada (trazada suavizada en trackData, rumbo Catmull-Rom en poseAt, trazada + lateral
dentro del límite de pista del motor): huella regenerada. Corredor 0 en los 123 circuitos. Malla (centro del coche):
3.428 cruces (3.420 antes) pero 3.557 m atravesados (3.563 antes): los +8 son tramos ya existentes partidos en dos por
un punto libre, en fases de pista sobre las anchuras del motor y los mismos obstáculos (Indianápolis, aproximación junto
al muro del óvalo, 98 → 105 m; Silverstone 1997-2009, línea blanca y vuelta a la trazada, 51 → 55 m; Valencia −1).
Ningún obstáculo nuevo; la calle del motor no cambia (614 cruces de lane-raw antes y después).

## 6.2 Aproximación a la entrada en carrera (queja del usuario del 11/12/2026 23:42)

«En carrera, los coches que van a entrar en boxes hacen una trazada rara y forzada en las últimas curvas antes de la
calle». Medido con `tools/assets/pit_approach_trace.mjs` (motor por pasos, 0,25 s; un coche llamado a boxes en la
vuelta 2, los últimos 800 m antes de la entrada; gráfica `pit-approach-before-after.png`).

**Causa.** Llamado en el punto de aproximación (race-pit.json `approachMetres`, 450 m), el coche iba al borde del lado
del pit en el acto (lateral.js, carril PIT), a través de las curvas que quedaban y contra la trazada; y el objetivo,
celda a celda y relativo a una trazada que barre la carretera, lo llevaba con el arrastre del marco hasta el borde
contrario y de vuelta (Baréin: −8 m del eje a 220 m de la entrada y +6 m 40 m después; 20 m/s de lado).

**Arreglo.** `lateral.js pitDriftOf`: el coche sigue la trazada en las últimas curvas y se abre hacia el lado del pit
tras el vértice de la última curva antes de la entrada, suavizado hasta `drift.endM` (60 m) antes de ella y nunca en
menos de `drift.minM` (160 m); el objetivo se interpola entre celdas (`pitTargetAt`). Valores en race-pit.json
`pitLane.entryApproach.drift` con esquema (RNF-07); stepRace.js pasa el bloque a `lateralSetup` (sigue siendo el único
lector de `entryApproach`).

| Carrera | Metros a > 1 m de la trazada dentro de curvas | Mayor separación de la trazada en curva (m) | Mayor velocidad lateral en la carretera (m/s) | Hueco al borde en la entrada (m) |
| --- | --- | --- | --- | --- |
| Australian Grand Prix 2012 (melbourne-1) | 211 → 91 | 8.1 → 7.41 | 11.81 → 6.91 | 0 → 0 |
| Chinese Grand Prix 2012 (shanghai-1) | 168 → 59 | 10.84 → 4.59 | 12.77 → 5.3 | 0 → 0.57 |
| Bahrain Grand Prix 2012 (bahrain-1) | 163 → 60 | 11.84 → 5.89 | 21.86 → 7.3 | 0 → 0.05 |
| Canadian Grand Prix 2012 (montreal-6) | 14 → 14 | 7.08 → 7.09 | 4.58 → 4.54 | 0 → 0 |
| British Grand Prix 2012 (silverstone-8) | 214 → 64 | 11.52 → 10.54 | 10.02 → 10 | 0 → 0 |
| Italian Grand Prix 2012 (monza-7) | 224 → 30 | 6.96 → 2.4 | 8.12 → 3.31 | 0 → 0.02 |
| Bahrain Grand Prix 2024 (bahrain-1) | 160 → 62 | 11.84 → 5.83 | 20.06 → 8.12 | 0 → 0.02 |

La velocidad lateral que queda (5-10 m/s) es la propia trazada barriendo la carretera en las curvas (el coche va sobre
ella) y el borde que se ensancha en la boca de la calle. Huellas del modo por pasos regrabadas a propósito
(`raceWorker.hudPit.test.js`, `__fixtures__/stepRace.tactics-off.hash.json`); `raceGolden`, `equivalence`,
`simBalance`, `pitEntry` (36/36), `pitPathAudit`, `safetyCar` en verde; `lateral.test`/`lateral1988.test` SIM-2 ya estaban
en rojo en 9248f876 (mismos números con y sin el cambio).

### En la app (12/12/2026, puerto 3111)

Capturas con la cámara fija en el coche llamado (`steps-pf1-approach.json` para `overcut/frontend/scripts/playwright/hudPit.mjs`:
paso `burst`, `window.__ocRaceCommand("requestPit", id)` y `window.__ocDebugCam` siguiendo al coche desde 16 m detrás y 11 m
arriba; `Race3D.js` deja la pose dibujada en `window.__ocView` solo en desarrollo). Hojas de contactos de los últimos ~10 s
antes de la entrada (`tools/assets/contact_sheet.py`): `pf1-approach-{before,after}-{bahrain2024,albertpark2012}.jpg`.
«Antes» = el código de ahora sin el bloque `drift` en race-pit.json (el objetivo ya interpolado: sin el vaivén por celdas,
solo el ir al borde nada más llamarlo). Baréin 2024: antes el coche cruzaba la T13-T14 atravesado hacia el lado del pit
(fotogramas 031-039); después las toma por la trazada y se abre en la recta de meta. Albert Park 2012: en la de después salió
el coche de seguridad (accidente de la vuelta 1), el coche entra en el tren y sigue la trazada hasta la T16. Los fotogramas
sueltos no se versionan (56 MB): se rehacen con el mismo guion.

### 6.3 Tras PF-2 r3 (wp/pf-sessions, 12/12/2026)

PF-2 r3 funde en los primeros `live-view.json session.exitBlendM` (60 m) de la línea blanca de salida de sesión el hueco
entre el final de la calle dibujada y la pista (5,6 m en Melbourne): huella regenerada. Corredor 0 en los 123. Malla:
cruces iguales en los cinco caminos (salida de sesión 1.023, salida de carrera 1.003, entradas 701, calle del motor
614); roces de la salida de sesión 1.250 → 1.253 (Marina Bay 4 → 7, el fundido pasa más cerca del muro del pit).

## 7. Abierto

- Calles del motor que cruzan muros (columna «calle del motor contra la malla»): revisión a mano con `review.pit` y
  repetir `pitlane`, `splines`, `pit_garages.mjs` y `pit_exit_audit.mjs --fixture`. Prioridad: Mónaco (57), Ímola (89,
  procedural), Hockenheim 1982-1991 (73, procedural), Spa 1983-2002 (67, procedural), Magny-Cours (59, procedural),
  Valencia (37, procedural), Yas Marina 2009-2020 (30, procedural), Suzuka 1987-2002 (26), Spa 2007-2026 (23,
  procedural), Hockenheim 2002-2019 (17), Hungaroring (15), Montreal (13: el final de la calle de salida sobre la barrera
  de neumáticos que la separa de la pista).
- Salida de garaje: cruces en `rollout` donde el coche aparcado o su camino rozan un cartel o el pilar del primer box,
  y en los circuitos sin fachada válida (Mónaco 2,6 m, Hockenheim 2002-2019 28 m) sigue la colocación de antes.
- Los tramos de pista en carrera usan las anchuras del motor: en urbanos (Marina Bay, Jeddah) el borde llega al muro.
- El lado de los garajes (carril de trabajo) no se aparta de los muros medidos para no tocar a los mecánicos
  (`pitLaneWorking.test.js`); Mónaco tiene la línea de la calle pegada a las carpas.
- Los garajes abiertos medidos (Suzuka 2003-2026, Cataluña 2007-2020, Austin, Sepang, Silverstone 2010-2026, Estambul,
  Yeongam…) no se han visto en la app: solo en el test de solapes.
