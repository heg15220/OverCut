# Atlas 31 · Circuito de Jerez-Ángel Nieto

El edificio de boxes y la torre de control se reconstruyen en Blender con `venues/jerez.py`. Aplican RF-3D-02/03/04, RNF-02/03/05/07 y §7.2 del SRS. La pasada es exclusiva de Jerez. Conserva la trazada, la rasante, el carril de boxes, las gradas y el mirador de `landmarks/bridges.py`.

## Procedencia y alcance

- La [ficha oficial del Circuito de Jerez](https://circuitoangelnieto.com/circuito/) describe 43 boxes de 6 × 12 m con altura superior a 3 m, doce salas VIP de 144 m² en la primera planta y una [terraza de boxes](https://circuitodejerez.com/circuito/). La fachada usa esos recuentos y dimensiones nominales, con 6 m de luz entre jambas y 12 m entre los planos de puertas. Las doce divisiones de balcón representan las salas.
- La [huella de Overture](https://docs.overturemaps.org/guides/buildings/) de 6.866,86 m² une en una sola figura la hilera de boxes, la torre, el brazo y el disco del mirador. `prepare` comprueba área, centroide y extremos antes de retirar exclusivamente esa figura de la lista de edificios genéricos. El eje del edificio mide 303,31 m entre (96,10, −216,66) y (213,52, 63,00) en metros locales hacia este y sur. Se mantienen los tres salientes traseros de acceso. La referencia de carril procede de OpenStreetMap, incluidas las vías [2497138](https://www.openstreetmap.org/way/2497138), [80864055](https://www.openstreetmap.org/way/80864055) y [1318772811](https://www.openstreetmap.org/way/1318772811). © OpenStreetMap contributors y Overture Maps Foundation and contributors, ODbL 1.0.
- Derivado de [LiDAR-PNOA 2020](https://pnoa.ign.es/pnoa-lidar/segunda-cobertura), [CC BY 4.0](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) scne.es, © Instituto Geográfico Nacional y Junta de Andalucía (REDIAM). Se emplean retornos de la segunda cobertura de Andalucía Sur en una cuadrícula de 1 m.
- Las ventanas, tonos, numeración y reparto de puertas abiertas, aparatos, perfiles, división de plantas y ubicación precisa de las salas son interpretaciones de modelado. No se dispone de planos de los interiores ni de una medición de fachada.

## Cotas del modelo

Cada zona combina la mediana de alturas de objetos LiDAR y la mediana del terreno de esa misma sección. La cubierta principal emplea la mediana de cuatro tramos alejados de los cuerpos elevados. Las cuatro muestras quedan entre 9,73 y 9,78 m sobre la referencia de la escena. El edificio se apoya en el terreno a diferentes cotas para respetar la pendiente del carril.

| Elemento | Cota en metros sobre la referencia de 38 m |
| --- | --- |
| Terraza de boxes | 9,77 |
| Cuartos de servicio | 12,85 y 12,91 |
| Núcleos traseros | 14,16, 14,10 y 14,06 |
| Torre de control | 19,27 |
| Remate de torre | 23,46 |

## Verificación

Desde la raíz del repositorio, con los datos preparados de Atlas 31, se puede ejecutar la prueba en una escena de Blender independiente.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b -t 2 --factory-startup --python-exit-code 1 --python tools/assets/atlas/venues/test_jerez.py
```

La prueba comprueba la sustitución única de la huella, la ausencia de triángulos degenerados, las 43 placas y los 86 planos de persiana, las cotas y la separación respecto a los ejes de pista y boxes. Intersecta las mallas reales mediante BVH para comprobar que la torre y los boxes dejan libre el mirador, incluido su soporte. El módulo genera seis lotes de materiales con 13.552 triángulos en total. El coste completo del circuito y la fluidez de las cámaras requieren la comprobación integrada del GLB.
