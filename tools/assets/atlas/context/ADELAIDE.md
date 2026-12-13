# Adelaide. Control de alturas del centro

SRS §7.2 RF-3D-02/03/04 RNF-05/07. Revisión del 13 de diciembre de 2026. Estos controles exploratorios quedan fuera de la generación de edificios. Se conserva la cartografía actual.

El [modelo 3D del Ayuntamiento de Adelaida](https://data.sa.gov.au/data/dataset/3d-model) incluye un [paquete Multipatch](https://s3.ap-southeast-2.amazonaws.com/dmzweb.adelaidecitycouncil.com/OpenData/3D_Model/05+Adelaide+City+Council+3D+Model+for+Multipatch.zip) de 38.962.525 bytes, SHA-256 `1477A547DED411BCC1C5D16C9AE82CAF21DED006E0B87F9B9035C72E9EACFFF0`. © City of Adelaide, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Lectura de geometrías, conversión y comparación por OverCut. Las huellas de contraste proceden de OpenFreeMap y OpenMapTiles, © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0.

Las dos exportaciones de julio de 2016 contienen 21.702 piezas en Adelaide East y 13.594 en Adelaide West. Son componentes de geometría, no edificios individuales. Los orígenes contienen 4.973 registros de la actualización de 2013. El catálogo indica problemas de origen y el archivo de instrucciones requiere corregir las cotas Z por malla. La actualización del enlace en 2025 no acredita un vuelo de ese año.

Para reproducir el control, abrir cada KMZ en el ZIP y leer `models/untitled.dae` sin ejecutar código. Es COLLADA 1.4.1 con Z hacia arriba y eje horizontal en pulgadas. Multiplicar las coordenadas por 0,0254. Para la comprobación preliminar se tomó el origen KML 138,5928082969° E, 34,90598031336° S y un giro común de 1,30667° horario según el atributo YAW de los orígenes. Sobre el plano este/sur del Atlas la proyección relativa de (X,Y) es (X cos a + Y sen a, X sen a − Y cos a). Las alturas de la tabla son la diferencia máxima menos mínima en la misma pieza. El origen vertical absoluto se cancela.

| Sector y pieza COLLADA | Centro de la huella de contraste, x/z en metros | Altura de pieza | Altura cartográfica |
| --- | --- | ---: | ---: |
| Este ID164984 | −1790,6 / −567,2 | 103,0 m | 104 m |
| Este ID162008 | −1801,6 / −646,1 | 95,9 m | 103 m |
| Oeste ID103892 | −1996,3 / −632,4 | 129,9 m | 132 m |
| Oeste ID107164 | −1983,7 / −498,6 | 84,6 m | 84 m |

Las diferencias horizontales rondan 1,6–3,6 m al comparar el centro de la caja de la pieza con el centroide de la huella. Hay varias piezas por torre y diferencias entre las orientaciones KML del este y del oeste. La siguiente revisión debe contrastar las plantas y sus cubiertas, descartar edificios reformados o sustituidos y limitar cualquier incorporación a las alturas estimadas que sigan sin fuente actual. Mantener el valor cartográfico de las cuatro torres y evitar sumar agujas o antenas a la altura de una fachada. No hay motivo para cambiar la fotografía de terreno ni el modelo de rasante.
