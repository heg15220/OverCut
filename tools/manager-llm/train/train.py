"""LoRA of Qwen3.5-2B on the examples of states.mjs fill (GESTION-VIVA 11, step 8).

    E:/OverCut-ai/venv/Scripts/python.exe tools/manager-llm/train/train.py --data examples.jsonl --out E:/OverCut-ai/runs/trial [--steps 8]

Loss on the answer only, thinking off, no packing (the linear attention would mix examples). Batches of similar length,
at most --width tokens each, added up to 16 examples a step. Close whatever else uses the GPU.
"""
import argparse
import json
import math
import os
import random
import time

os.environ["USE_HUB_KERNELS"] = "NO"  # model.train() would otherwise fetch and run code from a hub repository

import torch
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("--data", required=True)
parser.add_argument("--out", required=True)
parser.add_argument("--base", default="E:/OverCut-ai/hf/Qwen3.5-2B")
parser.add_argument("--epochs", type=int, default=2)
parser.add_argument("--rate", type=float, default=1e-4)
parser.add_argument("--width", type=int, default=1024)
parser.add_argument("--steps", type=int, help="stop early: a test of the script")
args = parser.parse_args()
TARGETS = ["q_proj", "k_proj", "v_proj", "o_proj", "in_proj_qkv", "out_proj", "gate_proj", "up_proj", "down_proj"]
random.seed(7)
torch.manual_seed(7)
tok = AutoTokenizer.from_pretrained(args.base)
pad = tok.pad_token_id


def encode(row):
    prompt = tok.apply_chat_template(row["messages"], tokenize=False, add_generation_prompt=True, enable_thinking=False)
    x, y = tok(prompt, add_special_tokens=False).input_ids, tok(row["answer"] + "<|im_end|>", add_special_tokens=False).input_ids
    return {"ids": x + y, "from": len(x), "task": row["task"]}


rows = [json.loads(line) for line in open(args.data, encoding="utf8")]
data = {split: [encode(row) for row in rows if row["split"] == split] for split in ("train", "valid")}
long = [len(item["ids"]) for item in data["train"] if len(item["ids"]) > 1024]
data["train"] = [item for item in data["train"] if len(item["ids"]) <= 1024]
print({split: len(items) for split, items in data.items()}, "dropped for length", len(long), "tokens", sum(len(item["ids"]) for item in data["train"]), flush=True)


def batches(items, shuffle):
    order = sorted(items, key=lambda item: len(item["ids"]) + (random.random() * 24 if shuffle else 0))
    out, now = [], []
    for item in order:
        if now and len(item["ids"]) * (len(now) + 1) > args.width:
            out.append(now)
            now = []
        now.append(item)
    out.append(now)
    if shuffle:
        random.shuffle(out)
    return out


def loss_of(batch):
    """Sum of the loss over the answers and how many tokens they have. Padding goes on the right: nothing sees it."""
    width = max(len(item["ids"]) for item in batch)
    ids = torch.full((len(batch), width), pad)
    mask = torch.zeros_like(ids)
    labels = torch.full_like(ids, -100)
    for at, item in enumerate(batch):
        size = len(item["ids"])
        ids[at, :size] = torch.tensor(item["ids"])
        mask[at, :size] = 1
        labels[at, item["from"] : size] = ids[at, item["from"] : size]
    first = min(item["from"] for item in batch)
    logits = model(input_ids=ids.cuda(), attention_mask=mask.cuda(), logits_to_keep=width - first + 1).logits
    wanted = labels[:, first:].cuda()
    return torch.nn.functional.cross_entropy(logits[:, :-1].float().reshape(-1, logits.size(-1)), wanted.reshape(-1), ignore_index=-100, reduction="sum"), int((wanted != -100).sum())


def validate():
    model.eval()
    out = {}
    with torch.no_grad():
        for task in ("understand", "speak"):
            items = [item for item in data["valid"] if item["task"] == task]
            pairs = [loss_of(batch) for batch in batches(items, False)] if items else []
            out[task] = round(sum(loss.item() for loss, _ in pairs) / max(1, sum(count for _, count in pairs)), 4)
    model.train()
    return out


model = AutoModelForCausalLM.from_pretrained(args.base, dtype=torch.bfloat16).cuda()
model = get_peft_model(model, LoraConfig(r=32, lora_alpha=64, lora_dropout=0.05, target_modules=TARGETS))
model.gradient_checkpointing_enable()
model.enable_input_require_grads()
model.config.use_cache = False
model.train()
weights = [weight for weight in model.parameters() if weight.requires_grad]
adam = torch.optim.AdamW(weights, lr=args.rate, weight_decay=0.01)
plan = [batch for _ in range(args.epochs) for batch in batches(data["train"], True)]
groups, now = [], []
for batch in plan:
    now.append(batch)
    if sum(map(len, now)) >= 16:
        groups.append(now)
        now = []
if now:
    groups.append(now)
total = len(groups)
warm = max(1, round(0.03 * total))
print("steps", total, "validation before", validate(), flush=True)
started, seen, history = time.time(), 0, []
for step, group in enumerate(groups[: args.steps]):
    rate = args.rate * ((step + 1) / warm if step < warm else 0.5 * (1 + math.cos(math.pi * (step - warm) / max(1, total - warm))))
    for part in adam.param_groups:
        part["lr"] = rate
    size = sum(len(item["ids"]) - item["from"] for batch in group for item in batch)
    told = 0.0
    for batch in group:
        loss, _ = loss_of(batch)
        (loss / size).backward()
        told += loss.item() / size
        seen += sum(len(item["ids"]) for item in batch)
    torch.nn.utils.clip_grad_norm_(weights, 1.0)
    adam.step()
    adam.zero_grad(set_to_none=True)
    history.append(told)
    if step % 10 == 0 or step == total - 1:
        spent = time.time() - started
        print(f"step {step + 1}/{total} loss {sum(history[-10:]) / len(history[-10:]):.4f} {seen / spent:.0f} t/s left {spent / (step + 1) * (total - step - 1) / 60:.0f} min peak {torch.cuda.max_memory_allocated() / 1e9:.1f} GB", flush=True)
    if (step + 1) % max(1, total // 4) == 0:
        print("  validation", step + 1, validate(), flush=True)
        model.save_pretrained(args.out)
model.save_pretrained(args.out)
print("saved", args.out, round((time.time() - started) / 60), "min", flush=True)
