# Referencias visuales de los chasis de 1996 a 2009

El nombre interno de la carpeta identifica este intervalo del catálogo. Abarca los V10 y parte de la etapa V8. Los catorce JSON contienen una ficha por cada chasis pendiente de este bloque, incluidos los que solo corrieron en parte de la temporada. Se excluyen todos los modelos instalados, también los que están en revisión. Cada clave es el `id` estable de `../../catalog.json`.

## Cómo reproducir la revisión

Desde la raíz del proyecto con Node y sin paquetes adicionales se puede validar la colección y generar consultas independientes por chasis.

```powershell
node tools/assets/formula/research/v10/verify.mjs
node tools/assets/formula/research/v10/collect.mjs
node tools/assets/formula/research/v10/collect.mjs 2004-minardi-ps04
node tools/assets/formula/research/v10/collect.mjs 1996-benetton-b196 --fetch
```

Para comprobar la forma se puede usar [outline.py](outline.py) con Python 3, incluido el intérprete de Blender. Funciona sin paquetes externos.

```powershell
python tools/assets/formula/research/v10/outline.py 2004-williams-fw26
python tools/assets/formula/research/v10/outline.py 2005
python tools/assets/formula/research/v10/outline.py all --lines
```

En Windows con Blender 5.2 y sin Python en el `PATH`, este comando genera el visor de las catorce temporadas.

```powershell
& "$env:ProgramFiles\Blender Foundation\Blender 5.2\5.2\python\bin\python.exe" -B tools/assets/formula/research/v10/outline.py all
```

El visor se genera en `tools/assets/.cache/formula/v10-qa/outline-*.html`. Permite ocultar la cuadrícula, las secciones o las fotos para examinar las diferencias. Los enlaces de cada vista abren la referencia original. La superposición usa únicamente las copias de inspección de `tools/assets/.cache/formula/references/v10/photos/` cuando existen. Para ver solo las líneas se usa `--lines`. El trazo de la nariz pasa por el interpolador de producción. En la tapa y la aleta se dibujan las estaciones de construcción antes del ajuste final de la malla. La misma corrección de perspectiva se aplica a los dos ejes en el plano central, por lo que las ruedas del lado más próximo pueden aparecer desplazadas.

`collect.mjs` admite el año, el identificador de chasis o `all`. Escribe las búsquedas y las referencias seleccionadas en `tools/assets/.cache/formula/references/v10/review`. Solo con `--fetch` consulta también los índices públicos de Carsten Riede, Wikimedia Commons y Revs Institute. Limita la frecuencia, reutiliza respuestas en memoria y deja constancia de errores de red por separado. Un índice vacío puede deberse al uso de otra grafía del nombre o a cambios de la fuente.

Las consultas incluyen la vista lateral en pista, frente, tres cuartos de zaga, planta, cabina, difusor y presentaciones o subastas. La investigación complementa estos índices con búsquedas de imágenes y galerías públicas por escudería como [The Cahier Archive](https://www.f1-photo.com/F1-Archives) y Getty Images. El campo `selected` contiene las páginas elegidas tras revisar las fotografías. La recuperación de otros candidatos por buscadores cambia con el tiempo. Revisar siempre la fecha, los dorsales, el piloto, el circuito, el tipo de neumático, la forma del ala y los patrocinios. Los ensayos de invierno y las presentaciones muestran a menudo el coche anterior con decoración nueva.

## Criterios de modelado

Cuando una galería enlaza varias fotos o comparte la página con otro chasis, `sources[].samples` distingue las imágenes seleccionadas. El identificador de cada una contiene los primeros veinte dígitos hexadecimales del SHA-256 de su URL. Corresponde al nombre del JPG en la caché local. Cada muestra conserva sus propios ángulos para poder comparar los renders con la foto adecuada.

- `sources[].url` conserva la página de referencia de cada foto o artículo. Los enlaces a galerías de [Carsten Riede](https://www.cr-images.de/events.php?page=formula1) terminan en el identificador de la foto. Las referencias con `views: []` documentan el contexto, la geometría o las medidas. Las fotos externas son material de consulta. No se copian al modelo, las texturas ni el repositorio.
- `front`, `side`, `rear`, `front3q` y `rear3q` describen la dirección predominante. `top` incluye picados desde gradas y vistas oblicuas parciales que permiten estudiar la planta. `cockpit` abarca el contorno del habitáculo, la protección de la cabeza o el volante. `detail` identifica primeros planos de zonas concretas. `missingViews` y `search` indican vistas pendientes. Una foto de tres cuartos trasera permite estudiar proporciones, con menor precisión para los elementos ocultos del difusor.
- `wheelbaseM`, `widthM` y `lengthM` son medidas nominales en metros con fuente. Para algunas variantes B se conserva la referencia del chasis inicial y se anota esa decisión. Las publicaciones de fabricantes, por ejemplo [Honda](https://global.honda/en/F1/machine/2007_SuperAguriSA07/) y [Toyota](https://toyotagazooracing.com/archive/ms/en/F1archive/team/tf107/index.html), permiten contrastar las recopilaciones secundarias.
- `wheelbaseEstimateM` indica una estimación visual independiente de las cotas nominales. Se mide en la copia de inspección la distancia horizontal entre centros de rueda y se divide entre el diámetro exterior medio. Como referencia de escala se usan 0,655 m, próximos al límite de 0,660 m en seco del [artículo 12.4 del reglamento de 2008](https://argent.fia.com/web/fia-public.nsf/39E391A1F91A7175C125732900338A8C/%24FILE/05F1_TECHNICAL_REGULATIONS.pdf?Openelement=#page=34). La deformación de las cubiertas, el giro de las ruedas, la perspectiva y el redondeo aportan incertidumbre de varios puntos porcentuales. Si se conoce la longitud total, la proporción entre ejes y extremos sirve de referencia adicional. Los cocientes en las notas usan píxeles de la copia revisada, no necesariamente los de la foto original. `shape.derivedFrom` y `shape.wheelbaseOffsetM` documentan cambios relativos, como los [28 mm del Minardi PS01B](https://www.minardi.it/en/minardi-ps01-fernando-alonsos-star-is-born/).
- Los colores son aproximaciones sRGB escogidas para representar pinturas bajo iluminación neutra. Variaban entre carreras y las fotos cambian con la exposición. Las formas, colores por panel, inscripciones y dibujos de `../../paint/v10/` se construyen manualmente en las UV. La decoración toma una versión concreta de cada coche y se apoya en vistas adicionales para zonas ocultas. Las notas recogen cambios importantes y estimaciones.
- El Minardi de 2004 mantiene la clave histórica del proyecto `2004-minardi-ps04` con `displayChassis: "PS04B"`. El PS04B de 2005 tiene su propia ficha. Para el BAR de 1999, `right` conserva la mitad azul y amarilla y la paleta principal corresponde a la mitad blanca y roja.

## Vistas complementarias

[extra-views.json](extra-views.json) añade 18 fotografías de 15 chasis en 17 páginas de referencia. Es un índice de consulta independiente de las entradas de Blender. Cada registro guarda la vista, el identificador de imagen, el crédito, la página, el contexto, una descripción de lo visible y los límites de la observación. En galerías con varias imágenes, `file` distingue el archivo consultado. La clave `photo` se calcula con el mismo criterio que `sources[].samples[].id`.

El verificador presenta primero las vistas de las fichas originales y después las del suplemento. Cuenta cada pareja de chasis y vista una sola vez. Las 456 imágenes empleadas para ajustar secciones tienen un recuento independiente.

| Vista | Fichas anuales | Chasis adicionales | Total sobre 114 |
|---|---:|---:|---:|
| Trasera | 104 | 9 | 113 |
| Tres cuartos trasero | 112 | 2 | 114 |
| Detalle | 110 | 4 | 114 |
| Lateral, frontal, planta, tres cuartos delantero y cabina, cada una | 114 | 0 | 114 |

Queda pendiente una vista trasera directa del **Forti FG03 de 1996**. La [ficha de Badoer](https://www.race-database.com/driver/driver.php?driver_id=lbado1&series_id=1&year=1996) distingue el FG01B de Argentina del FG03 de Imola. En cambio, [LAT atribuye su foto de la recta de Imola](https://www.gettyimages.com.br/detail/foto-jornal%C3%ADstica/forti-fg01b-ford-follows-a-williams-fw18-renault-foto-jornal%C3%ADstica/2231900200) al FG01B y el dorsal queda oculto. Se ha descartado esa toma. La vista oblicua del FG03 permite contrastar los costados del ala, pero deja abierta la posición exacta del conjunto trasero en la versión verde de Shannon.

La identidad de cada variante se revisa antes de usarla. La vista del PS04B corresponde a Friesacher en Sepang, antes de la introducción del PS05. Para el R5B se cruza la identificación de Klien en Shanghái con el [anuncio del monocasco aligerado](https://www.autosport.com/f1/news/jag-introduces-lightweight-chassis-5005039/5005039/). Los detalles de Imola e Interlagos de 2003 pertenecen a la evolución del F2002. La galería del Lola T97/30 documenta sus superficies en exhibición y la del F2001B muestra la carrocería en estudio. Las limitaciones específicas se conservan junto a cada foto.

## Perfiles de 1996 a 2009

La revisión incluye 114 chasis del catálogo. Cada ficha de [dimensions](dimensions) conserva un perfil lateral y tres fotos de contraste en `profile.forebody.angles`. Las 456 imágenes permiten comparar la posición de la cabina, la caída hasta la punta, la anchura del morro entre los tirantes y el encuentro de la tapa con la toma de aire. El campo `src` es un índice de base cero en `sources` **del mismo registro de dimensiones**. La clave `photo` identifica la imagen de inspección y `forebody.note` resume qué detalles se han seguido. En un circuito las vistas de frente, planta y zaga suelen ser oblicuas. Según el caso se utiliza un primer plano o una segunda toma en pista para resolver una zona tapada. La selección de contraste complementa la colección de libreas.

Para revisar una silueta se sitúan los centros de rueda de `profile.axles` en la copia de anchura `frame`, con el eje posterior como origen. Se gira la recta entre los centros hasta dejarla horizontal y se usa la batalla para darle escala. La corrección aproximada del escorzo utiliza `yaw`, la anchura visible y la diferencia de altura entre las dos placas del alerón. La escala vertical se contrasta con el diámetro del neumático. Un neumático cargado, una rueda girada, una sombra junto al suelo o el alerón del otro lado pueden sesgar la lectura. Los huecos en `vertical.cowl.samples` indican zonas sin lectura fiable. La cota del borde de la toma se guarda en `lip`.

Las mediciones de referencia se distinguen de los valores de construcción de [forms](../../forms). Sus campos dan las secciones que utiliza Blender.

| Campo | Convención |
|---|---|
| `chassisLoft` | Fracción desde el cierre del habitáculo hasta el eje delantero XF, ancho total, base, dorso y exponente transversal. Las tres distancias en mm usan el plano de referencia para Z. La primera sección, de fracción cero, la aporta el habitáculo. |
| `noseRoot` | A 150 mm por delante de XF, el ancho, base, dorso y exponente siguen la convención anterior. |
| `noseTrace` | Distancia hacia atrás desde la punta y las cuatro cifras de sección. Los pasos de 150 y 50 mm respecto a la punta permiten comparar los hombros y la transición al remate de cada modelo. Son puntos de control escogidos para el modelado. |
| `cowlTrace` | En metros, posición desde el eje posterior XR, base y dorso sobre el suelo, semianchos de base, cintura y cuello, y peso del ajuste de altura junto al arco. El último tramo se hunde bajo el labio de la toma. |
| `finTrace` | Contorno de la aleta desde 2004. Usa posición desde XR, altura sobre el suelo y peso de ajuste. La aleta cierra el perfil que deja la cubierta ancha por debajo. |

[forebody.py](../../forebody.py) interpola las secciones y coloca los apoyos sobre el vientre real de la nariz. El FW26 tiene un frente ancho y plano entre dos largos soportes curvos. Los tirantes continúan hacia el ala más allá de la punta central. En el F2004M la sección se vuelve a ensanchar ligeramente antes del remate. El RB5 conserva los hombros junto a la depresión central. Estos rasgos se revisan de frente y en tres cuartos además del perfil.

[cowling.py](../../cowling.py) aplica las construcciones históricas de la tapa motor en el plano de referencia de cada coche. La posición del vértice cambia entre [1997](https://historicdb.fia.com/sites/default/files/regulations/1728484322/formula_one_techical_regulations_1997.pdf#page=6) y [2001](https://www.jomenvisst.de/fia/2001TechnicalRegulations/F1-technique-2001-a.pdf#page=5). En [2004](https://www.jomenvisst.de/fia/2004TechnicalRegulations/612539919__F1_Tech_Reg_a.pdf#page=5) cambia la transición entre el volumen ancho y la aleta. La diagonal inferior parte de XR en [2008](https://argent.fia.com/web/fia-public.nsf/8EF6904A1B580E74C12573B400548207/%24FILE/1-2008%20F1%20TECHNICAL%20REGULATIONS%2014-12-2007.pdf#page=12) y 50 mm por delante en [2009](https://argent.fia.com/web/fia-public.nsf/E280B4702B22A1E9C125753C0056FF76/%24FILE/Formula%20One%20Technical%20regulations%20Sum.pdf#page=14). Los [criterios dimensionales y las pruebas de la flota](../aero/README.md) explican los límites por época, la conversión al suelo y las mediciones de Blender y GLB.

### Alcance de las cotas

El recuento utiliza una sola clase por observación según la prioridad de [metrology.py](../../metrology.py). Las cifras proceden de las fichas de dimensiones. El contador de batallas estimadas de la colección de libreas usa otro criterio, el campo histórico `wheelbaseEstimateM` de la ficha visual.

| Medida | Publicada en `spec` | Derivada entre variantes | Foto con margen | Solo nominal | Sin cifra independiente |
|---|---:|---:|---:|---:|---:|
| Batalla | 89 | 3 | 22 | 0 | 0 |
| Largo | 90 | 1 | 0 | 0 | 23 |
| Ancho | 63 | 1 | 0 | 4 | 46 |
| Altura | 3 | 0 | 0 | 62 | 49 |
| Vía delantera | 76 | 0 | 38 | 0 | 0 |
| Vía trasera | 81 | 0 | 33 | 0 | 0 |

El largo del Arrows A23 se ajusta a 4520 mm tras contrastar la [presentación de 2002](https://www.crash.net/f1/news/41277/1/orangearrows-a23-technical-specifications) y la [ficha de Ultimatecarpage](https://www.ultimatecarpage.com/spec/1250/Arrows-A23-Cosworth.html). El [registro del Jaguar R5](https://traumautoarchiv.de/html/9105.html) sitúa la batalla en 3096 mm y el largo en 4528 mm. El R5B aligerado conserva esa hipótesis con margen explícito. La foto de Shanghái es insuficiente para fijar por sí sola el voladizo delantero.

Algunas alturas de 950 o 970 mm en 1996 y 1997 carecen de un plano de medida identificable. Se conservan en `nominal` cuando imponerlas como distancia al suelo recortaría el volumen dorsal por debajo de la línea exigida. Se distinguen el capó, la estructura antivuelco y el soporte de la cámara. Las cifras de las secciones representan un ajuste visual que combina estas referencias con las proporciones de las fotos. La lectura en milímetros permite reproducir las secciones, pero la exactitud real depende de cada fuente.

`verify.mjs` comprueba el cruce con el catálogo, los colores, nombres de regiones, medidas, cambios relativos, enlaces y cobertura de ángulos. También valida cada fuente de las medidas y las cuatro imágenes del perfil, el orden y el tamaño de las secciones, el cierre de la tapa, las posiciones del ala y los saltos de pendiente de la nariz. En este intervalo una caída superior al avance antes de los 50 mm finales del morro indica un posible pliegue. Esta comprobación geométrica es específica de la colección. La revisión de la identidad del coche y el contraste de la librea siguen siendo visuales.
