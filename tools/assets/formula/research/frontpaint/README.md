# Decoración del ala delantera de 2022 a 2025

Los 24 monoplazas de nueva construcción de estos años usan cuatro perfiles por lado. [front22.py](../../front22.py) construye las hojas y [frontpaint.py](../../frontpaint.py) distribuye los gráficos de [paint/modern](../../paint/modern/) por la cara visible de cada una. Se conserva el mismo atlas de 4096 píxeles, los materiales de origen, los anclajes y el despiece para los daños. La cara inferior y las pequeñas vueltas de carbono quedan libres.

## Referencias y alcance

En los cuatro archivos anuales, `sources` recoge los 16 primeros caracteres del SHA-256 de cada foto de [research/modern](../modern/). La huella completa, la página de procedencia, la imagen y la vista están en esa ficha. Se usaron 138 referencias distintas. Cada chasis se revisó de perfil, de frente, a tres cuartos y desde arriba. Algunas vistas elevadas son oblicuas. Las letras son trazados propios y aproximaciones tipográficas. No se distribuyen las fotos.

La versión de carrera se indica en `reading`. La elección sigue la carrocería y el número que ya identifican el coche en OverCut. En el C43 se conserva el grafismo inicial de [Baréin](https://www.media.stellantis.com/em-en/alfa-romeo/press/2023-bahrain-grand-prix-saturday) sobre el morro largo. En el AMR22 se combina el acabado de carrera de la carrocería posterior a Barcelona con la base del alerón temprano. La cenital del MCL38 muestra otra rotulación en una edición especial y aquí se mantiene la presentación. Los detalles de cada gran premio pueden cambiar.

En el [W15 presentado en Silverstone](https://www.formula1.com/en/latest/article/first-look-mercedes-unveil-their-2024-f1-car-ahead-of-silverstone-shakedown.4wCM4N7SXbMDIGtJQTMimM) se distingue TeamViewer en la hoja baja, Syntium en la segunda y PETRONAS en la tercera. La cuarta enlaza al morro por el tirante fino del [diseño anterior a Mónaco](https://www.formula1.com/en/latest/article/tech-weekly-how-mercedes-new-front-wing-hopes-to-address-a-significant.2Oc1Hs2jjHZltk1T1CWswq). La comparación de las placas interiores permite distinguir el burdeos del W13, la banda degradada del W15 y el fondo de carbono del W16 bajo las letras INEOS.

## Campos de proyección

| Campo | Función |
| --- | --- |
| `centre` | Material de las franjas centrales del primer elemento y del segundo cuando el morro se apoya en ese perfil. |
| `coats` | Una clave por elemento desde el borde de ataque. Las que comienzan por @ usan una zona del atlas. |
| `@frontWing`, `@frontFlap` | Extremos del dibujo en milímetros medidos sobre la semienvergadura desde el eje. Son ajustes de proyección visual. |
| `rows` | Fracción vertical de la zona gráfica de cada hoja. Cero corresponde al borde de ataque y uno al de salida. Los intervalos contiguos comparten letras a ambos lados de una ranura. |
| `skew` | Desplazamiento en milímetros entre los dos bordes para alinear los textos con la flecha. Un valor positivo desplaza la referencia hacia la rueda al avanzar por la cuerda. |
| `outer`, `strip` | Ventanas laterales y central dentro de la misma zona gráfica. El pequeño tricolor del SF-24 y la flecha de los VF-23 y VF-24 aparecen una sola vez en el eje. |
| `inboard` | Zona y límites verticales reservados para el interior de la placa. Se invierte el sentido de lectura en la cara opuesta, según su orientación física. |
| `rim`, `lip` | Tono del canto de la placa y color en el arco exterior de la aleta. El intervalo de la aleta sigue la curvatura de su malla. |

Las 15 decoraciones interiores incluyen los rótulos propios de McLaren, Williams, Mercedes y Aston Martin. La separación de las caras permite, por ejemplo, que el SF-24 muestre Santander por fuera y AWS por dentro. La distribución entre hojas y el signo de las letras se conservan al simplificar la malla. El VF-23, VF-24 y VF-25 leen Money y Gram a cada lado de la nariz. El RB18 extiende Red y Bull sobre la primera ranura, mientras BYBIT ocupa las otras dos hojas.

## Comprobación local

Desde `tools/assets/formula`, con Blender y las bibliotecas de creación del atlas ya disponibles, se ejecuta

```powershell
blender --background --factory-startup --disable-autoexec --threads 4 --python-exit-code 2 --python research/frontpaint/check.py
```

La prueba comprueba las 24 fichas y la relación de fuentes. Dibuja 144 paneles a resolución final, genera 72 ensamblajes de alas en memoria y verifica 576 pares de caras superiores e inferiores. Reconstruye de forma independiente las coordenadas de la envergadura y de la cuerda para detectar desplazamientos, recortes en sentido inverso o franjas duplicadas en los tres niveles de detalle. También comprueba la cara interior y el color del canto de la aleta cuando corresponde. La revisión visual se hizo con vistas cenitales, frontales y laterales de todos los modelos y vistas interiores en los casos con rotulación específica. Los datos se contrastan con las fotos, sin atribuir a los intervalos de pintura tolerancias de fabricación.
