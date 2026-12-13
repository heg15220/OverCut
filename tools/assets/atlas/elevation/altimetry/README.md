# Controles de altimetría de Australia

SRS §7.2, RF-3D-02/03/04, RNF-05/07. Consulta del 13 de diciembre de 2026.

Los 17 cruces aceptados reúnen 324 fotones de alta confianza en nueve sobrevuelos de [ICESat-2 ATL03, versión 7](https://nsidc.org/data/atl03/versions/7). Sirven para contrastar la rasante. Solo las dos mediciones repetidas de desnivel de Winton condicionan la geometría. Se conservan las imágenes Sentinel-2 y el proveedor de terreno de cada sede.

| Sede | Fechas de las pasadas aceptadas | Cruces | Fotones | Resultado frente al Atlas antes del ajuste |
| --- | --- | ---: | ---: | --- |
| 8 The Bend | 13-12-2025 | 1 | 30 | A 1.978 m de meta, 16,39 m EGM2008 frente a 15,53 m del modelo. El vuelo es posterior a las obras. |
| 40 Sandown | 30-11-2020 | 1 | 27 | A 2.325 m, 49,56 m AHD frente a 50,12 m de Vicmap. |
| 41 Winton | 30-11-2018, 25-08-2021, 23-02-2022, 17-08-2025 | 11 | 203 | Los residuos respecto de EGM2008 van de −0,27 a +0,40 m. La tabla siguiente identifica las dos parejas utilizadas. |
| 105 Phillip Island | 29-12-2020, 24-09-2023, 20-01-2024 | 4 | 64 | Residuos orientativos de −0,19 a +0,57 m con AHD y de −0,05 a +0,71 m con EGM2008. Se desconoce el datum exacto del recorte de Mapterhorn en esta sede. |

Los residuos se calculan como observación menos altura del modelo. El geoide EGM2008 sirve de referencia para las dos sedes con Copernicus GLO-30. En Sandown se usa el datum australiano AHD de Vicmap. El cálculo con AUSGeoid2020 es aproximado al tratar las coordenadas elipsoidales ATL03 como GDA2020, sin transformación dinámica de época. Para evitar que diferencias de datum o de vuelo se propaguen al asfalto, el ajuste emplea exclusivamente desniveles del mismo sobrevuelo.

## Qué se ha medido

- El [catálogo CMR de la NASA](https://cmr.earthdata.nasa.gov/search/granules.json?short_name=ATL03&version=007) da las huellas aproximadas de los gránulos. Se seleccionaron pasadas con posibilidad de cruzar la vía. `inputs.json` conserva los identificadores de los nueve gránulos con controles válidos, el recorte oeste, sur, este y norte en grados, y el SHA-256 de los retornos de alta confianza de cada consulta.
- La [API pública OpenAltimetry](https://openaltimetry.earthdatacloud.nasa.gov/data/openapi/v3/api-docs) suministra los retornos sin submuestreo. El resumen de integridad concatena el nombre ASCII y las ternas latitud, longitud y altura de cada haz con datos, ordenadas por haz y por coordenadas, en coma flotante de 64 bits little-endian. Se tolera que cambie el orden de las filas o la presentación del JSON.
- El arnés proyecta los centros de los retornos al plano tangente local del Atlas. Interseca cada traza con el eje en planta y limita la muestra al ancho del modelo y a 8 m del cruce. Requiere seis retornos como mínimo, soporte al menos 1,5 m a cada lado en el eje norte-sur, extensión total mínima de 5 m, desviación absoluta mediana de hasta 0,19 m y recorrido vertical menor que 1,60 m. Se rechazan, entre otros, los roces paralelos que no alcanzan el eje. Son filtros locales de revisión.
- Cada registro de `controls.json` contiene el gránulo y el haz, la distancia en planta desde meta (`s`), la posición local este/sur (`x`, `z`), el recuento, la desviación absoluta mediana (`mad`) y las medianas de las cotas elipsoidales, EGM2008 y AHD. Distancias y cotas en metros. Las cifras se guardan al milímetro para reproducir los cálculos.
- La [huella láser de ATLAS](https://nsidc.org/sites/default/files/documents/technical-reference/icesat2_atl13_atbd_v007.pdf#page=25) tiene unos 11 m de diámetro. Los fotones contiguos comparten superficie iluminada. Pueden contribuir arcenes o vegetación, en especial en Winton, donde la calzada del modelo mide 10 m. El centro geolocalizado, el color de la foto, el ancho de vía y la cota tienen incertidumbres distintas. Estos datos no acreditan precisión centimétrica ni permiten derivar peraltes o una malla continua de suelo.

## Desnivel de Winton

| Fecha | Primer cruce, haz gt1l | Segundo cruce, haz gt1r | Caída EGM2008 |
| --- | ---: | ---: | ---: |
| 25-08-2021 | 87,49 m | 218,20 m | 0,524 m |
| 17-08-2025 | 86,52 m | 216,51 m | 0,528 m |

El primer cruce de febrero de 2022 corrobora la altura inicial con una diferencia inferior a 5 cm respecto a los otros dos. Falta un cruce simultáneo válido en el segundo punto de esa pasada. La diferencia entre los dos pares es mucho menor que la incertidumbre global del método.

`winton.mjs` conserva la cota de meta, el contacto de la curva y el segundo cruce. El primer control se estima a partir de las dos cotas existentes aguas abajo y el desnivel medio de 0,526 m. La entrada integra una transición de pendiente que parte de la tangente de meta. Una cúbica de Hermite continúa con la misma tangente en el primer control y enlaza con el mínimo existente, alrededor de +185 m. La forma intermedia es una interpolación. Hay protecciones frente a cambios de trazado, anchura, pendiente, fuente de altitud, soporte y doble aplicación. El compilador debe llamar al módulo solo con Mapterhorn y sin secciones locales válidas.

En el perfil revisado, la diferencia a +87 y +217 m pasa de 0,22 a 0,53 m tras el redondeo del Atlas. El cambio máximo previo al redondeo es 0,313 m. Solo cambian las estaciones 1 a 36, entre +5 y +180 m. Tras cuantizar a centímetros difieren 35 puntos. Permanecen la planta, el datum, el peralte, el terreno y los demás tramos. La [prueba de ondulación](../GRADES.md) pasa de 9,12 a 9,00 cm.

## Reproducción

Desde la raíz, usar Python con NumPy, Shapely 2.1 y pyproj. El script admite las bibliotecas locales del Atlas en `tools/assets/.cache/atlas-libs` y `atlas-ortho-libs`. Hace falta un Atlas preparado en `tools/assets/.cache/atlas-stage/data` con las cuatro sedes para repetir las intersecciones. Los tests unitarios pueden ejecutarse sin esa preparación.

```powershell
node --test tools/assets/atlas/elevation/altimetry/winton.test.mjs
python -B tools/assets/atlas/elevation/altimetry/test_controls.py -v
python -B tools/assets/atlas/elevation/altimetry/controls.py --fetch
python -B tools/assets/atlas/elevation/altimetry/controls.py
node --test tools/assets/atlas/elevation/grades.integration.mjs
```

El primer acceso con `--fetch` descarga las dos rejillas de PROJ y nueve respuestas ATL03 en `tools/assets/.cache/atlas-altimetry`. Las descargas faltantes suman unos 90 MB. Se pueden indicar `--stage` y `--cache`. La revisión escribe `controls.candidate.json` en la caché y verifica su igualdad con el conjunto publicado. Si cambian las fuentes, la planta o la selección, revisar el resultado y la procedencia antes de aceptar nuevos datos. La generación normal del Atlas no necesita estas descargas.

## Fuentes y atribuciones para redistribución

- Neumann, T. A., Hancock, D., Robbins, J., Gibbons, A., Lee, J., Brenner, A., Felikson, D., Harbeck, K., Saba, J., Luthcke, S. B., Rebold, T., Reese, A. & Sutterley, T. (2025). [ATLAS/ICESat-2 L2A Global Geolocated Photon Data, ATL03, Version 7](https://doi.org/10.5067/ATLAS/ATL03.007). NASA National Snow and Ice Data Center Distributed Active Archive Center, Boulder, Colorado, USA. Subconjunto australiano de `inputs.json`, consultado el 13-12-2026. La [licencia del producto en CMR](https://cmr.earthdata.nasa.gov/search/collections.umm_json?short_name=ATL03&version=007) permite la reutilización con la [cita requerida](https://nsidc.org/openaltimetry/cite).
- Khalsa, S. J. S., Borsa, A., Nandigam, V. et al. (2020). [OpenAltimetry](https://doi.org/10.1007/s12145-020-00520-2), Earth Science Informatics. Consulta, filtrado e intersecciones por OverCut.
- © Commonwealth of Australia (Geoscience Australia), [AUSGeoid2020](https://www.ga.gov.au/scientific-topics/positioning-navigation/positioning-australia/geodesy/ahdgm/ausgeoid2020), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). National Geospatial-Intelligence Agency, EGM2008 a 2,5 minutos de arco, dominio público. [Licencias de las rejillas PROJ](https://github.com/OSGeo/PROJ-data/blob/master/copyright_and_licenses.csv). Conversión de cotas por OverCut.
- Ejes de las cuatro sedes y muestra de regresión de Winton adaptados de © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Alturas de contraste según [Mapterhorn y sus proveedores](https://mapterhorn.com/attribution/) y [Vicmap Elevation](https://discover.data.vic.gov.au/dataset/vicmap-elevation-rest-api), © State of Victoria, CC BY 4.0. Se conservan las atribuciones del [perfil de origen](../GRADES.md).
