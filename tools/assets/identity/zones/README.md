# Rótulos de las carrocerías externas

SRS §3.3 y §7.2, RF-3D-01/02/04/05/06, RNF-02/03/04.

Cada sección `[0002]` es un mapa de color del índice que produce `external_sources.mjs`. Su identificación se contrasta con la huella de la imagen de origen. Se trabaja en coordenadas UV expresadas sobre la imagen escalada a **1024 píxeles de lado mayor**, sin relleno. Se conserva la resolución original al estampar.

```text
[0002]
748 58 880 84 Goodyear|0|f8f8f8
748 249 880 277 Goodyear|180|f8f8f8
534 571 575 615 @ferrari|-157
```

Anotar una caja por línea como `x0 y0 x1 y1 Nombre original|giro|tinta|fondo|acabado`. Las cuatro coordenadas son los bordes izquierdo, superior, derecho e inferior del rótulo, con uno o dos píxeles de margen. Solo son obligatorias las coordenadas y el nombre. Los comentarios llevan `#` al inicio de su propia línea.

- Indicar el texto de origen. El catálogo común elige el nombre ficticio. Para emblemas sin texto se usa el código de dibujo vectorial, por ejemplo `@ferrari`, `@bmw`, `@mclaren`, `@shell`, `@mercedes`, `@renault`, `@redbull` (par con disco), `@bull` (animal individual).
- Los grados se miden en sentido horario. Para 0, 90, 180 o -90 la caja contiene la inscripción tal como se ve sobre el mapa. Con otros ángulos, indicar el rectángulo horizontal antes de girar sobre su centro. El sufijo `m` refleja el texto en X local antes del giro. Un ejemplo es `|0m` para letras en espejo o `|180m` para un reflejo vertical.
- Tinta y fondo usan hex sRGB sin almohadilla. El guion indica estimación local. En los mapas transparentes el fondo libre debe conservar el alfa recortado. El acabado opcional `rows` toma el fondo de ambos extremos de cada fila a lo largo del texto.
- Otros acabados son `columns` para columnas, `top` y `bottom` para las fracciones de un alerón partido, `dark` y `light` para restaurar el panel bajo letras oscuras o claras, y `solid` o `clear` para forzar fondo opaco o transparencia. En rótulos curvos cabe un sexto campo como `|0|ffda00|-|light|bow:16`. La curva desplaza en coordenadas locales el centro 8 px arriba y los extremos 8 px abajo, respecto al eje horizontal de la caja UV. Acepta valores negativos.
- Mantener números, nombres y banderas de pilotos, indicadores técnicos, botones, gomas y patrón de pintura. Sustituir las marcas de fabricantes impresas en la carrocería. No pintar de nuevo la huella o el flanco del neumático, que el motor viste según la época y el compuesto.
