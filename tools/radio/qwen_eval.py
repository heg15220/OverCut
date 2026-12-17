"""Contrast a radio turn's true timing context with another moment of the same GP."""
from collections import defaultdict
import torch

from qwen_data import samples
from qwen_train import FILE, load, encode, loss, evaluate as validation, batches


@torch.inference_mode()
def evaluate(checkpoint=FILE):
    groups = defaultdict(list)
    rows = samples()
    for prompt, answer, test in rows:
        if test and ", lap " in prompt:
            groups[prompt.split(", lap ")[0]].append((prompt, answer))
    pairs = []
    for group in groups.values():
        half = len(group) // 2
        for i, (prompt, answer) in enumerate(group):
            other = group[(i+half) % len(group)][0]
            if prompt != other:
                pairs.extend([(prompt, answer), (other, answer)])
    model, tok, _ = load(True, checkpoint)
    validation(model, batches(encode(tok, [(p, a) for p, a, test in rows if test])))
    inputs = encode(tok, pairs)
    for name in ("tuned", "base"):
        scores = []
        for i in range(0, len(inputs), 12):
            b = inputs[i:i+12]
            scores.extend(x.mean().item() for x in loss(model, b).split([len(a) for _, a in b]))
        hits = sum(a < b for a, b in zip(scores[::2], scores[1::2]))
        print(name, "favour actual context", hits, "/", len(scores)//2)
        for k, v in model.named_parameters():
            if v.requires_grad and k.endswith(".b"):
                v.zero_()


if __name__ == "__main__":
    import sys
    from qwen_rank import RANKED
    evaluate(RANKED if "--ranked" in sys.argv else FILE)
