# Revisión editorial del histórico

La edición de partida contiene 30.418 preguntas bilingües de [F1DB v2026.23.0, de Marcel Overdijk y colaboradores](https://github.com/f1db/f1db/releases/tag/v2026.23.0). La [licencia CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) cubre los datos originales. OverCut generó y tradujo preguntas, escogió alternativas y contrastó los casos descritos abajo. El archivo editorial de prensa se añade después de esta auditoría.

## Reproducción desde la raíz del proyecto

```sh
python tools/quiz-ai/history/build.py --seed 42 --output outputs/quiz-ai/history-rebuild.jsonl
python tools/quiz-ai/history/audit.py outputs/quiz-ai/history-rebuild.jsonl
python tools/quiz-ai/history/quality_audit.py --input outputs/quiz-ai/history-rebuild.jsonl
python -m unittest discover -s tools/quiz-ai/history -p "test_*.py" -v
```

El primer comando verifica el SHA-256 de la base descargada. El segundo reconstruye la respuesta de cada pregunta desde SQLite. El tercero verifica la edición, aplica `Reviewer(db).review(row)` a una **copia** de cada pregunta y mide sus alternativas. La preparación de entrenamiento emplea este mismo paso una vez sobre el **original** antes de enriquecer las explicaciones. No se debe aplicar dos veces.

| Archivo en `outputs/quiz-ai` | Preguntas | SHA-256 |
| --- | ---: | --- |
| `history-rebuild.jsonl`, idéntico al archivo congelado `history-final.jsonl` | 30.418 | `52aa5f8768f75a2ede37fdd45b67073bb339bd7ef9f93345d383c76d494dcad4` |
| `history-reviewed.jsonl` | 30.234 | `7f90f1fc89a4635aa72f81b08c4bcb55ad3ee9075243432bb252f76c1a2925a4` |

Ambos archivos usan UTF-8 y saltos LF. Los cambios de importación de `careers.py` y `circuits.py` permiten cargar `history.quality` desde el preparador y conservan la huella de partida.

**Lista íntegra de 4.708 identificadores afectados** en `outputs/quiz-ai/history-review.json`, campo `byId`. Se genera junto al archivo revisado para que pueda cotejarse sin almacenar otra copia de los datos. Cada ID lleva las reglas aplicadas. Se corrigieron 4.524 preguntas y se retiraron 184. Una misma pregunta puede tener varias correcciones. Para listar las líneas por regla en PowerShell se puede ejecutar

```powershell
$review = Get-Content -LiteralPath 'outputs/quiz-ai/history-review.json' -Raw -Encoding UTF8 | ConvertFrom-Json
$review.byId.PSObject.Properties | Sort-Object Name | ForEach-Object { "$($_.Name)  $($_.Value -join ', ')" }
```

## Decisiones históricas

- `db-1961-belgium-largest-gain` se retira. La [parrilla oficial](https://www.formula1.com/en/results/1961/races/190/belgium/starting-grid) y el [resultado](https://www.formula1.com/en/results/1961/races/190/belgium/race-result) dejan a Jim Clark, Dan Gurney y Jackie Lewis empatados en cuatro plazas ganadas. En `db-1984-brazil-largest-gain` y `db-1984-brazil-midfield-recovery` Jonathan Palmer figura [26.º en parrilla](https://www.formula1.com/en/results/1984/races/466/brazil/starting-grid) y [octavo en carrera](https://www.formula1.com/en/results/1984/races/466/brazil/race-result). Se corrigen la posición de salida y la ganancia de 18 plazas en las fichas y en ambos idiomas. Las alternativas de remontadas priorizan pilotos que también ganaron puestos. En `db-2023-qatar-midfield-recovery` se aparta como alternativa a Pérez, sin un puesto numérico en la parrilla.
- `db-1967-germany-last-scorer` y `db-1969-germany-last-scorer` usan las fichas puntuables de [Guy Ligier](https://www.formula1.com/en/results/1967/drivers/GUYLIG01/guy-ligier) y [Jean-Pierre Beltoise](https://www.formula1.com/en/results/1969/drivers/JEABEL01/jean-pierre-beltoise). La presencia de monoplazas de F2 sin derecho a puntuar explica la P8 y la P12. Véanse también la [semblanza del BRDC](https://brdc.co.uk/notice-of-death-guy-ligier-1930-2015/) y la [crónica de 1969](https://www.grandprix.com/races/german-gp-1969.html).
- `db-1954-great-britain-maiden-fastest-*` indica el empate de [siete pilotos](https://www.formula1.com/en/results/1954/races/130/great-britain/fastest-laps). Las tablas con fracciones como séptimos de punto explicitan el redondeo. Si hay un coche compartido, el constructor y la posición se excluyen de las preguntas basadas en la clasificación final. Los hitos personales requieren un cómputo de salidas consistente. `db-1982-monaco-podium-grid` y otros 15 casos distinguen clasificación oficial y finalización efectiva.
- `db-2005-monaco-qualifying-second` y las otras cinco primeras pruebas de 2005 preguntan por la [suma de tiempos de dos sesiones](https://www.formula1.com/en/latest/article/deciding-the-grid-a-history-of-f1-qualifying-formats.1oh1hemlnZ4x9rt2nff8vn). `db-1997-europe-qualifying-second` y otros 13 empates distinguen tiempo y orden oficial. `db-2021-sao-paulo-qualifying-second` y cinco pruebas de 2021–22 precisan que se pregunta por la clasificación del viernes, anterior al sprint. La prueba de P11 exige una Q3 de diez coches, un tiempo de Q2 y ausencia de tiempo de Q3. Se mantiene la exclusión del formato especial de Australia y Baréin de 2016.
- En `db-1950-indianapolis-layout-profile` y las ediciones del óvalo hasta 1960 se toma el [sentido antihorario](https://www.indycar.com/news/2014/05/5-24-indy-500-race-day-setup). El primer trazado de [Kyalami](https://www.kyalamigrandprixcircuit.com/about-kyalami/) era horario. Se ajustan los 29 sentidos y la proximidad de alternativas de las temporadas afectadas. `db-1963-mexico-layout-profile` y demás referencias a México hasta 1970 usan [Magdalena Mixhuca](https://www.formula1.com/en/latest/article/how-the-mexico-city-grand-prix-became-formula-1s-ultimate-fiesta.6pheuHLRusNVvyXOPOD63S), anterior a la [denominación Hermanos Rodríguez](https://elceo.com/liderazgo/por-que-se-llama-autodromo-hermanos-rodriguez-el-sitio-donde-se-realiza-el-gp-de-mexico/).
- `db-1950-season-birthplace-birabongse-bhanudej` usa [Bangkok](https://www.brooklandsmuseum.com/discover/our-history/brooklands-stories-prince-bira/) como ciudad. En `db-1987-season-birthplace-stefano-modena` se evita que la ciudad revele el apellido. Las 286 fichas de nacimiento se comparan con perfiles de hasta siete años de diferencia de edad y ocho de debut. Se usa la ciudad únicamente si hay al menos tres alternativas del mismo país con otra ciudad. En los demás casos se pregunta por fecha y año de primera salida.
- `db-2016-spain-podium-engine` y otras fichas de motores distinguen la marca registrada y el fabricante, por ejemplo [el Renault inscrito como TAG Heuer](https://www.formula1.com/en/latest/article/red-bull-and-tag-heuer-extend-engine-naming-partnership.37dnjbA2VWSMgUlN7E1bYL). Las inscripciones de chasis y motor se limitan a ese hecho. Se diferencia también entre primera parada de un piloto y primera parada de la carrera.
- De las 184 exclusiones, 89 eran preguntas de ronda que duplicaban un inicio o final de año, 47 hitos específicos de Indianápolis, 28 proveedores casi obligados en esa prueba, 12 debuts en el inicio del Mundial, cinco códigos con años demasiado reveladores, dos referencias de Alfa Special y la remontada empatada de 1961. Cuando hay cuatro o más sedes históricas del mismo GP, `rotating-host` propone únicamente sedes reales de esa prueba. Si hay menos, pregunta por la ronda y ofrece circuitos de ese año.

## Proximidad de las alternativas

`history-review.json` guarda los recuentos por familia y métrica. Los **174.613 distractores** revisados incluyen reservas. Hay 1.193 preguntas con tres, 1.108 con cuatro, 996 con cinco y 26.937 con seis. En 67 familias la primera alternativa incorrecta siempre está entre las más próximas de las ofrecidas. En `pole-to-result` y `podium-grid` se varía el orden para que la respuesta correcta no tienda a ocupar siempre el interior de la serie numérica. En las 30.234 preguntas hay al menos una alternativa más próxima en el trío inicial.

| Métrica | Criterio |
| --- | --- |
| `session-rank`, `standing-position` | Diferencia absoluta de puestos en la sesión o tabla indicada. Los puntos pueden empatar. |
| `fastest-rank`, `finish-rank-proxy` | Clasificación de vueltas rápidas. Si hay menos de cuatro tiempos publicados, se priorizan clasificados de carrera desde P1. Esta aproximación afecta a 362 preguntas de piloto y 296 de constructor y debe quedar fuera del entrenamiento de distancias de tiempos. |
| `segment-time`, `first-stop`, `stop-sequence`, `retirement-lap` | Diferencia temporal en Q1 o Q2, vueltas hasta la primera parada, suma de diferencias de vuelta entre paradas homólogas o diferencia de vueltas completadas antes de abandonar. |
| `best-finish`, `pair-rank`, `engine-rank` | Posición del primer coche de cada equipo, distancia mínima de cualquier coche a cualquiera de las dos plazas preguntadas o distancia del mejor candidato entre los inscritos con un motor. |
| `net-gain`, `grid-finish` | Diferencia de ganancias netas o suma de distancias de parrilla y meta, priorizando a quienes remontaron. |
| `layout`, `round`, `host-year` | Diferencia de longitud en metros más 75 por curva, 350 si cambia el sentido y 250 si cambia el tipo de circuito. Para calendario se compara la ronda de la misma temporada o el año más próximo en que cada circuito acogió ese GP. |
| `designation`, `other-chassis`, `team-activity` | Diferencia de años y de longitud del código más dos si cambian las letras, prioridad de otros motores del mismo equipo o cuatro veces el salto de puesto sumado al salto de salidas por temporada. |
| `birth-country`, `birth-date` | Suma de diferencias de año de nacimiento y de debut. El debut recibe peso triple si se pregunta por esa temporada. En empate se prefiere la edad más cercana. |

La proximidad es un criterio de selección, sin equivalencia estadística con dificultad real. Hay 10.064 empates en la distancia mínima y 635 preguntas en que todas las alternativas empatan. Para entrenar comparaciones se deben exigir dos distancias distintas y respaldo explícito en las notas de cada opción. Para mostrar la pregunta al jugador se deben barajar las cuatro opciones y ocultar la evidencia hasta después de su respuesta.
