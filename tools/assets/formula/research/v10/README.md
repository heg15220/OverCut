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

`verify.mjs` comprueba el cruce con el catálogo, los colores, nombres de regiones, medidas, cambios relativos, enlaces y cobertura de ángulos. La revisión de la identidad del coche y el contraste de la librea siguen siendo visuales.
