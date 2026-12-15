# Morros y anclaje delantero de 2015 a 2021

RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06. RNF-02, RNF-03 y RNF-04. SRS §7 y ADR-001.

Este lote comprende los 61 diseños nuevos de esas siete temporadas. El VJM08 y el VJM08B cuentan por separado. Los 11 coches que ya estaban en el catálogo en estos años se conservan. El trabajo se ejecuta en Blender al preparar los recursos. El juego sigue leyendo el mismo tipo de GLB.

## De la foto a la sección

1. [references.json](references.json) identifica por coche las fotografías decisivas para esta pasada. Cada clave de `photos` son los primeros 16 caracteres del SHA-256 de una entrada de `sources` en [el registro anual](../modern/). Allí constan URL, ángulos y suma completa. Hay 257 referencias seleccionadas de un archivo local de 647 fotografías comprobadas por hash. `links` remite a artículos técnicos de esa misma ficha. `rules` recoge las ediciones de la FIA utilizadas.
2. La vista lateral se orienta a partir de ambos centros de rueda de [la calibración existente](../modern/dimensions/). La proporción longitudinal se comprueba con la proyección de [forebody.mjs](../modern/forebody.mjs). Para la anchura se toman como referencia la simetría y las proporciones relativas de la vista frontal y en planta. Las tomas oblicuas permiten distinguir una cara maciza, un rebaje oscuro y una entrada que atraviesa la pieza. En vistas inclinadas o con perspectiva se conserva incertidumbre en la cota. Las medidas internas y los radios de enlace se estiman.
3. En `sketchfab` se indican autor, modelo y URL de las 23 fichas adicionales examinadas como referencia secundaria. Para las 11 que llevan `catalog` se comparó también la evolución del perfil en cortes de las mallas que el proyecto ya tenía. Por ejemplo, MP4-31 frente al MP4-30 largo, SF71H y SF90 frente al SF70H y al SF1000, W11 frente a W10 y W12, y RB16B frente a RB16. Se consideraron tendencias de anchura, pendiente, curvatura y vuelo de las repisas. La escala y exactitud de estos modelos varían. Los autores figuran según la ficha pública, que puede haber cambiado desde el registro del catálogo. La comprobación de origen del catálogo sigue vigente. La construcción propia se genera con curvas y anillos, sin incluir mallas, imágenes ni texturas de esas referencias.
4. Cada fila de `noseTrace` en [forms](../../forms/) da la distancia detrás de la punta, el ancho total y las cotas inferior y superior en mm, más el exponente de forma. La caída desde el habitáculo parte de `chassisLoft`, `scuttleBottom`, `stepTrace` y `noseRoot`. El último radio conserva las tangentes de ancho y altura hasta el cierre central. La superficie encaja en el anillo que comparte con el monocasco.
5. [nose15.py](../../nose15.py) genera el volumen, los retornos alrededor de las aberturas, las bocas, las cámaras y los apéndices. La llamada de [wing15.py](../../wing15.py) genera los dos soportes sobre el ala ya construida. Se mantienen los pivotes, el recorte de daños y las islas de textura de capó y flanco. El número y las marcas se colocan respecto de la salida dorsal, las cámaras y la punta. El SF21, por ejemplo, sitúa las flechas detrás de la salida y el 16 delante de ella, como en la vista superior de referencia.

La versión de lanzamiento puede diferir de la que corrió a final de temporada. En el MP4-30, W08 y MCL33 se mantiene la nariz inicial. Se muestra el MCL35 estrecho posterior. La nota de cada chasis en [references.json](references.json) explicita las decisiones reconocibles. Los dorsales y detalles de rotulación varían entre eventos y usan la decoración elegida para cada entrada del catálogo.

## Parámetros locales

En [sections.json](sections.json) las longitudes están en milímetros. En Blender, +Y apunta hacia el alerón delantero, Z se mide desde el plano de referencia y X es transversal. XF representa el plano del eje delantero. Las magnitudes siguientes son controles de forma artística, aunque se hayan estimado sobre vistas calibradas.

| Campo | Contenido en orden |
| --- | --- |
| `keel` | Semiancho de la quilla, banda de enlace a la repisa, elevación del intradós a 100, 150 y 287 mm de la punta, distancia de extinción |
| `deck` | Rebaje central máximo en la parte superior |
| `camera` | Avance desde XF, altura objetivo y borde interior del carenado. Se acota la posición final contra el techo local |
| `pitotY` | Avance del pie de la sonda desde XF cuando el coche la lleva |
| `ports` | Distancias delantera y trasera desde la punta, X interior y exterior delante y detrás, retraso de la salida inferior, coeficiente de redondeo |
| `mouth` | Ancho, alto, profundidad visual, apertura triangular, tabique y material de la boca central |
| `recess`, `bill` | Hundimiento de las mejillas y presencia del puente doble sobre el orificio del RB16 |
| `duct` | Semiancho de salida del conducto S, realce del borde y número de tomas por lado |
| `fins` | Cantidad por lado, altura, cuerda y acabado de los desviadores junto al canal |
| `cape` | Comienzo desde la punta, distancia hasta el ancho máximo, semiancho, avance del final desde XF, control de pendiente, elevación lateral y guías |
| `chin`, `sole` | Longitud del remate de carbono de techo y flanco, o avance del lacado por debajo |
| `returnPaint`, `wrap` | Continuidad del color por el radio terminal. El segundo campo fija la distancia y las dos coordenadas UV de muestra para bordes multicolor |

En [mounting.json](mounting.json) cada fila da la distancia transversal al centro del pie, los dos extremos desde el borde de ataque local, la cuerda en el anclaje superior, la desviación lateral de la curva y el número de ranuras en la parte superior. El borde de ataque y la altura del plano principal proceden de [frontdatum.py](../../frontdatum.py). El anclaje superior sigue el intradós ya ahuecado y el inferior entra en el perfil del ala.

Hay ventanas a través del cuerpo en diez diseños, bocas frontales con profundidad en quince, conducto superior en veinticinco y capa inferior en catorce. Estas características se pueden combinar. Las ranuras de las cinco variantes con pilones perforados se conservan en LOD0 y LOD1. LOD2 reduce el número de anillos y suprime los pequeños detalles de lectura cercana. Las entradas laterales grandes siguen atravesando el morro en los tres niveles. La profundidad del fondo de una toma central o un conducto S representa su zona visible. La estructura interna y las bifurcaciones ocultas no están publicadas con detalle suficiente.

## Controles reproducibles

Desde `tools/assets/formula`, con Blender 5.2 en el PATH y las dependencias del repositorio instaladas, se pueden ejecutar las dos comprobaciones sin generar GLB.

```powershell
blender --background --factory-startup --threads 4 --python-exit-code 2 --python research/nose15/check.py --
blender --background --factory-startup --threads 4 --python-exit-code 2 --python research/modern/nose_check.py -- --strict
```

Ambas admiten años o claves de catálogo tras `--`. La prueba de perfil cubre alcance y separación del ala. [check.py](check.py) comprueba las referencias, la malla antes de exportar, las coordenadas UV, la orientación y el cierre de aristas salvo el anillo de unión al habitáculo, y la ausencia de triángulos colapsados en la piel y los tirantes. Comprueba también las posiciones laterales de cámara, apéndices y apoyos.

- FIA §15.4.3 en 2015–2017 y §15.5.6 en 2018–2021. Se corta el polígono en sus 100 mm superiores, a 50 y 150 mm de la punta, y se comprueban áreas mayores de 9000 y 20000 mm², anchos máximos de 140 y 330 mm y cota inferior de D de al menos 135 mm. Se comprueba la progresión de área de 20000 a 60000 mm² hacia XF + 150 mm, incluyendo puntos intermedios entre anillos.
- La sección de los dos tirantes en el paso de 125 a 135 mm debe permanecer constante con un espesor transversal de hasta 25 mm por tirante y un área combinada inferior a 5000 mm². Se verifica el asiento del pie sobre el perfil central.
- El control de posición 2 aplica la ventana longitudinal de 150 a 450 mm por delante de XF, el borde interior más allá de 150 mm y la altura desde 325 mm. Se utiliza el techo de 525 mm de 2015 y la diagonal 550–220 mm en las ediciones posteriores. Véanse §20.3.4, §21.3.4 y §21.2.3 según el año. El límite lateral de la capa se evalúa en cada estación según la pendiente de 4,5° con suelo de 165 mm de semiancho.

La sección de referencia es la piel exterior antes de abrir los conductos. La progresión entre anillos, los soportes y los carenados son controles visuales y geométricos parciales. La estructura de impacto real solo se conoce en parte. El resultado es una reconstrucción artística para el simulador, sin equivalencia con planos CAD, ensayos de choque o certificación de la FIA.
