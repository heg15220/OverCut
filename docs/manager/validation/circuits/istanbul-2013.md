# Estambul 2013 · Salida, trazada y duelos

RF-3D-03/04, RF-SIM-01/07/10/12, RNF-05/07 y SRS §7.2.

## Fallo reproducido

En el GLB histórico `istanbul-1` el eje de pista enlazaba con el ramal de boxes en la abertura del muro. En la recta, los dos ejes están separados unos 16 m. La parrilla, la primera cámara y el semáforo se colocaban a partir del mismo eje incorrecto. Se reprodujo el encuadre gris con el modelo histórico y se validó la corrección con una parrilla personalizada de 2013.

## Geometría y límites de la comprobación

`tools/assets/istanbul_main.mjs` parte de la alineación original, mide la altura en los triángulos de Object_169 y conserva el eje fuera de la zona corregida. La calle de boxes tiene su propio recorrido. `engine/mainStraight.test.js` contrasta los 22 puestos y la recta con una referencia transversal independiente de la spline. Comprueba también la ubicación de la primera curva.

El barrido detectó errores de ubicación de la recta o de la parrilla en otros siete modelos. `tools/assets/survey_grid.mjs` contiene las referencias locales de Imola, Indianápolis, Magny-Cours, Monza, Nürburgring, Spa y Suzuka. Los tramos se vuelven a muestrear antes de producir las anchuras, la trazada, los pianos, las alturas y las zonas de cámara.

La referencia geométrica es el GLB instalado. Las superficies contiguas de escapatoria o boxes pueden ensanchar las mediciones de Blender. El manifiesto conserva la desviación medida, el porcentaje de muestras y la distinción entre criterio automático y revisión. En Estambul la desviación máxima bilateral de la vuelta es 3,48 m con el 93,5 % de muestras útiles. Se mantiene la revisión previa. La prueba de salida no certifica el resto de la vuelta.

## Cómo repetir la comprobación gráfica

Desde `tools/assets/atlas`, con los modelos y las dependencias locales instalados, ejecutar

```sh
node check_web.mjs --grid
node check_web.mjs --grid --historical
node check_web.mjs --weekend --historical --launch --2013 istanbul-1
node check_web.mjs --weekend --historical --launch --2013 --seed=oc-road-test istanbul-1
```

Se probaron 159 modelos Atlas y 35 históricos. Se comprueba la visión de los cinco focos y de los dos coches de la primera fila frente a la geometría del circuito y la proyección en 16:9, 21:9, 4:3 y 9:16. La inspección visual adicional de Estambul cubrió el semáforo, la arrancada y el seguimiento por TV. Las capturas locales quedan en `tools/assets/.cache/atlas-stage/qa/weekend/istanbul-1-weekend-2013-*.jpg`.

## Movimiento lateral

`engine/sim/roadDuel.test.js` toma muestras de la posición transversal dibujada durante tres vueltas en cuatro carreras con la semilla `oc-road-test`. Incluye ataques, defensa, paralelos y el primer paso al salir del duelo. Excluye boxes, accidentes y los primeros cinco segundos. Usa el fin de semana oficial de Estambul 2011, Baréin 2024, Shanghái 2013 y el primero de 1988. La composición de los duelos varía al cambiar la simulación. Los percentiles agregados describen la suavidad respecto al eje del circuito y no equivalen a telemetría de aceleraciones del coche en el mundo.

| Medida en la dirección transversal | Antes | Después |
|---|---:|---:|
| Muestras en duelo y transición | 10 759 | 14 736 |
| Velocidad absoluta P95 (m/s) | 4,99 | 3,53 |
| Aceleración absoluta P95 (m/s²) | 18,22 | 10,63 |
| Variación absoluta de aceleración P95 (m/s³) | 92,00 | 65,07 |
| Variación absoluta de aceleración P99 (m/s³) | 144,85 | 91,42 |

## Adelantamientos en recta

Se compararon las mismas 16 semillas por circuito con la maniobra en recta activada y desactivada, manteniendo el DRS en ambos casos. El cociente de adelantamientos por vuelta y coche fue 0,991 en Shanghái y 0,992 en Baréin. La banda de aceptación se mantuvo entre 0,90 y 1,10. En las ocho carreras de Shanghái con seguimiento individual hubo 254 adelantamientos con DRS, de los que 140 se completaron en recta. Ninguno de los 369 adelantamientos confirmados en el conjunto de esas carreras tenía el orden de los pilotos invertido en el punto de confirmación.

Las pruebas complementarias están en `engine/sim/lineFrame.test.js`, `engine/sim/lateral.smooth.test.js`, `engine/sim/duelGeometry.test.js`, `three/cameras.test.js`, `three/atlas/roadFilm.test.js` y `three/circuitDetail/road.test.js`.
