"""RF-SIM-09/10, RNF-05/07. Offline distillation, Python 3.11+ and NumPy 2.3.4.
Run after tools/radio/timing.py. No driver, team or outcome identifiers in the network.
"""
from pathlib import Path
from collections import Counter, defaultdict
import hashlib
import json
import re
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data"
CONFIG = json.loads((DATA / "balance/tia.json").read_text())
P = CONFIG["simulation"]
# The direct rule on the approach runs before the network and labels no example.
LABELS = {k: v for k, v in CONFIG.items() if k != "approach"}
CACHE = ROOT / "tools/assets/.cache/radio-ai/timing"
SEED = 18062026
TRAIN_SIZE = 3200000
FEATURES = "gap closure inwardA inwardB overlap inside late locked block crowd wet opening modern known".split()
DERIVED = "absGap absSpeed dominance absDominance absOverlapDeficit".split()


def decisions():
    """Learn a modal time sanction by era from unique decisions, excluding service notices."""
    counts = defaultdict(Counter)
    files = sorted(CACHE.glob("race_control-*.json"))
    if not files:
        raise FileNotFoundError("Run tools/radio/timing.py first")
    rows = 0
    seen = set()
    for path in files:
        for event in json.loads(path.read_bytes()):
            rows += 1
            text = event["message"].upper()
            if "SERVED" in text:
                continue
            match = re.search(r"\b(5|10) SECOND TIME PENALTY FOR CAR (\d+).*? - (.+)", text)
            if not match:
                continue
            seconds, number, reason = match.groups()
            key = (event["session_key"], event["lap_number"], number, reason, seconds)
            if key in seen:
                continue
            seen.add(key)
            for name, label in [("collision", "CAUSING A COLLISION"), ("unsafeRelease", "UNSAFE RELEASE"),
                                ("pitSpeeding", "SPEEDING IN THE PIT LANE"), ("jumpStart", "FALSE START")]:
                if reason.startswith(label):
                    counts[name + event["date"][:4]][seconds] += 1
    return dict(sessions=len(files), messages=rows, counts=dict(counts))


def examples(n, seed, stress=False, approach=False):
    """Balanced geometry coverage. Stress sample concentrates on the edge of two claims."""
    rng = np.random.default_rng(seed)
    x = rng.random((len(FEATURES), n), dtype=np.float32)
    x[:4] = x[:4] * 2 - 1
    x[4] *= 1.25
    x[5:] = x[5:] < np.array([.56, .28, .15, .12, .14, .26, .12, .46, .84])[:, None]
    if stress:
        x[0] *= .8
        x[1:4] *= .55
        x[4] = np.clip(rng.normal(.68, .19, n), 0, 1.25)
    if approach:
        # A quarter of training, plus a separate test population, mirrors the
        # step engine. The same geometry determines separation and overlap.
        x[0] = rng.choice([0, .35, .9, 1], n) + rng.normal(0, .16, n)
        x[0] = np.clip(x[0], -1, 1)
        x[1:4] *= rng.choice([0., .35, 1.], (3, n), p=[.3, .25, .45])
        x[4] = np.clip(1 - x[0] + np.minimum(0, x[1]) * .5, 0, 1.25)
    x[4:6] *= x[13]  # Missing line evidence is also missing overlap.
    gap, speed, a, b, overlap, inside, late, lock, block, crowd, wet, start, modern, known = x
    # General sporting principle of predominant responsibility. Overlap is a
    # simulation proxy, not a reconstruction of actual wheel/mirror locations.
    rear = P["rearGapLengths"]
    closing = P["minClosingMs"] / P["closureScaleMs"]
    move = P["minLateralMs"] / P["lateralScaleMs"]
    lead = P["minDominanceMs"] / P["lateralScaleMs"]
    priority = (overlap >= np.where(inside, P["insideOverlap"], P["outsideOverlap"])) & (known > 0)
    sideways = np.abs(gap) < rear
    # Only the following car can be responsible for a straightforward rear-end.
    fa = (gap >= rear) & (speed > closing) & (block == 0)
    fb = (gap <= -rear) & (speed < -closing) & (block == 0)
    # A lock by itself is not a breach. Braking moves require actual convergence.
    strong = P["strongClosingMs"] / P["closureScaleMs"]
    dive = (late > 0) & (speed > closing) & ((lock > 0) | (speed > strong)) & ~priority
    converging = a + b > 0
    fa |= sideways & (converging & (a > move) & (a - b > lead) | dive)
    fb |= sideways & converging & ((b > move) & (b - a > lead) | ((block > 0) & (b > move) & (b > a)))
    # Neither a disputed right to room nor contradictory telemetry proves fault.
    fb &= ~((modern > 0) & ~priority & (block == 0) & sideways & (gap > 0))
    conflict = (fa & fb) | (sideways & (a > move) & (b > move) & (np.abs(a-b) < 2*lead))
    # Extra margin where a third car, spray or the launch reduces certainty.
    doubtful = ((crowd + wet + start) > 0) & np.where(sideways,
                (np.abs(a-b) < 2*lead) & (np.abs(speed) < .55), np.abs(speed) < .42)
    y = np.where(conflict | doubtful, 0, np.where(fa, 1, np.where(fb, 2, 0)))
    extra = [np.abs(gap), np.abs(speed), a-b, np.abs(a-b),
             np.abs(overlap - np.where(inside, P["insideOverlap"], P["outsideOverlap"]))]
    return np.ascontiguousarray(np.vstack([x, *extra]).T, dtype='f'), y


def predict(x, weights):
    for w, b in zip(weights[::2], weights[1::2]):
        z = x @ w + b
        x = np.maximum(0, z)
    ex = np.exp(z-z.max(axis=1, keepdims=True))
    return ex/ex.sum(axis=1, keepdims=True)


def train():
    rng = np.random.default_rng(SEED)
    generic = examples(TRAIN_SIZE * 3 // 4, SEED)
    approach = examples(TRAIN_SIZE // 4, SEED+3, approach=True)
    x, y = (np.concatenate(pair) for pair in zip(generic, approach))
    del generic, approach
    layers = [len(FEATURES)+len(DERIVED), 64, 32, 3]
    weights = []
    for a, b in zip(layers, layers[1:]):
        weights += [rng.normal(0, (2/a)**.5, (a, b)).astype('f'), np.zeros(b, 'f')]
    m, v = [[np.zeros_like(w) for w in weights] for _ in range(2)]
    step = 0
    for epoch in range(20):
        ix = rng.permutation(len(y))
        lr = .004 if epoch < 12 else .0012 if epoch < 17 else .0004
        for start in range(0, len(ix), 4096):
            batch = ix[start:start+4096]
            inp = [x[batch]]
            for w, b in zip(weights[::2], weights[1::2]):
                z = inp[-1] @ w + b
                inp.append(np.maximum(0, z))
            e = np.exp(z-z.max(axis=1, keepdims=True))
            d = e / e.sum(axis=1, keepdims=True)
            d[np.arange(len(batch)), y[batch]] -= 1
            d /= len(batch)
            step += 1
            for i in [4, 2, 0]:
                h = inp[i//2]
                grad = (h.T @ d, d.sum(axis=0))
                if i:
                    d = (d @ weights[i].T) * (h > 0)
                for j, g in enumerate(grad, i):
                    m[j] = .9*m[j] + .1*g
                    v[j] = .999*v[j] + .001*g*g
                    weights[j] -= lr * (m[j]/(1-.9**step))/(np.sqrt(v[j]/(1-.999**step))+1e-8)
        print("epoch", epoch+1, flush=True)
    return [w.astype(float).round(6) for w in weights]


def evaluate(weights, split):
    seed = SEED + dict(holdout=1, stress=2, approach=4)[split]
    x, y = examples(120000, seed, stress=split == "stress", approach=split == "approach")
    prob = predict(x, weights)
    raw = prob.argmax(1)
    top = np.sort(prob, axis=1)
    accept = (top[:, 2] >= P["minConfidence"]) & (top[:, 2]-top[:, 1] >= P["minMargin"])
    pred = np.where(accept, raw, 0)
    positive = pred > 0
    return dict(n=len(y), rawAccuracy=round(float((raw == y).mean()), 6),
                precision=round(float((pred[positive] == y[positive]).mean()), 6),
                recall=round(float((positive & (pred == y)).sum() / (y != 0).sum()), 6),
                matrix=np.bincount(y*3+pred, minlength=9).reshape(3,3).tolist())


if __name__ == "__main__":
    prior = decisions()
    weights = train()
    metrics = {k:evaluate(weights, k) for k in ("holdout", "stress", "approach")}
    print(json.dumps([prior, metrics]), flush=True)
    model = dict(version=2, features=FEATURES+DERIVED, seed=SEED, trainingExamples=TRAIN_SIZE,
                 config=hashlib.sha256(json.dumps(LABELS,sort_keys=True).encode()).hexdigest(),
                 historical=prior, synthetic=metrics, layers=[dict(w=w.tolist(), b=b.tolist())
                    for w,b in zip(weights[::2],weights[1::2])])
    (DATA / "tia.model.json").write_text(json.dumps(model,separators=(',',':'))+"\n", encoding="utf8")
