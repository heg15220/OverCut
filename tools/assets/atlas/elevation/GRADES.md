# Rasantes de las rectas de meta

RF-3D-02/03/04, RNF-05/07 y SRS §7.2. Las correcciones de `grades.mjs` se aplican al perfil longitudinal de la carretera después del filtrado general. Se conservan las coordenadas en planta, la cota de referencia, el ráster de terreno y el peralte. Las correcciones se desactivan al cambiar de proveedor o al disponer de secciones locales válidas.

## The Bend y Winton

El [índice de cobertura de Mapterhorn](https://download.mapterhorn.com/coverage-index.pmtiles) del 14 de septiembre de 2026 identifica exclusivamente `glo30` en 12/3635/2477 y 12/3710/2494, respectivamente. SHA-256 del índice consultado `b21777a5dd56af562fae1bc9fc965dd87f8b9aea081f16ee92e8849ea4163061`. El tamaño de salida de las teselas de 3,90 y 15,36 m no mejora el soporte de 30 m del [modelo de superficie Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65). El [periodo principal de captura de 2011 a 2015](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) precede incluso a la [nivelación de la recta de The Bend en 2017, pág. 39](https://www.tailembendprogress.com.au/wp-content/uploads/2021/02/TT%20JUNE%202017_t.pdf#page=39).

En los dos lugares se estima la tendencia con una regresión lineal local de pesos gaussianos a lo largo de la calzada. El ajuste cruza la meta y se desvanece en los extremos. La anchura del filtro equivale aproximadamente a 1,3–1,5 muestras originales. Las cotas son estimaciones, sin precisión topográfica de carril.

| ID | Inicio y final respecto a meta | Transición a cada lado | Desviación gaussiana | Corrección máxima en la malla |
| --- | ---: | ---: | ---: | ---: |
| 8 | −350 a +240 m | 85 m | 44 m | 0,27 m |
| 41 | −260 a +195 m | 70 m | 40 m | 0,26 m |

## Monza y Hungaroring

En Monza, [el túnel de servicio de OSM 34404647](https://www.openstreetmap.org/way/34404647) discurre en el nivel −1 bajo [la recta principal](https://www.openstreetmap.org/way/19842206). El cruce del eje local con el túnel está a 9,2808128° E, 45,6163702° N, unos 291 m antes de la meta. El modelo de terreno incluye el corte inferior. El perfil anterior se hundía unos 1,25 m respecto a la cuerda entre apoyos a 45 m. Una interpolación cúbica monótona entre estaciones a más de 52 m del cruce usa las pendientes de los dos accesos. La corrección máxima resultante es 1,28 m. Se omite si desaparece la depresión. La superficie del túnel y el trazado de boxes conservan sus fuentes originales.

En Hungaroring, la sustitución del DSM por [DDM25 de Lechner Knowledge Center](https://inspire.lechnerkozpont.hu/inspire/atom/data/ddm/out_25m.zip) reduce la ondulación en parrilla de 29 a 1,5 cm. Ese circuito queda fuera del ajuste.

## Verificación

```powershell
node --test tools/assets/atlas/elevation/grades.integration.mjs
```

Se necesita `tools/assets/.cache/atlas-stage/data`. Cuando existen las copias anteriores en `atlas-stage/qa/raw-grades/<id>/<id>.json` se comprueba también que las tres correcciones no cambien los extremos de altitud, el peralte, la planta ni las cotas fuera del tramo analizado.

La prueba de ondulación mide la distancia vertical entre una estación y la cuerda de sus vecinas. Requiere tres desviaciones sucesivas de signo alterno y toma la menor en valor absoluto. Prueba separaciones de 20 a 80 m dentro del corredor de meta, con cinco estaciones por ventana. Una pendiente constante o una única cresta quedan excluidas. Esta medida sirve para detectar zonas que requieren revisión. Una oscilación real y documentada de la pista debe conservarse.

Créditos de los modelos adaptados. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. © Lechner Knowledge Center, CC BY 4.0, recorte y reproyección por OverCut. Mapterhorn y proveedores según su [catálogo de atribución](https://mapterhorn.com/attribution/). Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.
