# Calles de boxes del Atlas

## Frentes de boxes

`front.py` mejora 31 tramos de fachada en Miami, Laguna Seca, Thruxton, Navarra, MotorLand, Magny-Cours, Sandown, Winton, Knockhill, Barcelona, Imola, Snetterton, Austin, Interlagos, Brands Hatch, Suzuka, Sebring, Motegi, Donington, Oulton Park y Zolder. Jerez tiene [un modelo específico](../venues/JEREZ.md).

La selección exige una fachada exterior larga orientada hacia el carril registrado. Se comprueba que la puerta retranqueada quede dentro del polígono y que el vuelo de la marquesina respete el volumen de paso en toda su longitud. Los componentes reutilizan las mallas y materiales del edificio. Las divisiones, los herrajes, colores, profundidad de puertas y relieves de cubierta son estimaciones visuales. Los paneles de Barcelona y cuerpos elevados de MotorLand siguen la distribución aproximada de las ortofotos.

- En [Navarra](https://www.circuitodenavarra.com/circuit) seguimos la ficha del edificio principal con 29 garajes de 7 m de frente, 17 divisiones en la planta superior y terraza. La posición de los extremos de servicio es estimada.
- La [ficha técnica de MotorLand](https://www.motorlandaragon.com/es/circuito-de-velocidad/ficha-tecnica-velocidad) indica 35 espacios. Se reparten en el paño principal.
- En Barcelona el [manual del circuito](https://www.circuitcat.com/wp-content/uploads/2017/01/Manual-del-Oficial-de-Carrera-2017.pdf#page=6) indica 50 garajes y el [alzado de boxes](https://www.circuitcat.com/wp-content/uploads/2024/04/RP-24HM-2024-CAT-v1-17042024.pdf#page=37) sitúa el dintel a 3,60 m.

Ejecutar `pit/test_front.py` con el Python del Atlas tras compilar. El informe de Blender conserva las medidas por tramo en `stats.pitFront.runs`. El número de módulos estimado es solo visual y no determina las plazas para las paradas del motor.

## Sitio para los mecánicos

RF-SIM-12, RF-3D-02/03, RNF-07 y SRS §7.2. El motor reparte los equipos por todo el frente de garajes, con entre 2 y 21 equipos, así que cualquier punto del frente puede ser un box. `atlasService` de `tools/assets/assets.config.json` fija la franja que debe quedar libre: 3,45 m desde el centro del coche hacia los garajes, 4,9 m por delante y 4,2 m por detrás, entre 0,35 y 1,8 m de altura. `service.py` la reserva al construir. Los edificios, muros, vallas, árboles y puestos de asistencia que entran en ella se retranquean hasta su borde. La calle, los boxes y las cotas del carril no cambian. Si el terreno sube o baja más de `riseM`, la plataforma se prolonga hasta las puertas.

`crew-audit.mjs` lo comprueba en 129 posiciones por circuito con los puestos de todas las épocas de `data/balance/pit-crew.json`, incluidos los de repostaje. Falla si algún mecánico queda a menos de `clearance.figureRadiusM` de una malla o sobre un escalón mayor que `riseM`. También falla si `atlasService` se queda corto para los puestos.

```powershell
node pit/crew-audit.mjs --strict                 # modelos instalados
node pit/crew-audit.mjs --stage --strict 161 13  # antes de instalar
node pit/crew-audit.mjs --layouts --strict       # versiones históricas de collect.py
```

Los edificios con módulo propio pueden necesitar un ajuste. `setbackM` en `landmarks/catalog.json` aleja un edificio de la calle y `venues/city/c<id>.py` coloca los pilares de cada urbano.

## Cobertura de este corte

Se han registrado 154 vías de servicio para los recorridos cerrados. En 114 casos hay ejes cartográficos en `ways.json`, siete proceden de [ortofotografía](PHOTO.md), cinco de [accesos interiores documentados](PHOTO_EXTRA.md) y en Chicago se usa el [plano del evento de 2025](https://www.nascarchicago.com/wp-content/uploads/sites/1039/2025/06/05/CHI-25-1288109-2025-CSR-Course-Map-Clubs-1.pdf) y la ortofoto. Los otros 27 conservan la marca `apron`. Representan una vía provisional sobre una zona despejada cuando falta evidencia suficiente de la ruta exacta de competición. No mezclar revisiones del trazado y de los boxes.

El registro vive en coordenadas métricas de la escena. `registry.py` elige la rama, el lado y el intervalo de garajes. `deck.py` encaja la superficie en la malla y mide la cota en la entrada y la salida. `pack.py` vincula la geometría y los puntos de cronometraje a la revisión del circuito. Desde la raíz, con el Python y las variables de la [guía del Atlas](../README.md), se puede reconstruir el registro antes de compilar.

```powershell
& $python tools/assets/atlas/pit/registry.py
& $python tools/assets/atlas/pit/pack.py --review
```

Consultar los controles de [contacto con el firme](check.md) y [tráfico y servicio](traffic.md). Una trayectoria libre de obstáculos en la malla comprueba la jugabilidad. La documentación de la época determina la confianza geográfica.

## Boxes de Madrid, Bakú, Singapur, Buddh y Lusail

Las distancias de la tabla son del modelo. El frente de servicio está en metros sobre la vía respecto al cruce de meta y su posición se estima a partir de las huellas de edificios de Overture. La holgura es la menor distancia horizontal entre la plataforma de 7,5 m y el borde de la pista durante ese frente. No equivale al ancho libre de la calle después de colocar los muros.

| Sede y vía de OpenStreetMap | Lado | Recorrido | Frente | Holgura |
|---|---|---:|---:|---:|
| 153 [MADRING](https://www.openstreetmap.org/way/1552567031) | Derecho | 851,8 m | −175 a +125 | 1,63 m |
| 154 [Bakú](https://www.openstreetmap.org/way/1513267145) | Izquierdo | 529,0 m | −110 a +145 | 2,18 m |
| 155 [Singapur 2023+](https://www.openstreetmap.org/way/100484287) | Izquierdo | 762,4 m | −195 a +123 | 2,74 m |
| 156 [Buddh](https://www.openstreetmap.org/way/188019426) | Derecho | 775,2 m | −280 a +103 | 2,36 m |
| 157 [Entrada F1](https://www.openstreetmap.org/way/1037707300) y [calle de Lusail](https://www.openstreetmap.org/way/196193732) | Derecho | 1173,1 m | −185 a +194 | 3,57 m |

Madrid sigue el ramal de IFEMA cartografiado en diciembre de 2026. La ortofoto del recinto previa a las obras no permite confirmar sus extremos. En Bakú se separó la plataforma de la recta y se redondeó la incorporación de la primera curva. En Singapur y Buddh se desplazó hacia la pista la franja de servicio que coincidía con el borde de los edificios. En Buddh la identificación se basa en la rama paralela que une la última curva con la recta junto a los garajes. En Lusail se suavizó la aproximación por el acceso de F1 hasta el octavo nodo. Los empalmes, puestos y límites del simulador son estimaciones, sin medición topográfica de cada puerta.

Geometría de Madrid © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright). Geometría de las otras cuatro vías © OpenTrackData v0.1.0, derivada de © colaboradores de OpenStreetMap. Los datos se distribuyen bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Solo se toman longitud y latitud de los GeoJSON. Las cotas del vial se calculan sobre la escena.

Para repetir la selección de `collect.py`, usar los ficheros de OpenTrackData en `tools/assets/.cache/atlas/tracks/geojson/` y la respuesta a `[out:json];way(1552567031);out geom;` de Overpass en `tools/assets/.cache/atlas/osm/madring-pit.json`. La compilación normal lee `ways.json` sin acceder a la red. Cada firma de `FRONTAGES` verifica el eje local antes del ajuste. Si la cartografía cambia, revisar las estaciones y las holguras antes de actualizar la firma. Ejecutar `pit/test_gp.py` con el Python del Atlas para cotejar la selección, la orientación, los empalmes y el paso por meta.

## Criterios de registro y comprobación

RF-SIM-10/12, RF-3D-01/02/03/04, RF-CAR-02/03, RNF-02/03/04/05/06/07/08/09 y SRS §7.2.

1. Medir el recorrido de entrada, parada y salida que dibuja el juego respecto a la escena de cada circuito cerrado. Conservar una comparación por sede.
2. Partir de los viales cartografiados y del mismo marco local de metros que emplea Blender. Identificar las ramas que sirven a la variante elegida. Comprobar la continuidad, el lado de acceso, la curvatura, los desniveles y el paso por la meta antes de usar una ruta.
3. Distinguir las posiciones medidas de las estimaciones. Excluir las vías de servicio ajenas al trazado y las calles de otra época. Mantener el comportamiento de las temporadas históricas y las sesiones guardadas.
4. Verificar los recorridos con el motor, la cámara, la malla exportada y la comprobación de contacto con la superficie. Registrar limitaciones y repetir las pruebas tras cada actualización de datos.
