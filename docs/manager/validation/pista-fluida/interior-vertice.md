# Interior ganado después del punto de ataque

RF-SIM-07, RF-SIM-10, RF-SIM-15, RNF-05 y RNF-07. Validación posterior a la de la salida de Estambul, en el simulador de carrera por pasos.

## Diagnóstico y corrección

Una pareja podía llegar en paralelo después del último punto de ataque o en una curva que carecía de él. Si seguía sin duelo al girar, en las curvas lentas el coche perseguidor levantaba el pie aunque circulase por dentro. El límite de tráfico le impedía superar al rival por 0,5 mm. Este límite protege el orden fuera de los duelos y sigue activo.

Antes de aplicar la cesión, `insideOverlapStep` comprueba si el perseguidor ocupa el interior y si conservaría suficiente solape hasta el vértice a la velocidad relativa actual. Usa el umbral de consolidación y la distancia de entrada de `race-physics.json`, las dimensiones por época y la anchura del trazado. Con las tablas actuales exige al menos un 60 % de solape y busca el vértice en los 30 m siguientes. Un carril libre completo entre los coches impide vincularlos.

Si ambos pueden disputar la curva, entran en el estado de paralelo. La simulación contabiliza el coste del primer vértice al alcanzarlo. Se conservan el control de espacio, las restricciones de dirección de carrera y el respeto por otros duelos en curso. El resultado se resuelve por las posiciones de pista y la confirmación habitual de carrera. No se asigna una posición ni se añade una tirada al reconocer el solape.

## Reproducción

En `overcut/frontend` ejecutar

```sh
node ./node_modules/react-scripts/scripts/test.js --watchAll=false --runInBand --testPathPattern="overcutManager/engine/sim/(insideOverlap|tactics.consolidate|roadDuel|lateral.smooth|duelGeometry)"
```

La prueba controlada sitúa a Alonso y Van der Garde 26 m antes del vértice de la horquilla de Shanghái, número 13 en la malla, con velocidades de entrada de 22 m/s y los centros separados 1,2 m en sentido longitudinal y 2,8 m en sentido transversal. Estas condiciones son una reconstrucción de la maniobra. No se dispone de la telemetría de la captura.

Las ocho semillas `shanghai-inside-1` a `shanghai-inside-8` produjeron cero pases en los doce segundos observados al desactivar la detección nueva. Con la detección activa se completaron ocho, todos sin contacto y con Alonso delante al anunciarse el pase. En la primera vuelta de Shanghái 2013 con la parrilla completa y la semilla `inside-1` se registraron tanto adelantamientos como defensas.

## Control de orden

Se ejecutó `watchOrder` con los packs de temporada, Ferrari y las semillas `inside-1` e `inside-2` hasta la bandera a cuadros.

| Carrera | Pases confirmados | Orden inverso en confirmación | Cambios sin causa |
|---|---:|---:|---:|
| Shanghái 2013 | 201 | 0 | 0 |
| Baréin 2024 | 138 | 0 | 0 |
| Primera ronda de 1988 | 138 | 0 | 0 |
| Estambul 2011 | 137 | 0 | 0 |

Los 614 pases incluyen todas las maniobras de carrera. El ensayo aislado evalúa la posibilidad de ganar un interior en condiciones favorables. Su proporción de éxito no estima la de toda la parrilla.
