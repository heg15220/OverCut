"""VUELTA-ESTILO (12/12/2026; RF-WKD-03, RF-SIM-01, RF-3D-04): speed over session time of the cars the app drew.

Usage: python tools/assets/session_speed_plot.py <draw.json> <out.png> <driverId,driverId,...>

<draw.json> is what overcut/frontend/scripts/playwright/hudPit.mjs saves from window.__ocDrawAll (steps in
docs/manager/validation/pista-fluida/vuelta-estilo/steps-vuelta-estilo.json). Per car it plots the engine's speed
(pose.v), the speed drawn on screen and whether the car is in the pit lane, so out-laps, flying laps, in-laps, lifts in
traffic and steps can be seen at a glance. Needs matplotlib.
"""
import json, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
draw = json.load(open(sys.argv[1]))["draw"]; out = sys.argv[2]; cars = sys.argv[3].split(",")
fig, axes = plt.subplots(len(cars), 1, figsize=(16, 3.2*len(cars)))
for ax, car in zip(axes, cars):
    rows = draw[car]
    t=[r[0] for r in rows]
    ax.plot(t, [(r[11] or 0)*3.6 for r in rows], lw=1, label="pose.v motor")
    ax.plot(t, [(r[12] or 0)*3.6 for r in rows], lw=.6, alpha=.7, label="dibujada")
    ax.plot(t, [r[7]*100 for r in rows], lw=.6, color="r", label="pit*100")
    ax.set_title(car); ax.grid(alpha=.3); ax.legend(loc="upper right"); ax.set_ylim(0,360)
plt.tight_layout(); plt.savefig(out, dpi=70)
