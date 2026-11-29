# Validación estadística de temporadas (criterio 7.2)

Generado por `overcut/frontend/scripts/validateSeasons.js` el 2026-11-29.
Modo strict, 1000 simulaciones por temporada sin intervención (carrera espectadora, modo rápido),
15 hilos, 2056.4 s en total (54.1 ms por temporada simulada y hilo-equivalente 811.7 ms).

**Veredicto: CUMPLE.** Campeón real como más probable en 35/38 temporadas (92.1 %; mínimo 70 %), Spearman medio 0.919 (mínimo 0,8).

Antes (strict, 1000 ejecuciones): campeón real como más probable en 35/38 (92.1 %), Spearman medio 0.918.

| Año | Campeón real | P(campeón real) | Rango del real | Más probable (top 3) | Spearman medio (σ) | Antes: P / rango / ρ |
| --- | --- | --- | --- | --- | --- | --- |
| 1976 | ferrari | 33.8 % | 2 | mclaren 41.3 %, ferrari 33.8 %, tyrrell 24.6 % | 0.786 (0.077) | 32.2 % / 2 / 0.785 |
| 1986 | williams | 83.3 % | 1 | williams 83.3 %, mclaren 10.8 %, lotus 5.5 % | 0.860 (0.080) | 85 % / 1 / 0.860 |
| 1988 | mclaren | 99.3 % | 1 | mclaren 99.3 %, ferrari 0.6 %, lotus 0.1 % | 0.908 (0.051) | 98.9 % / 1 / 0.907 |
| 1990 | mclaren | 86.6 % | 1 | mclaren 86.6 %, ferrari 8.3 %, benetton 2.2 % | 0.845 (0.066) | 86.5 % / 1 / 0.842 |
| 1991 | mclaren | 70.7 % | 1 | mclaren 70.7 %, williams 29.3 % | 0.810 (0.088) | 69.2 % / 1 / 0.812 |
| 1992 | williams | 94.4 % | 1 | williams 94.4 %, benetton 4.5 %, mclaren 1.1 % | 0.765 (0.088) | 93.3 % / 1 / 0.770 |
| 1993 | williams | 99.8 % | 1 | williams 99.8 %, benetton 0.1 %, mclaren 0.1 % | 0.808 (0.099) | 100 % / 1 / 0.809 |
| 1994 | williams | 50.8 % | 1 | williams 50.8 %, benetton 46.7 %, ferrari 2.5 % | 0.912 (0.047) | 48.1 % / 2 / 0.913 |
| 1995 | benetton | 91.1 % | 1 | benetton 91.1 %, williams 8.9 % | 0.871 (0.055) | 90.2 % / 1 / 0.874 |
| 1996 | williams | 99.8 % | 1 | williams 99.8 %, ferrari 0.2 % | 0.930 (0.045) | 99.9 % / 1 / 0.928 |
| 1997 | williams | 77.9 % | 1 | williams 77.9 %, benetton 17.6 %, ferrari 4.5 % | 0.883 (0.042) | 77.1 % / 1 / 0.882 |
| 1998 | mclaren | 56.9 % | 1 | mclaren 56.9 %, ferrari 43 %, williams 0.1 % | 0.922 (0.034) | 58.1 % / 1 / 0.920 |
| 1999 | ferrari | 80.7 % | 1 | ferrari 80.7 %, mclaren 19.3 % | 0.961 (0.030) | 80.6 % / 1 / 0.959 |
| 2000 | ferrari | 49.4 % | 2 | mclaren 50.6 %, ferrari 49.4 % | 0.869 (0.061) | 51.5 % / 1 / 0.868 |
| 2001 | ferrari | 100 % | 1 | ferrari 100 % | 0.929 (0.040) | 100 % / 1 / 0.927 |
| 2002 | ferrari | 100 % | 1 | ferrari 100 % | 0.899 (0.051) | 99.7 % / 1 / 0.896 |
| 2003 | ferrari | 75.7 % | 1 | ferrari 75.7 %, williams 21.9 %, mclaren 2.4 % | 0.885 (0.049) | 76.3 % / 1 / 0.884 |
| 2004 | ferrari | 99.9 % | 1 | ferrari 99.9 %, bar 0.1 % | 0.970 (0.024) | 99.9 % / 1 / 0.968 |
| 2005 | renault | 81.8 % | 1 | renault 81.8 %, mclaren 17.2 %, ferrari 0.5 % | 0.944 (0.034) | 82.4 % / 1 / 0.943 |
| 2006 | renault | 12.2 % | 2 | ferrari 87.8 %, renault 12.2 % | 0.966 (0.019) | 11.9 % / 2 / 0.967 |
| 2007 | ferrari | 99.9 % | 1 | ferrari 99.9 %, bmw-sauber 0.1 % | 0.930 (0.039) | 100 % / 1 / 0.932 |
| 2008 | ferrari | 57.4 % | 1 | ferrari 57.4 %, mclaren 32.6 %, bmw-sauber 10 % | 0.953 (0.027) | 56.2 % / 1 / 0.952 |
| 2009 | brawn | 86.9 % | 1 | brawn 86.9 %, red-bull 12.9 %, mclaren 0.2 % | 0.936 (0.031) | 89.4 % / 1 / 0.937 |
| 2010 | red-bull | 55.9 % | 1 | red-bull 55.9 %, mclaren 30.7 %, ferrari 13.4 % | 0.970 (0.015) | 53.3 % / 1 / 0.970 |
| 2011 | red-bull | 98.4 % | 1 | red-bull 98.4 %, mclaren 1.6 % | 0.979 (0.012) | 97.7 % / 1 / 0.979 |
| 2012 | red-bull | 75.5 % | 1 | red-bull 75.5 %, ferrari 19 %, mclaren 5.5 % | 0.943 (0.020) | 73.8 % / 1 / 0.941 |
| 2013 | red-bull | 78.8 % | 1 | red-bull 78.8 %, mercedes 20.8 %, ferrari 0.4 % | 0.980 (0.013) | 78 % / 1 / 0.979 |
| 2014 | mercedes | 100 % | 1 | mercedes 100 % | 0.958 (0.023) | 100 % / 1 / 0.960 |
| 2016 | mercedes | 100 % | 1 | mercedes 100 % | 0.979 (0.017) | 100 % / 1 / 0.979 |
| 2018 | mercedes | 84.9 % | 1 | mercedes 84.9 %, ferrari 15.1 % | 0.919 (0.035) | 85.6 % / 1 / 0.919 |
| 2019 | mercedes | 98.5 % | 1 | mercedes 98.5 %, ferrari 1.5 % | 0.973 (0.023) | 98.1 % / 1 / 0.973 |
| 2020 | mercedes | 100 % | 1 | mercedes 100 % | 0.946 (0.027) | 100 % / 1 / 0.946 |
| 2021 | mercedes | 86 % | 1 | mercedes 86 %, red-bull 14 % | 0.970 (0.017) | 86 % / 1 / 0.970 |
| 2022 | red-bull | 96.1 % | 1 | red-bull 96.1 %, ferrari 3.9 % | 0.939 (0.038) | 97.3 % / 1 / 0.937 |
| 2023 | red-bull | 100 % | 1 | red-bull 100 % | 0.942 (0.030) | 100 % / 1 / 0.940 |
| 2024 | mclaren | 88.3 % | 1 | mclaren 88.3 %, red-bull 8.6 %, ferrari 3.1 % | 0.935 (0.029) | 88.9 % / 1 / 0.934 |
| 2025 | mclaren | 100 % | 1 | mclaren 100 % | 0.962 (0.020) | 100 % / 1 / 0.963 |
| 2026 | mercedes | 93.2 % | 1 | mercedes 93.2 %, ferrari 6.7 %, red-bull 0.1 % | 0.976 (0.014) | 93.9 % / 1 / 0.976 |

## Método

- Cada simulación es una carrera espectadora (`createCareer({ spectator: true })`): ningún equipo es del jugador, todos corren sus inscritos reales de cada GP, desarrollan con la IA y, en modo estricto, siguen el ancla guiada del pack (RF-CAR-05, SRS 6.1; `data/balance/historical-anchors.json`). No hay junta, cuentas, dilemas ni correo.
- Semilla `val-<año>-<n>`: cada ejecución se reproduce exactamente (RNF-05). Fines de semana en modo rápido (`race.js`).
- Orden real: clasificación de constructores del pack (`standings.constructors`). Spearman sobre los equipos presentes en ambos órdenes.
- Criterio 7.2: el campeón real debe ser el más probable en ≥ 70 % de las temporadas y la media de Spearman ≥ 0,8.
