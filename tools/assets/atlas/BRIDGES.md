# Pasos elevados del Atlas

RF-3D-01/02/03/04/05, RNF-02/03/05 y SRS §7.2.

En las 150 entradas geográficas de esta revisión hay dos cruces de la pista consigo misma a distinto nivel. El modelo parte de la intersección de las dos polilíneas en el plano local este-sur. Conserva todas las muestras de altura y peralte de las dos ramas. Los estribos se orientan según la rama inferior. Cada viga sigue los cambios de dirección y de rasante de la rama superior.

El terreno es una triangulación de una superficie única. Para resolver el túnel se identifican las celdas que cortan el corredor inferior entre estaciones. Se corrigen sus vértices con la menor cota de los tramos afectados, con 11,5 cm de margen bajo el firme. El tablero, los nervios, los apoyos, las aletas y las defensas son mallas físicas distintas de la calzada. Los materiales de hormigón encofrado, taludes y carteles se generan localmente. Las fotografías sirven de referencia visual. Los rótulos propios identifican la sede.

| Sede | Referencias y observaciones | Dimensiones de la reconstrucción |
| --- | --- | --- |
| 106 · Suzuka | [Ramal de OpenStreetMap](https://www.openstreetmap.org/way/175231434), [vista desde la zona G](https://hiro.ldblog.jp/archives/17760061.html) y [salida de Degner](https://www.motorsport.com/f1/news/degner-suzuka-corners-hidden-history/10709382/). Tablero con guardarraíl blanco, malla superior, muro lateral y talud vegetal. El vallado cartografiado en planta sobre el cruce se fija al nivel superior. | Abertura normal de 21,3 m, losa de 49 cm y 8 vigas principales. |
| 116 · Oran Park | [Trazado histórico](https://www.openstreetmap.org/changeset/217362), [historia del circuito](https://www.racingcircuits.info/australasia/australia/oran-park.html) y [fotografías y descripción del desmontaje](https://www.theracetorque.com/2021/05/what-happened-to-the-oran-park-bridge/). Doble arco blanco, arriostramiento abierto, celosías transversales y protecciones de neumáticos verdes. | Abertura normal de 19,3 m, losa de 49 cm y 7 vigas principales. |

Las cotas relativas, luces, secciones, colores y detalles constructivos son estimaciones visuales ajustadas al perfil y al espacio de circulación. La escena guarda esta limitación y las fuentes en `construction.crossover`. La distancia entre estribos indicada se mide en la normal del muro. La longitud del tablero cambia con el ángulo de cruce.

Monza 1955–1961 (274, trazado histórico) reutiliza el mismo sistema. `crossing` y `crossingM` en `periods/layouts/variants.json` indican qué rama pasa por encima y la altura. El anillo peraltado cruza sobre la recta de Serraglio, con 8,2 m entre calzadas y 27° de peralte en las curvas. Son dimensiones estimadas.

## Prueba de integración

Tras compilar las dos entradas, ejecuta desde la raíz del repositorio `node --test tools/assets/atlas/bridges.integration.mjs`. Requiere los GLB web y las secciones de `atlas-stage`. La prueba descodifica Meshopt y toma una zona de 84 m centrada en el cruce, con las coordenadas del juego. Comprueba los triángulos, las dos alturas de rodadura, la separación frente al terreno, los rayos verticales al intradós y la visibilidad desde ambas calzadas. Los márgenes del test sirven para detectar regresiones en el modelo, sin certificar medidas de obra.

El campo de alturas de cámara representa un solo hueco por celda. En Oran Park la celosía abierta sobre la pista superior añade un tercer nivel. Solo sus tirantes llevan la marca `cameraCutaway` en la prueba de visibilidad. Se conservan en el render y en las comprobaciones geométricas de gálibo. El tablero sigue ocultando el coche de abajo desde arriba.
