# Modelos de altura de Noruega

RF-3D-02/03/04, RNF-05/07 y SRS §7.2. Consulta de las fuentes el 13 de diciembre de 2026.

Las dos sedes conservan la imagen Sentinel. Se han usado modelos de altura abiertos del [catálogo de Kartverket](https://kartkatalog.geonorge.no/no/metadata/91bd03b1-54b5-4393-9fd0-3c927b4bb608). Los [términos de Kartverket](https://www.kartverket.no/api-og-data/vilkar-for-bruk) establecen [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) para sus productos gratuitos. Las fotografías aéreas comerciales, los proyectos con acceso restringido y las nubes de puntos originales quedan fuera de este proceso.

## Lånkebanen, 54

© Kartverket, NDH Trondheim-Malvik-Stjørdal 5pkt Midt 2022, proyecto 5922. Recorte, reproyección y agregación por OverCut. Último vuelo documentado del proyecto el 29 de julio de 2022. La densidad nominal es de 5 puntos/m². El paso de 0,25 m corresponde a los rásteres publicados. No expresa precisión ni implica 16 retornos medidos por metro cuadrado.

1. `orthos/norway_project.py --acquire` comprueba el identificador, la fecha, la resolución, el tipo láser y el estado de acceso libre en los catálogos [DTM](https://hoydedata.no/arcgis/rest/services/Prosjekt_DTM/ImageServer) y [DOM](https://hoydedata.no/arcgis/rest/services/Prosjekt_DOM/ImageServer). Las teselas se fijan a esos registros nativos. Se validan cabeceras, cobertura, registro de celda y huellas SHA-256 de los ocho GeoTIFF y de sus muestras.
2. El mosaico ETRS89 / UTM 33N de 5.116 × 5.116 cubre E 295655–296934 y N 7036666–7037945. Primero se resta el terreno a la superficie en centros nativos coincidentes. Cada metro del Atlas recibe 16 submuestras reproyectadas. El terreno usa media recortada y las alturas de objetos usan la mediana superior para conservar discontinuidades. Las alturas siguen sin clasificación.
3. La referencia de carretera es el eje rodado. El terreno excavado debajo del asfalto sesgaría el ajuste. El desfase de −0,01396 m y la desviación absoluta mediana de 0,08480 m se midieron sobre los perfiles NHM previos. Se comprueba de nuevo la concordancia antes de cada exportación y se conserva la referencia inicial para evitar realimentar los perfiles.
4. El proceso escribe únicamente en `tools/assets/.cache/atlas-remote-qa13/norway`. El subdirectorio `raw` conserva la adquisición y `candidate/atlas-lidar` contiene `54.ground`, `54.f32` y `54.json` a 1 m. La ruta sin `--acquire` funciona sin conexión.
5. Tras validar el candidato y conservar un respaldo, si se cambia la versión se instalan juntos los tres ficheros en `atlas-lidar` y se regeneran las secciones de 54 antes del modelo. El generador nacional anterior `atlas/norway.py` sigue generando el par NHM para ambas sedes. Si se ejecuta, aplicar después el candidato de 54.

Ejecutar desde `tools/assets/atlas` con el Python del entorno de Blender y las dependencias del Atlas.

```powershell
python -B orthos/norway_project.py --acquire
$env:ATLAS_CHECK_NDH="1"
python -B orthos/test_norway_project.py -v
```

La validación de reducción compara la celda final y sus dieciséis submuestras del mismo modelo a 0,25 m. La referencia mide la pérdida de detalle al reagrupar celdas, sin constituir una comprobación topográfica independiente. El contorno de edificio se obtiene con el gradiente morfológico de 3 × 3 sobre los polígonos cartografiados. Se conservaron las 53 estimaciones de altura admitidas sobre 111 polígonos.

| Medida respecto a las submuestras de 2022 | NHM anterior | NDH agregado |
| --- | ---: | ---: |
| Error absoluto medio del terreno en toda la ventana | 0,0634 m | 0,0459 m |
| Error absoluto medio de altura de objetos | 0,5735 m | 0,4347 m |
| Error absoluto medio de altura en contornos de edificios | 0,6177 m | 0,4016 m |
| Discrepancias de altura superior a 2 m en esos contornos | 10,39 % | 7,07 % |

## Rudskogen, 37

© Kartverket, Bilde Østfold 2025, proyecto 6423. DOM fotogramétrico abierto a 0,25 m. El [recorte de comprobación](https://hoydedata.no/arcgis/rest/services/Prosjekt_DOM/ImageServer/exportImage?bbox=287344,6586280,287920,6587240&bboxSR=25833&imageSR=25833&size=2304,3840&format=tiff&pixelType=F32&interpolation=RSP_NearestNeighbor&renderingRule=%7B%22rasterFunction%22%3A%22None%22%7D&mosaicRule=%7B%22mosaicMethod%22%3A%22esriMosaicLockRaster%22%2C%22lockRasterIds%22%3A%5B295026%5D%2C%22mosaicOperation%22%3A%22MT_FIRST%22%7D&f=image) ocupa 2.304 × 3.840 píxeles. La función `venues.rudskogen.compare` verifica la huella SHA-256 y extrae 13 perfiles transversales por estructura, con intervalos de 0,125 m interpolados sobre el ráster. Guardar este GeoTIFF en `tools/assets/.cache/atlas-remote-qa13/pit37-295026.tif` para activar la prueba opcional del vuelo.

El par DTM y DOM láser abierto de Østfold de 2015 cubre solo el 57,38 % de la ventana. Los pares de 2022 y 2026 figuran con acceso diferente al abierto. Se conserva el modelo NHM de 1 m para el suelo y los objetos. El DOM de 2025 sirve para contrastar las estructuras elevadas, sin restarle un terreno de otro vuelo.

Los caminos y la escalera proceden de OpenMapTiles y © colaboradores de OpenStreetMap. La caseta está cartografiada por Overture Maps Foundation y sus colaboradores. Se conservan las atribuciones ODbL 1.0 del Atlas. [Gatebil documenta el montaje y la división de la antigua Operabroen](https://gatebil.no/endelig-bro-over-til-kollen/) y [confirma el enlace con la colina interior](https://gatebil.no/rudskogen2015/). La fotografía del organizador se consultó para interpretar la celosía y los paneles. No se distribuye con el modelo.

- La pasarela entre paddock y colina tiene 61,41 m entre extremos de tablero. El centro medido de la banda queda aproximadamente 0,55 m al sur de la senda cartografiada. La mediana de cotas máximas es 10,599 m sobre el datum local de 162 m. La reconstrucción usa 10,59 m. Se modela este vano y sus accesos, sin trasladar la longitud completa de la antigua estructura de Oslo.
- El panel de meta mide 21,40 m, con cota máxima mediana de 6,458 m y reconstruida de 6,45 m. La ménsula parte de la caseta existente. El conjunto `atlas-rudskogen-finish` es independiente para poder ocultarlo durante la secuencia de semáforos.
- El perfil de la estructura metálica, los apoyos, acabados, peldaños y la rotulación neutra son interpretaciones. Se comprueban distancias a los bordes de la calzada y a un corredor de boxes de 7,5 m sobre la vía de servicio. Las holguras se refieren a esta escena geométrica.
- El control opcional de Blender redirige todos los binarios a una carpeta auxiliar. La reconstrucción normal funciona sin descargar el DSM ni conservar la caché de comprobación.

```powershell
$env:ATLAS_CHECK_RUDSKOGEN="1"
blender -b --factory-startup --threads 1 --python-exit-code 1 --python venues/test_rudskogen.py
```
