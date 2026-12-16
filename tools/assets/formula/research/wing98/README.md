# Alerones delanteros de 1998 a 2009

Las doce fichas anuales cubren los 93 chasis de creación propia. Los otros 53 del catálogo se conservan. [wing98.py](../../wing98.py) monta los perfiles y la rotulación sobre el conjunto desmontable `front_wing`. [mount98.py](../../mount98.py) une los apoyos a las secciones reales del morro de [nose98.py](../../nose98.py). [tips98.py](../../tips98.py) construye los extremos, patines, retornos y aletas secundarias en `front_wing_ep_l` y `front_wing_ep_r`. Se mantienen los pivotes de daños, los tres grados de detalle y el atlas de la carrocería.

## Evidencia y grado de precisión

Cada coche lleva una nota de lectura, las referencias fotográficas y una planta de construcción independiente. Se escogió una configuración por chasis. Una vista de presentación ayuda a interpretar una unión oculta en una foto de pista, pero los alerones de calificación, lluvia, circuitos rápidos o final de temporada pueden ser distintos incluso con la misma denominación del coche.

- `photos` registra los identificadores de las 458 imágenes seleccionadas. Son claves de la fototeca de [v10](../v10/), de 20 dígitos hexadecimales. Identifican el encuadre utilizado y pueden proceder del enlace de la imagen o de un registro de la página. La fuente publicada se encuentra en la posición correspondiente de `pages`.
- En `pages`, `A2` apunta al tercer elemento de `sources` del chasis en [v10](../v10/), `D2` al tercero de [dimensions](../v10/dimensions/) y `E2` al tercero de `extra` en la propia ficha. Los índices empiezan en cero. Los diez caracteres que siguen al guion son el prefijo del SHA-256 de la URL pública en UTF-8. Detectan una reordenación de las fuentes. La imagen de perfil de la ficha dimensional siempre figura en la selección. Los siete enlaces opcionales de `source` documentan detalles adicionales de las variantes.
- [references.json](references.json) reúne fuentes técnicas y modelos con autor y enlace. Se examinaron secciones longitudinales de los 53 modelos de Sketchfab presentes en la biblioteca local. También se consultaron seis portadas públicas de otros modelos. Se conserva la alerta de procedencia del catálogo en `catalogueAlert`. Para comparar la apertura de los planos se midió su extensión longitudinal aparente a 300 y 450 mm del centro. La relación redondeada `ratio300to450` puede incluir una hoja auxiliar. La escala de esos modelos y su alineación con el eje varían. La forma final se decidió mediante fotos de cada variante y las cotas del proyecto.
- Las medidas de las fichas son estimaciones visuales de construcción. En los pasos ocultos bajo las alas, las pequeñas fijaciones y la sección exacta de cada perfil interviene interpretación. Las fotos externas, sus texturas y las mallas de referencia quedan fuera de los modelos generados y del repositorio de recetas.

| Temporada | Chasis construidos | Fotos | Referencias 3D locales | Relación aparente a X300 / X450 |
| --- | ---: | ---: | ---: | --- |
| 1998 | 10 | 48 | 1 | 0,68 |
| 1999 | 10 | 46 | 1 | 0,94 |
| 2000 | 11 | 51 | 1 | 0,87 |
| 2001 | 11 | 46 | 1 | 0,85 |
| 2002 | 3 | 14 | 10 | 0,82–1,00 |
| 2003 | 11 | 55 | 1 | 0,92 |
| 2004 | 11 | 64 | 3 | 0,83–1,00 |
| 2005 | 5 | 24 | 9 | 0,71–1,00 |
| 2006 | 3 | 15 | 10 | 0,78–1,03 |
| 2007 | 11 | 57 | 1 | 1,03 |
| 2008 | 2 | 11 | 10 | 0,91–1,03 |
| 2009 | 5 | 27 | 5 | 0,63–0,95 |

## Decisiones por configuración

- En 1998, el frontal de Rosset y la foto desmontada del Tyrrell 026 muestran dos tirantes claros. La ficha específica corrige la hipótesis de un único apoyo en el descriptor básico. El BAR 01 de 1999 conserva dos caras distintas hasta las placas laterales.
- La altura mínima exterior pasa de 50 a 100 mm en 2001. El primer plano sigue continuo hasta el centro. Los pasos de los B201, EJ11 y C20 se tallan con un escalón de sección variable, el EJ11 tiene una pequeña repisa negra y el FW23 mantiene un plano de poca curvatura. Se distingue cada solución de las cucharas más redondas.
- El FW26 de presentación de 2004 continúa las últimas tres secciones de los colmillos en la nariz de Williams. El perímetro de unión conserva el número y el orden de los vértices en cada nivel de detalle. La sección azul central de [bodywork.py](../../paint/v10/bodywork.py) es un perfil con rendija independiente por encima del plano blanco. A sus lados, la altura de la F interior de FedEx se aproxima a una sexta parte del ancho de la marca vista de frente, por comparación con A4 y A11. El F2004M de apertura de 2005 incorpora en [mount98.py](../../mount98.py) la pequeña bandeja adelantada bajo el ala.
- En 2005–08 se reconstruyen los valles de la zona central al elevarse a 150 mm el límite exterior. Cuatro perfiles recorren de forma continua la parte superior de la nariz en el MP4-22, FW29, STR2B y TF108. En el RB3 anterior al puente largo, el R27, el F8-VIIB de Spa y el STR2 llegan dos tensores perfilados a los costados del cono. Se escogió el TF107 de Monza. Las fotos de Magny-Cours ayudan a diferenciar la variante con puente.
- En 2009 se conserva la sección neutra de 500 mm conforme a la figura 7. El VJM02 lleva un par de aletines con apoyo inclinado. El MP4-24 corto recupera el retorno de doble boca y el pequeño plano rojo de Vodafone. El RB5 de Barcelona lleva las palabras separadas entre ambas mitades del ala y repetidas a menor tamaño en el plano delantero. El TF109 tiene los dos tonos opuestos en la base y un labio blanco curvado. El FW31 mantiene la muesca de ORIS y la inscripción de Bridgestone bajo la punta del morro.

## Coordenadas y campos de construcción

Las distancias de las fichas se expresan en milímetros. En Blender se construye en metros, con X lateral, Y hacia delante y Z hacia arriba. XF es el eje delantero. Las alturas relativas de los perfiles parten del límite inferior exterior vigente en la temporada, que a su vez se mide sobre el plano de referencia del coche. Los porcentajes de alzada y de cuerda son magnitudes geométricas. Las recetas no intervienen en el cálculo de las prestaciones de carrera.

| Campo | Lectura |
| --- | --- |
| `bed` | X, retraso local desde el ataque central, holgura de la cara inferior, cuerda proyectada y alzada de la lámina principal. En la franja central anterior a 2009 se permite holgura negativa respecto al plano exterior. |
| `loading` hasta 2008 | X, alcance en planta desde el ataque local y altura del último borde de fuga. La primera estación fija el arranque de la hoja inferior. El valor final X700 se ajusta al centro del laminado de cada placa. |
| `split`, `outer`, `cuts` hasta 2008 | Reparto porcentual de cuerda libre cerca de la raíz y del extremo. La última hoja recibe el resto. Cada entrada de `cuts` limita la punta interior de otra hoja. La receta específica fija el número de ranuras visibles, incluso cuando difiere de la estimación de la ficha básica. |
| `mount`, `mountWidth`, `splay` | Distancia lateral del pie, retraso inicial y longitud de la suela, retraso desde la punta y longitud de la unión superior, distancia lateral del cuello y curvatura longitudinal. Grosor y apertura lateral opcionales. Se intersectan las dos superficies trianguladas del morro para implantar cada sección. |
| `label`, `register`, `apron`, `patch` | Ventanas laterales de impresión, corrección de proyección en la estación de referencia, rótulo central entre apoyos y panel propio del tirante. La U del gráfico se conserva al cambiar la densidad de la malla. |
| `cheek`, `rim`, `corners` | Salida del patín, prolongación de la placa por detrás, altura, avance del pico, alzada del talón y ancho interior del pie. Contorno específico en milésimas o ajustes del remate de la ficha dimensional. |
| `toeRoll`, `curl`, `ledge`, `ears` | Giro vertical y recorte del patín, segunda pared, repisa hacia el interior y aletines exteriores. En `ears.trace` la estación 0–1000 recorre el saliente hasta su borde libre. |
| `foils`, `bridge` | Perfiles auxiliares sobre planos propios o encima del morro. Cada `trace` usa X, retraso desde el ataque local, altura, cuerda y alzada. X700 antes de 2009 o X900 en 2009 indica el asiento de la placa. Se puede definir un apoyo en el ala, un anclaje en la nariz o ambos. |
| `stays`, `wick`, `adjust` | Posiciones de separadores, intervalo y altura del pequeño labio de salida, posición del regulador mecánico. |
| `primary`, `reach`, `arch`, `starts`, `split`, `loading` en 2009 | Las raíces, la garganta bajo las hojas y la distribución de alturas emplean la misma convención que [wing15](../wing15/README.md), con la línea exterior de 2009 en [frontfence.py](../../frontfence.py). |
| `rolls` en 2009 | Cada retorno de la placa conserva material, X, avance desde XF, altura sobre Z75 y profundidad. El borde redondeado sigue la tangente local y mantiene abierto el paso sobre el patín. |

## Comprobación reproducible

Desde `tools/assets/formula`, con las dependencias de Blender y de los atlas del proyecto, se pueden ejecutar las siguientes comprobaciones. La primera sólo necesita Python 3.

```powershell
python research/wing98/verify.py
blender --background --factory-startup --disable-autoexec --threads 4 --python-exit-code 2 --python research/wing98/inspect_wing.py
```

La segunda admite `-- 2009` o identificadores completos al final. Usa la misma ruta de construcción de carrocería y ala que el exportador, sin renderizar ni escribir modelos. Estas pruebas cubren la parte visual de los requisitos RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05 y RF-3D-06, las restricciones RNF-02/03/04, los apartados 7.2 y 7.3 del SRS y el ADR-001.

| Control | Resultado al integrar |
| --- | --- |
| Mallas evaluadas | 93 chasis × 3 niveles, 279 casos |
| Huecos entre las hojas principales y los flaps | 65.796 pares de cortes YZ, paso máximo de 4 mm, holgura entre 7,668 y 14,638 mm |
| Asiento en las placas | Margen mínimo de 0,29 mm desde los extremos de las caras al contorno de la placa |
| Profundidad del pie dentro del plano | Mínimo de 1,527 mm en las líneas medias de implantación |
| Soportes de 2009 | Máximos de 21 mm de grosor y 4.647,56 mm² en conjunto |
| Volúmenes de 2009 | Máximos de 14.837,9 mm² en la proyección interior y 9.518,08 mm² en los cortes longitudinales exteriores |

Durante el ajuste se revisaron las vistas frontal, superior, oblicua interior y lateral de placa de los 93 chasis en el nivel principal. Además se compararon las dos simplificaciones de 14 modelos repartidos entre las doce temporadas. Fueron el 026, C18, A21, EJ11, F2001B, F2003-GA, FW26, F2004M, SA05, MP4-22, RB3, STR2B, MP4-24 y TF109. La revisión de imagen permite distinguir una inscripción recortada por la malla de una oculta físicamente por otro elemento del conjunto, por ejemplo el labio blanco por delante del rótulo inferior del Toyota de 2009 en tomas oblicuas.

El intervalo de trabajo de 5 a 15 mm entre hojas evita que se crucen o se abran al simplificar la malla. En las primeras temporadas es una tolerancia de construcción. El validador mide sobre las caras generadas en lugar de limitarse a las estaciones de diseño. Se comprueban también la continuidad de los colmillos y la ranura central del FW26, la bandeja del F2004M, la separación bajo los puentes y la posición de las raíces superiores mediante intersección con el morro.

Para 2009 se usan los artículos 3.4, 3.7 y 3.14 de la [edición de marzo](https://argent.fia.com/web/fia-public.nsf/7C4F8D883039AF6AC125757D00369C58/%24FILE/1-2009_F1_TECHNICAL_REGULATIONS_Showing-Alterations_17-03-2009.pdf#page=9). Las secciones horizontales de ambos pilares se miden entre Z125 y Z200 y conservan la proyección vertical hasta el plano neutro. Los volúmenes externos se cortan entre X840 y X900. La suma de la superficie de la vuelta y el patín cuenta dos veces el pequeño solape de la unión, dando una cota conservadora. La proyección lateral y el área en planta se comparan con los mínimos de 95.000 y 28.000 mm² respectivamente. La prueba geométrica cubre esos requisitos concretos. Los ensayos de flexibilidad y el comportamiento aerodinámico requieren datos externos a la malla.
