"""Local causal fine tuning. Immutable backbone, low rank Q/V adapters, response-only loss."""
import argparse
import random
import time

import torch
from torch import nn
import torch.nn.functional as F
from safetensors.torch import load_file, save_file
from tokenizers import Tokenizer
from transformers import AutoModelForCausalLM
from qwen_data import CACHE, QWEN, REV, samples

SEED = 1988
FILE = CACHE / "radio.safetensors"


class Adapt(nn.Module):
    def __init__(self, base, rank=16):
        super().__init__()
        self.base = base
        self.a = nn.Parameter(torch.randn(rank, base.in_features, device="cuda") * 0.02)
        self.b = nn.Parameter(torch.zeros(base.out_features, rank, device="cuda"))

    def forward(self, x):
        return self.base(x) + 2 * F.linear(F.linear(x, self.a.to(x.dtype)), self.b.to(x.dtype))


def load(resume=False, checkpoint=FILE):
    torch.manual_seed(SEED)
    tok = Tokenizer.from_file(str(QWEN / "tokenizer.json"))
    model = AutoModelForCausalLM.from_pretrained(
        str(QWEN), dtype=torch.bfloat16, attn_implementation="sdpa", local_files_only=True
    ).cuda().eval().requires_grad_(False)
    for layer in model.model.layers[-8:]:
        attn = layer.self_attn
        attn.q_proj = Adapt(attn.q_proj)
        attn.v_proj = Adapt(attn.v_proj)
    params = {name: p for name, p in model.named_parameters() if p.requires_grad}
    if resume:
        state = load_file(checkpoint, device="cuda")
        assert state.keys() == params.keys()
        with torch.no_grad():
            for name, p in params.items():
                p.copy_(state[name])
    print("LoRA", sum(p.numel() for p in params.values()), torch.cuda.get_device_name())
    return model, tok, params


def encode(tok, pairs):
    prompts = tok.encode_batch([p for p, _ in pairs], add_special_tokens=False)
    answers = tok.encode_batch([a for _, a in pairs], add_special_tokens=False)
    return [(p.ids, a.ids + [tok.token_to_id("<|im_end|>")]) for p, a in zip(prompts, answers)]


def loss(model, batch):
    # Right padding is never visible to earlier causal predictions.
    length = max(len(p) + len(a) - 1 for p, a in batch)
    data, indices, targets = [], [], []
    for i, (p, a) in enumerate(batch):
        x = p + a[:-1]
        data.append(x + [151643] * (length - len(x)))
        indices.extend(range(i * length + len(p) - 1, i * length + len(x)))
        targets.extend(a)
    h = model.model(input_ids=torch.tensor(data, device="cuda"), use_cache=False).last_hidden_state
    logits = model.lm_head(h.flatten(0, 1)[torch.tensor(indices, device="cuda")])
    return F.cross_entropy(logits.float(), torch.tensor(targets, device="cuda"), reduction="none")


def batches(data, size=16):
    seq = sorted(data, key=lambda x: len(x[0])+len(x[1]))
    return [seq[i:i+size] for i in range(0, len(seq), size)]


@torch.no_grad()
def evaluate(model, groups):
    total = tokens = 0
    for b in groups:
        v = loss(model, b)
        total += v.sum().item()
        tokens += len(v)
    print("2025", tokens, "tokens NLL", round(total/tokens, 5), flush=True)


def train(timed_only=False):
    pairs = samples()
    model, tok, params = load(timed_only)
    train = batches(encode(tok, [(p, a) for p, a, test in pairs if not test and (not timed_only or ", lap " in p)]))
    test = batches(encode(tok, [(p, a) for p, a, flag in pairs if flag]))
    random.Random(SEED).shuffle(train)
    opt = torch.optim.AdamW(params.values(), lr=8e-5 if timed_only else 2e-4)
    evaluate(model, test)
    start = time.monotonic()
    for i, b in enumerate(train, 1):
        opt.zero_grad(set_to_none=True)
        value = loss(model, b).mean()
        value.backward()
        torch.nn.utils.clip_grad_norm_(params.values(), 1., error_if_nonfinite=True)
        opt.step()
        if i % 50 == 0 or i in (1, len(train)):
            print(i, "/", len(train), "NLL", round(value.item(), 3), round(time.monotonic()-start, 1), "s")
    save_file(params, str(FILE), metadata={"base": REV, "stage": "context" if timed_only else "domain"})
    evaluate(model, test)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--context", action="store_true")
    train(parser.parse_args().context)
