"""RF-SIM-09/10, RNF-05/07. Exercise the shipped JS decision on unseen synthetic scenarios."""
import hashlib
import json
import subprocess
import numpy as np
from train import ROOT, DATA, CONFIG, SEED, FEATURES, DERIVED, examples

MODEL = json.loads((DATA / "tia.model.json").read_bytes())
if MODEL["config"] != hashlib.sha256(json.dumps(CONFIG, sort_keys=True).encode()).hexdigest():
    raise ValueError("Re-train after changing the policy")
if MODEL["features"] != FEATURES + DERIVED:
    raise ValueError("Incompatible feature order")

# Pass the raw observations only. The game must build its own derived features,
# score them and apply its corroboration, thresholds and season checks.
RUN = r"""
const fs = require('node:fs');
const base = './overcut/frontend/src/modules/overcutManager/';
require('./overcut/frontend/node_modules/sucrase/register');
const {reviewCase} = require(base+'engine/tia');
const {rulesFor, raceBalance} = require(base+'engine/rules');
const {simulation:p} = require(base+'data/balance/tia.json');
const bytes = fs.readFileSync(0);
const input = new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
const rules = [rulesFor(2024),rulesFor(2025)];
const out = Buffer.alloc(input.length / 14);
for (let i=0; i<input.length; i+=14) {
  const x = input.subarray(i,i+14);
  const cause = {contact:true, gap:x[0], closure:x[1]*p.closureScaleMs,
    inwardA:x[2]*p.lateralScaleMs, inwardB:x[3]*p.lateralScaleMs,
    overlap:x[13]?x[4]:null, line:x[13]?(x[5]?'inside':'outside'):null,
    late:x[6], locked:x[7], block:x[8], crowd:x[9], wet:x[10], opening:x[11]};
  const r = reviewCase({offence:'collision',cause}, rules[x[12]],raceBalance.penalties.offences.collision);
  out[i/14] = !r.type ? 0 : r.defender ? 2 : 1;
}
process.stdout.write(out);
"""

for i, split in enumerate(("holdout", "stress", "approach")):
    x, y = examples(120000, SEED + 100 + i, stress=i == 1, approach=i == 2)
    raw = subprocess.run(["node", "-e", RUN], cwd=ROOT, input=x[:, :len(FEATURES)].tobytes(),
                         stdout=subprocess.PIPE, check=True).stdout
    pred = np.frombuffer(raw, dtype=np.uint8)
    if len(pred) != len(y) or np.any(pred > 2):
        raise ValueError("Invalid runtime output")
    positive = pred > 0
    correct = (pred == y) & positive
    print(json.dumps(dict(split=split, n=len(y), precision=round(float(correct.sum()/positive.sum()), 6),
                          recall=round(float(correct.sum()/(y > 0).sum()), 6),
                          matrix=np.bincount(y*3+pred, minlength=9).reshape(3,3).tolist())))
