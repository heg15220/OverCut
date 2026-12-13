# Atlas 3D · Entorno de las sedes 153 a 157

RF-3D-02/03/04, RNF-02/03/04/05/07 y SRS §7.2.

El inventario local cuenta los polígonos y tramos después de ajustar las gradas y antes del filtrado de visibilidad de Blender. El horizonte procede de una segunda selección a mayor distancia. Una misma estructura puede ocupar varios polígonos.

| Sede | Edificios cercanos | Vías de servicio | Carreteras | Edificios del horizonte | Gradas por bloques | Frente de boxes | Módulos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 153 · [Madrid](https://www.madring.com/entradas) | 465 | 236 | 312 | 1 245 | 7 | 180 m | 24 |
| 154 · [Bakú](https://www.bakucitycircuit.com/buy-now) | 1 312 | 235 | 361 | 1 950 | 5 | 272 m | 36 |
| 155 · [Singapur](https://singaporegp.sg/en/tickets/general-tickets/grandstands/pit-grandstand/) | 628 | 355 | 479 | 1 022 | 5 | 328 m | 40 |
| 156 · [Buddh](https://www.motogp.com/en/calendar/2024/event/india/02e30707-17ec-44f3-abc0-0f22a73651d8) | 144 | 23 | 60 | 36 | 7 | 396 m | 40 |
| 157 · [Lusail](https://www.lcsc.qa/ticket/main-grandstand-3-day) | 198 | 314 | 42 | 82 | 7 | 404 m | 40 |

## Procedencia y límites

- Se usan [OpenFreeMap](https://openfreemap.org/), OpenMapTiles y © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), junto con [Overture Maps](https://docs.overturemaps.org/attribution/) 2026-11-18.0. Las consultas complementarias de Overpass se incorporaron en 154, 155 y 156. El servidor devolvió HTTP 502 en 153 y 157, que mantienen las capas vectoriales generales.
- Los registros WGS84 de `stands/` incluyen la huella SHA-256 de la imagen de referencia, el origen de la información del evento y el grado de confianza. Sentinel-2 a 10 m da contexto regional. La ubicación de tribunas temporales, su segmentación, las cubiertas y la profundidad se estiman con las referencias del evento, la recta, los accesos y la cartografía. La fecha de la imagen puede ser anterior a las obras.
- `venues/gp_stands.py` usa el marco de salida en metros. Sustituye cuatro envolventes de edificios de boxes y omite dos huellas pequeñas que invadían el carril de carrera en Bakú y Singapur. Cada sustitución exige correspondencia de área y centroide. En Madrid conserva los pabellones de IFEMA y coloca dos alas estimadas. Las plantas, las terrazas y el número, el color y la disposición de los módulos son aproximaciones visuales. Los huecos se apoyan por tramos sobre la rasante reconstruida.
- El [Caspio en Bakú](https://www.esa.int/media/earth-from-space-baku-azerbaijan) figura en las teselas con la clase de océano. Se conserva su cota local bajo el nivel del mar únicamente si coinciden los dos modelos de elevación. En Singapur el recorte de superficies de agua respeta la reserva de la calzada y del carril de boxes.

## Reproducción

Ejecutar desde `tools/assets/atlas` con los trazados, las fotos, la elevación y el catálogo de `atlas-stage` ya preparados. Usar Python con las dependencias de Atlas y los índices STAC de la versión indicada. La extensión acota las descargas a las cinco sedes y permite conservar las teselas regionales de las anteriores.

```powershell
$ids = 153,154,155,156,157
$sites = $ids | ForEach-Object { "--site=$_" }
node context/provision.mjs @ids
python context/overture.py --extension --structures @sites
python context/overture.py --extension @sites
python context/overture.py --extension infrastructure @sites
python context/overture.py --extension land @sites
node context/extra.mjs 154 155 156
node context/extract.mjs @ids
node water/shoreline.mjs @ids
python water/hydrography.py @ids
node context/skyline.mjs @ids
python context/skyline.py @ids
node --test context/context.test.mjs
python context/validate.py --photos --buildings --facing --final @ids
blender -b -t 3 --factory-startup --python-exit-code 1 --python venues/test_gp_stands.py
```

Las 31 piezas de grada superaron el control de orientación, huellas y solapes. La separación mínima al borde de pista fue de 10,42 m. Blender 5.2.3 verificó las mallas de boxes en directorios temporales, incluidos sus índices, triángulos, numeración y distancia a ambos ejes. La menor separación fue de 5,313 m al eje del carril de boxes y de 17,715 m al eje de pista.
