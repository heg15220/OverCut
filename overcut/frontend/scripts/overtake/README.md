# Diagnósticos de OVERTAKE-AI (06/12/2026)

Scripts de Node (sucrase) usados para diagnosticar el adelantamiento y la estela física. Se ejecutan desde
`overcut/frontend` con la ruta del frontend como primer argumento, p. ej. `node scripts/overtake/player.js "$(pwd)" 2012 6 10`.

- `player.js <año> <vueltas> <puesto>`: el coche de ese puesto con órdenes de ataque (ritmo attack, mezcla rica, ERS deploy,
  energía en la lucha, riesgo alto) frente a sin órdenes: intentos, pases, pasos en paralelo, resultados de duelo.
- `early.js <año> <circuito|-> <vueltas>`: todo el pelotón en las primeras vueltas, por variante de banderas.
- `towdbg.js <año>`: salidas de la estela del coche P10 (cuántas, solape alcanzado, lateral, velocidades).
- `tow2.js <año> <circuito> <at>`: rebufo controlado, dos coches iguales a 0,15/0,3/0,6/3 s.
- `lapLoss.js`, `fitDirty.js <año> <circuitos> [fit]`: coste neto por vuelta de seguir (aire sucio y rebufo) y ajuste de la carga perdida.
- `band.js`, `lane.js`: bandas de pases con / sin banderas y cambio de carril de los pases DRS.

Contexto: docs/manager/OVERTAKE-AI.md §5.4.1, §10.3-10.5.
- `train.js <año> <circuito> <at> <semillas>`: tren de tres coches sin DRS; pasos que el último pasa fuera del rebufo y a cuánto
  del de en medio (A1 en tren, `lateral.js towTargetOf`). Ignora los pasos con coche de seguridad.
- `sources.js <año> <circuito> <carreras>`: de dónde salen los pases (curva juzgada en el vértice, recta DRS, tercer coche,
  lado a lado), con las banderas de serie frente a todas apagadas, e intentos por carrera.
- `pdist.js <año> <circuito> <carreras>`: reparto de `p` de los intentos en curva y cuántos tocan `duel.max` (por qué una
  celda no responde a `classes.cellFactor`).
