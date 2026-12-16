# Pontones, refrigeración y deflectores de 1998 a 2009

La generación cubre los 93 chasis nuevos de este intervalo. Conserva los 53 modelos que ya tenía el catálogo para comparación. El detalle se reparte entre [las fichas anuales](1998.json), [el registro visual](references.json) y el constructor [side98.py](../../side98.py). Los datos ajustan la geometría visible en Blender. Son estimaciones fotográficas en el sistema de coordenadas del juego. En particular, la profundidad interior del radiador, el espesor de las láminas y la sección oculta de los escapes quedan fuera del alcance de las fotos.

## Alcance por temporada

| Temporada | Chasis nuevos | Diferencias que se han trabajado |
| --- | ---: | --- |
| 1998 | 10 | Entradas de pared casi recta, placas por delante de los pontones y cuatro montajes con torres a principio de año |
| 1999 | 10 | Aletas frente al neumático, impresiones izquierda y derecha del BAR y pozos de escape del F399 y del AP02 |
| 2000 | 11 | Sección y apertura del radiador, transición entre placa y fondo, dos versiones del EJ10 y repisas sobre la cola |
| 2001 | 11 | Aletas en T y repisas independientes, chimenea del MP4-16 y diferencia de escape entre BAR y Jordan |
| 2002 | 3 | Canales de salida, carenados y rotulación sobre el labio del F2001B |
| 2003 | 11 | Doble salida alrededor del escape, primeras galerías de refrigeración y cambio de sección del F2003-GA |
| 2004 | 11 | Puente y dos repisas del BAR 006, variantes de Jaguar y de Toyota, relación entre la chimenea y el plano elevado |
| 2005 | 5 | Salidas carenadas, paso bajo las repisas, soportes en horquilla y fondos de radiador de distinto desarrollo |
| 2006 | 3 | Cambios de sección de los V8, tomas estrechas, aletas altas y perfil específico del TF106B |
| 2007 | 11 | Gargantas curvadas, paneles con retorno, retrovisores exteriores sobre aletas y alerones de chimenea |
| 2008 | 2 | Continuidad del STR2B y nueva disposición del TF108, con aletas debajo de la suspensión |
| 2009 | 5 | Frente contenido junto al habitáculo, hombro redondeado, conductos empotrados, faldón abierto del RB5 y deflectores compactos |

## Cómo se contrastó la forma

El [registro](references.json) recoge 594 usos de 590 fotos distintas. Cada ficha tiene seis vistas o más, un perfil escalado entre centros de rueda y una nota sobre lo identificable en ese coche. Las etiquetas de planta y posterior incluyen ángulos oblicuos. Se cotejan perfil, frente, escorzo y planta antes de situar las estaciones. Se usan las fotos de carrera para decidir el acabado y los detalles exteriores. Una fotografía de museo o de presentación también puede orientar un radio o el recorrido de una pieza si se reconoce la misma familia de chasis.

Los identificadores *profile* remiten a la foto de la ficha de [dimensiones del año](../v10/dimensions/1998.json). El campo *images* conserva vista, identificador, página pública y los primeros 16 dígitos hexadecimales del SHA-256 de la imagen de estudio local. Las páginas, galerías y créditos completos se conservan también en [la documentación visual V10](../v10/1998.json) y en [vistas complementarias](../v10/extra-views.json). Dos imágenes de los Jordan EJ10 y dos de los Minardi PS01 se comparten dentro de su familia. La versión revisada de cada uno usa además fotografías diferentes de pista.

Los 53 registros *sketchfab* incluyen el modelo, autor, URL y observación de forma. La selección por coche está en *comparison*. Se tomaron los cortes de los GLB existentes en los porcentajes de batalla 16, 24, 30, 36, 42, 48, 53, 57, 60 y 63. Las plantas a 180 y 430 mm ayudaron a distinguir la retracción de la cintura del vuelo del hombro. Las transformaciones de los originales y algunas etiquetas son inciertas. Por ejemplo, la URL del BAR de 2005 indica 007 aunque el registro local indica 006. También difieren la denominación de Red Bull de 2008 y algunos identificadores de los segundos chasis de una misma campaña. Se conserva *riskRipped* tal como viene del catálogo. La comparación es visual y proporcional. Los cortes quedan en caché, sin transferir vértices, UV, texturas ni fotografías a los archivos generados.

### Referencias técnicas que fijan la configuración

- En 1998 los Jordan 198, Prost AP01, Sauber C17 y Tyrrell 026 usan una especificación con torres. El Ferrari F300 representa una configuración posterior sin torres. La cronología de esas alas se contrasta con [Formula 1](https://www.formula1.com/en/latest/article/from-a-six-wheeled-car-to-the-flip-flop-wing-8-of-the-wildest-tech.1GRhOeOV4saRcrbvxWYMtG).
- La forma y el sentido de los tubos se distinguen de las bocas de refrigeración siguiendo a [Peter Wright](https://www.grandprix.com/features/peter-wright/technical-exhaust-pipes.html) y al [repaso histórico de Craig Scarborough](https://scarbsf1.wordpress.com/2011/06/17/history-periscope-exhausts/). Para el BAR 003 se ha elegido el coche de comienzo de 2001. [Honda documenta que el paso al escape alto se produjo en España](https://global.honda/en/POWEREDbyHONDA/2001_ra001e/). El EJ11 ya salió con ese tipo de escape.
- Las galerías, escapes carenados y aletas del final de la etapa V10 se contrastan con [el análisis de 2002](https://atlasf1.autosport.com/2002/oct23/scarborough.html), [la revisión de Australia 2003](https://www.atlasf1.com/2003/aus/scarborough.html), [la presentación del RB1](https://www.atlasf1.com/2005/feb09/redbull-scarborough.html) y [los cambios en Bélgica e Italia de 2005](https://www.autosport.com/general/news/technical-review-belgium-italy-2005-5076601/5076601/). El nombre PS04 sigue la clave del catálogo de 2004. La forma que se representa corresponde al PS04B de competición.
- La relación entre aletas y salidas de aire se contrasta con [el balance de la temporada 2006](https://www.autosport.com/general/news/the-2006-technical-review-part-i-5077263/5077263/), [la entrada de radiador del RB3](https://www.autosport.com/general/news/tech-analysis-red-bull-rb3-5077371/5077371/), [las variantes de 2007](https://www.autosport.com/general/news/the-2007-technical-review-part-i-5078635/5078635/) y [el rediseño del TF108](https://www.autosport.com/general/news/tech-analysis-toyota-tf108-5078754/5078754/).
- En 2009 se distinguen la geometría del [McLaren MP4-24](https://www.autosport.com/f1/news/technical-analysis-mclaren-mp4-24-4426410/4426410/) y la base ensanchada del [Red Bull RB5](https://www.autosport.com/f1/news/technical-analysis-of-the-red-bull-rb5-4426048/4426048/). El espejo del Red Bull sigue la versión con pala exterior de Barcelona. Las fotografías del VJM02 de Jerez permiten distinguir la inscripción Gitanjali Lifestyle y la repisa de la placa naranja. La identificación de la pequeña cartela sobre la boca sigue siendo tentativa.
- Las envolventes de referencia proceden del artículo 3 de los reglamentos técnicos de [2001](https://jomenvisst.de/fia/2001TechnicalRegulations/F1-technique-2001-a.pdf#page=4), [2008](https://argent.fia.com/web/fia-public.nsf/8EF6904A1B580E74C12573B400548207/%24FILE/1-2008%20F1%20TECHNICAL%20REGULATIONS%2014-12-2007.pdf?Openelement=#page=8) y [2009](https://www.zonef1.com/saisons/2009/reglement_technique09_eng.pdf#page=9). En particular, los artículos 3.8.4 y 3.8.5 de 2009 definen volúmenes con radio mínimo y límites de apertura. Los controles del modelo comprueban las cotas indicadas abajo. Una malla poligonal de juego no constituye una homologación de todas las secciones de la carrocería.

## Lectura de las fichas

El eje X da el semiancho, Y apunta hacia delante desde el eje trasero y Z sube desde el suelo físico. Las longitudes de la ficha están en milímetros. El constructor las convierte en metros. Las columnas de porcentaje, recuento o material se indican por separado.

| Entrada | Contenido en orden |
| --- | --- |
| *breadth*, *crown*, *waist* | Semiancho en el hombro, altura al inicio del radio y retracción entre pared y pie. Hay siete estaciones en Y a 110, 380, 680, 1000, 1260, 1500 y a 118 mm por detrás de la cara de entrada. Una retracción negativa abre la parte inferior. |
| *roll* | Radios posterior y anterior, ascensos interiores posterior y anterior, porcentaje de giro repartido entre los dos arcos y recorrido del repliegue inferior. |
| *intake* | X interior y exterior, dos cotas inferiores y dos superiores, radio base, retraso del extremo exterior, retraso inferior, cierre exterior y desplazamiento del pie interior. |
| *rim*, *throat* y *duct* | Flechas verticales del arco y el suelo, flecha en planta y grosor del borde. La garganta opcional añade cierre, elevación y retraso del gancho. El núcleo opcional usa fondo, reducción en milésimas, retranqueo interior, alzado y giro diferencial. |
| *entry* | Posición de la cara de entrada de 2009 por delante de la parte posterior del patrón del habitáculo. Se conserva el anclaje original del monocasco. |
| *board* | Desfase trasero respecto del pontón, holgura al eje delantero, X en talón y punta, cinco cotas del borde superior y dos de la base. Si se omite se conserva el contorno trazado en [bodywork.py](../../paint/v10/bodywork.py) cuando exista. |
| *shoe*, *splitter*, *axle* | Ancho del patín exterior. La segunda pala se indica por desplazamiento, cuerda, alcance y altura. Bajo el eje se indican recuento, desplazamiento, largo, dos X y dos cotas superiores. |
| *turn*, *mirrorVane*, *tab* | Cada estación del deflector usa X, Y respecto del pontón, Z y cuerda. El apoyo del espejo indica el índice de estación y el retroceso en milésimas de cuerda. La aleta inferior del VJM02 indica estación y alcances interior y exterior. |
| *tower*, *fin* y *tray* | En la torre se añaden pie, alzado, caída y flecha al trazado de la forma. La aleta frente a la rueda usa X interior y exterior, Y, Z, cuerda, alzado, recuento de planos e inclinación del soporte. La pala en T usa dos X, Y, Z, cuerda, alzado, arqueo, X del poste e inclinación. |
| *flick* y *flick2* | Y anterior y posterior, alcance lateral, Z de cresta, caída inicial y vuelta de la punta. El segundo plano se traza por separado. |
| *stack*, *stackWing* | X e Y de la base, X, Y y Z de la boca, dos semiejes, bisel y alcance del ala. La pala añade cuerda, elevación, curvatura y dos cotas de placa terminal. |
| *gills*, *scoop* | Las persianas usan inicio y fin en Y, cantidad, dos índices de guía en décimas, flecha y elevación. La salida posterior baja lleva X, Y, semiancho, altura, recorrido e inclinación. |
| *pipe* | X, Y, ángulo de salida en grados, diámetro, elevación respecto del hombro local y acabado. Hay 63 pares de tubos superiores. Los otros 30 coches llevan las salidas bajas de [tail98.py](../../tail98.py). |
| *pocket* y *shroud* | Los 22 pozos recortados llevan semiancho, recorrido delantero y trasero y profundidad. Los 26 carenados elevados de doble paso llevan semiancho de base, dos recorridos, semiancho de extremo, alzado y caída. |
| *nameplate*, *lipPanel* | Y inicial y final y dos Z para la proyección lateral. La ceja usa el nombre del panel, centro en UV, ancho y alto en milésimas. La opción *cross* del RB5 da continuidad a las tres franjas desde la cubierta. |

Los 41 puntos del conducto conservan su correspondencia con los 41 del flanco hasta el retorno interior. La profundidad del núcleo, el anillo metálico del escape y la salida secundaria son geometría. El rebaje en la cubierta, aplicado antes del ajuste de gálibo de *cowling.rib*, comparte el centro y la elipse del pozo. Los tornillos y juntas de LOD0 se asientan contra la piel. Las variantes lejanas conservan la silueta y la lectura de la rotulación. El detalle de las persianas se omite en LOD2.

## Comprobación reproducible

Desde la carpeta del constructor, con Blender 5.2 y las dependencias de atlas del proyecto, ejecutar

~~~powershell
blender.exe --background --factory-startup --threads 4 --python-exit-code 1 --python research/side98/verify.py
~~~

Para seleccionar un conjunto basta con añadir, por ejemplo, *-- 1999-ferrari-f399 1999-prost-ap02 2007-red-bull-rb3 2009-toyota-tf109*. La prueba no genera modelos ni texturas. Verifica los datos de las 12 temporadas incluso cuando se pide un subconjunto.

1. Comprueba la cobertura de chasis, las referencias cruzadas, la existencia de cada tipo de vista, la distinción de perfiles y la correspondencia entre anclajes y retrovisores.
2. En cada uno de los tres LOD triangula las piezas con Blender. Comprueba coordenadas y UV finitas, degeneraciones y penetración de la envolvente por los triángulos completos. El presupuesto incluye fondo, radiadores, deflectores y escapes superiores. La cuenta debe decrecer al bajar el detalle.
3. Comprueba las intersecciones entre triángulos no vecinos del flanco y la boca. Excluye solo las pequeñas juntas y fijaciones que intencionadamente entran en la piel. Verifica la continuidad de los anclajes de las palas y chimeneas con la carrocería, y de los cinco espejos sobre sus deflectores.
4. Enfrenta el interior de la boca al monocasco, los espejos y los deflectores. Comprueba que las pequeñas alas de la toma superior no entren en los apéndices laterales. El cilindro de control de los escapes ocupa el 80,8 % del diámetro y se prolonga 240 mm desde la salida. Se contrasta con el capó, el flanco y los deflectores.
5. En 2009 comprueba los radios nominales de los hombros y aproxima la superficie de los dos huecos de escape sobre la tapa previa al recorte. Usa 64 divisiones angulares y ocho radiales por abertura.

El pase integrado con Blender 5.2.3 completó los 279 casos de los 93 chasis. El conjunto que controla este verificador llegó a 43 694 triángulos en LOD0 y 18 650 en LOD1, ambos en el MP4-22. El máximo de LOD2 fue de 9 800 en el FW29. El total de cada monoplaza se calcula aparte durante su exportación.

La revisión visual compara perfiles, escorzos delantero y trasero y plantas sin ruedas para ver el encuentro con el fondo. También se verificaron los nuevos asientos de los tubos en las 22 cajas de escape y los cinco montajes de retrovisor exterior en el orden de ensamblaje completo. Las vistas de trabajo no forman parte del arte distribuible.
