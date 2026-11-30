# Validación estadística de temporadas (criterio 7.2)

Generado por `overcut/frontend/scripts/validateSeasons.js` el 2026-11-30.
Modo strict, 1000 simulaciones por temporada sin intervención (carrera espectadora, modo rápido),
10 hilos, 2591.0 s en total (68.2 ms por temporada simulada y hilo-equivalente 681.8 ms).

**Veredicto: CUMPLE.** Campeón real como más probable en 35/38 temporadas (92.1 %; mínimo 70 %), Spearman medio 0.918 (mínimo 0,8).

Antes (strict, 1000 ejecuciones): campeón real como más probable en 35/38 (92.1 %), Spearman medio 0.919.

| Año | Campeón real | P(campeón real) | Rango del real | Más probable (top 3) | Spearman medio (σ) | Antes: P / rango / ρ |
| --- | --- | --- | --- | --- | --- | --- |
| 1976 | ferrari | 31.4 % | 2 | mclaren 44 %, ferrari 31.4 %, tyrrell 23.9 % | 0.786 (0.077) | 33.8 % / 2 / 0.786 |
| 1986 | williams | 85.3 % | 1 | williams 85.3 %, mclaren 8 %, lotus 6.4 % | 0.854 (0.084) | 83.3 % / 1 / 0.860 |
| 1988 | mclaren | 99 % | 1 | mclaren 99 %, ferrari 1 % | 0.907 (0.055) | 99.3 % / 1 / 0.908 |
| 1990 | mclaren | 85.8 % | 1 | mclaren 85.8 %, ferrari 8.6 %, williams 1.9 % | 0.840 (0.070) | 86.6 % / 1 / 0.845 |
| 1991 | mclaren | 70.1 % | 1 | mclaren 70.1 %, williams 29.9 % | 0.808 (0.089) | 70.7 % / 1 / 0.810 |
| 1992 | williams | 94.7 % | 1 | williams 94.7 %, benetton 4.2 %, mclaren 1.1 % | 0.764 (0.094) | 94.4 % / 1 / 0.765 |
| 1993 | williams | 99.9 % | 1 | williams 99.9 %, benetton 0.1 % | 0.814 (0.095) | 99.8 % / 1 / 0.808 |
| 1994 | williams | 46 % | 2 | benetton 52.4 %, williams 46 %, ferrari 1.5 % | 0.914 (0.044) | 50.8 % / 1 / 0.912 |
| 1995 | benetton | 90.3 % | 1 | benetton 90.3 %, williams 9.7 % | 0.872 (0.055) | 91.1 % / 1 / 0.871 |
| 1996 | williams | 99.7 % | 1 | williams 99.7 %, benetton 0.2 %, ferrari 0.1 % | 0.927 (0.048) | 99.8 % / 1 / 0.930 |
| 1997 | williams | 73.3 % | 1 | williams 73.3 %, benetton 21.5 %, ferrari 5.2 % | 0.883 (0.041) | 77.9 % / 1 / 0.883 |
| 1998 | mclaren | 56.2 % | 1 | mclaren 56.2 %, ferrari 43.8 % | 0.920 (0.033) | 56.9 % / 1 / 0.922 |
| 1999 | ferrari | 80.9 % | 1 | ferrari 80.9 %, mclaren 19.1 % | 0.960 (0.030) | 80.7 % / 1 / 0.961 |
| 2000 | ferrari | 51.9 % | 1 | ferrari 51.9 %, mclaren 48.1 % | 0.867 (0.063) | 49.4 % / 2 / 0.869 |
| 2001 | ferrari | 100 % | 1 | ferrari 100 % | 0.928 (0.043) | 100 % / 1 / 0.929 |
| 2002 | ferrari | 99.8 % | 1 | ferrari 99.8 %, williams 0.2 % | 0.897 (0.053) | 100 % / 1 / 0.899 |
| 2003 | ferrari | 75.7 % | 1 | ferrari 75.7 %, williams 21.9 %, mclaren 2.4 % | 0.883 (0.050) | 75.7 % / 1 / 0.885 |
| 2004 | ferrari | 100 % | 1 | ferrari 100 % | 0.969 (0.026) | 99.9 % / 1 / 0.970 |
| 2005 | renault | 82.9 % | 1 | renault 82.9 %, mclaren 16 %, ferrari 1 % | 0.943 (0.036) | 81.8 % / 1 / 0.944 |
| 2006 | renault | 10.7 % | 2 | ferrari 89.3 %, renault 10.7 % | 0.965 (0.019) | 12.2 % / 2 / 0.966 |
| 2007 | ferrari | 99.8 % | 1 | ferrari 99.8 %, bmw-sauber 0.2 % | 0.930 (0.040) | 99.9 % / 1 / 0.930 |
| 2008 | ferrari | 56.8 % | 1 | ferrari 56.8 %, mclaren 31.5 %, bmw-sauber 11.7 % | 0.954 (0.027) | 57.4 % / 1 / 0.953 |
| 2009 | brawn | 87.3 % | 1 | brawn 87.3 %, red-bull 12.6 %, mclaren 0.1 % | 0.937 (0.032) | 86.9 % / 1 / 0.936 |
| 2010 | red-bull | 54.5 % | 1 | red-bull 54.5 %, mclaren 32.6 %, ferrari 12.9 % | 0.971 (0.016) | 55.9 % / 1 / 0.970 |
| 2011 | red-bull | 98.9 % | 1 | red-bull 98.9 %, mclaren 1.1 % | 0.979 (0.013) | 98.4 % / 1 / 0.979 |
| 2012 | red-bull | 74.5 % | 1 | red-bull 74.5 %, ferrari 18.8 %, mclaren 6.7 % | 0.942 (0.021) | 75.5 % / 1 / 0.943 |
| 2013 | red-bull | 78.5 % | 1 | red-bull 78.5 %, mercedes 21.2 %, ferrari 0.3 % | 0.981 (0.011) | 78.8 % / 1 / 0.980 |
| 2014 | mercedes | 100 % | 1 | mercedes 100 % | 0.960 (0.024) | 100 % / 1 / 0.958 |
| 2016 | mercedes | 100 % | 1 | mercedes 100 % | 0.981 (0.016) | 100 % / 1 / 0.979 |
| 2018 | mercedes | 83.8 % | 1 | mercedes 83.8 %, ferrari 16.2 % | 0.919 (0.035) | 84.9 % / 1 / 0.919 |
| 2019 | mercedes | 98 % | 1 | mercedes 98 %, ferrari 1.9 %, red-bull 0.1 % | 0.973 (0.024) | 98.5 % / 1 / 0.973 |
| 2020 | mercedes | 100 % | 1 | mercedes 100 % | 0.944 (0.028) | 100 % / 1 / 0.946 |
| 2021 | mercedes | 86.6 % | 1 | mercedes 86.6 %, red-bull 13.4 % | 0.971 (0.017) | 86 % / 1 / 0.970 |
| 2022 | red-bull | 96.1 % | 1 | red-bull 96.1 %, ferrari 3.9 % | 0.938 (0.036) | 96.1 % / 1 / 0.939 |
| 2023 | red-bull | 100 % | 1 | red-bull 100 % | 0.941 (0.029) | 100 % / 1 / 0.942 |
| 2024 | mclaren | 91.4 % | 1 | mclaren 91.4 %, red-bull 6.7 %, ferrari 1.9 % | 0.935 (0.030) | 88.3 % / 1 / 0.935 |
| 2025 | mclaren | 100 % | 1 | mclaren 100 % | 0.963 (0.022) | 100 % / 1 / 0.962 |
| 2026 | mercedes | 92.2 % | 1 | mercedes 92.2 %, ferrari 7.8 % | 0.975 (0.014) | 93.2 % / 1 / 0.976 |

## Método

- Cada simulación es una carrera espectadora (`createCareer({ spectator: true })`): ningún equipo es del jugador, todos corren sus inscritos reales de cada GP, desarrollan con la IA y, en modo estricto, siguen el ancla guiada del pack (RF-CAR-05, SRS 6.1; `data/balance/historical-anchors.json`). No hay junta, cuentas, dilemas ni correo.
- Semilla `val-<año>-<n>`: cada ejecución se reproduce exactamente (RNF-05). Fines de semana en modo rápido (`race.js`).
- Orden real: clasificación de constructores del pack (`standings.constructors`). Spearman sobre los equipos presentes en ambos órdenes.
- Criterio 7.2: el campeón real debe ser el más probable en ≥ 70 % de las temporadas y la media de Spearman ≥ 0,8.
