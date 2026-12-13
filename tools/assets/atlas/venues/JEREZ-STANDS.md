# Jerez, tribuna de meta · Atlas 31

SRS §7.2, RF-3D-02/03/04 y RNF-02/03/05/07. El [Circuito de Jerez-Ángel
Nieto](https://circuitodejerez.com/motogp-2025-2/) identifica la antigua
tribuna VIP como Tribuna de Meta, frente a los boxes.

## Registro y medidas

El origen de Atlas 31 es 36,70833° N y 6,03417° O. La arista de Overture
frente a la recta une (176,00, −125,44) y (239,03, 24,90) en metros este y
sur. Su longitud es de 163,02 m. En coordenadas de la grada, x recorre esa
arista hacia el sureste, y avanza hacia el fondo y h es la cota relativa
a 38 m. La reconstrucción usa la segunda cobertura del
[LiDAR PNOA](https://pnoa.ign.es/pnoa-lidar/segunda-cobertura), Andalucía
Sur 2020, en celdas de 1 m.

Los retornos corresponden a dos superficies distintas. Se ajustan por mínimos
cuadrados los centros de celda de cada franja, excluyendo el primer y último
metro longitudinal y los residuos superiores a 0,45 m entre iteraciones.

| Superficie | Franja y, m | Celdas | Plano h, m | Residuo absoluto p95 |
|---|---:|---:|---|---:|
| Graderío | 2,00–10,50 | 1.298 | 3,02148 − 0,005744x + 0,48034y | 0,276 m |
| Tejado de la galería | 11,45–15,50 | 613 | 13,56575 − 0,005176x − 0,09272y | 0,230 m |

Estos residuos describen el ajuste a la superficie observada. La posición de
cada asiento, puerta o pilar es estimada. El salto de altura del LiDAR hacia
los 11 m y el final de los retornos altos hacia los 16 m determinan el vuelo
de 5,02 m de la cubierta trasera. La [fotografía de la tribuna publicada por
Radio Jerez](https://cadenaser.com/andalucia/2024/03/20/el-circuito-de-jerez-consigue-una-subvencion-de-600000-euros-del-consejo-superior-de-deportes-radio-jerez/)
orienta la forma del remate, paños de vidrio, barandillas azules, basamento
bicolor y asientos claros. La obra fotovoltaica anunciada con posterioridad
al levantamiento queda fuera de esta reconstrucción. La foto solo se usó
como referencia visual.

## Modelo y comprobación

El paso de fila de 0,80 m de `crowd.json` y la pendiente anterior dan
contrahuellas de 0,3843 m. Se descuentan 0,43 m de respaldo para situar
los peldaños. La malla contiene 12 filas, 10 sectores de 30 plazas por
fila y 30 módulos de galería. Las 3.600 plazas modeladas son una
estimación del espacio disponible. Los diez perfiles de público dejan
libres las escaleras, la galería y el pasillo frontal.

La prueba usa una carpeta temporal independiente para las tres mallas,
con 28.330 triángulos en total. Verifica el ajuste al LiDAR, la integridad
de las caras, la altura libre, los perfiles y la conservación de la
trayectoria. La distancia mínima desde la envolvente al eje de pista
es de 16,13 m. Esta comprobación complementa la calibración de la pista.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b -t 2 --factory-startup --python-exit-code 1 --python tools/assets/atlas/venues/test_jerez_stands.py
```

Derivado de LiDAR-PNOA 2020, © Instituto Geográfico Nacional y Junta de
Andalucía (REDIAM), scne.es, [CC BY 4.0](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf).
Huella de Overture Maps Foundation y colaboradores, © colaboradores de
OpenStreetMap, ODbL 1.0.
