# Coches sobre el asfalto y parrilla en su sitio (2026-12-08)

Requisitos: RF-3D-03 (spline calibrada y malla), RF-3D-05 (coche normalizado sobre la pista), RF-SIM-10 (parrilla),
RNF-07 (nada de números en código), criterio 7.2. Rama `wp/circuit-grid-height`.

Informe del usuario: (1) en algunos circuitos la salida y la parrilla no están donde la parrilla pintada y el pórtico;
(2) en algunos circuitos los neumáticos se meten en el asfalto.

## Actualización del 12 de diciembre de 2026

Se añaden RF-3D-04 y RNF-02/05. El modo `--mode contact`, ahora predeterminado en
`tools/assets/grid_height.mjs`, compara cada apoyo con los triángulos del GLB después de aplicar
`three/assets/tyreContact.js`. Para reproducir la comparación, ejecutar con `--mode after` y luego
con `--mode contact`, guardando cada resultado con `--json`. El campo `tyres` cuenta cada rueda
por separado en la trazada. El campo histórico `line` toma el mayor hundimiento de las cuatro.

| Medida en la trazada | Muestras de rueda | Separación > 5 cm antes | Después | Hundimiento > 5 cm antes | Después |
|---|---:|---:|---:|---:|---:|
| Baréin | 10 752 | 786 | 0 | 366 | 0 |
| 35 trazados del manifiesto | 361 779 | 10 054 | 302 | 8 964 | 741 |

Es una prueba geométrica con un coche de referencia. El índice local selecciona la superficie más
cercana al perfil y conserva este si la distancia supera 24 cm. Así evita saltar entre pisos en un
puente. El rayado de control admite hasta 3 m y puede encontrar otra superficie. Magny-Cours
concentra 205 de los 302 casos de separación restantes y tiene dos superficies superpuestas (§4).
Los cuatro archivos GLB locales sin entrada en el manifiesto quedan fuera de la medición.

La vista aplica el ajuste después de separar los coches. Cada rueda compensa además la diferencia
entre la altura del buje y el radio del neumático de su modelo. La prueba `tyreContact.test.js`
comprueba también los bujes del McLaren de 2014 y las sombras de contacto. `tvTracking.test.js`
comprueba el desplazamiento del encuadre con intervalos irregulares, pausa, cambio de plano y paso
por meta. Las cifras de la tabla miden geometría, sin evaluar los fps.

## 1. Medida

`node tools/assets/grid_height.mjs --mode before|remap|after` recorre los 35 circuitos con GLB del motor. En cada muestra
(cada 2 m de vuelta) pone un coche donde lo dibuja la vista (`engine/trackData.js positionAt` sobre la trazada;
`gridSlotOf` en las 24 primeras casillas), con la altura, el cabeceo y el balanceo de carretera que calcula
`three/assets/roadHeight.js carOnRoad`, y lanza rayos verticales contra la malla GLB en las cuatro ruedas (origen del coche
en el centro de la batalla, ejes a ±1,8 m, ruedas a ±0,8 m). Hundimiento = asfalto bajo la rueda − apoyo de la rueda en la
vista (> 0: rueda dentro de la pista), la peor rueda de cada muestra; asfalto = el impacto más cercano en ±3 m.

Columnas: p95 / máximo del hundimiento en la trazada (m) y muestras con más de 5 cm, **antes**; p95 solo con el cambio de
cuota (remap, §2.1); p95 / máx y > 5 cm **después**; p95 a ±2,5 m de la trazada (coches lado a lado); p95 del eje (altura
de la vista frente a la malla bajo la spline); máximo en la parrilla; p95 de rueda en el aire, después.

| Circuito | Antes p95 / máx | > 5 cm | Remap p95 | Después p95 / máx | > 5 cm | ±2,5 m p95 | Eje p95 | Parrilla máx | Flota p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| monza-7 | 0.17 / 0.52 | 46 % | 0.14 | 0.05 / 0.10 | 4 % | 0.22 → 0.05 | 0.13 → 0.02 | 1.78 → 0.15 | 0.01 |
| spa-francorchamps-4 | 0.30 / 1.73 | 54 % | 0.24 | 0.06 / 1.51 | 7 % | 0.35 → 0.06 | 0.22 → 0.02 | 1.87 → 1.36 | 0.01 |
| silverstone-7 | 0.11 / 1.12 | 21 % | 0.05 | 0.04 / 1.10 | 4 % | 0.12 → 0.05 | 0.09 → 0.02 | 0.09 → 0.08 | 0.01 |
| shanghai-1 | 0.34 / 0.70 | 50 % | 0.34 | 0.03 / 0.07 | 1 % | 0.29 → 0.04 | 0.10 → 0.01 | 0.11 → 0.02 | 0.00 |
| hungaroring-3 | 0.14 / 0.25 | 26 % | 0.14 | 0.04 / 0.19 | 3 % | 0.16 → 0.04 | 0.05 → 0.02 | 0.24 → 0.03 | 0.00 |
| interlagos-2 | 0.35 / 0.46 | 23 % | 0.17 | 0.03 / 0.07 | 0 % | 0.36 → 0.04 | 0.24 → 0.01 | 0.08 → 0.02 | 0.01 |
| montreal-6 | 0.11 / 0.21 | 14 % | 0.09 | 0.05 / 0.14 | 6 % | 0.12 → 0.06 | 0.04 → 0.02 | 0.05 → 0.07 | 0.00 |
| bahrain-1 | 0.10 / 0.21 | 19 % | 0.08 | 0.06 / 0.12 | 11 % | 0.22 → 0.07 | 0.05 → 0.02 | 0.06 → 0.05 | 0.01 |
| monaco-6 | 0.50 / 2.99 | 37 % | 0.23 | 0.07 / 2.98 | 10 % | 0.55 → 0.10 | 0.43 → 0.03 | 0.08 → 0.05 | 0.01 |
| suzuka-2 | 0.08 / 0.13 | 22 % | 0.06 | 0.06 / 0.12 | 7 % | 0.08 → 0.06 | 0.06 → 0.03 | 0.05 → 0.03 | 0.01 |
| nurburgring-4 | 0.25 / 0.39 | 46 % | 0.22 | 0.08 / 0.15 | 25 % | 0.26 → 0.08 | 0.10 → 0.05 | 0.08 → 0.06 | 0.01 |
| silverstone-8 | 0.08 / 0.14 | 18 % | 0.08 | 0.08 / 0.13 | 16 % | 0.09 → 0.08 | 0.05 → 0.03 | 0.07 → 0.12 | 0.02 |
| catalunya-4 | 0.13 / 0.30 | 38 % | 0.13 | 0.04 / 0.08 | 3 % | 0.16 → 0.05 | 0.07 → 0.02 | 0.18 → 0.04 | 0.01 |
| catalunya-6 | 0.12 / 0.23 | 32 % | 0.12 | 0.04 / 0.12 | 1 % | 0.14 → 0.04 | 0.03 → 0.01 | 0.15 → 0.04 | 0.01 |
| melbourne-1 | 0.12 / 0.18 | 33 % | 0.12 | 0.05 / 0.07 | 3 % | 0.14 → 0.05 | 0.03 → 0.02 | 0.05 → 0.06 | 0.01 |
| austin-1 | 0.14 / 0.23 | 26 % | 0.07 | 0.05 / 0.21 | 6 % | 0.16 → 0.05 | 0.14 → 0.03 | 0.05 → 0.00 | 0.01 |
| sepang-1 | 0.15 / 0.47 | 24 % | 0.15 | 0.05 / 0.09 | 4 % | 0.19 → 0.06 | 0.08 → 0.02 | 0.11 → 0.05 | 0.01 |
| yas-marina-1 | 0.16 / 0.26 | 35 % | 0.15 | 0.10 / 0.19 | 16 % | 0.17 → 0.11 | 0.10 → 0.04 | 0.10 → 0.14 | 0.01 |
| yas-marina-2 | 0.12 / 0.43 | 14 % | 0.08 | 0.05 / 0.32 | 4 % | 0.10 → 0.05 | 0.07 → 0.02 | 0.02 → 0.00 | 0.00 |
| marina-bay-1 | 0.08 / 0.20 | 23 % | 0.07 | 0.05 / 0.19 | 7 % | 0.09 → 0.06 | 0.07 → 0.02 | 0.16 → 0.05 | 0.00 |
| istanbul-1 | 0.32 / 0.44 | 52 % | 0.23 | 0.06 / 0.10 | 8 % | 0.33 → 0.06 | 0.15 → 0.03 | 0.19 → 0.08 | 0.01 |
| yeongam-1 | 0.07 / 0.88 | 11 % | 0.06 | 0.04 / 0.94 | 3 % | 0.07 → 0.05 | 0.05 → 0.02 | 0.06 → 0.01 | 0.01 |
| valencia-1 | 0.13 / 1.21 | 45 % | 0.13 | 0.07 / 1.29 | 9 % | 0.13 → 0.08 | 0.12 → 0.01 | 0.21 → 0.00 | 0.00 |
| spielberg-3 | 0.08 / 0.17 | 18 % | 0.08 | 0.06 / 0.18 | 12 % | 0.09 → 0.06 | 0.06 → 0.03 | 0.08 → 0.08 | 0.02 |
| hockenheimring-4 | 0.18 / 0.23 | 42 % | 0.18 | 0.06 / 0.10 | 9 % | 0.19 → 0.06 | 0.04 → 0.02 | 0.16 → 0.06 | 0.01 |
| hockenheimring-2 | 0.09 / 0.35 | 20 % | 0.08 | 0.05 / 0.19 | 5 % | 0.10 → 0.06 | 0.06 → 0.02 | 0.08 → 0.02 | 0.00 |
| monza-6 | 0.07 / 0.42 | 17 % | 0.07 | 0.06 / 0.60 | 6 % | 0.07 → 0.05 | 0.05 → 0.02 | 0.06 → 0.02 | 0.00 |
| spa-francorchamps-2 | 0.57 / 1.41 | 35 % | 0.07 | 0.04 / 1.20 | 3 % | 0.57 → 0.05 | 0.55 → 0.02 | 1.12 → 1.10 | 0.00 |
| suzuka-1 | 0.11 / 0.33 | 18 % | 0.09 | 0.05 / 0.10 | 3 % | 0.14 → 0.06 | 0.07 → 0.03 | 0.00 → 0.02 | 0.01 |
| imola-3 | 0.35 / 0.56 | 31 % | 0.09 | 0.05 / 0.10 | 5 % | 0.35 → 0.05 | 0.31 → 0.02 | 0.15 → 0.05 | 0.01 |
| magny-cours-3 | 2.05 / 2.61 | 49 % | 2.00 | 0.49 / 2.24 | 15 % | 1.95 → 0.46 | 0.19 → 0.03 | 2.19 → 2.19 | 0.02 |
| jeddah-1 | 0.00 / 0.46 | 1 % | 0.00 | 0.00 / 0.14 | 0 % | 0.00 → 0.00 | 0.00 → 0.00 | 0.00 → 0.00 | 0.00 |
| indianapolis-2 | 0.15 / 0.58 | 27 % | 0.15 | 0.06 / 0.17 | 7 % | 0.19 → 0.06 | 0.04 → 0.02 | 0.19 → 0.06 | 0.01 |
| nurburgring-3 | 0.27 / 0.99 | 36 % | 0.25 | 0.05 / 0.79 | 5 % | 0.26 → 0.05 | 0.08 → 0.04 | 0.19 → 0.06 | 0.01 |
| jerez-2 | 0.34 / 1.06 | 35 % | 0.34 | 0.05 / 0.58 | 6 % | 0.41 → 0.05 | 0.04 → 0.02 | 0.02 → 0.01 | 0.01 |

Mediana de los 35 p95: **0,139 m antes → 0,125 (solo remap) → 0,053 después**; muestras con más de 5 cm: mediana 27 % → 6 %.
El peor p95 pasa de 2,05 m a 0,49 m (Magny-Cours, §4). Lo que queda de 4-8 cm es sobre todo pianos y la mediana a lo
largo del perfil; ninguna rueda flota más de 2 cm (p95).

## 2. Causas

1. **Cuota de vuelta de dos curvas distintas (todas las pistas).** La vista leía la altura con
   `heightSampler(spline)(progress)`: la cuota del motor (`engine/venue.js circuitFor`, puntos cada 6 m suavizados) sobre la
   spline de 2 m, 0,2-1,5 % más larga. El mismo `progress` caía hasta 23 m más allá (Monza, recta enderezada), 12 m en Spa-2
   y Silverstone, 9 m en Mónaco: en una cuesta del 10 % son 0,9 m de coche dentro del monte (y flotando en la bajada). Era el
   error del eje: Spa-2 0,55 → 0,02 m, Mónaco 0,43 → 0,03, Imola 0,31 → 0,02, Interlagos 0,24 → 0,01.
2. **Peralte y bombeo.** La altura era la del eje, pero la trazada va hasta 7 m a un lado y la calzada tiene pendiente
   lateral (Shanghái T1-T2 un 12 %: 0,34 m de rueda dentro; Interlagos, Estambul, Jerez, Nürburgring 0,25-0,35 m).
3. **La caja arrastraba las ruedas.** El cabeceo del motor (hasta 0,06 rad al frenar) y el balanceo (0,09 rad) giraban el coche
   entero sobre el centro de la batalla: 11 cm de rueda delantera dentro del asfalto al frenar, 7 cm de una rueda en curva
   (cálculo; la tabla es estática y no lo incluye).
4. **Parrilla.** Mónaco, Montreal, Imola y Monza tenían la parrilla pintada medida el 29/11 pero apagada (`use: false`: sus
   casillas caen fuera de wl/wr porque la spline va por un lado de la recta) y 14 mallas añadidas después no se habían
   revisado: en todas, la parrilla por defecto (pole 6 m tras la meta) y el pórtico en la meta. Distancia a la pintada:
   **185 m** en Montreal, 125 m en Imola, 118 m en Yas Marina 2021, 40 m en Spielberg, 25 m en Valencia, 20 m en Mónaco y Monza.
5. Los coches GLB no tienen culpa: su rueda más baja queda a 0-7 cm del suelo en los 155 con métricas.

## 3. Cambios

- `three/assets/roadHeight.js` (nuevo, puro; `assetCircuit.js` lo reexporta): `splineMetresOf` proyecta cada punto del
  circuito del motor sobre la spline y `heightSampler(spline, circuit)` lee la altura donde se dibuja el coche.
  `loadCircuitAsset(asset, renderer, circuit)`; todos los usos de `state.heightAt` en la vista (coches, coche de seguridad,
  pórtico, gradas, focos, cámaras) pasan cuotas del motor y ganan con ello.
- **Perfil transversal medido en la malla**: `tools/assets/road_profile.mjs` (parámetros en `assets.config.json roadProfile`)
  escribe `data/circuits/<id>/road-profile.json` (esquema `engine/packs/schema/road-profile.schema.json`; 20-45 KB por
  circuito, 1,1 MB en total, un trozo de carga diferida por circuito con `data/circuits/roadProfiles.js`): altura del asfalto
  en el eje y de −10 a +10 m cada 2 m en cada punto del motor, siguiendo la superficie desde el eje y solo dentro de wl/wr
  más el alcance del piano (el muro de boxes no levanta coches). `roadSurfaceSampler` + `carOnRoad` dan altura, cabeceo y
  balanceo de carretera en la posición del coche; `Race3D.js` los aplica (balanceo de carretera menos el dinámico).
- `three/suspension.js` (nuevo): el cabeceo y balanceo de la caja se deshacen en las ruedas (nodos del GLB con su buje de
  `manager-assets.json metrics.wheelHubs`, pivotes del coche procedural); solo se suma y resta la elevación, así el equipo de
  boxes puede seguir moviendo las ruedas.
- Parrilla: `review.grid.fit` y `engine/trackData.js fitColumns`: pole, paso y línea de salida de la malla y las dos columnas
  desplazadas a lo ancho lo justo para que las `race-sim.json grid.fitSlots` (26) primeras casillas queden en el asfalto del
  motor (escalonado conservado; en Monza, donde no cabe, repartidas entre bordes). Activado en Mónaco, Montreal, Imola y Monza
  y en cinco parrillas nuevas medidas con `extract_grid.py --render` y revisadas a ojo en el recorte (`grid_crop.py`):
  Silverstone 2010 (pole +0,8 m, salida +4,5), Barcelona 2023 (−6,9 / −4,3), Yas Marina 2021 (−121,4), Valencia (−28,7 /
  −23,6, raya a cuadros) y Spielberg (+37,5); en esas cinco las casillas caben y no se mueven. `build_assets.py` copia `fit`
  a `data/splines.json` (solo cambian esos nueve `grid`). El pórtico sigue a la línea de salida (`gantryShareOf`).
- Golden del modo rápido y salida parada de `gridMesh.test.js` en verde. `three/cameras.test.js` falla por 21 zonas de
  cámara frente a 35 splines: ya fallaba antes de esta rama (no se toca el realizador).

Capturas en la app (puerto propio, `hudPit.mjs`) en `grid-height/`: `interlagos-1995-grid.png` (coches en sus casillas
pintadas bajo el pórtico), `interlagos-1995-senna-s.png` y `interlagos-1995-chase.png` (S do Senna peraltado, ruedas sobre
el asfalto) y `bahrain-2006-grid.png`.

## 4. Pendiente

- **Magny-Cours (magny-cours-3)**: el GLB tiene dos superficies inclinadas superpuestas en media vuelta (pendiente lateral
  aparente del 40 %); el perfil sigue la más cercana a la spline: p95 0,49 m y parrilla 2,2 m. Revisar la malla. Su parrilla
  pintada (pole +18,7 m, columnas −6,6 / +2,35) no se ha activado.
- **Picos aislados de 1-3 m en 20-40 m de vuelta**: Mónaco 1180-1222 m (dos tableros a 5,5 m en la horquilla del Loews sobre
  el túnel), Spa-4 0-260 m y la parrilla de Spa-2 (~1,1-1,4 m: objetos sobre la recta de meta), Valencia 5025 m (puente),
  Silverstone-7 1970 m, Yeongam 400 m. La medida no distingue si es la vista o un objeto sobre la pista.
- **Columnas desplazadas** en Montreal (5,8 m), Imola (6,8 m), Mónaco (2,6 m) y Monza (hasta 11 m): los coches están en su
  sitio a lo largo, pero a un lado de las casillas pintadas hasta medir el ancho real de esas rectas (wl/wr y trazada: cambio
  de motor con golden nuevo). En Monza (monza-7) la spline de la recta va junto al muro de boxes: rehacerla.
- **Parrillas sin activar**: Marina Bay (casillas en dos filas a distinta altura lateral: dudosa), Hockenheim 1982-91 (confianza
  media), Jerez (columnas a −14/−9 m: probablemente no es la recta), Magny-Cours; sin casillas detectadas en Monza 1976-99,
  Suzuka 1987-2002, Jeddah e Indianápolis; Barcelona 2007-2020 no pudo renderizarse. Siguen con la parrilla por defecto.
- La caché del pipeline tiene una calle de boxes de Melbourne distinta de la de `data/splines.json` (no es de esta rama: al
  regenerar las splines se dejó la versionada).
- Capturas en Mónaco, Montreal e Imola: no son primera carrera de ninguna temporada y `hudPit.mjs` solo llega a la primera.
