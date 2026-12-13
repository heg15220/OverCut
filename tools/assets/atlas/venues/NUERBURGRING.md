# Cubiertas del Nürburgring

Las sedes 70 y 94 comparten origen geodésico en 6,9475° E y 50,33556° N.
La altura relativa se refiere a 624 m para Nordschleife y 619 m para
Grand-Prix-Strecke. El módulo vuelve a calcular las elevaciones en la
malla de cada trazado. Ambos conservan la grada de 459 m de la recta.
En el modelo 70 las otras dos gradas quedan a unos 588 y 742 m de la
pista, fuera de los 340 m que usa Atlas para generar asientos. Sus
marquesinas se omiten cuando la grada correspondiente está ausente.

## Procedencia

©GeoBasis-DE / LVermGeoRP (2026), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0),
[http://www.lvermgeo.rlp.de](http://www.lvermgeo.rlp.de) [Daten bearbeitet].
La [ortofoto DOP20](https://geo4.service24.rlp.de/wms/rp_dop20.fcgi?SERVICE=WMS&REQUEST=GetCapabilities)
permite identificar los aleros, explanadas y estructuras. El
[modelo de superficie DOM1](https://geobasis-rlp.de/data/dom1/current/tif/)
y el [terreno DGM1](https://geobasis-rlp.de/data/dgm1/current/tif/) son
de 2025 y tienen malla de 1 m. Las huellas provienen de Overture Maps
Foundation y colaboradores. Vías y cartografía de © OpenStreetMap
contributors, ODbL 1.0.

La [serie de resistencia](https://www.nuerburgring-langstrecken-serie.de/language/de/2009/02/27/neue-haupttribuene-bietet-platz-fuer-5000-fans/)
describe la renovación de la grada de meta. Se contrastó la estructura con
las vistas de [BMW M](https://www.bmw-m.com/en/topics/magazine-article-pool/25-jahre-bmw-m-und-nuerburgring.html)
y [Speed Heads](https://www.speedheads.de/auto-news/nuerburgring-das-drohende-aus-und-die-folgen-0006957.html).
El [plano del evento](https://www.cup-tourenwagen-trophy.de/wp-content/uploads/2018/06/Fahrerlager2015.pdf#page=2)
identifica T4. El [MSC Adenau](https://www.mscadenau.de/files/info/2016/01_2016/MSC%20Adenau%20Info%2001_2016.pdf#page=29)
identifica la tribuna Mercedes como T4a. Las fotografías sirvieron de
referencia. Todos los componentes gráficos de las cubiertas son propios.

## Ajuste y calidad

El ajuste trabaja en metros, con ejes este y sur. Los extremos de cada
sector identifican los asientos, con independencia del orden del archivo.
La posición de cada fila y el perfil del público proceden del mismo
generador de la grada. El DOM capta la cubierta sobre el último asiento.
Para separar ambas superficies se estima la contrahuella en 0,38 m para
meta, 0,41 m para T4 y 0,365 m para T4a. Se conservan el número de filas,
la separación horizontal y el aforo.

- **Recta de meta.** Se detecta el primer retorno alto en cada sección y
  se descartan anomalías antes de ajustar dos aleros independientes. En la
  sede 94 sus cotas de referencia son 12,890 y 11,052 m sobre el origen
  local. En la 70 se obtienen 7,676 y 5,838 m. Quedan seis resaltes de
  cubierta con soporte suficiente en el modelo de superficie. El borde
  trasero sigue las paredes del complejo para evitar una segunda cubierta
  sobre los edificios.
- **T4.** La franja cubierta de 184,9 por 25,2 m sigue un plano con
  pendiente longitudinal aproximada del 0,99 % y transversal del −5,05 %.
  Tras descartar los tirantes y otros retornos elevados se conservan
  3.472 muestras. Diecinueve mástiles, separados 10 m, se ajustan por
  separado. Las filas delanteras permanecen descubiertas.
- **T4a.** El contorno de retornos altos define un arco de radio exterior
  32,1 m. Se usan siete secciones radiales entre 12,4 y 32,1 m y 924
  muestras en total. Las medianas de esas bandas ascienden de 8,25 a
  11,17 m sobre el origen de la sede. Las patas de los siete soportes se
  desplazan por sus radios hasta quedar detrás del borde real de los
  escalones. Se mantiene descubierto el sector abierto del extremo.
- **Vegetación.** En la sede 94 el primer filtro de explanadas descarta
  71 detecciones. Los mástiles, aristas de cubierta y estructuras altas
  anexas explican 28 máximos adicionales. De 5.543 candidatos se conservan
  5.444, incluidos los 12 árboles cartografiados individualmente y los 23
  de alineaciones. La sede 70 conserva sus 8.400 candidatos.

Los perfiles, herrajes, tensores, puntos de apoyo y acabados son
aproximaciones. Los residuos de los ajustes solo describen su concordancia
con la malla local. La comprobación de gálibo usa límites conservadores
sobre las últimas filas. Las distancias a pista se calculan sobre cada
cubierta independiente para no incluir espacios vacíos entre sectores.

| Sector | Cota libre mínima sobre asientos | Margen al borde nominal de pista |
| --- | ---: | ---: |
| 94, dos tramos de meta | 2,29 y 2,36 m | 17,46 m |
| 94, T4 | 2,98 m | 24,62 m |
| 94, T4a | 3,83 m | 26,64 m |
| 70, dos tramos de meta | 2,47 y 2,22 m | 290,59 m |

## Verificación

Con las sedes preparadas, ejecutar desde la raíz
`blender -b --factory-startup --threads 1 --python-exit-code 1 --python tools/assets/atlas/venues/test_nuerburgring.py`.
El test desvía las escrituras a una carpeta independiente. Comprueba los
límites espaciales y temporales de los filtros, el registro de sectores,
la conservación de filas y aforo, las distancias a vías de servicio y la
ausencia de triángulos degenerados. La primera verificación obtuvo 10.016
triángulos en la sede 94 y 5.892 en la 70. Los resultados de la
compilación quedan en `stats.nuerburgring`.
