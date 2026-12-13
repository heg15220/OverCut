# Calles de boxes interpretadas en ortofoto

SRS §7.2, RF-SIM-12, RF-3D-02/03 y RNF-05/07.

`photo.py` aporta al registro siete vías interiores con una calzada,
un muro o puestos visibles. Las medidas se han tomado sobre las ortofotos
de USDA NAIP con los mismos ejes, origen y revisión que la carretera del
juego. Los reglamentos, mapas y crónicas sirven para contrastar el uso de
las vías. Ninguna coordenada procede de un simulador.

## Registro en el terreno

1. Girar la foto a los ejes de `pit/inspect_map.py`. El origen es la línea
   de meta. La coordenada `u` aumenta en sentido de carrera, `v` hacia la
   derecha del piloto. Las siete vías observadas se sitúan a la izquierda.
2. Seguir las separaciones entre muros, la pintura, las aberturas de
   entrada y salida y las curvas del borde del asfalto. Estimar el centro
   entre la calle rápida y la zona de intervención, que el juego desplaza
   por separado. Los puntos en `CONTROL` se expresan en metros con una
   cifra decimal para preservar la curvatura al interpolar.
3. Dejar que `registry.centreline` enlace los extremos al trazado, filtre
   la polilínea y la remuestree. Medir la estación de referencia donde la
   vía de boxes cruza el plano de cronometraje de la vuelta. La pareja
   `frontageM` contiene las distancias acumuladas antes y después de esa
   estación, medidas **sobre la vía de boxes**. Incluye la curvatura de
   las filas de Nashville, Oxford y Pensacola.
4. Revisar la línea resultante con la opción `--lane` en la hoja de
   control, una vez actualizado el registro de revisión. La prueba previa
   verificó con `registry.stalls` un único cruce de meta, una polilínea
   simple, el lado interior y una ventana válida en `pack.compact`. Se
   contrastó además el corredor de 7,5 m con las huellas ya construidas.
   La auditoría final de `pit/` comprueba la marcha y la parada del coche
   contra el GLB reconstruido.

La resolución nominal es de 30 o 60 cm por píxel. Las fotos y los
controles manuales permiten una interpretación métrica. No se dispone
de levantamiento topográfico de los límites deportivos. La incertidumbre
visual típica del eje es de 1–3 m en los tramos marcados. Puede ser mayor
en las transiciones abiertas y en los extremos de las filas. Las
conexiones y la anchura común del juego son adaptaciones. La resolución
decimal de los controles evita acumular redondeos y no expresa exactitud
centimétrica.

## Medidas

Los extremos se dan en metros `(u, v)` y se han redondeado a 0,1 m
después del ajuste. La columna «Vía» incluye el enlace a pista de ambos
extremos. La columna «Frente» es el intervalo reservado a las paradas.

| Sede | Inicio del frente | Eje en meta | Fin del frente | Frente | Vía |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 Oswego | (−41.1, −45.6) | (−0.1, −44.1) | (+46.9, −43.1) | −41 a +47 | 340.8 |
| 57 Nashville Fairgrounds | (−141.5, −40.2) | (0, −20.4) | (+71.0, −21.0) | −146 a +71 | 377.6 |
| 117 New Smyrna | (−109.0, −16.3) | (0, −17.7) | (+114.0, −18.7) | −109 a +114 | 262.9 |
| 132 Stafford | (−124.0, −63.8) | (0, −62.6) | (+105.9, −63.8) | −124 a +106 | 420.9 |
| 134 Oxford Plains | (−63.8, −37.9) | (−0.2, −35.8) | (+60.6, −48.4) | −64 a +63 | 241.5 |
| 142 Langley | (−53.0, −19.2) | (0, −17.1) | (+43.0, −15.2) | −53 a +43 | 203.7 |
| 144 Five Flags | (−127.4, −43.6) | (0, −17.8) | (+102.0, −40.0) | −133 a +107 | 340.6 |

## Criterio y referencias por instalación

- **Oswego.** El [reglamento del circuito, apartados 16 y 29](https://www.oswegospeedway.com/downloads/get.aspx?i=722703#page=12)
  permite a los Supermodified la entrada por T3 o T4 en entrenamientos y
  describe la salida de T2. Recomienda T3 con bandera verde y permite
  otras entradas en emergencia. Se modela la variante de **T4 a T2**,
  por la abertura triangular a la salida de la cuarta curva, el corredor
  entre muros y el arco oriental junto a los edificios de servicio. La
  entrada larga de T3 cae al otro lado de la media vuelta del eje del
  juego. Al registrarla se obtenían dos cruces de cronometraje. La variante
  elegida es físicamente visible y permite un cruce único. El frente
  utilizable se ha limitado al tramo recto entre separadores, sin asignar
  paradas en el patio ni en los ramales de acceso.
- **Nashville Fairgrounds.** La [guía de ASA STARS, noviembre de 2025](https://assets.starsnationaltour.com/competitors/2025/stars/ASA-Competition-Guide-Nashville-November-9-2025-F.pdf#page=6)
  sitúa la salida en T1 y describe los boxes asignados. Las plazas
  pintadas comienzan en el arco de T4 y continúan junto al cuarto de
  milla. La vía pasa por delante del muro de trabajo y se separa del
  acceso al aparcamiento. La incorporación se adapta al borde del óvalo.
- **New Smyrna.** La [guía de ASA STARS de 2025, página 4](https://assets.starsnationaltour.com/competitors/2025/stars/ASA-Competition-Guide-New-Smyrna-February-11-2025-Web.pdf#page=4)
  sitúa el puesto 30 en T4 y el 1 en T1. En el vuelo se distinguen
  vehículos de asistencia a ambos lados, el corredor de circulación,
  las franjas de hormigón y las dos aberturas. Se reserva una zona de
  conexión en cada extremo.
- **Stafford.** La [crónica del promotor](https://staffordmotorspeedway.com/2024-oct-4-results/)
  confirma el acceso por T3. Se sigue el vial curvo interior, toda la fila
  de cajones a espaldas del óvalo menor y la salida hacia T2. El
  estrangulamiento próximo al cruce de los viales de servicio se mantiene
  fuera de los ramales de entrada al aparcamiento.
- **Oxford Plains.** El vuelo muestra los dos ramales y sus marcas. La
  [crónica de los equipos en la prueba de 250 vueltas](https://www.shorttrackscene.com/super-late-models/pro-all-stars-series/turning-wrenches-not-wheels-alexander-timmons-reflect-on-oxford-250-crew-experience/)
  identifica una fila de 18 coches frente a la recta y un segundo ramal
  sinuoso para el resto de la parrilla de la [Oxford 250](https://oxfordplains.com/oxford-250).
  El juego usa una sola vía por trazado. Se modela la rama frontal entre
  los extremos de las zonas rayadas. Los enlaces comienzan y terminan
  sobre el faldón común en vez de superponer una segunda trayectoria
  al asfalto usado por el óvalo.
- **Langley.** El [procedimiento de pista de Langley, página 4](https://langley-speedway.com/wp-content/uploads/2025/07/2025_WW_Rules_REV1.pdf#page=4)
  sitúa la entrada en T4. Se ha medido la calle oscura delimitada por
  marcas y separador blanco entre la recta y las plazas del patio. Las
  plazas diagonales del patio se reservan al acceso de los equipos.
- **Five Flags.** La [guía de ASA STARS de Pensacola](https://assets.starsnationaltour.com/competitors/2025/stars/ASA-Competition-Guide-Pensacola-March-15-2025.pdf#page=3)
  y la [información para participantes de la Snowball Derby](https://www.5flagsspeedway.com/downloads/get.aspx?i=1002794)
  documentan la asignación de puestos. Se han seguido el carril entre los
  dos separadores de acceso, la doble curva de la fila pintada y su final
  frente a T1.

## Vuelos y créditos

USDA National Agriculture Imagery Program (NAIP), dominio público de
EE. UU. Enlaces al registro de cada tesela en [Microsoft Planetary
Computer](https://planetarycomputer.microsoft.com/dataset/naip). En
mosaicos de varias teselas se identifica el conjunto utilizado en la sede.

- 19 · [ny_m_4307637_nw_18_060_20241004](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ny_m_4307637_nw_18_060_20241004)
- 57 · [tn_m_3608658_ne_16_030_20250703](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/tn_m_3608658_ne_16_030_20250703), [tn_m_3608650_se_16_030_20250703](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/tn_m_3608650_se_16_030_20250703)
- 117 · [fl_m_2908164_sw_17_030_20251030](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_2908164_sw_17_030_20251030)
- 132 · [ct_m_4107206_nw_18_060_20250802](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ct_m_4107206_nw_18_060_20250802)
- 134 · [me_m_4407053_sw_19_030_20230823_20240103](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/me_m_4407053_sw_19_030_20230823_20240103)
- 142 · [va_m_3707661_ne_18_030_20250620](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/va_m_3707661_ne_18_030_20250620)
- 144 · [fl_m_3008738_nw_16_030_20250928](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_3008738_nw_16_030_20250928), [fl_m_3008738_ne_16_030_20250928](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_3008738_ne_16_030_20250928), [fl_m_3008730_sw_16_030_20250928](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_3008730_sw_16_030_20250928), [fl_m_3008730_se_16_030_20250928](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_3008730_se_16_030_20250928)

## Candidaturas sin registro nuevo

Se mantiene la solución de juego `apron` cuando las imágenes no bastan
para distinguir un corredor de trabajo continuo. Estas decisiones
describen el alcance de la evidencia de cada vuelo, no la ausencia de
cualquier uso de boxes en el recinto.

- **25 Slinger.** [Vuelo de 2024](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/wi_m_4308846_ne_16_060_20241002).
  Un trazado en ocho atraviesa la explanada. Los
  [procedimientos de pista](https://cdn.klabsdev.com/SlingerSpeedway/documents/2025-rules-pdfs/2025-ON-TRACK-Procedures-Slinger-Speedway.pdf)
  contemplan un área de reparaciones. No se pudo asignar una fila
  interior permanente con entrada y salida separadas.
- **27 Kern.** [Vuelo oeste](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3511946_se_11_060_20240615)
  y [vuelo este](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3511947_sw_11_060_20240615)
  de 2024. La [imagen aérea publicada por SRL](https://www.srlsouthwesttour.com/34th-annual-october-classic-news-and-notes/)
  muestra remolques alineados en el interior en fin de semana de
  competición. El recorrido candidato al borde de la explanada cruza
  dos construcciones de la escena. El arco contiguo pertenece al óvalo
  menor y faltan controles inequívocos de la calle rápida.
- **90 The Bullring.** [Vuelo de 2024](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/nv_m_3611548_se_11_060_20240928).
  La explanada tiene bordes y obstáculos, pero las marcas visibles no
  permiten aislar una vía de servicio con fila de puestos.
- **135 Lanier.** [Vuelo oeste](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ga_m_3408350_sw_17_1_20100904)
  y [vuelo este](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ga_m_3408350_se_17_1_20100904)
  de 2010. El anillo interior y el vial transversal son visibles. La
  resolución y el contraste no permiten separar con fiabilidad los
  accesos a boxes de las otras superficies del recinto.
- **137 Irwindale.** [Vuelo de 2024](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3411757_nw_11_060_20240506).
  El centro del recinto combina el segundo óvalo, la configuración en
  ocho y cruces de mantenimiento. Falta una referencia de puestos
  inequívoca en la variante superpuesta.
