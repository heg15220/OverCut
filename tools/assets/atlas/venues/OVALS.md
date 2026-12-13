# Control de las bermas y el muro exterior de los óvalos

RF-3D-02/03/04, RNF-05/07 y SRS §7.2. La calzada, el eje y el peralte se mantienen. El margen visual interior mide 4 m. El exterior se determina por el anillo continuo que construye `roadside.oval_perimeter`. Usar el signo del giro local para elegir el exterior intercambiaba ambos márgenes al redondear las rectas a centímetros. En la revisión del 13 de diciembre de 2026 se detectaron 3170 cambios de lado en 51 de los 53 óvalos asfaltados.

## Medición en las mallas de Blender

1. Leer las posiciones en metros de `atlas-concrete.position`, con X al este, Y en altura y Z al sur. Tomar solo el primer anillo continuo hasta su cierre. Cada sección tiene siete cuadriláteros. Verificar la longitud con `stats.barrierLengthM.outerWall` de `blender.json`.
2. El punto medio de los dos pies a cada lado da el eje del muro. Proyectarlo sobre los segmentos consecutivos de pista, incluido el cierre. Restar el semiancho de la calzada. Verificar el lado exterior mediante el signo del área orientada de la vuelta.
3. Al máximo añadir 0,26 m del semiancho del zócalo y 0,04 m de guarda. Redondear al decímetro superior, con un mínimo de 1,4 m. La medida procede del modelo del muro y de sus observaciones e inferencias. No acredita que se haya medido físicamente el ancho del arcén.
4. Comprobar todos los vértices del pie, la continuidad vertical de los anillos y la separación del terreno respecto a los triángulos de pista y berma. Los veinte óvalos de tierra conservan su perfil de 3,60 m sujeto al radio local.

| ID | Distancia máxima del eje del muro al borde de pista (m) | Berma exterior (m) | Guarda mínima tras el pie (m) |
| --- | ---: | ---: | ---: |
| 58 | 2,937 | 3,3 | 0,103 |
| 59 | 2,528 | 2,9 | 0,112 |
| 69 | 2,283 | 2,6 | 0,057 |
| 71 | 1,764 | 2,1 | 0,076 |
| 115 | 2,835 | 3,2 | 0,105 |
| 120 | 2,847 | 3,2 | 0,093 |
| 129 | 2,914 | 3,3 | 0,126 |

Los otros 46 óvalos asfaltados usan 1,4 m. Las excepciones residen en `data/balance/atlas-verges.json` del Manager.

## Ejecución

Desde la raíz, tras reconstruir las escenas en `tools/assets/.cache/atlas-stage`, ejecutar

```powershell
node --test tools/assets/atlas/venues/ovals.integration.mjs
```

Antes de una recompilación, si ya existen los anillos y solo cambia la anchura, se puede contrastar la planta con `ATLAS_OVAL_PREFLIGHT=1`. Esa modalidad omite la igualdad de los márgenes de asfalto con las secciones guardadas y las comprobaciones verticales del muro. Ejecutar después la prueba completa sin la variable.
