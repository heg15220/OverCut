# Modelo de pilotos DRV-ML: método y validación

Generado por `python overcut/src/main/resources/scripts/driver_model.py --db f1db.db --validate` (f1db v2026.20.0; 34.2 s). Requisitos: RF-STF-02, RF-STF-03, RF-SIM-02, RNF-05, RNF-07, criterio 7.2. Paquete DRV-ML de `docs/manager/QUALI-DRIVERS.md`; coeficientes en `data/balance/driver-model.json`.

## Método

1. **Duelos con el compañero** (mismo coche, mismo GP: el coche y la carrera se cancelan, un efecto fijo equipo×carrera eliminado por diferencias). Clasificación: hueco en % de vuelta en la sesión común más profunda (Q3, Q2, Q1 o la única), sin la Q3 con combustible de carrera de 2006-2009 y con peso 0.5 para la vuelta única con combustible de 2003-2005; se descartan huecos > 6 %. Carrera: ambos clasificados, diferencia de puntuaciones normales del puesto entre los clasificados.
2. **Efecto piloto-temporada** con previa que une las temporadas de cada piloto: primera temporada N(0, s0²) (el novato se encoge hacia el campo), paseo aleatorio N(0, rw²·Δaños) entre temporadas (una pausa de más de 4 años vuelve a empezar), pérdida de Huber por IRLS. Mínimos cuadrados regularizados resueltos exactamente (media y desviación a posteriori). s0 y rw por rejilla con la pérdida en las carreras apartadas.
3. **Coche**: hueco del equipo a la pole + efecto de sus pilotos = coche con un piloto medio; su hueco al mejor coche, mediana de la temporada, y la fuerza 0-1 con la curva exponencial con codo del Breakdown de F1Hub.
4. **Media**: regresión logística L2 sobre los duelos apartados (clasificación y carrera; en carrera un abandono por culpa del piloto es derrota) que combina el efecto de clasificación, el de carrera y la tasa de abandonos por culpa propia; la puntuación (log-odds de ganar a un compañero medio) tipificada es la media 0-100. **Nivel de pilotaje** (pace): solo el efecto de clasificación en la misma escala. **Extracción**: el efecto de clasificación centrado en el campo de la temporada, en % de vuelta y en segundos sobre la pole mediana de ese año, con su desviación a posteriori.

Datos: 1105 GP (1958-2026, sin las 500 Millas), 2411 piloto-temporadas, 14976 duelos de clasificación y 6411 de carrera.

Hiperparámetros elegidos: clasificación s0 = 0.8, rw = 0.3 (% de vuelta); carrera s0 = 0.5, rw = 0.15. Ruido residual: σ = 0.7645 % en clasificación, 0.7044 en carrera. Pesos de la media: {'quali': 1.0473, 'race': 0.6664, 'dnf': 0.103}.

## Validación

### Fuera de muestra (5 pliegues por carrera: cada GP cae en un pliegue; el modelo, las líneas base y los pesos de la media se ajustan sin él)

Acierto en los duelos con el compañero de las carreras apartadas (empate o sin dato = 0,5):

| Duelo | N | Modelo: clasificación | Modelo: carrera | Modelo: media (log-loss) | Actual (teammateIndex) | Breakdown F1Hub |
| --- | --- | --- | --- | --- | --- | --- |
| Clasificación | 14909 | 0.726 | 0.678 | 0.725 (0.542) | 0.703 | 0.690 |
| Carrera | 7989 | 0.649 | 0.636 | 0.654 (0.637) | 0.631 | 0.629 |

Orden de clasificación de cada GP apartado (1015 GP), Spearman medio con el real: coche solo (mediana del mejor hueco del equipo) 0.724; coche + hueco al compañero (ratings actuales) 0.784; coche + Breakdown (orden dentro del equipo) 0.740; **modelo** (coche con piloto medio − extracción) 0.814.

### Hacia delante (las temporadas anteriores predicen los duelos del año; novatos: la previa)

| Año | Clasif. N | Modelo | Actual | Breakdown | Carrera N | Modelo | Actual | Breakdown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1980 | 187 | 0.540 | 0.599 | 0.572 | 68 | 0.515 | 0.632 | 0.544 |
| 1985 | 172 | 0.584 | 0.622 | 0.677 | 67 | 0.552 | 0.537 | 0.597 |
| 1990 | 223 | 0.596 | 0.585 | 0.583 | 85 | 0.565 | 0.529 | 0.523 |
| 1995 | 202 | 0.614 | 0.584 | 0.577 | 101 | 0.609 | 0.589 | 0.574 |
| 2000 | 187 | 0.583 | 0.561 | 0.561 | 110 | 0.664 | 0.514 | 0.514 |
| 2005 | 162 | 0.559 | 0.593 | 0.543 | 135 | 0.507 | 0.578 | 0.563 |
| 2010 | 220 | 0.545 | 0.573 | 0.627 | 168 | 0.461 | 0.500 | 0.583 |
| 2015 | 179 | 0.531 | 0.606 | 0.634 | 140 | 0.482 | 0.507 | 0.543 |
| 2020 | 168 | 0.723 | 0.637 | 0.554 | 141 | 0.660 | 0.585 | 0.592 |
| 2025 | 234 | 0.727 | 0.662 | 0.645 | 214 | 0.659 | 0.652 | 0.642 |
| media | | 0.600 | 0.602 | 0.597 | | 0.567 | 0.562 | 0.568 |

## Ejemplos

Media y nivel en la escala del juego (40-97), extracción en % de vuelta (± desviación a posteriori) y en segundos sobre la pole mediana del año, carrera en desviaciones del campo, fuerza del coche 0-1, hueco medio al compañero (%; positivo = más rápido), duelos de clasificación y el índice del Breakdown recalculado.

| Piloto | Año | Media | Nivel | Extracción % | s | Carrera | Coche | vs compañero % | Duelos Q | Breakdown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ayrton Senna | 1984 | 82.4 | 81.1 | +1.220 ± 0.300 | +1.025 | +1.95 | 0.44 | 1.973 | 8-1 | 84.7 |
| Ayrton Senna | 1985 | 85.3 | 84.2 | +1.539 ± 0.256 | +1.274 | +1.99 | 0.808 | 1.372 | 13-3 | 66.0 |
| Ayrton Senna | 1986 | 90.0 | 89.3 | +2.028 ± 0.272 | +1.699 | +2.28 | 0.653 | 3.85 | 15-0 | 87.6 |
| Ayrton Senna | 1987 | 92.2 | 91.7 | +2.242 ± 0.245 | +1.870 | +2.44 | 0.573 | 3.904 | 14-0 | 84.9 |
| Ayrton Senna | 1988 | 90.3 | 89.4 | +1.999 ± 0.238 | +1.700 | +2.47 | 0.918 | 0.468 | 14-2 | 68.3 |
| Ayrton Senna | 1989 | 89.4 | 88.1 | +1.862 ± 0.238 | +1.520 | +2.65 | 1 | 0.994 | 14-2 | 68.6 |
| Ayrton Senna | 1990 | 87.0 | 85.0 | +1.494 ± 0.249 | +1.186 | +2.66 | 0.873 | 0.474 | 12-4 | 68.2 |
| Ayrton Senna | 1991 | 87.1 | 85.4 | +1.490 ± 0.265 | +1.194 | +2.44 | 0.817 | 0.83 | 13-3 | 72.9 |
| Ayrton Senna | 1992 | 87.6 | 86.4 | +1.448 ± 0.258 | +1.147 | +2.44 | 0.647 | 0.844 | 15-1 | 77.4 |
| Ayrton Senna | 1993 | 86.8 | 85.2 | +1.289 ± 0.261 | +1.011 | +2.38 | 0.557 | 1.422 | 15-1 | 84.2 |
| Ayrton Senna | 1994 | 87.1 | 86.7 | +1.357 ± 0.331 | +1.109 | +2.46 | 1 | 1.205 | 3-0 | 34.5 |
| Alain Prost | 1984 | 85.1 | 83.8 | +1.523 ± 0.258 | +1.280 | +2.00 | 0.716 | 1.524 | 15-1 | 70.3 |
| Alain Prost | 1985 | 84.9 | 84.1 | +1.535 ± 0.267 | +1.270 | +1.86 | 0.632 | 1.739 | 14-1 | 78.2 |
| Alain Prost | 1986 | 86.4 | 85.4 | +1.622 ± 0.242 | +1.359 | +1.94 | 0.63 | 0.477 | 12-4 | 82.9 |
| Alain Prost | 1987 | 85.8 | 84.9 | +1.541 ± 0.223 | +1.286 | +1.98 | 0.7 | 2.129 | 16-0 | 72.3 |
| Alain Prost | 1988 | 85.2 | 83.9 | +1.436 ± 0.235 | +1.221 | +1.98 | 0.918 | -0.468 | 2-14 | 46.4 |
| Alain Prost | 1989 | 81.2 | 79.7 | +1.001 ± 0.235 | +0.817 | +1.72 | 1 | -0.994 | 2-14 | 24.2 |
| Alain Prost | 1990 | 81.1 | 79.6 | +0.956 ± 0.219 | +0.759 | +1.80 | 0.782 | 0.125 | 8-8 | 77.8 |
| Alain Prost | 1991 | 81.9 | 80.5 | +1.010 ± 0.224 | +0.809 | +1.89 | 0.647 | 0.651 | 13-2 | 81.4 |
| Alain Prost | 1993 | 80.1 | 78.4 | +0.711 ± 0.283 | +0.557 | +1.63 | 1 | 0.613 | 14-2 | 65.6 |
| Michael Schumacher | 1991 | 78.0 | 76.9 | +0.669 ± 0.260 | +0.536 | +1.41 | 0.699 | 0.377 | 5-1 | 75.2 |
| Michael Schumacher | 1992 | 82.8 | 82.1 | +1.065 ± 0.230 | +0.844 | +1.58 | 0.597 | 1.196 | 16-0 | 82.5 |
| Michael Schumacher | 1993 | 86.3 | 86.2 | +1.377 ± 0.231 | +1.080 | +1.93 | 0.549 | 1.364 | 16-0 | 92.3 |
| Michael Schumacher | 1994 | 91.3 | 91.0 | +1.702 ± 0.206 | +1.391 | +2.43 | 0.599 | 2.238 | 14-0 | 86.3 |
| Michael Schumacher | 1995 | 93.8 | 94.0 | +1.910 ± 0.214 | +1.565 | +2.84 | 0.652 | 1.598 | 16-1 | 80.3 |
| Michael Schumacher | 1996 | 91.4 | 90.5 | +1.563 ± 0.241 | +1.291 | +2.69 | 0.661 | 1.027 | 15-1 | 84.6 |
| Michael Schumacher | 1997 | 89.9 | 88.3 | +1.383 ± 0.264 | +1.121 | +2.91 | 0.543 | 0.87 | 16-1 | 84.9 |
| Michael Schumacher | 1998 | 89.3 | 87.7 | +1.285 ± 0.262 | +1.083 | +2.78 | 0.605 | 0.832 | 15-1 | 81.3 |
| Michael Schumacher | 1999 | 87.3 | 85.4 | +1.102 ± 0.255 | +0.922 | +2.76 | 0.595 | 0.9 | 9-1 | 77.7 |
| Michael Schumacher | 2000 | 86.9 | 85.3 | +1.060 ± 0.263 | +0.858 | +2.58 | 0.558 | 0.529 | 15-2 | 82.9 |
| Michael Schumacher | 2001 | 87.7 | 86.1 | +1.027 ± 0.298 | +0.803 | +2.40 | 0.673 | 0.722 | 16-1 | 80.2 |
| Michael Schumacher | 2002 | 84.8 | 83.0 | +0.787 ± 0.312 | +0.604 | +2.10 | 0.813 | 0.264 | 13-4 | 77.4 |
| Michael Schumacher | 2003 | 82.8 | 81.5 | +0.661 ± 0.321 | +0.525 | +1.88 | 0.654 | -0.123 | 10-6 | 44.1 |
| Michael Schumacher | 2004 | 85.8 | 84.9 | +0.796 ± 0.308 | +0.632 | +1.99 | 0.811 | 0.692 | 13-4 | 73.5 |
| Michael Schumacher | 2005 | 83.0 | 82.5 | +0.657 ± 0.278 | +0.592 | +1.94 | 0.635 | 0.165 | 10-5 | 84.7 |
| Michael Schumacher | 2006 | 84.2 | 82.9 | +0.654 ± 0.251 | +0.528 | +1.81 | 0.879 | 0.408 | 13-4 | 73.9 |
| Michael Schumacher | 2010 | 76.5 | 75.3 | +0.230 ± 0.336 | +0.206 | +0.94 | 0.684 | -0.296 | 5-14 | 21.3 |
| Michael Schumacher | 2011 | 75.6 | 74.3 | +0.183 ± 0.345 | +0.165 | +1.17 | 0.69 | -0.406 | 3-14 | 44.7 |
| Michael Schumacher | 2012 | 79.0 | 78.0 | +0.323 ± 0.351 | +0.296 | +1.33 | 0.543 | 0.16 | 10-10 | 67.8 |
| Fernando Alonso | 2003 | 78.6 | 76.0 | +0.347 ± 0.264 | +0.276 | +1.66 | 0.549 | 0.057 | 7-6 | 82.1 |
| Fernando Alonso | 2004 | 80.2 | 78.2 | +0.438 ± 0.244 | +0.348 | +1.82 | 0.603 | -0.133 | 8-8 | 53.8 |
| Fernando Alonso | 2005 | 81.5 | 78.5 | +0.450 ± 0.251 | +0.405 | +2.00 | 0.843 | 0.576 | 14-3 | 74.5 |
| Fernando Alonso | 2006 | 80.9 | 76.8 | +0.344 ± 0.247 | +0.278 | +2.09 | 0.778 | 0.085 | 12-6 | 77.1 |
| Fernando Alonso | 2007 | 78.5 | 74.4 | +0.216 ± 0.247 | +0.176 | +1.96 | 1 | 0.001 | 9-8 | 57.5 |
| Lewis Hamilton | 2007 | 76.6 | 73.1 | +0.152 ± 0.256 | +0.124 | +1.59 | 1 | -0.001 | 8-9 | 48.5 |
| Lewis Hamilton | 2008 | 75.9 | 71.7 | +0.081 ± 0.240 | +0.067 | +1.58 | 0.965 | -0.125 | 10-8 | 47.9 |
| Lewis Hamilton | 2009 | 77.8 | 74.7 | +0.214 ± 0.239 | +0.193 | +1.62 | 0.319 | 0.28 | 12-5 | 82.7 |
| Lewis Hamilton | 2010 | 80.6 | 78.9 | +0.383 ± 0.250 | +0.343 | +1.64 | 0.766 | 0.172 | 14-5 | 74.0 |
| Lewis Hamilton | 2011 | 80.8 | 80.2 | +0.428 ± 0.264 | +0.386 | +1.51 | 0.78 | 0.287 | 14-5 | 72.8 |
| Lewis Hamilton | 2012 | 81.8 | 80.7 | +0.434 ± 0.254 | +0.397 | +1.65 | 0.826 | 0.315 | 17-3 | 67.9 |
| Lewis Hamilton | 2013 | 82.4 | 81.9 | +0.467 ± 0.297 | +0.419 | +1.56 | 0.755 | 0.145 | 11-8 | 65.5 |
| Lewis Hamilton | 2014 | 80.8 | 79.5 | +0.376 ± 0.321 | +0.348 | +1.55 | 1 | -0.225 | 7-11 | 54.8 |
| Lewis Hamilton | 2015 | 82.3 | 81.7 | +0.460 ± 0.329 | +0.424 | +1.39 | 1 | 0.163 | 12-7 | 74.0 |
| Lewis Hamilton | 2016 | 81.5 | 81.7 | +0.455 ± 0.325 | +0.406 | +1.21 | 1 | 0.029 | 12-7 | 58.6 |
| Lewis Hamilton | 2017 | 81.7 | 82.3 | +0.468 ± 0.296 | +0.412 | +1.02 | 0.976 | 0.291 | 13-6 | 68.4 |
| Lewis Hamilton | 2018 | 80.7 | 80.1 | +0.384 ± 0.313 | +0.330 | +1.23 | 0.875 | 0.191 | 15-6 | 80.0 |
| Lewis Hamilton | 2019 | 78.6 | 78.2 | +0.310 ± 0.314 | +0.264 | +1.00 | 1 | 0.15 | 14-7 | 70.6 |
| Lewis Hamilton | 2020 | 77.7 | 77.0 | +0.258 ± 0.305 | +0.204 | +0.92 | 1 | 0.266 | 11-5 | 76.1 |
| Lewis Hamilton | 2021 | 77.6 | 77.7 | +0.274 ± 0.288 | +0.220 | +0.87 | 1 | 0.362 | 17-5 | 71.9 |
| Lewis Hamilton | 2022 | 74.2 | 74.4 | +0.155 ± 0.271 | +0.128 | +0.42 | 0.51 | 0.066 | 13-8 | 68.6 |
| Lewis Hamilton | 2023 | 73.2 | 73.1 | +0.109 ± 0.295 | +0.091 | +0.41 | 0.653 | 0.026 | 11-11 | 70.3 |
| Lewis Hamilton | 2024 | 70.2 | 70.3 | +0.011 ± 0.300 | +0.009 | -0.02 | 0.712 | -0.243 | 5-18 | 41.5 |
| Lewis Hamilton | 2025 | 68.9 | 69.7 | -0.009 ± 0.307 | -0.007 | -0.24 | 0.482 | -0.294 | 5-19 | 29.6 |
| Max Verstappen | 2015 | 73.3 | 72.8 | +0.111 ± 0.277 | +0.102 | +0.63 | 0.535 | 0.21 | 8-8 | 71.2 |
| Max Verstappen | 2016 | 75.3 | 73.7 | +0.144 ± 0.239 | +0.128 | +0.96 | 0.747 | -0.212 | 9-11 | 50.1 |
| Max Verstappen | 2017 | 78.9 | 78.8 | +0.337 ± 0.251 | +0.296 | +1.26 | 0.6 | 0.34 | 12-8 | 83.1 |
| Max Verstappen | 2018 | 81.8 | 80.5 | +0.400 ± 0.237 | +0.343 | +1.62 | 0.549 | 0.44 | 15-5 | 79.1 |
| Max Verstappen | 2019 | 85.0 | 82.9 | +0.486 ± 0.213 | +0.414 | +2.38 | 0.545 | 0.535 | 16-2 | 93.8 |
| Max Verstappen | 2020 | 87.5 | 84.6 | +0.538 ± 0.232 | +0.425 | +2.80 | 0.562 | 0.742 | 17-0 | 90.4 |
| Max Verstappen | 2021 | 90.0 | 86.6 | +0.591 ± 0.254 | +0.474 | +3.15 | 0.624 | 0.618 | 20-1 | 92.1 |
| Max Verstappen | 2022 | 89.4 | 85.3 | +0.537 ± 0.279 | +0.444 | +2.96 | 0.881 | 0.642 | 17-4 | 71.9 |
| Max Verstappen | 2023 | 91.1 | 87.3 | +0.608 ± 0.291 | +0.509 | +3.18 | 0.835 | 0.85 | 19-0 | 81.8 |
| Max Verstappen | 2024 | 90.2 | 84.7 | +0.521 ± 0.280 | +0.432 | +3.34 | 0.623 | 0.611 | 22-1 | 93.4 |
| Max Verstappen | 2025 | 87.6 | 81.2 | +0.398 ± 0.275 | +0.321 | +3.28 | 0.451 | 0.787 | 23-0 | 95.9 |
| Max Verstappen | 2026 | 84.6 | 77.8 | +0.281 ± 0.314 | +0.245 | +3.03 | 0.749 | 0.241 | 15-3 | 78.8 |
| Jenson Button | 2009 | 75.0 | 73.2 | +0.145 ± 0.264 | +0.131 | +1.00 | 0.538 | -0.362 | 6-10 | 49.4 |
| Jenson Button | 2010 | 76.9 | 74.9 | +0.214 ± 0.252 | +0.191 | +1.17 | 0.766 | -0.172 | 5-14 | 33.0 |
| Jenson Button | 2011 | 76.7 | 74.0 | +0.169 ± 0.264 | +0.153 | +1.26 | 0.78 | -0.287 | 5-14 | 54.8 |
| Jenson Button | 2012 | 74.2 | 72.6 | +0.105 ± 0.248 | +0.096 | +0.79 | 0.826 | -0.315 | 3-17 | 25.7 |
| Charles Leclerc | 2019 | 76.0 | 76.8 | +0.257 ± 0.250 | +0.219 | +0.53 | 0.905 | 0.057 | 11-9 | 62.9 |
| Charles Leclerc | 2020 | 77.6 | 79.0 | +0.332 ± 0.242 | +0.262 | +0.87 | 0.513 | 0.347 | 13-4 | 85.3 |
| Charles Leclerc | 2021 | 79.1 | 79.7 | +0.345 ± 0.252 | +0.277 | +0.96 | 0.412 | 0.045 | 11-10 | 64.0 |
| Charles Leclerc | 2022 | 78.6 | 79.5 | +0.333 ± 0.277 | +0.275 | +0.82 | 1 | 0.109 | 13-9 | 65.2 |
| Charles Leclerc | 2023 | 78.2 | 79.0 | +0.315 ± 0.282 | +0.264 | +0.87 | 0.656 | 0.046 | 15-7 | 66.6 |
| Charles Leclerc | 2024 | 78.6 | 78.8 | +0.314 ± 0.267 | +0.261 | +0.87 | 0.616 | 0.172 | 15-9 | 70.8 |
| Charles Leclerc | 2025 | 76.3 | 76.9 | +0.247 ± 0.304 | +0.200 | +0.71 | 0.482 | 0.294 | 19-5 | 91.9 |
| Nigel Mansell | 1986 | 79.3 | 78.7 | +0.915 ± 0.225 | +0.766 | +1.19 | 0.92 | 0.117 | 8-8 | 67.4 |
| Nigel Mansell | 1987 | 81.2 | 80.9 | +1.126 ± 0.227 | +0.939 | +1.25 | 1 | 0.489 | 10-5 | 62.7 |
| Nigel Mansell | 1988 | 81.4 | 82.2 | +1.258 ± 0.212 | +1.070 | +1.21 | 0.517 | 0.77 | 13-1 | 91.3 |
| Nigel Mansell | 1989 | 79.8 | 79.6 | +0.984 ± 0.217 | +0.804 | +0.97 | 0.607 | 0.185 | 7-7 | 72.5 |
| Nigel Mansell | 1990 | 78.1 | 77.8 | +0.771 ± 0.219 | +0.612 | +0.81 | 0.782 | -0.125 | 8-8 | 31.0 |
| Nigel Mansell | 1991 | 76.2 | 76.3 | +0.607 ± 0.239 | +0.486 | +0.68 | 1 | 0.09 | 6-10 | 73.1 |
| Nigel Mansell | 1992 | 79.2 | 79.9 | +0.870 ± 0.258 | +0.690 | +0.69 | 1 | 1.057 | 14-2 | 81.0 |
| Rubens Barrichello | 2000 | 77.0 | 77.8 | +0.538 ± 0.261 | +0.436 | +0.35 | 0.558 | -0.529 | 2-15 | 23.6 |
| Rubens Barrichello | 2001 | 74.9 | 76.1 | +0.391 ± 0.298 | +0.306 | +0.13 | 0.673 | -0.722 | 1-16 | 13.3 |
| Rubens Barrichello | 2002 | 77.0 | 78.0 | +0.486 ± 0.313 | +0.373 | +0.37 | 0.813 | -0.264 | 4-13 | 35.2 |
| Rubens Barrichello | 2003 | 76.6 | 79.0 | +0.519 ± 0.322 | +0.412 | +0.19 | 0.654 | 0.123 | 6-10 | 52.9 |
| Rubens Barrichello | 2004 | 76.5 | 78.1 | +0.432 ± 0.309 | +0.343 | +0.18 | 0.811 | -0.692 | 4-13 | 23.5 |
| Rubens Barrichello | 2005 | 75.7 | 76.7 | +0.351 ± 0.283 | +0.317 | +0.16 | 0.635 | -0.165 | 5-10 | 19.6 |
| Lando Norris | 2019 | 72.5 | 73.3 | +0.123 ± 0.265 | +0.105 | +0.11 | 0.424 | 0.058 | 9-10 | 57.7 |
| Lando Norris | 2020 | 74.5 | 74.7 | +0.172 ± 0.249 | +0.136 | +0.34 | 0.505 | -0.068 | 8-9 | 54.4 |
| Lando Norris | 2021 | 77.7 | 79.0 | +0.320 ± 0.248 | +0.256 | +0.65 | 0.541 | 0.42 | 16-5 | 76.3 |
| Lando Norris | 2022 | 77.9 | 78.6 | +0.301 ± 0.271 | +0.248 | +0.77 | 0.396 | 0.502 | 20-2 | 90.0 |
| Lando Norris | 2023 | 76.3 | 77.0 | +0.246 ± 0.348 | +0.206 | +0.66 | 0.448 | 0.219 | 16-6 | 76.5 |
| Lando Norris | 2024 | 75.9 | 76.5 | +0.229 ± 0.405 | +0.190 | +0.47 | 0.794 | 0.273 | 20-4 | 63.5 |
| Lando Norris | 2025 | 72.9 | 73.3 | +0.116 ± 0.453 | +0.094 | +0.15 | 1 | 0.086 | 14-10 | 59.2 |
| Lando Norris | 2026 | 73.4 | 73.8 | +0.138 ± 0.504 | +0.120 | +0.37 | 0.831 | 0.166 | 13-7 | 75.5 |
| Oscar Piastri | 2023 | 67.8 | 69.2 | -0.029 ± 0.366 | -0.024 | -0.41 | 0.448 | -0.219 | 6-16 | 22.8 |
| Oscar Piastri | 2024 | 69.0 | 69.4 | -0.022 ± 0.407 | -0.018 | -0.32 | 0.794 | -0.273 | 4-20 | 27.1 |
| Oscar Piastri | 2025 | 69.0 | 70.1 | +0.005 ± 0.453 | +0.004 | -0.38 | 1 | -0.086 | 10-14 | 45.4 |
| Oscar Piastri | 2026 | 68.2 | 69.4 | -0.020 ± 0.504 | -0.018 | -0.52 | 0.831 | -0.166 | 7-13 | 28.4 |

## Lectura y límites

- La identificación viene del compañero: entre equipos distintos solo une a los pilotos el paso de uno por varios equipos y la previa entre temporadas. Un piloto que solo tuvo compañeros flojos (o un único compañero en toda su carrera) se mide contra ellos; la previa lo encoge hacia el campo cuanto menos muestra tiene.
- f1db no tiene vueltas de carrera: el ritmo de carrera es el puesto final entre clasificados del mismo coche, no el tiempo por vuelta. La tasa de abandonos por culpa propia sale de los motivos de f1db (accidente, trompo, colisión).
- El Breakdown recalculado no usa la trayectoria del constructor carrera a carrera ni la regla de «sin ritmo en clasificación antes de 2003» (aquí hay tiempos de clasificación de todos los años); usa la posición final del constructor de la temporada completa (fuga leve a favor de la línea base).
- Hacia delante el modelo empata con las líneas base (0,600 frente a 0,602 en clasificación): la ventaja está en describir la temporada (fuera de muestra), no en predecir la siguiente.

## En el juego y criterio 7.2

La media es el rating de los pilotos de pack (`packWorld.js`) y la extracción entra en el ritmo (`engine/drivers/model.js`, `driver-model.json engine`: ratingShare de la parte del rating que da `paceOf` más extractionShare de la extracción, centrado en el campo). Criterio 7.2 (strict, `validateSeasons.js`): con ratingShare 0,6 y extractionShare 0,5, las 38 temporadas a 200 ejecuciones dieron **33/38** y Spearman **0,922** (1998 y 2010 cambiaban de campeón). Con el valor fijado, extractionShare **0,15**, solo se midieron siete temporadas de riesgo (1994, 1997, 1998, 2010, 2012, 2013, 2026; 200 ejecuciones): **6/7** y Spearman **0,945** (1994 sigue con Benetton por delante, como antes). Se proyecta 35/38, pero **no está confirmado en las 38 temporadas** (la ejecución completa se detuvo por decisión del usuario).
