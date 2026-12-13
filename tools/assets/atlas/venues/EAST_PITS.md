# Arquitectura de boxes del Atlas

RF-3D-02/03/04, RNF-02/03/05/07 y SRS §7.2.

El módulo `east_pits.py` trabaja en metros este y sur. Los dos puntos de cada registro orientan la fachada según sus esquinas y el eje perpendicular avanza hacia el paddock. Se verifica el origen WGS84 y se retiran únicamente los polígonos Overture de las áreas registradas en ese entorno. Un cambio de huellas interrumpe la compilación para revisar su registro.

Las ortofotos y los modelos del terreno son los de la ficha de cada sede en [los créditos del Atlas](../../../../overcut/frontend/public/atlas-credits.txt). Los materiales, herrajes, colores, numeración, reparto de vanos, forjados y detalles de cubierta son interpretaciones. Las placas sirven de referencia visual. Las paradas del motor conservan su propio reparto.

## Sachsenring · 20

La ortofoto de GeoSN y los modelos DOM1/DGM1 de Sajonia muestran una fachada de 218,4 m y una terraza a unos 4,6 m del suelo. En su borde posterior aparecen cinco núcleos de servicio que alcanzan 7,2 m. El bloque de enlace sube a 9,2 m y la torre escalonada tiene una cubierta principal a unos 18,7 m. El circuito describe [34 boxes y la torre de control](https://www.sachsenring.de/sachsenring-inside/die-strecke/allgemein/) e indica [5 × 11 m útiles](https://www.sachsenring.de/miete-tagung/strecken-gebaeude/gebaeude-miete/). Se ha dejado espacio para instalaciones y divisiones entre módulos.

## Lédenon · 26

En los 166,7 m del edificio principal la altura sobre el suelo disminuye de unos 5,1 a 3,2 m según el MNH del LiDAR HD francés. Se han dispuesto seis secciones a distinta cota. El edificio adyacente de dirección incorpora un volumen de dos plantas, un cuerpo de transición y la torre junto al cronometraje. La [ficha de alquiler del circuito](https://www.ledenon.com/fr/article/ledenon/box/famille/location-box-./1003501.awp) indica 5 × 12 m y dos persianas por box. Los 30 módulos son una estimación a partir del frente medido.

## Motorsport Arena Oschersleben · 36

Las dos huellas de graderío junto al carril se corresponden con la planta de boxes y la galería. La tribuna opuesta queda intacta. La [descripción de los boxes](https://www.motorsportarena.com/Die-Arena/Ueber-uns/Boxengebaeude/Boxengebaeude.html) especifica 29 unidades de 6 × 12 m. La [historia de la sede](https://www.motorsportarena.com/Die-Arena/Ueber-uns/Geschichte/Geschichte-der-Motorsport-Arena-Oschersleben.html) y las [zonas VIP](https://www.motorsportarena.com/Erlebnis/VIP-Tickets/VIP-Angebote.html) confirman la galería superior y el acceso a la cubierta. En los modelos DOM1/DGM1 de Sajonia-Anhalt el plano inclinado oscila entre 15,36 y 11,56 m de cota local a lo largo de los 14 m de fondo. La torre sigue la curva cartografiada, con un núcleo trasero elevado. Se descarta una detección de copa inferida de 15,43 m en el borde de la propia cubierta.

## Tsukuba · 73

La foto aérea del GSI permite separar los dos pabellones abiertos del [control y el centro de servicios](https://www.tsukuba-circuit.jp/ride-drive/course2000.html). El [reglamento del evento de 2023](https://www.tsukuba-circuit.jp/race/withme/tot_top/race/images/2023/offiicialnotice/kaguraduki/2.pdf) documenta los puestos 1–9 y 12–32, con los puestos 10 y 11 reservados para oficiales. El modelo representa 30 puestos de participantes. La estructura cercana a la salida de boxes tenía dos huellas desplazadas entre sí. Se conserva la coincidente con la foto del GSI y se elimina la que interceptaba la calle. La fachada permanece en sus coordenadas geográficas tras la corrección del eje del circuito. Las alturas de esta sede son estimadas sobre DEM1A/DEM5A del terreno.

## Okayama · 124

La [guía del circuito](https://www.okayama-international-circuit.jp/guide/facilities06.html) sitúa prensa y salas de espectadores sobre los garajes. El [plano del paddock](https://www.okayama-international-circuit.jp/php/public_info_pdf/1742195891.pdf) muestra 18 grupos y una torre de cuatro alturas. Los dos huecos por grupo, sus acabados y sus cotas verticales son estimaciones. El volumen principal de 254,4 m desciende a lo largo de la recta, con una galería y un segundo edificio rematado en curva según las huellas y la ortofoto del GSI.

## Comprobaciones

Con la caché geográfica preparada, ejecutar desde la raíz del proyecto.

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/assets/atlas/venues/test_east_pits.py
```

La prueba genera las mallas en directorios temporales, comprueba los triángulos, las placas y la distancia a la pista y a boxes. El informe de cada escena conserva las distancias al eje y el coste de las mallas en `stats.eastPits`. Se debe repetir la auditoría de paso de los monoplazas y la comprobación de visibilidad de parrilla sobre los GLB instalados.
