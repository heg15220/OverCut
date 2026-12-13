# Instalaciones interiores y superficies

RF-SIM-12, RF-3D-02/03/04, RNF-02/03/05/07 y SRS §7.2.

Las 32 entradas de `infield.json` corresponden a las sedes con vía provisional antes de la revisión. Cada fila conserva un rótulo, un color de diseño y, cuando existe, la altura aproximada en metros de un grupo repetido de retornos elevados. Ver los [criterios de selección de viales](PHOTO_EXTRA.md). Ningún equipo modifica el eje de la carrera o las posiciones de servicio de la simulación.

## Parte medida

- La ortofoto se proyecta en el eje y se calcula la mediana de color sobre las muestras de la pista de tierra. La mezcla de un 62 % del color registrado con arcilla de referencia reduce el efecto de sombras y diferencias entre vuelos. Se excluyen el interior cubierto del Chili Bowl y el asfalto que aparece en la imagen de la variante temporal de Lanier. La pintura de la calle se trata por separado en Eldora y Volusia. Las zonas de Knoxville mezclan distintos firmes y conservan la aproximación de tierra en la calle.
- En los óvalos con una familia repetida de retornos altos se buscan componentes de 2 a 24 celdas, con un diámetro en planta máximo de siete celdas, una altura próxima a la familia observada y un entorno despejado. El filtro conserva únicamente centros interiores separados del firme, de la zona de servicio, de las gradas, de edificios, masas de agua, árboles y de los demás postes. La posición y altura se almacenan en `stats.infield.lightSupports`. La identificación como soportes de iluminación es una interpretación del perfil. Las luminarias son geometría pasiva.
- Los rótulos siguen las caras de hormigón generadas a partir del perímetro y las cotas del muro de cada óvalo. En tramos abiertos se comprueba el espacio de una plataforma desmontable fuera de la zona de circulación.

## Parte estimada

Los rótulos de texto, colores, materiales, tamaño y disposición de luminarias, paneles, barandillas, puestos de servicio, repuestos y monitores representan el montaje temporal de OverCut. Las plataformas no identifican una instalación permanente de los organizadores. Si un puesto ocuparía una grada o un edificio, se descarta. Sobre pendientes pronunciadas se emplea un marcador compacto en vez de un carro con ruedas. Las protecciones y el gálibo de cada instalación se comprueban en metros sobre la escena local.

## Verificación

Ejecutar `pit/test_infield.py` y `pit/test_photo_extra.py` con el Python del Atlas tras compilar. El primer test compara las posiciones con la nube, comprueba los triángulos y la separación respecto a la pista y la calle, y contrasta los dos ejes de Tsukuba. Completar con [la comprobación de apoyo y circulación](check.md).
