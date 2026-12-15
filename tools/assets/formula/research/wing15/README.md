# Alerones delanteros de 2015 a 2021

Estas fichas cubren los 61 chasis nuevos de estas temporadas. [wing15.py](../../wing15.py) genera el conjunto desmontable del plano, los flaps, las dos placas laterales y sus apéndices. La estructura de soportes que llega al morro se resuelve en [nose15.py](../../nose15.py). El tramo neutro de 500 mm y las referencias de altura siguen siendo comunes en [frontdatum.py](../../frontdatum.py). El resultado se incorpora al GLB con las mismas piezas de rotura y el mismo atlas de materiales que el resto del coche.

## Referencias

Cada entrada anual especifica una interpretación en `reading` y una selección de fotografías en `sources`. Los 16 primeros caracteres del SHA-256 identifican una única imagen dentro del chasis en [modern](../modern/) y su [anexo](../modern/extra-views.json). Allí se conservan la página, la imagen y la huella completa. Se contrastaron 260 imágenes distintas, con lateral, frontal, tres cuartos delantero y toma elevada de cada chasis. Una vista elevada puede ser oblicua o parcial. En esos casos se usó para confirmar dónde se recortan las láminas o cambia la pintura. Las fotos y las cotas se usan para orientar la construcción. Las tolerancias, el reglaje de cada gran premio y el perfil exacto de una superficie oculta requieren información del fabricante.

[references.json](references.json) reúne los artículos técnicos, los reglamentos, los once modelos de Sketchfab ya presentes en el catálogo y 34 vistas públicas adicionales con autor y enlace. Las vistas públicas se revisaron mediante sus portadas. Los datos del catálogo se usaron en cortes verticales a diversas distancias del centro para contrastar la variación de cuerda. En el anexo sólo se conserva la razón entre la extensión longitudinal aparente a 300 y a 700 mm del centro, redondeada a dos decimales. Se descartó la nube aislada detrás de la hoja exterior en el RB15 y el A521. Incluye la incertidumbre de la escala, las alas secundarias y la alineación con la rueda. La tabla resume el contraste por familia.

| Temporada | Modelos del catálogo | Cuerda aparente a 300 / 700 mm |
| --- | --- | --- |
| 2016 | MP4-31, RB12 | 0,62 y 0,52 |
| 2018 | SF71H, RB14, R.S.18 | 0,59, 0,51 y 0,50 |
| 2019 | SF90, RB15 | 0,70 y 0,62 |
| 2020 | W11 | 0,70 |
| 2021 | A521, MCL35M, RB16B | 0,59, 0,63 y 0,72 |

Una alerta de procedencia en el catálogo se mantiene en `catalogueAlert`. Una miniatura o la proporción de otra escudería sólo sirven de contraste. Las decisiones de variante se toman a partir de las fotos del coche. Ninguna malla, imagen, textura o sección de terceros forma parte del generador ni de los GLB producidos.

## Lectura de las fichas

Las longitudes se expresan en milímetros. X es la distancia al plano central. Las alturas se miden sobre el plano de referencia, salvo que se indique el incremento sobre Z75. Las listas de flaps van de abajo arriba.

| Campo | Función |
| --- | --- |
| `reach` | Cuerda proyectada desarrollada a X300, X400, X520, X650 y en la placa. Los extremos de las láminas y la diagonal exterior pueden reducirla. |
| `primary`, `incidence` | Cuerda del plano de ataque a X350, X550 y en la placa. La pendiente nominal se expresa como porcentaje de la cuerda. |
| `arch`, `plateau` | Posición de la cresta del canal, elevación sobre Z75, distancia al arranque y elevación de salida. La meseta opcional indica la semianchura del tramo alto. |
| `starts`, `fan`, `stop` | Recorte individual de las puntas interiores, distancia de despliegue y extremo exterior opcional de la última lámina. En diez chasis el último elemento acaba antes de la placa. |
| `split`, `loading`, `fair` | Porcentajes de reparto de cuerda en raíz y extremo, reparto de alzada entre hojas y radio de suavizado de la cresta exterior. El reparto de alzada es geométrico y carece de unidades aerodinámicas. |
| `bridges`, `adjuster`, `screw` | Posiciones de separadores y regulador. El color del tornillo procede del frontal cuando se distingue. |
| `lean`, `relief`, `trim` | Desplazamiento de la placa en altura, recorte del borde de salida por centro, radio, profundidad y caída, e intervalo y altura del pequeño labio de fuga. |
| `racks`, `strakes`, `canards` | Cascadas auxiliares de 2015–18, aletas inferiores y retornos de los laterales. El campo `span` termina en cero cuando llega hasta la pared. `shelf` da retranqueo, cuerda, dos cotas y dos desplazamientos. `arc` controla flecha, alzada del ataque y de la salida, radio del giro interior y retranqueo de raíz. `wall` sitúa el apoyo inferior y la proyección superior. Los nervios pueden prolongarse hasta el plano mediante `spine`. |
| `sensor`, `housing`, `curl` | Posición aproximada de las carcasas identificadas en las fotos, color y retorno sobre la suela del C41. En el C41 se reconstruye el canal entre el pie y su reborde superior, tal como ilustra [Giorgio Piola](https://www.formula1.com/en/latest/article/tech-tuesday-how-alfa-romeo-made-the-biggest-relative-gains-in-2021-with-the.7qR1LDGZFnWs54MJ3EdT3x). |
| `paint`, `@frontWing`, `@frontFlap`, `film` | Paneles y colores de cada perfil, alcance en X de los rótulos y recorte vertical de atlas. `centreMap` prolonga una banda sobre el tramo neutro y `badge` reserva una placa de texto centrada. |
| `comb`, `mark`, `printOn` | Recorte en dientes de una sola arista del SF16-H y proyección de un rótulo en una cara específica de la cascada. |

En las 37 configuraciones de 2015–18 se modelan 69 bancos de perfiles auxiliares. Desde 2019 hay cinco láminas principales, dos guías inferiores y un canal de mayor radio. La ausencia de una pieza pequeña puede deberse a falta de una imagen concluyente, a la variante elegida o al nivel de detalle. En el nivel lejano se reducen los separadores, las curvaturas, el tornillo y los dientes de sierra.

## Reproducción de las comprobaciones

Desde `tools/assets/formula`, con las dependencias de Blender del proyecto disponibles, se ejecutan estos comandos. La comprobación de inventario sólo necesita la biblioteca estándar de Python. La de superficies usa Blender y las librerías de cálculo de la caché del proyecto. Ninguna instala ni renderiza coches.

```text
python research/wing15/verify.py
blender --background --factory-startup --disable-autoexec --threads 4 --python-exit-code 2 --python research/wing15/inspect_wing.py
blender --background --factory-startup --disable-autoexec --threads 4 --python-exit-code 2 --python research/wing15/inspect_wing.py -- 2017 2021-alfa-romeo-c41
```

La primera prueba coteja los 61 identificadores, las huellas y las cuatro vistas, la unicidad de la forma y la coherencia de los repartos. La segunda mide los tres niveles una vez inclinadas las placas. Recorre los labios enfrentados a intervalos máximos de 4 mm, prueba el solape, las UV, la cuerda y las áreas, y desde 2019 contrasta ambas diagonales de triangulación de las caras del perfil fuera de X400. La proyección lateral interior de 2015–16 se calcula con la unión de los triángulos. La geometría de todo el coche, el giro de las ruedas y el resto de gálibos se revisan además con la sonda global del proyecto.

En la pasada de integración se comprobaron 183 configuraciones y 116 751 pares de cortes. Las separaciones medidas fueron de 5,508 a 12,854 mm. La desviación máxima de las normales en el tramo limitado de 2019–21 fue de 14,755°. La proyección interior máxima en 2015–16 fue de 16 629,2 mm². Son comprobaciones de construcción de la malla previa a la compresión. La superficie de referencia, los materiales y las medidas estimadas no constituyen una homologación ni una digitalización de fábrica.
