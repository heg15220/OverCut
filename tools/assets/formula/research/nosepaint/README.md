# Decoración del morro e instrumental de 2022 a 2026

Aplican RF-3D-01, RF-3D-02, RF-3D-04 a RF-3D-06 y RNF-02 a RNF-04 del [SRS, apartados 7.2 y 7.3](../../../../../docs/manager/SRS.md) y el [ADR de la pila 3D](../../../../../docs/manager/ADR-001-pila-3d.md). Este trabajo cubre los 30 chasis de nueva generación de estas temporadas. Se excluyen del proceso los coches que el catálogo indica como existentes.

## Referencias y variantes

[references.json](references.json) contiene 150 imágenes de referencia distintas. Para cada imagen se anotan la página que la publicó, el ángulo predominante y el SHA-256 de los bytes consultados en la caché local. Las 55 vistas superiores incluyen tomas oblicuas elevadas. Las otras 95 se reparten entre 43 frontales, 25 de tres cuartos delanteros y 27 laterales. El índice incluye fotografías de pista y presentaciones digitales de los equipos. Cada chasis tiene una ficha que identifica el dorsal y explica la elección de librea. El índice enlaza las fuentes sin redistribuir sus imágenes.

| Temporada | Chasis trabajados |
| --- | --- |
| 2022 | C42, AT03, A522, AMR22, VF-22, MCL36, W13, RB18 y FW44 |
| 2023 | C43, VF-23 y FW45 |
| 2024 | A524, AMR24, SF-24, VF-24, C44, MCL38, W15 y FW46 |
| 2025 | VF-25, C45, W16 y VCARB 02 |
| 2026 | A526, AMR26, VF-26, MCL40, VCARB 03 y FW48 |

La misma familia de chasis puede variar entre presentación, pruebas y carrera. El [VF-25 de presentación](https://www.dazn.com/es-ES/news/motor/presentacion-haas-f1/1gikono7m306lzihjregrudh5) ilustra por qué importa la vista superior. El 31 de Ocon aparece claro en una zona negra del morro aunque el tramo final es blanco. El diseño del VF-26 invierte la disposición del dorsal y deja el 87 en negro sobre blanco. En el [W16 de Antonelli en Imola](https://www.formula1.com/en/latest/article/russell-identifies-mercedes-main-rivals-at-imola-as-home-hero-antonelli.1iHSuiYRPsHtMie0M2fGWR) se distinguen el contorno del 12 y el carenado de la antena. El W16 conserva la configuración de marcas de presentación. El archivo de referencias de 2024 contiene también una imagen del 12 tomada en 2025. En esta revisión queda asignada al W16.

Los detalles dependen de la perspectiva, el reflejo, la carrera y la resolución disponibles. El emplazamiento de algunos patrocinadores combina fotos del compañero de equipo y del dorsal seleccionado. Las medidas de las antenas, las grafías y las proporciones de las marcas son reconstrucciones visuales. Los rótulos muy pequeños y las siluetas se han simplificado para el atlas del juego. En particular, el óvalo bajo HRC en el RB18 carece de resolución suficiente para identificar los trazos interiores con certeza.

## Proyección y construcción

[El módulo de registro](../../paint/modern/nose22.py) calcula la longitud del dorso y el desarrollo de cada semisección del morro ajustado en Blender. La coordenada longitudinal `t` recorre el intervalo de 0 en la base del panel a 1 en la punta. El ancho se mide sobre la curva transversal, en milímetros respecto al centro. La posición UV de la malla se obtiene con la proyección en X de [shell.py](../../shell.py) y las secciones de [foreflow.py](../../foreflow.py). Se reproyecta el dibujo completo sobre las regiones originales `nose` y `tub`. La carátula de trabajo es temporal. El juego sigue usando el atlas de carrocería y los tres niveles de detalle existentes.

[Las variantes de pintura](../../paint/modern/nosepaint22.py) comparten [signos vectoriales originales](../../paint/modern/nosemarks22.py) y motivos ya presentes en los pintores del proyecto. Se compensa la variación de anchura de las secciones para conservar las proporciones de las cifras y los símbolos. Los toros junto al extremo amarillo del RB18 y los VCARB se dibujan en una referencia común para que el dorso y el costado continúen al cruzar el hombro. Las juntas de la cubierta se registran en las mismas secciones que utiliza la geometría. Si la entrada de refrigeración sustituye los últimos milímetros del panel, el borde UV prolonga el color del último píxel útil.

Cada entrada de `SENSORS` describe carenado, varillas y sonda. Sus coordenadas se convierten en anclajes sobre la superficie de la sección correspondiente. El pie del mástil nace dentro de la piel y su sección disminuye hasta el tubo. Los conjuntos dobles, como el del AMR22, llevan dos conductos. La altura del segundo y la inclinación de las dos tomas se ajustan por separado. El nivel intermedio simplifica mallas y retira collarines y extremos finos. El lejano omite los accesorios.

## Verificación

Desde `tools/assets/formula` y con la configuración de Blender del proyecto se ejecuta

```powershell
blender --background --factory-startup --threads 4 --python-exit-code 1 --python research/nosepaint/verify.py
```

[verify.py](verify.py) acepta identificadores de chasis opcionales después de `--`. Comprueba la cobertura del catálogo y la integridad del índice, el sentido de proyección con una carta asimétrica, la ausencia de huecos por muestreo fuera del panel y el encaje de los registros de texto y emblemas. Compara los límites de esos registros con el ancho disponible, con las juntas del panel y con los soportes del instrumental. Los adornos vectoriales que se prolongan deliberadamente sobre varias regiones se revisan visualmente.

El ensayo de Blender separa la geometría de antenas y sondas en memoria. Comprueba los UV y los triángulos, detecta grupos sueltos mediante intersecciones con una tolerancia de 0,02 mm y exige una disminución de triángulos por nivel. El pase completo del lote abarca 90 configuraciones y 390 registros de texto o emblemas. Los primeros planos frontales, de tres cuartos y superiores usados para la revisión quedan en la caché de trabajo.
