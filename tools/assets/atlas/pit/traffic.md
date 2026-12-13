# Comprobación del tráfico en boxes

RF-SIM-10/12/15, RF-3D-03/05, RF-WKD-02, RNF-05/06/07 y SRS §7.2.

Desde la raíz, con las dependencias de [la comprobación de mallas](check.md) y las huellas de neumáticos de [parrilla](../grid/), se reproducen los cuatro escenarios de 2014 en las 149 sedes cerradas. Para la instalación activa se cambia `--stage` por `--published` en ambos pasos.

```powershell
$python = 'C:\Program Files\Blender Foundation\Blender 5.2\5.2\python\bin\python.exe'
$pit = 'tools/assets/atlas/pit'
$tyres = 'tools/assets/.cache/atlas-grid/published'
foreach ($tag in 'natural','doble','impar','dos') {
  $mode = switch ($tag) {
    natural { '--natural' }
    doble   { '--double' }
    impar   { '--double','--quick','--teams=9' }
    dos     { '--double','--quick','--teams=2' }
  }
  node "$pit/weekend-audit.mjs" --stage --traffic --strict "--tag=$tag" @mode
  & $python -B "$pit/traffic_audit.py" --stage --strict "--tag=$tag" --tyres $tyres
}
node "$pit/weekend-audit.mjs" --stage --traffic --double --green --laps=16 --strict --tag=lluvia 3 53 100 108
& $python -B "$pit/traffic_audit.py" --stage --strict --tag=lluvia --tyres $tyres 3 53 100 108
```

Para una selección, se añaden los mismos identificadores a los dos comandos. Los casos 34 y 84 con nueve equipos cubren el ángulo final del coche detenido y el desplazamiento lateral residual en la entrada. `--quick` acorta la preparación del fin de semana. La carrera sigue usando el motor por pasos. La prueba natural conserva la estrategia. La doble pide parada a los dos pilotos y verifica que el segundo espera antes del garaje y avanza hasta su plaza.

En `tools/assets/.cache/atlas-pit-audit`, `weekend-summary.json` resume meta, servicio y contadores. `traffic-summary.json` recoge las colas, los cruces y las intersecciones. La muestra a 60 Hz usa la interpolación de carrera, la orientación y el desplazamiento lateral de la vista. Compara los rectángulos orientados de cada modelo y, con `--tyres`, los discos interiores de las huellas de las ruedas disponibles. La envolvente es conservadora. Solo se evalúan pares dentro de boxes. No se certifican la reincorporación frente al tráfico de pista, la imagen final en GPU ni la suavidad de las frenadas de emergencia.
