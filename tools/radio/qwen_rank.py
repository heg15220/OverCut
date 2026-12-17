"""Learn from same-race hard negatives. Keep the likelihood loss on correct turns."""
from collections import defaultdict
import random

import torch
import torch.nn.functional as F
from safetensors.torch import save_file

from qwen_data import CACHE, REV, samples
from qwen_train import SEED, load, encode, loss

RANKED = CACHE / "radio-ranked.safetensors"


def train():
    rows = samples()
    rng = random.Random(SEED)
    by_race = defaultdict(list)
    for prompt, answer, test in rows:
        if not test and ", lap " in prompt:
            by_race[prompt.split(", lap ")[0]].append((prompt, answer))
    pairs = []
    for group in by_race.values():
        for prompt, answer in group:
            other = [p for p, _ in group if prompt != p]
            if other:
                pairs.extend([(prompt, answer), (rng.choice(other), answer)])
    print(len(pairs)//2, "training pairs")
    model, tok, params = load(True)
    opt = torch.optim.AdamW(params.values(), lr=4e-5)
    tokens = encode(tok, pairs)
    pairs = [tokens[i:i+2] for i in range(0, len(tokens), 2)]
    pairs.sort(key=lambda pair: max(len(p)+len(a) for p, a in pair))
    batches = [pairs[i:i+8] for i in range(0, len(pairs), 8)]
    rng.shuffle(batches)
    hits = count = 0
    for i, batch in enumerate(batches, 1):
        opt.zero_grad(set_to_none=True)
        b = [item for pair in batch for item in pair]
        terms = loss(model, b).split([len(a) for _, a in b])
        scores = torch.stack([x.mean() for x in terms]).view(-1, 2)
        correct, wrong = scores.unbind(1)
        objective = correct.mean() + 0.25 * F.softplus(6 * (correct - wrong)).mean()
        objective.backward()
        torch.nn.utils.clip_grad_norm_(params.values(), 1., error_if_nonfinite=True)
        opt.step()
        hits += (correct < wrong).sum().item()
        count += len(batch)
        if i % 100 == 0 or i == len(batches):
            print(i, "running train pairs", hits, "/", count)
    save_file(params, str(RANKED), metadata={"base": REV, "stage": "paired"})


if __name__ == "__main__":
    train()
