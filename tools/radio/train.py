"""Train the radio intent network. RF-CMD-03, RF-SIM-09..15, RNF-05/07/08."""
from pathlib import Path
import base64
import collections
import hashlib
import json
import re

import numpy as np
import onnxruntime as rt
from tokenizers import Tokenizer

HERE = Path(__file__).resolve().parent
CACHE = HERE.parent / "assets/.cache/radio-ai"
TARGET = HERE.parents[1] / "overcut/frontend/src/modules/overcutManager/data"
HASHES = {
    "model.onnx": "7b411e18f5974428b388be5667cf76d57c2a52968e1d6b0153a30a8ccfb34204",
    "tokenizer.json": "a9576e4dadfe7f78f071a1c00ba6902cc83ec6ed7e9b590ee974950bd4d54393",
    "bge.onnx": "c9729cc84cbd0e9fecc759505d2be65916c9fe05222d7ea26c65fcb3382af38d",
    "bge-tokenizer.json": "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66",
    "messages.jsonl": "49abb4de7f1917977472e227508a861d9f862191e5a0336bae5beadd16e5aca4",
    "races.jsonl": "e950c1160962227ad97669f3d58e058280679ab582f39e8b7322c64ad5c2b054",
}

# Weak supervision. The first specific signal takes precedence over acknowledgements.
LABELS = {
    "alarm": r"contact|hit|damage\w*|crash\w*|wall|puncture|broken|broke|wreck\w*|are you (?:ok\w*|alright)|i.m (?:okay|fine)|lost the car|spun",
    "frustration": r"penalt\w*|ridiculous|unfair|stupid|unbelievable|joke|illegal|pushed me|forced me|track limits|stewards|investigation|dangerous|what the hell",
    "caution": r"yellow\w*|safety car|virtual|vsc|red flag\w*|debris|double waved|delta|slow down|green flag",
    "visibility": r"rain\w*|wet\w*|water|dry\w*|slippery|spray|visibility|aquaplan\w*|inters|intermediate\w*",
    "grip": r"t[yi]res?|grip|graining|degradation|understeer\w*|oversteer\w*|vibration\w*|traction|blister\w*|balance",
    "plan": r"box\w*|pit\w*|plan|strategy|undercut|overcut|stay out|staying out|stop\w*|window|longer|extend",
    "fight": r"defend\w*|attack\w*|fighting|battle|pass\w*|overtak\w*|behind|closing|alongside|drs|pressure|catch\w*",
    "joy": r"win\w*|won|victory|podium|champion\w*|amazing|fantastic|incredible|awesome|brilliant|beautiful|congrat\w*|yes yes|woo\w*",
    "thanks": r"thank\w*|great job|well done|good job|proud|nice work|excellent job|great work",
    "focus": r"push\w*|pace|lap\w*|target|time|speed|gap|sector\w*|fast\w*|position\w*|p\d+",
    "copy": r"copy|understood|roger|confirm\w*|okay|ok|affirm|got it|received",
}


def dataset():
    unique = {}
    for file, field in [("messages", "transcript"), ("races", "transcription")]:
        for line in (CACHE / (file + ".jsonl")).read_text("utf8").splitlines():
            row = json.loads(line)
            text = " ".join((row[field] or "").split())
            key = re.sub(r"\W+", " ", text.lower()).strip()
            if len(key.split()) < 2:
                continue
            label = next((i for i, pattern in enumerate(LABELS.values())
                          if re.search(r"\b(?:" + pattern + r")\b", text.lower())), None)
            if label is not None:
                unique.setdefault(key, (text, label, row["race_id"], row.get("state") if row.get("speaker") == "driver" else None))
    texts, labels, races, moods = zip(*unique.values())
    driver = [bool(m) for m in moods]
    test = np.array([race.startswith(("2024_", "2025_")) for race in races])
    print("Races", len(set(races)), "reserved", len(set(np.array(races)[test])),
          "driver tagged", sum(driver), "labels", collections.Counter(labels), flush=True)
    return list(texts), np.array(labels), test, np.array(driver), np.array(moods)


def encode(texts, bge):
    name = "bge" if bge else "model"
    key = hashlib.sha256("\n".join(texts).encode()).hexdigest()[:20]
    path = CACHE / f"{name}-{key}.npy"
    if path.exists():
        return np.load(path)
    tokenizer = Tokenizer.from_file(str(CACHE / ("bge-tokenizer.json" if bge else "tokenizer.json")))
    tokenizer.enable_padding()
    tokenizer.enable_truncation(max_length=80)
    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 6
    session = rt.InferenceSession(str(CACHE / (name + ".onnx")), opts, providers=["CPUExecutionProvider"])
    ids = sorted(range(len(texts)), key=lambda i: len(texts[i]))
    vectors = np.empty((len(texts), 768 if bge else 384), dtype=np.float32)
    for start in range(0, len(ids), 32):
        rows = ids[start:start+32]
        batch = tokenizer.encode_batch([texts[i] for i in rows])
        inputs = {k: np.array([getattr(item, attr) for item in batch], dtype=np.int64)
                  for k, attr in [("input_ids", "ids"), ("attention_mask", "attention_mask"),
                                  ("token_type_ids", "type_ids")]}
        h = session.run(None, inputs)[0]
        v = h[:, 0] if bge else (h * inputs["attention_mask"][:, :, None]).sum(1)
        vectors[rows] = v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-8)
        if start % 1600 == 0:
            print(name, start, len(ids), flush=True)
    np.save(path, vectors)
    return vectors


def fit(x, y, driver):
    rng = np.random.default_rng(1976)
    mean = x.mean(axis=0)
    x = x - mean
    dim, width, n = x.shape[1], 192, len(LABELS)
    params = [rng.normal(0, .1, (dim, width)), np.zeros(width),
              rng.normal(0, .08, (width, n)), np.zeros(n)]
    w, b, v, c = params
    weights = (len(y) / (n * np.bincount(y))) ** .6
    m, s = [np.zeros_like(p) for p in params], [np.zeros_like(p) for p in params]
    step = 0
    for epoch in range(15):
        order = rng.permutation(len(y))
        for start in range(0, len(y), 96):
            step += 1
            idx = order[start:start+96]
            batch = x[idx]
            h = np.tanh(batch @ w + b)
            logits = h @ v + c
            p = np.exp(logits - logits.max(1, keepdims=True))
            grad = p / p.sum(axis=1, keepdims=True) - np.eye(n)[y[idx]]
            grad *= (weights[y[idx]] * (1 + driver[idx]))[:, None] / len(idx)
            dh = (grad @ v.T) * (1 - h*h)
            for i, g in enumerate([batch.T @ dh, dh.sum(0), h.T @ grad, grad.sum(0)]):
                m[i] = .9*m[i] + .1*g
                s[i] = .999*s[i] + .001*g*g
                params[i] -= .004 * (m[i]/(1-.9**step)) / (np.sqrt(s[i]/(1-.999**step)) + 1e-8)
    return mean, w, b, v, c


def quant(a):
    unit = float(abs(a).max()) / 127
    return {"scale": unit, "bytes": base64.b64encode(np.rint(a / unit).astype(np.int8).tobytes()).decode()}


def dequant(q):
    return np.frombuffer(base64.b64decode(q["bytes"]), dtype=np.int8) * q["scale"]


def train():
    for name, digest in HASHES.items():
        if hashlib.sha256((CACHE/name).read_bytes()).hexdigest() != digest:
            raise ValueError(name)
    texts, y, test, driver, moods = dataset()
    # Estimate vocal affect given intent, with add-one smoothing for rare combinations.
    affect = {}
    for mood in ("Calm", "Energised", "Fatigued", "Stressed"):
        counts = np.bincount(y[~test & (moods == mood)], minlength=len(LABELS))
        total = np.bincount(y[~test & driver], minlength=len(LABELS))
        affect[mood] = ((counts + 1)/(total + 4)).round(6).tolist()
    (CACHE/"affect.json").write_text(json.dumps(affect), "utf8")
    for bge in [False, True]:
        x = encode(texts, bge)
        mean, w, b, v, c = fit(x[~test], y[~test], driver[~test])
        np.savez(CACHE / ("bge.npz" if bge else "mini.npz"), mean=mean, w=w, b=b, v=v, c=c)
        w, v = [dequant(quant(a)).reshape(a.shape) for a in (w, v)]
        pred = (np.tanh((x[test] - mean) @ w + b) @ v + c).argmax(1)
        truth = y[test]
        f1 = [2*((truth == i) & (pred == i)).sum()/((truth == i).sum()+(pred == i).sum())
              for i in range(len(LABELS))]
        print("BGE", bge, "train", (~test).sum(), "test", test.sum(), "acc", (pred == truth).mean(),
              "macro F1", np.mean(f1), "per label", np.round(f1, 3), flush=True)


if __name__ == "__main__":
    train()
