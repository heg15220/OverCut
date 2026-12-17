# Configuraciones de competición de 1976 a 1987

Estas fichas reconstruyen las doce temporadas jugables anteriores a 1988 del Manager. Se aplican RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02, RNF-03 y RNF-04 del [SRS, apartados 7.2 y 7.3](../../../../../docs/manager/SRS.md) junto con [ADR-001](../../../../../docs/manager/ADR-001-pila-3d.md). La forma y el color se expresan en las coordenadas del modelo visual. La simulación conserva sus propios parámetros.

| Año | Chasis inscritos en el paquete | Originales conservados | Nuevas fichas | Batalla de referencia | Batalla estimada |
|---|---:|---|---:|---:|---:|
| [1976](1976.json) | 30 | Ferrari 312T | 29 | 16 | 13 |
| [1977](1977.json) | 32 | — | 32 | 0 | 32 |
| [1978](1978.json) | 37 | — | 37 | 0 | 37 |
| [1979](1979.json) | 39 | — | 39 | 0 | 39 |
| [1980](1980.json) | 24 | — | 24 | 0 | 24 |
| [1981](1981.json) | 27 | — | 27 | 0 | 27 |
| [1982](1982.json) | 32 | — | 32 | 0 | 32 |
| [1983](1983.json) | 26 | — | 26 | 0 | 26 |
| [1984](1984.json) | 22 | — | 22 | 0 | 22 |
| [1985](1985.json) | 22 | — | 22 | 0 | 22 |
| [1986](1986.json) | 21 | Benetton B186, Lotus 98T, Tyrrell 015 | 18 | 13 | 5 |
| [1987](1987.json) | 20 | — | 20 | 0 | 20 |

Cada clave reúne año e identificador de chasis del paquete. Se mantienen los coches de equipos privados y las inscripciones que quedaron fuera de parrilla. Se selecciona un ejemplar de cada variante, con número y nombre del piloto elegido para esa pintura. En las temporadas en que un mismo chasis corrió varias veces con patrocinadores distintos, la ficha representa una de las combinaciones posibles.

## Modelos de 1977–1985 y 1987

Las 281 fichas proceden del inventario de [F1DB](https://github.com/f1db/f1db/releases/tag/v2026.20.0). Cada una identifica la pintura, el dorsal, las proporciones estimadas y las secciones de carrocería. Se emplean perfiles de época y medidas aproximadas. La asignación de chasis e inscritos tiene respaldo documental. La geometría no cuenta con planos de fábrica ni con fotografías verificadas de todos los ángulos de cada variante.

Las referencias generales incluyen la [evolución del efecto suelo](https://www.motorsportmagazine.com/articles/single-seaters/f1/five-classic-formula-1-ground-effect-cars/), las galerías de [Wikimedia Commons](https://commons.wikimedia.org/wiki/Formula_One_car) y [RaceFans](https://www.racefans.net/pictures/cars/), el [archivo de Brasil 1987](https://library.revsinstitute.org/brazilian-grand-prix/647465) y el [historial de patrocinadores](https://en.wikipedia.org/wiki/Formula_One_sponsorship_liveries). Los detalles particulares incluyen el tren delantero doble del Tyrrell P34, el ventilador del Brabham BT46B y el conjunto de radiadores del Ensign N179. En los coches que usaron más de un proveedor se representa una configuración por chasis.

## Procedencia y decisiones de escala

- Las 128 entradas de `sources` originales de 1976 y 1986 incluyen referencias repetidas cuando se comparan variantes, galerías, fotografías, fichas técnicas y compendios. En cada entrada, `views` identifica los ángulos utilizados. Una lista vacía corresponde a una referencia de consulta, de contexto o de archivo sin clasificación por ángulo. Algunas fotos muestran coches restaurados o miniaturas y se identifican en las notas. En modelos poco documentados, la consulta de una miniatura permite interpretar la distribución del color con menor certeza. Ninguna foto se usa como textura.
- En `shape`, las cotas se expresan en metros. Se emplea `wheelbaseM` para la batalla publicada que se adopta como referencia y `wheelbaseEstimateM` en caso de discrepancia relevante, uso de una evolución próxima o configuración variable. El compendio [CSCRA de 2022](https://www.cscra.co.uk/ewExternalFiles/Grand%20Prix%20Car%20Dimensions%20140622-1.pdf) ofrece muchos datos de época a escala 1/32. Para expresarlos en metros se multiplica la medida en milímetros por 32 y se divide por 1.000. El redondeo al milímetro facilita el intercambio de datos y no expresa precisión de fábrica.
- El [Tyrrell P34](https://www.ultimatecarpage.com/spec/703/Tyrrell-P34-Cosworth.html) tiene dos ejes delanteros. La última hoja de CSCRA da 76,65 y 62,28 mm a escala. Los ejes se sitúan a unos 2,453 y 1,993 m del trasero. El campo de batalla guarda la distancia al más adelantado.
- En la familia del [BT55](https://www.flyinglap.com.br/brabham-bt55/) hay una discrepancia considerable. Se toman 3,048 m de la ficha de FlyingLap y de la tabla de CSCRA. En la [ficha de Wikipedia](https://en.wikipedia.org/wiki/Brabham_BT55) figura 3,408 m. La primera cifra se clasifica como estimada. Para el [FW11](https://global.honda/en/F1/machine/1986_WilliamsHondaFW11/) prevalece el archivo del fabricante de motores.
- En el Maki F102A se conserva una estimación a partir del F101C. En el Ensign N176 se interpreta la ficha MN05 de 1976. En el March 761 se toma la configuración corta del intervalo de CSCRA. En los Fittipaldi se distinguen la referencia del FD03 y la del FD04. Los nombres de variantes y sus asignaciones deportivas siguen los paquetes del Manager.

## Interpretación del color

[Los paneles de 1976](../../paint/heritage/y1976.py) distinguen la gráfica del equipo oficial y las inscripciones privadas. Por ejemplo, el Brabham BT44B blanco de RAM comparte temporada con el BT45 rojo de fábrica. La [crónica técnica de Brands Hatch](https://www.motorsportmagazine.com/archive/article/august-1976/28/notes-cars-brands-hatch/) permite separar el Shadow rojo de Mike Wilds de los Shadow negros de Tom Pryce. Confirma igualmente el amarillo del Surtees de Divina Galica. El JS5 conserva la toma alta de inicio de temporada. En el Hesketh de Ertl se ha simplificado la ilustración a sus motivos tipográficos.

[Los paneles de 1986](../../paint/heritage/y1986.py) incluyen las dos variantes Lola, Arrows y Minardi y las tres Osella de los paquetes. En el BT54 se interpreta la carrocería del año anterior con la identidad visual de 1986. Las referencias de carrera difieren en la asignación del bastidor en Brands Hatch. Las imágenes de las Osella conservadas se combinan con fotos de época para separar los paneles de patrocinio. El blanco de Data General pertenece al 014 de inicio de temporada. El 015 instalado se conserva.

[Los símbolos comunes](../../paint/heritage/marks.py) se construyen con primitivas de dibujo, tipografías locales y los trazos reutilizables del taller clásico. La orientación de la pintura sigue el UV de cada costado. Se refleja la máscara del color mientras la lectura de palabras y números se mantiene en ambos lados. Las fuentes tipográficas, los tonos bajo luz variable, los adhesivos menores y algunas áreas ocultas son aproximaciones.
