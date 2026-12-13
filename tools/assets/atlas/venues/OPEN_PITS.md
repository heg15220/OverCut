# Rectas de meta y paddocks abiertos

`open_pits.py` cubre RF-3D-02/03/04, RNF-02/03/05/07 y SRS §7.2. Los seis recorridos tienen vía registrada. Se mantiene la misma calle de boxes y la misma superficie de carrera. El módulo sustituye edificios concretos de la extrusión general, añade tres pasos elevados y corrige la clasificación de una tribuna. Las plazas deportivas y las posiciones de servicio siguen vinculadas a la simulación.

## Fuentes y medidas

Las huellas se identifican por la revisión de la pista, el área y la posición del rectángulo mínimo de [Overture Buildings](https://docs.overturemaps.org/guides/buildings/). Las estaciones siguen los ejes de `pit/inspect_map.py` en metros desde meta, con el eje longitudinal positivo hacia delante y el transversal positivo a la derecha del piloto. La geometría se ha contrastado con [ortofotos NAIP](https://planetarycomputer.microsoft.com/dataset/naip) de 2024 en Estados Unidos, salvo Summit Point, donde la toma es de 2025. En Cadwell Park se ha utilizado intensidad LiDAR de la Environment Agency y cobertura Sentinel. Los planos y guías de los recintos aportan contexto. Los datos geométricos y fechas de cada vuelo se detallan en [los créditos](../../../../overcut/frontend/public/atlas-credits.txt).

| Sede | Levantamiento empleado | Interpretación y límites |
| --- | --- | --- |
| 10 · Portland | USGS 3DEP `OR_OLCMetro_2019` | La [guía del circuito](https://portlandraceway.com/file/197/2020_Policies_only_REV_1.pdf) y el [plan municipal](https://www.portland.gov/parks/documents/portland-international-raceway-pir-master-plan/download) documentan la torre y el cruce peatonal. El pabellón oblicuo de 156,87 m² conserva la orientación de la huella y 9,48 m de altura estimada por retornos. |
| 14 · Road America | USGS 3DEP `WI_Oshkosh_3Rivers_B2_2018` | El [plano del recinto](https://www.roadamerica.com/sites/main/files/file-attachments/2022-road-america-map.pdf) sitúa las instalaciones de meta. Se representan el volumen principal de 48,88 m, dos núcleos traseros de mayor altura y el paso elevado antes de meta. El perfil de la cubierta cambia de unos 10 m delante a 14–16 m en los extremos traseros. |
| 17 · Cadwell Park | Environment Agency, National LIDAR Programme, 29 de marzo de 2019 | El [plano de MSV](https://docs.msv.com/Modified%20Live%20CP%205%20May%202025%20Programme_Map.pdf) identifica la torre de control. El volumen junto a meta tiene dos planos de cubierta cercanos a 5,8 y 8,4 m. El segundo edificio de 52,11 m² se reconoce aguas arriba. Las copas inferidas que invadían las cubiertas se han excluido. |
| 30 · Willow Springs | USGS 3DEP `USGS_LPC_CA_SoCal_Wildfires_B2_2018_LAS_2019` | La [guía de Cal Club](https://calclub.com/html/html2/archives/2025/2025WillowSprings-DriversInfo.pdf#page=9) muestra el área de cronometraje y los servicios interiores. Se reconstruyen dos cuerpos de alturas 5,54 y 6,08 m y una nave de cubierta verde de 25,4 m en la ortofoto. Época anterior a las reformas posteriores. |
| 92 · Watkins Glen | USGS 3DEP `NY_FingerLakes_1_2020` | El [mapa de tribunas](https://www.theglen.com/wp-content/uploads/sites/1022/2025/02/11/WGI-25-Grandstand-Map.pdf) y el [plano del recinto](https://www.theglen.com/facility-maps/) sitúan la grada principal y la zona de boxes. Una huella de edificio de 6.291,53 m² cubría también las filas de espectadores. Los retornos crecen de unos 2 a 17 m en 32 m de fondo y alcanzan 23 m en la galería. El nuevo perfil de 139,8 m produce 40 filas y 10.560 plazas visuales estimadas. Se incorpora la nave diagonal de servicio, de 122,6 m de largo, y el paso sobre la recta. |
| 140 · Summit Point | USGS 3DEP `VA-WV-MD_FEMA_Region3_UTM18_2012` | El [esquema de Summit Point Main](https://nnjr-pca.com/wp-content/uploads/2020/08/How-to-Learn-a-new-track-Summit-Point-1.pdf#page=3) distingue la recta y el paddock. Se mantiene la planta girada del edificio de 134,80 m² de cubierta roja junto a meta. La altura de 4,92 m procede de un vuelo anterior a la ortofoto. |

Los pasos se apoyan a ambos lados de los corredores de circulación. Las medianas de los retornos en el centro de los cruces son 8,71 m en Portland, 6,57 m en Road America y 7,54 m en Watkins Glen. Las estaciones respectivas son −301,4, −272,5 y −273,0 m. Los extremos de las escaleras, la altura libre, los tramos de celosía, la distribución de puertas y ventanas, los colores y los acabados son aproximaciones artísticas. El gálibo de los modelos se verifica sobre la calzada local. Las cifras de asientos tampoco certifican aforo.

## Verificación

Desde la raíz del repositorio, con la caché del Atlas preparada, ejecutar en PowerShell

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' -b -t 2 --factory-startup --python-exit-code 1 --python tools/assets/atlas/venues/test_open_pits.py
```

La prueba trabaja en directorios temporales. Verifica huellas y revisiones, repetibilidad de la preparación, conservación de puntos y alineaciones de árboles cartografiados, ausencia de triángulos degenerados y gálibo sobre los dos corredores. En Watkins Glen genera conjuntamente el perfil de grada y la galería. Los datos por circuito se guardan en `stats.openPits`. Tras el exportado final hay que repetir las pruebas de contacto y cámara de la [guía del Atlas](../README.md).
