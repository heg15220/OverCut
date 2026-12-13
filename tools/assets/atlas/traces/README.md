# Ejes y controles de meta del Atlas

SRS §7.2, RF-3D-02/03 y RNF-05/07. Los ficheros versionados contienen datos en WGS84, en orden longitud, latitud. `reviewed.json` aporta 23 trazados cerrados con sus fuentes y `starts.json` aporta 108 puntos de control. El compilador interpola el punto más cercano de cada segmento y gira el orden del recorrido conservando geometría y orientación. El control es una referencia cartográfica para el juego. Puede diferir de la línea de cronometraje homologada, especialmente en calles temporales y sedes desaparecidas. La precisión de los decimales evita acumular redondeo al reproyectar.

## Origen y uso

* La base de datos geográfica derivada de [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) se distribuye bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Consultas públicas a [Overpass](https://overpass-api.de/) y [OSM API](https://wiki.openstreetmap.org/wiki/API_v0.6). Cada ruta indica el enlace del elemento y, en rutas compuestas, las vías utilizadas. Las referencias a nodos históricos permiten identificar variantes solapadas.
* Las mediciones aéreas de EE. UU. emplean [USGS The National Map](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) y [USDA NAIP](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip), de dominio público. En Florida se consultaron también los [vuelos FDOT](https://ca.dep.state.fl.us/image/rest/services/FDOT_Yearly_Aerials). Se conservan las mediciones de posición, sin redistribuir originales, planos ni fotografías externas desde esta carpeta.
* La referencia que se da para cada carrera sirve para contrastar la secuencia de curvas, sentido, recinto y temporada. Los planos y marcas de terceros mantienen sus derechos. Ningún modelo, textura ni geometría de otro simulador se usa en este proceso.

## Decisiones de trazado y límites

| Sedes | Datos y reconstrucción |
| --- | --- |
| 4 Coronado | Vías OSM unidas por identificador de nodo conforme al [trazado anunciado de NASCAR](https://www.nascarsandiego.com/2025/10/21/nascar-san-diego-unveils-naval-base-coronado-street-course/) y al [plano del recorrido](https://www.nascarsandiego.com/course-layout/). En siete cruces se estima el enlace entre vías con tangentes de 12 a 16 m para evitar que el borde interior de la pista de 15 m se pliegue. También se estima la meta. |
| 6 Adelaide, 47 Chicago | Ejes OSM de calzadas concretas, radios de giro y enlace temporal en Flinders. Se contrastan la [variante australiana](https://www.racetrackwiki.com/weekends/layouts/adelaide-streets/) y el [orden de curvas de Chicago](https://www.nascar.com/gallery/turn-by-turn-navigation-chicago-street-race/). |
| 15 Huset’s, 39 Port Royal, 50 Fairbury | Bordes de tierra batida y muros en NAIP 2025, 2022 y 2025 respectivamente. Las pendientes se contrastan con los retornos de 3DEP. En 15 el eje mide 434 m frente a 536 m nominales. [Otra medición de Huset’s](https://sprintcarratings.com/Track.aspx?Track=Husets%2CSD) da 0,28 millas. Escalar la pista para alcanzar un valor de promoción la sacaría de los muros. |
| 27 Kern, 102 South Boston | Corrección local entre eje OSM y corredor transitable de NAIP. Desplazamiento progresivo hacia el interior de 4,6 y 2,25 m respectivamente en las rectas junto a las gradas. |
| 43 LA Coliseum, 74 Chili Bowl | Óvalos temporales estimados dentro de la cancha de [Los Ángeles](https://www.nascar.com/news-media/2022/02/02/la-memorial-coliseum-2022-busch-light-clash-track-construction/) y el pabellón inferior del [SageNet Center](https://cdn.saffire.com/files.ashx?f=SageNet-Center-Layout.pdf&rid=ExpoSquare&t=fg) de [Tulsa](https://ascsracing.com/news/chili-bowl-time-in-tulsa/). Para conservar la planta utilizable en Tulsa se representa un eje de 279 m frente a los 322 m nominales. No se conoce cada montaje temporal. |
| 49 Crandon, 67 Firebird West | Se conserva el sentido antihorario de OSM según el [mapa de Crandon](https://champoffroad.com/events/polaris-world-championships/) y la [variante West de Firebird](https://lapmeta.com/en/track/variation/158). |
| 67 Firebird West, 6A | Se mantiene la variante corta de 0,8 millas y el control de meta del Atlas. El [plano del campeonato ASMA, pág. 20](https://img1.wsimg.com/blobby/go/29d575da-a7e9-4f66-ac4e-90caaf339a86/2026%20ASMA%20RuleBook.pdf#page=21) distingue la conexión 6A de la extensión por el óvalo de la [vuelta completa](https://proautosports.com/forms/pdf/Track%20Maps/west-track.pdf). El corredor de baja reflectancia de [USGS 3DEP de 2020](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/AZ_MaricopaPinal_1_2020/ept.json) muestra el ramal, parcialmente cubierto de polvo en el vuelo NAIP de 7 de junio de 2025. Se desplaza el eje entre ambos márgenes de intensidad y se contrastan 19 puntos de la horquilla suavizada. La referencia de tiempo del juego junto a boxes se estima para la variante corta. |
| 61 Texas, 146 Phoenix, 149 Pocono, 150 Michigan | Geometrías más antiguas recuperables de Overpass, 1 de octubre de 2012. Pueden incluir cambios respecto al año comercial de cada edición. |
| 68 Wild West | Vuelta oriental frente a tribuna sobre el mosaico NAIP de 2017, incluidos los códigos de ambos vuelos. La vía OSM occidental es auxiliar. Se escoge la variante que sube a la primera horquilla y vuelve por la [recta central](https://www.motor1.com/reviews/450347/2021-ram-1500-trx-first-drive/). La pendiente de los taludes en [USGS 3DEP 2018](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/USGS_LPC_NV_Reno_Carson_QL2_2017_LAS_2018/ept.json) ayuda a centrar las tres rectas. La tierra puede cambiar entre eventos, así que se mantiene la marca de estimación. |
| 82 Belle Isle | [Eje histórico de 2021](https://www.openstreetmap.org/way/988444802/history), anterior al traslado del GP al centro de Detroit. |
| 100 Silverstone 2008 | El arco Priory–Brooklands se recupera mediante la [versión original de 2008 de la vía 28381143](https://www.openstreetmap.org/way/28381143/history/1) y se empalma a los tramos aún presentes en octubre de 2012. Meta en la recta National. La edición moderna 66 toma Hamilton Straight. |
| 116 Oran Park | [Changeset 217362 de OSM](https://www.openstreetmap.org/changeset/217362), vía 23104781 de 2008 anterior a la demolición. El eje histórico conserva el cruce a desnivel. |
| 136 y 145 Lakeland | Bordes del óvalo en [FDOT 2008](https://ca.dep.state.fl.us/image/rest/services/FDOT_Yearly_Aerials/Aerial_Imagery_2008/ImageServer) durante su última temporada, contrastados con NOAA Digital Coast 2005, NAIP 2007 y FDOT 2011. La edición de tierra adapta la planta del asfalto. |
| 147 Daytona | Medición de la vía de servicio, paso sobre la explanada, S y curva exterior del International Horseshoe en [FDOT 2018](https://ca.dep.state.fl.us/image/rest/services/FDOT_Yearly_Aerials/Aerial_Imagery_2018/ImageServer), contrastados con [FDOT 2015](https://ca.dep.state.fl.us/image/rest/services/FDOT_Yearly_Aerials/Aerial_Imagery_2015/ImageServer). El evento de [GRC 2016](https://www.nbcsports.com/motor-sports/news/red-bull-grc-daytona-course-layout-revealed) se celebró entre los dos vuelos. La tierra, la posición de la meta y el salto se estiman con el esquema publicado. Se representa la vuelta normal sin el desvío de salida ni la vuelta Joker. |

Las metas se situaron mediante marcas pintadas, pórticos, edificios de cronometraje o la recta de la grada principal. Cuando no se distinguen, pueden existir varias decenas de metros de incertidumbre longitudinal. En la variante Nordschleife se usa T13. En Lånkebanen se aproxima la meta en la recta sur antes del primer desvío de Joker. Cuando falta un punto en `starts.json` se respeta el origen del trazado o el marcador de su fuente. Los óvalos de stock cars usan el sentido antihorario. Esto también vale para 90, donde la etiqueta OSM de sentido único indica el contrario.

## Tsukuba Course 2000 · 73

Se contrastó la ortofoto GSI con el [plano del reglamento para automóviles](https://www.tsukuba-circuit.jp/race/circuit-trial/pdf/4_rulebook2026.pdf#page=23). Una búsqueda de la longitud más próxima a la nominal devolvía el ramal de boxes por el interior de la última curva. Ahora se selecciona la recta exterior de carrera y se sustituye el desvío de motos en la vía 110390474 por el enlace de automóviles 110390472 de OpenStreetMap. Las vías 1577050070 y 110390473 forman la entrada y el carril de servicio por la derecha. Se ha desplazado la referencia de la calle 1,70 m hacia el muro en el tramo frente a los edificios.

El control de meta anterior (139.919667, 36.150126) quedaba en boxes. Se ha trasladado 13,2 m en perpendicular al centro de la recta, sobre la franja blanca visible en GSI. Las cifras decimales conservan el punto de proyección para reproducir la malla. La resolución de la imagen es de aproximadamente un metro por píxel. Se conserva la ventana absoluta de 1.360 m del terreno, las alturas, las aguas y las huellas en el mismo sistema local. La referencia nominal es 2.045 m. La polilínea cartográfica mide aproximadamente 2.120 m, diferencia del 3,7 % señalada en el catálogo como variante estimada. No se escala la pista para acortar el recorrido porque se desajustaría de los edificios y la ortofoto.

Repetir la generación selectiva de `build.mjs 73` y `frames.mjs 73` con `ATLAS_STAGE=1` y `ATLAS_SKIP_SECTIONS=1`. Recalcular `sections.py 73` y repetir ambos comandos sin omitir secciones. Después de comprobar la revisión de `pit/ways.json` frente a `pit/collect.py`, compilar y ejecutar `pit/test_infield.py`.

## Referencias de salida y meta

En Crandon (49) el [plano del organizador](https://crandonoffroad.com/wp-content/uploads/2024/03/Crandon-Map-2023.jpeg) sitúa la meta en el punto 7, separado de la salida simultánea. Se midió la pintura transversal en 59 cortes correlacionados de la [ortofoto NAIP del 11 de septiembre de 2024](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/wi_m_4508825_nw_16_060_20240911). La marca estaba 51,31 m antes de la estación cero previa. La escena usa la referencia local X 10,65 m y Z −106,25 m. La delimitación de los bordes tiene una incertidumbre del orden de 1–2 m. El relieve procede de [NOAA Digital Coast y USGS 3DEP](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/10005/index.html).

En Adelaida (6) se diferencia la parrilla de la línea de cronometraje. La marca de salida queda 26,81 m antes de meta. La revisión de la plataforma de boxes y la de la pista comparten coordenadas y revisión.

## Corredores de las pistas

`edges.json` contiene 190 pares de bordes medidos en los cuatro óvalos. Cada fila guarda este y sur del borde interior, seguidos de este y sur del exterior, en metros respecto a `origin` (longitud y latitud en WGS84). El vuelo se identifica por su ficha, los límites EPSG:3857 y el SHA-256 del recorte de inspección. En EE. UU. se usaron las imágenes orientadas al norte de `atlas-ortho` para los tres óvalos de tierra y la petición FDOT de 1800 × 1800 px registrada en la ficha para Lakeland. En los accesos se prolonga la alineación de los bordes adyacentes. La lectura de una sombra, de tierra removida o de una barrera oculta conlleva incertidumbre.

| Sede | Pares | Anchura modelada | Eje medido | Fuente de altura de contraste |
| --- | ---: | ---: | ---: | --- |
| Huset’s | 45 | 15 m | 434 m | USGS South Dakota 2020 |
| Port Royal | 52 | 18 m | 816 m | USGS Pennsylvania South Central |
| Fairbury | 47 | 21 m | 384 m | USGS Illinois 2014 |
| Lakeland | 46 | 15,5 m | 995 m | NOAA 71 de 2005 |

`corridor.mjs` centra la cinta útil entre ambos bordes. En las zonas más anchas de Huset’s y Fairbury, el rellano interior tiene pendiente plana o inversa en las secciones LiDAR. Para excluirlo se limita la banda peraltada desde el muro a 22 y 25 m respectivamente. La anchura constante de simulación se reduce en los estrechamientos. El ajuste regulariza la variación de curvatura en metros de arco y evalúa una curva Hermite periódica. Las pruebas comparan el recorrido con los controles antes y después del filtrado del compilador. Un error inferior a 1 m frente a estos controles cuantifica el ajuste al muestreo y depende de la precisión original de la ortofoto.

En Daytona, para reproducir los recortes utiliza el `bbox` de `rally.mjs` con `exportImage` de FDOT, `bboxSR=3857`, `imageSR=3857`, `format=png` y tamaños cuadrados de 2200 px para 2015 y 3600 para 2018. El tablero local de inspección orienta la recta del Horseshoe a la derecha, con un paso de 0,33 m y origen definido por `daytonaLocal`. Se midieron 18 controles intermedios del asfalto permanente. La medición sobre la cinta modelada de 9 m da 1202 m de longitud total, frente a los 1194 m publicados. El tramo de tierra estimado ocupa del 8,17 % al 31,67 % de la vuelta. Los controles del asfalto excluyen la porción temporal.

## Reproducción y control

Desde la raíz del proyecto con las dependencias de `tools/assets` instaladas, el primer comando ejecuta las pruebas sin red. Para reconstruir las entradas se conservan las cachés de la descarga original en `tools/assets/.cache`. Una descarga posterior desde OSM puede contener ediciones y nuevos identificadores. En ese caso hay que comprobar las conexiones, regenerar los controles y repetir la inspección visual.

```powershell
node --test tools/assets/atlas/traces/traces.test.mjs
node tools/assets/atlas/osm.mjs 27 49 67 102 147
node tools/assets/atlas/traces/capture.mjs
node tools/assets/atlas/traces/history.mjs way/28381143/history
node tools/assets/atlas/traces/archive.mjs 116v1 100
node tools/assets/atlas/traces/resolve.mjs
node tools/assets/atlas/traces/contact.mjs 15:800 39:800 50:800 136:800
node tools/assets/atlas/traces/daytona-qa.mjs
```

`capture.mjs` conserva la URL y los límites EPSG:3857 de cada recorte en archivos `.meta`. Las vistas de 800 px permiten cotejar los ejes con la inspección anterior, incluida la toma FDOT 2011 de Lakeland. En Wild West, `wildwest.mjs` fija los límites del mosaico, el origen de la ventana y los vuelos NAIP. El verificador rechaza discontinuidades de nodos, vueltas abiertas, desplazamientos fuera de la sede, errores de longitud fuera de tolerancia y orientación incorrecta.

Para Wild West se estudiaron 290 perfiles del terreno desnudo a intervalos longitudinales de unos 4,8 m. Se suavizó la cuadrícula de 1 m con una gaussiana de σ = 1 m. La comparación de la pendiente transversal en una franja de 16 m con la mediana de los 6 m centrales permite seguir la explanada sin suponer peralte nulo. Se penalizaron las diferencias de más de 4° y se verificó la continuidad entre perfiles antes de ajustar los puntos de la imagen. Se guardan 12 controles de esa estimación en la prueba de regresión. El margen de 1 m de la prueba mide que el eje siga esos controles al recompilar, sin atribuir precisión topográfica a la pista.

Con datos de staging, ortofotos y contexto del Atlas ya preparados se puede verificar la integración de las 108 metas, la continuidad longitudinal de ambos bordes tras el suavizado en las doce sedes revisadas y los controles de superficie. También se puede generar una banda de vista tangente o un recorte en coordenadas locales y comparar las flechas de sentido OSM.

```powershell
$env:ATLAS_STAGE='1'
node --test tools/assets/atlas/traces/traces.test.mjs
node tools/assets/atlas/traces/audit.mjs
node tools/assets/atlas/traces/linecheck.mjs 13:start 27:start 66:start 100:start
node tools/assets/atlas/traces/plan.mjs 68 180 53 136 640 17
```

Como validación opcional, `timing-qa.mjs` acepta una copia privada del [CSV de RaceCapture](https://raw.githubusercontent.com/autosportlabs/RaceCapture-Pro_firmware/master/data/start_finish_points/sf_data.csv) en `tools/assets/.cache/atlas-traces/racecapture-qa.csv`. El informe local aproxima ventanas de revisión e incluye variantes incompatibles. Este paso es independiente de la generación de rutas o controles. El compilador omite el CSV y el informe.
