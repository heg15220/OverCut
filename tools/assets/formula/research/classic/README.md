# Monoplazas de 1988 a 1995

RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02 a RNF-04. Aplican los apartados 7.2 y 7.3 del [SRS](../../../../../docs/manager/SRS.md) y el [ADR de 3D](../../../../../docs/manager/ADR-001-pila-3d.md).

## Alcance

La selección procede de [catalog.json](../../catalog.json) y excluye las ocho entradas con modelo previo. Las 174 fichas nuevas contienen 171 chasis de competición y tres estudios de archivo. El FIRST F189 cuenta con imágenes del prototipo. Para el March CG911C y el Larrousse LH95 se conserva una interpretación de volumen, identificada como hipotética. No hay medidas verificadas de esos dos coches completos.

| Temporada | Chasis nuevos | Perfiles laterales con referencias de escala | Perfiles de morro y tapa de motor | Perfiles específicos de toma lateral |
| --- | ---: | ---: | ---: | ---: |
| [1988](1988.json) | 20 | 20 | 20 | 9 |
| [1989](1989.json) | 30 | 29 | 30 | 12 |
| [1990](1990.json) | 28 | 26 | 28 | 17 |
| [1991](1991.json) | 25 | 25 | 25 | 15 |
| [1992](1992.json) | 22 | 22 | 22 | 17 |
| [1993](1993.json) | 16 | 15 | 16 | 5 |
| [1994](1994.json) | 16 | 16 | 16 | 6 |
| [1995](1995.json) | 17 | 16 | 17 | 4 |
| Total | 174 | 169 | 174 | 85 |

Las fotos sirven para cotejar carrocerías, proporciones, colores, inscripciones y configuraciones de carrera. El modelo y las texturas se construyen con geometría y dibujos originales. El repositorio conserva las referencias y los puntos observados. Las fotografías de archivo quedan fuera de la entrega.

## Cómo contrastar un coche

Desde la raíz del repositorio, con Python 3.10 o posterior, sin acceso a red ni dependencias de Blender.

```powershell
python tools/assets/formula/research/classic/contrast.py
python tools/assets/formula/research/classic/contrast.py 1990-benetton-b189b
```

La primera orden coteja catálogo, identificadores, asignación de pintura, estaciones de ala delantera, contornos normalizados, perfiles, referencias y cotas calculadas. Comprueba el sentido de las secciones de morro y capó, las unidades de las guías de montaje y la coherencia de las dimensiones derivadas. Detecta duplicados en el registro de pintores y desacuerdos entre la tabla de vías y las proyecciones recalibradas. La segunda incluye la misma validación y devuelve la ficha en JSON. Cada grupo de medidas mantiene sus propios índices de fuentes. El informe separa los estudios del catálogo (`study`) de los dos proyectos hipotéticos (`unconfirmed`), los puntos de referencia (`profileGuidesMm`) y las secciones de construcción (`forebodyMm`, `engineCoverM`).

Para repetir la comprobación de las mallas, ejecutar en [tools/assets/formula](../..) con Blender accesible desde la consola. Se inspecciona el conjunto completo de años en cada nivel de detalle.

```powershell
foreach ($level in 0,1,2) {
    blender --background --factory-startup --python-exit-code 2 --python probe.py -- 1988 1989 1990 1991 1992 1993 1994 1995 --lod $level --tag "classic$level"
}
```

Las tres pasadas cubren 522 combinaciones de coche y nivel de detalle. La prueba de superficies cubre cotas, volúmenes y holguras. El control de los GLB exportados y la verificación en el visor son pasos independientes.

## Medidas y límites de precisión

Los archivos de [dimensions](dimensions) contienen 745 valores publicados, 1007 estimaciones fotográficas y una cota derivada. Hay 162 batallas publicadas, 9 estimadas con fotografías y una por continuidad de chasis. Las 172 unidades documentadas tienen estimación o ficha para las dos vías, ambas envergaduras y el borde superior del ala trasera. Veinte envergaduras posteriores proceden del [contraste aerodinámico adicional](../aero/dimensions). El resto de cotas ausentes se conserva sin atribución documental.

- `spec` contiene pares de valor en milímetros e índice de fuente. Hay tanto documentación de época como fichas secundarias. Las discrepancias relevantes se explican en `note`. `nominal` registra valores orientativos o incompatibles con otros datos sin imponerlos al modelo.
- `derived` registra el valor adoptado, un margen de ingeniería y el índice de la fuente de partida. En `derivation` se conservan los términos en milímetros y sus referencias. En un chasis empleado en dos temporadas se usa el valor de partida con un margen adicional si la nueva configuración carece de confirmación independiente.
- `photo` conserva el valor en milímetros, un margen de incertidumbre en milímetros y el índice de fuente. Se redondea a 5 mm. El margen abarca escorzo, lectura, perspectiva, ocultaciones y diferencias de configuración. No expresa un intervalo estadístico ni la precisión de un escáner.
- `traces` conserva la imagen de referencia, su tamaño y la rejilla de lectura. Para reproducir las coordenadas se escala la imagen a la anchura de `grid[0]` y se resta `grid[1]` a la coordenada vertical escalada. El origen es la esquina superior izquierda.
- En `side` se identifican centros de buje, paralaje entre ruedas cercanas y lejanas, extremos de las derivas, punta y arco de seguridad. La batalla da la escala principal. Si falta, se toman los diámetros visibles de las cubiertas con mayor incertidumbre. Se corrige la inclinación de la toma. `front` y `rear` son distancias absolutas desde el eje correspondiente al extremo del conjunto. `roof` y `topR` distinguen la coronación del arco o cámara y el punto superior del ala.
- Para 14 vías delanteras y 15 traseras, `trackFront` y `trackRear` registran el centro horizontal, corona y huella de cada neumático en una misma toma por eje. La separación de los centros se convierte con la media de las dos alturas aparentes. Se adoptó un diámetro orientativo de época y una deflexión de 7 mm. La deflexión concreta depende de carga, presión y velocidad. Cuando falta parte de la huella trasera se estima su posición prolongando el flanco visible. La envergadura del ala no participa en el cálculo de las vías.
- Las proyecciones frontal y trasera usan el ancho entre los centros de las ruedas y corrigen la escala por profundidad. Las vistas oblicuas de planta se tratan mediante proyección sobre el eje transversal o una homografía de las cuatro huellas cuando se distinguen. La altura de una placa se contrasta con otra foto si la primera queda tapada. La distancia entre bujes, el ancho de garganta de llanta y la sección exterior del neumático son tres magnitudes distintas.
- Los límites del [reglamento FIA de 1993](https://historicdb.fia.com/sites/default/files/regulations/1728484008/formula_one_techical_regulations_1993.pdf) y las referencias históricas del [Apéndice K](https://www.fia.com/sites/default/files/appendix_k_2025_2.pdf#page=95) sirven para comprobar la envolvente. Una lectura fotográfica puede quedar fuera de ella dentro de su margen. La cota de construcción se determina en [metrology.py](../../metrology.py) y la lectura original queda disponible para revisión.

## Del perfil a la malla

[profiles.json](profiles.json) conserva las lecturas visuales auxiliares en milímetros sobre las 169 vistas laterales con escala. `driverY` es la posición aproximada del centro del casco a partir del eje posterior. `axleZ` es la altura exterior del morro en el eje delantero y `noseZ` recoge una referencia intermedia hacia la punta. `coverZ` contiene seis guías de elevación a intervalos de 250 mm desde el eje trasero hacia la cabina. Son guías de dibujo redondeadas. El contorno de un piloto inclinado, una rueda que tapa la tapa del motor o una admisión en primer plano pueden requerir interpolación.

Las 174 carrocerías de [forms](../../forms) tienen perfiles individuales. Para cotejar el morro se superponen las curvas superior e inferior a la vista lateral, proyectando los flancos según el paralaje entre las ruedas. Las tomas frontales y de tres cuartos permiten distinguir una unión directa con el ala, la pala arqueada y los soportes delgados. En las zonas ocultas se interpola la silueta y se estima la sección transversal.

- [forebody.py](../../forebody.py) recibe dimensiones en milímetros para el morro. `scuttleWidth` es el ancho completo al cerrar el cockpit. Las tres filas de `chassisLoft` empiezan con una fracción entre el cierre y el eje delantero. `noseRoot` se sitúa 150 mm por delante de ese eje. Las ocho filas de `noseTrace` comienzan con la distancia restante hasta la punta en milímetros y terminan en cero. Cada sección contiene ancho completo, altura inferior y superior sobre el plano de referencia y exponente de redondeo.
- [cowling.py](../../cowling.py) recibe `cowlTrace` en metros. Las 2562 secciones empiezan con la distancia longitudinal desde el eje posterior, positiva hacia la cabina. Siguen altura de base y cresta sobre el suelo, tres semianchos de base, hombro y cuello, y un peso adimensional para el ajuste al arco. El arco expuesto y las cámaras se distinguen del lomo de la tapa. Las lecturas de `coverZ` orientan la altura, con correcciones en los puntos tapados por el casco, una rueda o una aleta.
- En 1995 el artículo 3.15.1 del [reglamento FIA](https://historicdb.fia.com/sites/default/files/regulations/1728484024/formula_one_techical_regulations_1995.pdf#page=6) define una zona que debe cubrirse en proyección lateral. La diagonal pasa de 550 a 940 mm sobre el plano de referencia. Se controla también el ancho de 200 mm en la sección situada 200 mm más abajo. El ajuste y los límites de altura se aplican al construir la superficie, antes de añadir la cámara. La cara del arco se aproxima por la posición de la toma. El despeje estático empleado en el Ferrari 412 T2 es una estimación de 30 mm compatible con su altura publicada de 980 mm. La cresta se controla a ambos lados del vértice para evitar un escalón hacia la boca de admisión.
- `portShape`, `portLip`, `portRibs` y `portCore` controlan las bocas de refrigeración cuando las vistas permiten distinguirlas. El Módena 291 tiene secciones inclinadas propias. El Dallara 3087, el Ligier JS31 y el Lola LC88B incorporan elementos de motor o refrigeración en [bodywork.py](../../paint/classic/bodywork.py).

Cada entrada define `frontStations` como fracción de semienvergadura, retraso longitudinal y altura real. Los contornos `fbContour` y `rbContour` recorren las placas de atrás hacia delante y de abajo hacia arriba en coordenadas normalizadas. Se han separado cuerda, flecha, inclinación, planos auxiliares, viga inferior y tipo de apoyo. Las alas cambiaban con el circuito, la sesión y la carga requerida. Una configuración representa la variante y las referencias elegidas, con incertidumbre donde las tomas son parciales.

## Decoraciones y casos sensibles

Los módulos [paint/classic](../../paint/classic) seleccionan cada decoración por temporada y chasis. Se dibujan bandas, emblemas, tipografía, dorsales y filetes por panel. Los colores reproducen el aspecto observado con luz y material aproximados. Los tonos fluorescentes, rótulos menores, variantes locales y cambios de patrocinio pueden diferir de una carrera concreta. Las cubiertas se integran por el proceso común de neumáticos de época.

- [FIRST en Bolonia](https://www.girardoarchive.com/item/en/1/912595/Motor%2BShow%2BFormula%2BOne%2BIndoor%2BTrophy%2BBologna%2B%28ITA%29%2B07-08%2B12%2B1988) permite reconocer el dorsal 9 y la inscripción SARE. Se conserva como prototipo de archivo. El [March CG911C](https://www.unracedf1.com/march-cg911c-march-m93-march-921/) y el [Larrousse LH95](https://www.larroussef1.com/les-voitures/lh95) carecen de un conjunto verificable de vistas de coche completo. La decoración del CG911B y las imágenes del DAMS GD-01 no certifican los dos proyectos.
- Para el [Lola LC88B](https://www.gettyimages.co.uk/detail/news-photo/brazilian-grand-prix-jacarepagua-rio-de-janeiro-brazil-24-news-photo/2229457425) se usó el dorsal 30 en Brasil. La placa trasera se contrastó también con la silueta de las dos ruedas posteriores. Se separó la versión con motor Lamborghini del LC88 anterior.
- El [Tyrrell 017B](https://www.f1technical.net/f1db/cars/650/tyrrell-017b) y el Onyx ORE-1 de 1990 tienen pocas vistas válidas. Hay fotos rotuladas con el año correcto pero de versiones distintas. La atribución de la segunda vista del Tyrrell es parcial. El [JH25B](https://theliveryblog.wordpress.com/2018/06/29/livery-of-the-day-ags-jh25b-jh27/) blanquiazul se descartó al medir el AGS JH24 de 1990.
- En el B189B se distinguen la [frontal de Piquet](https://www.photo-finish.co.uk/product-page/phoenix-gp-downtown-street-circuit-phoenix-arizona-usa-1990-benetton) y la [zaga de Nannini](https://www.gettyimages.com.br/detail/foto-jornal%C3%ADstica/alessandro-nannini-benetton-ford-b189b-grand-prix-of-foto-jornal%C3%ADstica/886706732) en Phoenix. Las fichas de [1989](https://www.flyinglap.com.br/benetton-b189/) y [1990](https://www.flyinglap.com.br/benetton-b189b/) relacionan el chasis n.º 5 de Pirro con el reutilizado por Piquet. El [archivo de Benetton](https://www.p300.it/f1-benetton-il-telaio-08-della-b189-esposta-allarchivio-storico/) conserva el n.º 8 de Nannini. Se adopta por continuidad del n.º 5 la batalla del B189 de [CSCRA](https://cscra.co.uk/ewExternalFiles/Grand%20Prix%20Car%20Dimensions%20140622-1.pdf#page=2), 2690 ± 180 mm. El margen abarca los 2851 mm que FlyingLap repite para ambas versiones. Las vías fotográficas de Phoenix son compatibles con sus dos alternativas publicadas.
- En el JH24 de 1989, la [vista del dorsal 40](https://jp.pinterest.com/pin/648096202622433279/) permite separar la punta de la pala delantera. Se contrasta el voladizo posterior en [Hungría](https://www.cr-images.de/events_gallery.php?event=1989_01&page=1). La longitud conjunta de 4350 mm se conserva con ambas lecturas dentro de sus márgenes. En el [Life L190](https://www.photo-finish.co.uk/product-page/brazilian-gp-1990-gary-brabham-life-l189-190-%C2%A9-formula-one-p-life) y en el AGS JH25B de 1991 se conservan en `nominal` las longitudes que no concuerdan con la batalla y los voladizos observados.
- El [Tyrrell 018 de Phoenix](https://www.photo-finish.co.uk/product-page/phoenix-gp-downtown-street-circuit-phoenix-arizona-usa-1990-tyrrell-01) conserva la unión baja. Su guía lateral procede del 018 de 1989. Se excluyó el morro elevado del 019. Entre los casos de doble soporte fino se comprobaron el [Venturi LC92](https://www.wearecurated.com/inventory/1992-lamborghini-v12-f1), el [Ferrari F93A](https://www.ferrari.com/en-EN/formula1/year-1993), los Footwork [FA14](https://www.autosport.com/f1/news/archive-how-a-standout-test-launched-the-verstappen-name-into-f1/6532601/) y [FA15](https://www.autosport.com/f1/news/imola-1994-the-other-drivers-memories-5112186/5112186/) y los [Larrousse LH93 y LH94](https://schlegelmilch.ch/gallery/motor-racing/880/teams/1127/larrousse/1149).
- En el [Jordan 195 de Spa](https://www.cr-images.de/events_gallery.php?event=1995_06&page=1), la toma 1995_06_017 muestra el soporte de la cámara por encima del conducto rojo. En el McLaren MP4/10, [Interlagos](https://www.photo-finish.co.uk/product-page/brazilian-gp-interlagos-sao-paulo-brazil-1995-mika-hakkinen-mclaren) y [Buenos Aires](https://www.photo-finish.co.uk/product-page/argentine-grand-prix-buenos-aires-argentina-1995-mika-ha-mclaren-02) permiten aproximar la posición longitudinal y la envergadura del ala adicional sobre la cubierta.
- Se contrastaron además la [relación de Life con la URSS](https://www.unracedf1.com/the-interesting-story-behind-life-and-their-ussr-link/), el [Andrea Moda C4B de Caffi](https://commons.wikimedia.org/wiki/File:Coloni_C4B_Andrea_Moda_Caffi.jpg), el [historial de Jordan](https://f1colours.sebpatrick.co.uk/articles/livery-histories-jordan/), el [archivo de Minardi](https://www.minardi.it/gallery-foto-storiche/), la [evolución del Team Lotus](https://classicteamlotus.co.uk/en/past/the-foundation-years-1990s-and-beyond/) y los [patrocinadores del Tyrrell de 1995](https://au.motorsport.com/f1/news/tyrrell-sponsors-and-suppliers-for-1995/1656201/). Las fichas anuales conservan las demás fuentes y los ángulos identificados.

## Motores a la vista de 1988 y 1989

[exposed.py](../../paint/classic/exposed.py) construye las admisiones, culatas, cables y colectores de cuatro variantes. Las posiciones y secciones se estiman con las fotos, tomando como referencias las ruedas y la cabina. El filtro cubre las dos filas de trompetas en las cuatro. El primer nivel de detalle incluye la garganta, el labio vuelto de cada trompeta, los capuchones de bujía, los racores y las marcas de fundición. A distancia se simplifican primero las piezas pequeñas y se mantiene la silueta de las dos bancadas y de cada rama de escape.

- **Dallara 3087 de Brasil 1988.** [Autosport recoge los testimonios de Caffi y Cantù](https://www.autosport.com/f1/news/how-a-fine-avoidance-exercise-created-a-forgotten-piece-of-f1-history/10683061/) e identifica el Cosworth DFV de Fórmula 3000 de 3,0 litros. La [ficha de la inscripción de temporada de F1DB](https://tracinginsights.com/stats/chassis/dallara-3087) asocia a la escudería el DFZ de 3,5 litros, correspondiente al F188 que estrenaron en Imola. En el 3087 la [vista lateral de Jacarepaguá](https://www.photo-finish.co.uk/product-page/brazilian-gp-rio-de-janeiro-brazil-1988-alex-caffi-dellara-dallara-02) muestra trompetas altas y codos largos a la vista detrás de los pontones cortos.
- **Lola LC88 y Rial ARC1 de 1988.** El [registro del V8 DFZ](https://tracinginsights.com/stats/engines/ford-cosworth-dfz-35-v8) identifica ambos chasis. El [LC88 en Mónaco, 88MC-F112](https://schlegelmilch.ch/gallery/motor-racing/880/teams/1127/lola/1151), permite situar las tapas negras con los óvalos opuestos, el depósito y las abrazaderas del retorno. Para el Rial se contrastan [88BR-D058](https://schlegelmilch.ch/gallery/motor-racing/880/racing-years/879/1980s/838/1988/22) sin carrocería y [1988_01_089 y 090 de Carsten Riede](https://www.cr-images.de/events_gallery.php?event=1988_01&page=2) con el puente azul alrededor del filtro.
- **Lola LC88B de 1989.** La [foto de la unidad de Dalmas en el International Lamborghini Registry](https://www.lamborghiniregistry.com/blogs/the-lamborghini-3512-f1-engines) documenta la corona curvada del filtro, la bancada de seis cilindros, los cables cortos, los retornos de aleación y las uniones azules. [La vista de Alliot en carrera](https://www.gettyimages.com.au/detail/news-photo/philippe-alliot-from-france-drives-the-larrousse-calmels-news-photo/1491227949) orienta la altura visible de las trompetas. La [toma 1992_03_098 de otro 3512](https://www.cr-images.de/events_gallery.php?event=1992_03&page=2) sirve de analogía para los codos y las dos ternas de escape por bancada. Las zonas ocultas del montaje de 1989, el diámetro de los conductos y la posición de las soldaduras son aproximaciones gráficas.

Para revisar, comparar en Blender las vistas de motor, lateral y superior de las cuatro variantes. Al muestrear las líneas centrales de los primarios en ambos lados del coche y en los tres niveles de detalle, se descuenta el radio de cada tubo y se consideran las ramas separadas por delante de la sección situada a 520 mm del eje posterior en dirección al piloto. La separación mínima de esta reconstrucción, antes de la unión, supera 4 mm. Es una comprobación interna de intersecciones, sin valor de cota histórica.

## Contraste adicional del morro y la tapa del motor

[extra-views.json](extra-views.json) reúne 34 anotaciones sobre doce coches en 33 páginas. La crónica de las pruebas de 1990 sirve tanto para el Benetton como para el Onyx. El archivo se consulta al revisar las vistas y queda fuera de las entradas de Blender. Cada ficha identifica qué permite deducir la fuente y el límite de esa interpretación. Las 21 entradas `photo` incluyen una segunda lectura del mismo lateral del Life de Brasil. Otras cinco imágenes `related` sirven de comparación entre versiones, seis registros `record` sitúan los chasis o las sesiones y dos ejemplos `excluded` muestran posibles confusiones de identidad.

Siguen siendo 169 los perfiles laterales con referencias de escala. El material adicional ayuda a acotar los tres coches de competición que quedan sin lateral calibrado de su configuración concreta.

| Coche | Qué se ve y qué queda pendiente |
| --- | --- |
| Tyrrell 017B de 1989 | En la [vista elevada del dorsal 4](https://f1since81.wordpress.com/2017/03/13/tyrrell-ford-7/) se distingue la cubierta corta con parte de la mecánica al aire. El lateral oscuro no permite confirmar el rótulo blanco. En Imola [Palmer usó también un 017B en entrenamientos](https://www.flyinglap.com.br/tyrrell-017b/). Exigir la identificación del chasis antes de usar las letras del coche de Imola. |
| Benetton B189B de 1990 | En la [frontal de Piquet](https://gpto25.gptotal.com.br/foto-legendas-os-f1-de-piquet-final/) se distinguen los labios de las tomas laterales y el arco verde sin la gran admisión del B190. La cara amarilla de una deriva queda pendiente de fechar por sesión. La [vista de Silverstone](https://www.unracedf1.com/formula-one-testing-1990-overview/) corresponde al B189 anterior. Conservar la incertidumbre sobre la batalla del B189B. |
| Onyx ORE-1 de 1990 | El registro del chasis 5 enlaza al [Johansson de Estoril en 1989](https://www.flyinglap.com.br/onyx-ore-1/) con el [Lehto de Interlagos en 1990](https://www.flyinglap.com.br/onyx-ore-1-90/). El [tres cuartos portugués](https://www.photo-finish.co.uk/product-page/portuguese-gp-estoril-portugal-1989-stefan-johansson-onyx-o-onyx-03) orienta la caída de la nariz. El dorsal 36 compartido no confirma el chasis concreto de las pruebas de Jerez. |

En las nueve imágenes con `grid`, las coordenadas se leen en píxeles desde la esquina superior izquierda de la imagen completa a tamaño `sizePx`. La primera componente crece hacia la derecha y la segunda hacia abajo. `wheelCentersPx` sigue el orden trasera próxima, trasera alejada, delantera próxima y delantera alejada. Se marca el centro aparente de cada rueda o `null` cuando queda oculta. En `landmarksPx`, `roll` marca la cima del arco, `inlet` el borde alto de la toma, `cover` un punto del capó, `filter` la parte superior del filtro, `noseMid` un punto de la caída desde el habitáculo y `tip` el remate visible junto al alerón. La posición de cada marca depende de lo que deje ver la rueda o la deriva. En caso de solape, comprobar el otro ángulo antes de variar una sección.

### Comprobación indirecta de la batalla del Benetton

En el [lateral del B189 de pruebas](https://www.unracedf1.com/formula-one-testing-1990-overview/), los centros de las ruedas próximas distan 519 píxeles en horizontal. Entre el centro y la parte alta de la goma hay 63 píxeles detrás y 60 delante. Usando los diámetros de referencia de [la ficha de 1989](dimensions/1989.json), la escala trasera da `519 × 330 / 63 ≈ 2719 mm` y la delantera `519 × 315,5 / 60 ≈ 2729 mm`. Al desplazar solo tres píxeles el radio aparente delantero, el cálculo oscila entre 2599 y 2873 mm. La foto respalda el orden de magnitud elegido y admite las dos alternativas publicadas. El escorzo y la diferencia de especificación impiden estrechar la tolerancia del B189B.

### Comprobación en perspectiva del Tyrrell 017B

La foto original de 400 × 156 se marca ampliada al triple. Para comprobar si la silueta es plausible se proyectan cuatro referencias de rueda del modelo en esa cuadrícula. Se suponen las caras exteriores de las ruedas próximas y las interiores de las lejanas. Las magnitudes de `projection.dims` son supuestos del modelo en milímetros, en orden de batalla, vías delantera y trasera, anchuras delantera y trasera y alturas de los centros delantero y trasero. El origen está en el suelo bajo el centro del eje trasero. X crece hacia el lado alejado de la cámara, Y hacia el morro y Z hacia arriba.

Con los siete valores de `projection.cam` en orden `h, t, r, s, p, q, f`, ángulos en radianes y las medidas anteriores, la proyección a píxeles se puede reproducir con estas operaciones.

```text
a = X sin(h) + Y cos(h)
d = X cos(h) - Y sin(h)
b = -d sin(t) - Z cos(t)
D = d cos(t) - Z sin(t)
k = s / (1 + f D / 100000)
u = 600 + k (a cos(r) - b sin(r) + p)
v = 234 + k (a sin(r) + b cos(r) + q)
```

Para repetir el ajuste por mínimos cuadrados, dividir los residuos de u y v de las ruedas cercanas por 4,65 y los de las lejanas por 9,30. Añadir los términos de regularización `f / 3` y `(s − s₀) / (0,09 s₀)` con `s₀ = (811 − 110) / 2895`. El valor `rms` es la raíz del promedio de los ocho errores de coordenada al cuadrado, en píxeles y sin ponderar. Los 2,1 píxeles de la ampliación miden únicamente el encaje de esas cuatro referencias. Al suponer X igual a cero e invertir la proyección, `axis` devuelve pares Y, Z aproximados por marca. Redondeando, se comprueba que la cima ronda 0,95 m, la cubierta unos 0,69 m y el extremo de la nariz unos 0,13 m. El escorzo, el apoyo de la suspensión y el desplazamiento de las marcas respecto al plano central pueden mover esas alturas varios centímetros. Estas estimaciones sirven para detectar desviaciones grandes de silueta y carecen de precisión para fijar cotas históricas.
