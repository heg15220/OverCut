import sys, numpy as np
from PIL import Image
sys.path.insert(0, '.')
import extract_grid as g
sid, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
s, t, strip, total = g.unroll(sid)
road = np.median(strip, axis=0); w = strip - road[None, :]
w = w * (100.0 / max(8.0, float(np.percentile(w[(t>=-6)&(t<=6)], 99.3))))
sel = (s >= a) & (s < b)
img = np.clip(80 + w[:, sel] * 1.5, 0, 255).astype(np.uint8)
im = Image.fromarray(img[::-1])  # top = right of travel? row0 = t=-9 (left); flip so left at bottom
# mark every 10 m
im = im.convert("RGB"); px = im.load()
for m in np.arange(np.ceil(a/10)*10, b, 10):
    c = int((m - a) / 0.1)
    for y in range(0, 12): px[c, y] = (255, 255, 0) if m % 50 else (255, 0, 0)
im.save(f".cache/grid/{sid}.crop.png")
print(im.size)
