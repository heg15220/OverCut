# Calles interiores de óvalos de tierra

RF-SIM-12, RF-3D-02/03, RNF-05/07 y SRS §7.2.

Se revisaron las 32 sedes que aún usaban el margen provisional. Cinco tienen tanto una zona de intervención documentada como una conexión interior visible en el vuelo. En competición real, según la prueba, la parada puede estar limitada a una neutralización o a una reparación concreta. OverCut adapta esas superficies a sus propias maniobras de servicio. Las posiciones de los equipos, los empalmes con la pista, el límite de velocidad y el ancho de la calle del juego son estimaciones. La clasificación `survey` acredita un registro sobre imagen o cartografía, sin certificar un levantamiento de precisión.

## Cinco registros nuevos

`photo_extra.py` conserva el identificador de cada vuelo, la revisión de la pista y las coordenadas del vial en el sistema local de [PHOTO.md](PHOTO.md). Las dos distancias de cada frente están medidas a lo largo del eje desde la línea de cronometraje. La reproducción usa el recorte original del Atlas. Las coordenadas de la imagen están orientadas con la vuelta en dirección de izquierda a derecha por la recta de meta.

| Sede | Observación y alcance | Frente en metros |
| --- | --- | --- |
| 39 Port Royal | El [reglamento de 2025, pág. 17](https://www.portroyalspeedway.com/downloads/get.aspx?i=1060333#page=17) distingue la zona de las finales en la pista de arrastre de tractores del acceso exterior de clasificación. Se tomó la primera. El [vuelo de abril de 2022](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/pa_m_4007729_se_18_060_20220428) muestra la franja clara dentro del óvalo y el retorno paralelo a meta. Se deja libre la pequeña construcción en el borde de salida. | −48 a +41 |
| 79 Eldora | El [plano del recinto](https://www.eldoraspeedway.com/tickets/pit-access-map/) sitúa el paddock dentro del óvalo. Los [procedimientos de pista, pág. 3](https://www.eldoraspeedway.com/forms/e24_race_procedures.pdf#page=3) indican la reincorporación por la curva 1. Los [dos](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/oh_m_4008444_nw_16_060_20250602) [recortes](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/oh_m_4008443_ne_16_060_20250602) de junio de 2025 muestran la calle transversal entre las filas de estacionamiento y el muro de la recta. La entrada utilizada es la abertura de la curva 4. | −55 a +74 |
| 80 Knoxville | El [reglamento de 2025, pág. 13](https://www.knoxvilleraceway.com/downloads/get.aspx?i=1012784#page=13) identifica el acceso a la zona de trabajo en la curva 4. Se siguió la vía pavimentada que recorre el frente interior, visible en el [vuelo de agosto de 2025](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ia_m_4109348_nw_15_060_20250821) y en los segmentos de servicio del contexto geográfico. Se usa el ramal abierto de la curva 1 para la salida. | −59 a +75 |
| 88 Williams Grove | Los [procedimientos de 2025, pág. 35](https://www.williamsgrove.com/downloads/get.aspx?i=1132078#page=35) distinguen el acceso interior de la curva 3 del acceso exterior de la curva 2. El [vuelo de mayo de 2022](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/pa_m_4007756_se_18_060_20220510) muestra el ramal de tierra que rodea la curva por dentro, enlaza con la explanada de la recta y sale antes de la balsa. Se ha estimado la transición entre el cuello de acceso y la explanada. | −123 a +66 |
| 91 Volusia | El [reglamento de 2025, apartado V](https://volusiaspeedwaypark.com/wp-content/uploads/sites/14/2025/01/2025VSPGeneralRulebook.pdf#page=13) ubica el área de trabajo sobre el asfalto de la recta de meta. En el [vuelo de octubre de 2025](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_2908154_nw_17_030_20251030) se distinguen el paso entre las dos hileras de protecciones amarillas, la zona pavimentada y la abertura de salida. | −52 a +48 |

## Decisiones para los 27 márgenes provisionales

La inspección cubrió la misma vista de la recta, sus conexiones y el contexto de la variante seleccionada. Los identificadores de los vuelos están en los recortes geográficos del Atlas. Las limitaciones describen la evidencia disponible, no la ausencia de servicios en la pista real.

| Sedes | Motivo para conservar `apron` |
| --- | --- |
| 4 Coronado, 43 Coliseum, 74 Chili Bowl, 147 Daytona RX | La superficie del aeropuerto, el campo del estadio, la cubierta del recinto y la explanada del evento temporal impiden identificar la calle durante la competición en el vuelo disponible. |
| 15 Huset’s, 22 Millbridge, 42 I-55, 50 Fairbury, 77 Kokomo, 96 Limaland | Las explanadas y los pasos perimetrales visibles no definen una fila interior de reparación con dos accesos inequívocos. |
| 25 Slinger, 27 Kern, 90 Bullring, 101 y 135 Lanier, 137 Irwindale | Se mantienen los descartes descritos en [PHOTO.md](PHOTO.md). Los [procedimientos de Slinger](https://slingersuperspeedway.com/content/files/2025/12/2025-ON-TRACK-Procedures-Slinger-Speedway.pdf), el [anuncio del Bullring](https://www.lvmsbullring.com/media/news/open-wheel-showdown-announces-details-for-5th-annual-event.html) y las [indicaciones de Irwindale](https://www.srlsouthwesttour.com/updates-and-helpful-information-all-divisions-all-star-showdown/) describen áreas de uso temporal. Faltan los extremos y la posición concreta de las filas entre los cruces de pista y las superficies compartidas. En Kern se evitó aplicar el reglamento del óvalo de tierra al de asfalto. |
| 34 Lincoln, 35 Lucas Oil, 46 Cedar Lake, 62 Weedsport, 65 Lernerville, 103 Charlotte | Hay vías transversales, conexiones de mantenimiento o ramales interiores. No se distingue una fila continua de puestos en la alineación de meta. En Cedar Lake parte del recinto está ocupada por una balsa. |
| 44 Bark River, 49 Crandon, 68 Wild West | Conviven accesos paralelos, otras ramas de pista y zonas de salida. No hay un eje inequívoco para el servicio de la variante seleccionada. |
| 54 HellRX | El recorte de Sentinel-2 no resuelve los límites de la vía. |
| 67 Firebird West | Se conserva el registro provisional sobre la explanada de 2025 de `registry.active_source`. La conexión corta 6A utiliza una variante distinta de la que da acceso a los garajes exteriores. |

## Validación reproducible

Con el Python del Atlas desde la raíz, `tools/assets/atlas/pit/test_photo_extra.py` valida fuentes, coincidencia de revisión, un único cruce de meta, curvatura, ancho libre, estabilidad del empaquetado y rechazo de ejes caducados. El registro no exige escribir en el directorio de escenas. Tras instalar los GLB, repetir `pit/check.py --published --strict --strict-wheels --tag infield 39 79 80 88 91` para comprobar los recorridos sobre la malla efectiva.
