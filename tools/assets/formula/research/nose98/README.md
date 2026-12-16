# Morros y transición del monocasco de 1998 a 2009

La serie cubre los 93 chasis de creación propia de esas temporadas. Conserva los coches originales, los cascos, los puntos de giro y la escala del catálogo. Corresponde a RF-3D-01, RF-3D-02, RF-3D-04/05/06, RNF-02/03/04, SRS §§7.2–7.3 y ADR-001.

| Año | Chasis | Fotos seleccionadas | Con cámaras en el morro | Con entrada frontal | Referencias 3D del año |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1998 | 10 | 56 | 8 | 0 | 1 |
| 1999 | 10 | 65 | 7 | 0 | 1 |
| 2000 | 11 | 57 | 6 | 0 | 1 |
| 2001 | 11 | 56 | 2 | 1 | 1 |
| 2002 | 3 | 18 | 2 | 0 | 10 |
| 2003 | 11 | 64 | 5 | 2 | 1 |
| 2004 | 11 | 72 | 5 | 1 | 3 |
| 2005 | 5 | 28 | 2 | 2 | 9 |
| 2006 | 3 | 19 | 2 | 0 | 10 |
| 2007 | 11 | 75 | 8 | 7 | 1 |
| 2008 | 2 | 14 | 1 | 1 | 10 |
| 2009 | 5 | 35 | 5 | 2 | 5 |
| Total | 93 | 559 | 53 | 16 | 53 |

Las 559 selecciones corresponden a 556 identificadores distintos. Una foto puede ayudar a distinguir dos evoluciones. El material adicional de [references.json](references.json) se cuenta aparte.

## Cómo contrastar una forma

1. Abrir la ficha del año y consultar `note`. El perfil de referencia procede de [v10/dimensions](../v10/dimensions/). La batalla, los ejes de rueda, el diámetro del neumático, la vista de perfil rectificada y la inclinación estimada permiten localizar el inicio de la caída. Las alturas se miden desde el plano de referencia.
2. Comparar el dorso y el vientre a la altura de la tapa delantera, la suspensión y el labio. La planta ayuda a fijar dónde empiezan a estrecharse los hombros. El frente da la relación entre el ancho del cono, el hueco de los soportes, la corona del neumático y las tomas. Una caja vista de tres cuartos puede tapar el final de una quilla. Las vistas de otras carreras sirven para separar esos contornos.
3. `photos` recoge los 20 primeros caracteres hexadecimales del SHA-256 de la URL de cada imagen de inspección de la colección V10. En la misma posición, `pages` identifica la página pública como en [wing98](../wing98/README.md). `D2` apunta al tercer elemento de `sources` en la ficha dimensional. `A2` apunta al tercero en la [ficha de decoración](../v10/). Tras el guion figuran diez caracteres del SHA-256 de la URL de la página en UTF-8. Así se detecta una reordenación de las fuentes.
4. Consultar `supplement` en [references.json](references.json) para los primeros planos y los artículos técnicos adicionales. Se da prioridad a las vistas de pista de la versión elegida para cada carrocería. Un coche expuesto puede llevar un alerón de otra carrera, otros adhesivos o cámaras ficticias.
5. Comparar la forma de la sección con la misma familia de chasis en las [referencias de Sketchfab](../chassis/README.md), donde se recogen coche, autor, enlace y avisos de procedencia. La comparación se ha hecho en la biblioteca local, sin incorporar sus mallas, recortes ni texturas a esta serie.

### Comparación de formas en sección

Se examinaron los cortes de 53 monoplazas de referencia. Para distinguir una pared casi vertical de una sección muy ovalada se tomó el plano situado 400 mm por delante del eje delantero en la escala del modelo de referencia. Se localizó la mayor sección central que cruza el plano de simetría y se comparó la distancia entre los dos extremos a distintas alturas con el ancho máximo de esa sección.

En 52 coches se pudo aislar un contorno para esta comparación. Se descartó el Arrows de 1999 por escala y falta de un corte equivalente. En 46 de los 52, el ancho aparente tanto al 25 % como al 75 % de la altura alcanzó el 95 % del máximo. En el MP4-19 de referencia el ancho al 10 % era aproximadamente un 98 % del máximo y al 90 % bajaba al 87 %. En el MP4/13 se estrechaba más la parte inferior. Estas diferencias justifican separar el hombro de la quilla y poder inclinar la pared en ambos sentidos.

No se extrapolan las dimensiones absolutas de una maqueta a otro coche. La alineación de los ejes, las piezas internas, las cámaras y las alas unidas al cono afectan al corte. Las cifras de comparación están redondeadas al punto porcentual y se usan para orientar el modelado. Las fichas describen una reconstrucción visual. La fotogrametría de una sola vista no identifica las cotas ocultas del monocasco.

## Construcción

[nose98.py](../../nose98.py) usa milímetros en las fichas y metros en Blender. X es transversal, Y crece hacia el frente desde el eje delantero y Z parte del plano de referencia. Una coordenada negativa en Y cae detrás del eje. El origen global del coche, las cotas de suelo y la altura del habitáculo proceden de la construcción común.

- Cada fila de `rows` fija `[Y, ancho completo, cota inferior, cota superior]`. Las dos primeras secciones unen el mamparo al remate junto a la cabina. El eje y la estación situada 150 mm por delante permanecen fijos. El extremo se ajusta al voladizo medido en el montaje real. La última sección completa queda exactamente 50 mm detrás de la punta, incluido el caso de la nariz corta del FW26.
- `wall` y `blade` especifican, en ese orden, los radios de retorno del hombro y de la quilla, el abombamiento superior e inferior y la inclinación de la pared. Son controles de construcción. Dos curvas cúbicas comparten tangente con la pared. `end` fija la altura de la punta y dos exponentes adimensionales de redondeo, uno en planta y otro en alzado.
- `feed` da ancho, alto, exponente y profundidad del conducto. El labio continúa dentro de un rebaje con fondo oscuro. En el RB1 el campo `pair` sustituye la apertura única por dos orificios y un tabique central. El diámetro y la separación de esos orificios se expresan por separado. `meshPitch` y `bars` permiten rejillas interiores y láminas. El hueco se conserva en los tres niveles de detalle.
- `camera` contiene la estación longitudinal, la posición vertical como porcentaje de la altura local, el vuelo desde el costado, la cuerda, el espesor, el acabado y el perfil. `cameraSides` selecciona el lado cuando las fotos muestran una sola caja. El encastre se calcula contra las secciones reales del paño. No se asigna un objetivo activo a una carrera concreta cuando la foto solo permite identificar una carcasa exterior.
- `masts`, `probe` y `blades` distinguen las antenas de varilla, la sonda acodada y la pala con sus sensores. `joint`, `hatches` y `blisters` añaden juntas, fijaciones y volúmenes de registro. `spines` eleva los hombros en la propia piel del TF106B, el RB5 y el FW31. Los dos pares de resaltes del F2001B tienen bases adaptadas a la curvatura del dorso.
- `fins` ancla perfiles de cuerda variable a ambos flancos. El TF106B de Interlagos tiene dos pares, con colores distintos a izquierda y derecha en el inferior. El Spyker F8-VIIB de Spa incorpora una carena tubular en el perfil y una lente orientada hacia atrás mediante `aftLens`.
- El FW26 usa `fork` para separar el morro corto de las dos prolongaciones blancas laterales. El campo `guide['tusks']` entrega a los soportes tres anillos por lado en Z global de 445, 430 y 415 mm. Los demás tirantes usan `guide['noseSkin']`, con anillos transversales completos ordenados hacia el frente y sin repetir el vértice de cierre. Véase [wing98](../wing98/README.md).
- Las islas `@nose` y `@tub` conservan la proyección del dorso y los laterales. La anchura de la última sección completa limita la compresión de los números cerca de una entrada pequeña. Los cambios de color en `noseBand`, `fullBand`, `under` y `chin` siguen la posición de las secciones.

## Controles de taller

Desde `tools/assets/formula`, con Blender 5.2 y las dependencias de la [serie](../../README.md), ejecutar

```powershell
blender --background --factory-startup --threads 4 --python-exit-code 2 --python research/nose98/check.py
```

Para elegir un año o un modelo se puede añadir `-- 2004 2005-red-bull-rb1`. El programa realiza el ajuste dimensional de cada coche y después reconstruye el morro en LOD0, LOD1 y LOD2. No genera GLB ni descarga material.

- Comprueba la cobertura del catálogo, el perfil lateral de cada ficha, el índice de fuentes y la progresión de las secciones.
- Mide sobre el polígono real de la malla el área exterior a 50 mm de la punta. El umbral es 9.000 mm², equivalente a 90 cm². Las reglas de referencia por año se enlazan en [references.json](references.json), apartado 15.4.3 en 1998 y 2001–09, y 15.4.4 en 1999 y 2000.
- Usa una estación de taller a 150 mm por delante del eje para comprobar un mínimo visual de 300 mm de ancho y 275 mm de alto. El dibujo 5 de la [edición de marzo de 2009](https://argent.fia.com/web/fia-public.nsf/7C4F8D883039AF6AC125757D00369C58/%24FILE/1-2009_F1_TECHNICAL_REGULATIONS_Showing-Alterations_17-03-2009.pdf#page=65) refiere A-A a la plantilla del habitáculo, por lo que esa comprobación exterior no certifica la posición de A-A, sus radios, la célula de supervivencia ni su estructura interior.
- Comprueba que los elementos del morro quedan dentro del corredor central de 500 mm desde 330 mm por detrás del eje. En 2009 mantiene la nariz por encima de 200 mm sobre el plano de referencia a partir de 450 mm por delante del eje. La prueba de los dos montantes se hace en el [control del ala](../wing98/README.md). Se exige la pareja de cajas de cámara en la posición 2 y se comprueba que la proyección frontal del labio exterior de la única toma, si existe, cabe en 1.500 mm², según 3.7.2, 3.7.8, 20.3 y el dibujo 6 de marzo.
- Verifica coordenadas UV finitas en cada esquina, aristas emparejadas, orientación, simetría de las secciones y ausencia de cruces entre caras sin vértices compartidos. El único borde libre de la envolvente es la unión con el habitáculo. Evalúa los conductos con su fondo y sin las rejillas superpuestas. Las piezas independientes tienen solape de encastre deliberado y se comprueban por separado en el conjunto final.
- Controla el contacto de cámaras y aletines con la piel, la interfaz de los colmillos y la reducción progresiva de triángulos. La revisión visual en caché incluye vistas de perfil, frente, planta y detalle de punta. Para resolver variantes se han añadido tomas oblicuas de la cara inferior, sensores, hombros y soportes.

La pasada de Blender 5.2.3 con el montaje reconciliado comprobó las 279 variantes. La menor sección exterior a 50 mm fue de 9.210,8 mm². El máximo de triángulos del conjunto del morro fue de 17.350 en LOD0, 6.222 en LOD1 y 2.142 en LOD2. Son recuentos anteriores a la optimización del GLB.
