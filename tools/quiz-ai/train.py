"""Supervised LoRA for the OverCut F1 quiz. Requires a local Qwen3 checkpoint."""
import argparse
from collections import Counter
import hashlib
import json
import math
import os
from pathlib import Path
import random
import time

os.environ.update(USE_HUB_KERNELS="NO", HF_HUB_OFFLINE="1", TOKENIZERS_PARALLELISM="false")
import torch
from peft import LoraConfig, PeftModel, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer
from download import MODELS
from quiz_data import LANGUAGES, chat, read, sample, split, tasks


def encode(tokenizer, rows, separate_domains=False):
    # Process in chunks to keep the Python tokenizer objects short-lived.
    data = []
    repeats = Counter()
    for start in range(0,len(rows),256):
        items = []
        for row in rows[start:start+256]:
            seen = repeats[row["id"]]
            repeats[row["id"]] += 1
            prefix = ("history/" if "facts" in row else "editorial/") if separate_domains else ""
            items.extend((prefix+kind,chat(tokenizer,prompt),reply) for lang in LANGUAGES
                         for kind,prompt,reply in tasks(row,lang,seen,validation=separate_domains))
        sources = tokenizer([i[1] for i in items], add_special_tokens=False).input_ids
        targets = tokenizer([i[2] for i in items], add_special_tokens=False).input_ids
        for (kind,_,_), src, dst in zip(items,sources,targets):
            # Input ends at last content token, prediction ends at end-of-turn.
            data.append((kind, src + dst, len(src)-1, dst + [tokenizer.eos_token_id]))
    return data


def make_plan(data, width, batch_size, epochs, seed):
    rng = random.Random(seed)
    plan = []
    for _ in range(epochs):
        order = sorted(range(len(data)),key=lambda i:len(data[i][1])+rng.randint(0,8))
        batches, batch, largest = [], [], 0
        for i in order:
            n = len(data[i][1])
            if n > width:
                raise ValueError(f"{n} tokens; increase --width")
            if batch and ((len(batch)+1)*max(largest,n)>width or len(batch)>=batch_size):
                batches.append(batch)
                batch, largest = [], 0
            largest = max(largest,n)
            batch.append(i)
        if batch:
            batches.append(batch)
        rng.shuffle(batches)
        step, count = [], 0
        for batch in batches:
            step.append(batch)
            count += len(batch)
            if count >= batch_size:
                plan.append(step)
                step, count = [], 0
        if step:
            plan.append(step)
    return plan


def objective_weight(kind, target):
    # Short factual answers have few target tokens, while the output of the
    # authoring task can span a paragraph. Keep retrieval influential.
    return math.sqrt(len(target)) * (2 if kind.endswith("short") else 1)


@torch.autocast(device_type="cuda", dtype=torch.bfloat16)
def loss_for(model, items, pad):
    width = max(len(item[1]) for item in items)
    ids = torch.tensor([src+[pad]*(width-len(src)) for _,src,_,_ in items],device="cuda")
    lengths = torch.tensor([len(src) for _,src,_,_ in items],device="cuda")
    keep = torch.arange(width,device="cuda")[None,:] < lengths[:,None]
    # Avoid allocating the full sequence × vocabulary matrix or backpropagating
    # context tokens. No examples are packed across causal attention boundaries.
    base = model.get_base_model()
    states = base.model(input_ids=ids, attention_mask=keep.long(), use_cache=False).last_hidden_state
    hidden = torch.cat([states[i,offset:len(src)] for i,(_,src,offset,_) in enumerate(items)])
    wanted = torch.tensor([t for _,_,_,dst in items for t in dst],device="cuda")
    logits = base.lm_head(hidden)
    scores = torch.nn.functional.cross_entropy(logits.float(),wanted,reduction="none")
    # Give a short MC key weight without letting tiny examples dominate language.
    weights = torch.tensor([objective_weight(kind,dst) / len(dst) for kind,_,_,dst in items
                            for _ in dst],device="cuda")
    return (scores * weights).sum(), scores.detach(), (logits.detach().argmax(1)==wanted)


@torch.no_grad()
def validate(model, data, width, pad):
    model.eval()
    totals = {}
    for step in make_plan(data,width,32,1,0):
        for indexes in step:
            batch = [data[i] for i in indexes]
            _, losses, match = loss_for(model,batch,pad)
            losses, match = losses.tolist(), match.tolist()
            start = 0
            for kind, _, _, dst in batch:
                m = totals.setdefault(kind, Counter())
                end = start+len(dst)
                m.update(n=1,tokens=len(dst),ce=sum(losses[start:end]),exact=int(all(match[start:end])),
                         key=int(match[end-2] if kind.endswith("write") else match[start]))
                start = end
    model.train()
    return {k:dict(n=v["n"],loss=round(v["ce"]/v["tokens"],4),greedy_exact=round(v["exact"]/v["n"],4),
                   **({"key_with_prefix":round(v["key"]/v["n"],4)} if not k.endswith(("recall","short")) else {}))
            for k,v in totals.items()}


def train(args):
    torch.manual_seed(args.seed)
    random.seed(args.seed)
    torch.set_num_threads(4)
    if not torch.cuda.is_available():
        raise RuntimeError("Training requires CUDA")
    # Leave room for the Windows desktop rather than paging activations to RAM.
    torch.cuda.set_per_process_memory_fraction(args.memory_fraction)
    if not args.revision:
        args.revision = MODELS[Path(args.base).name]["revision"]
    args.out.mkdir(exist_ok=True,parents=True)
    records = [row for file in args.input for row in read(file)]
    dev = sample([row for row in records if split(row)=="dev" and "facts" in row],args.dev,args.seed)
    dev += [row for row in records if split(row)=="dev" and "facts" not in row]
    rows = [row for row in records if split(row)=="train"]
    if args.take:
        rows = sample(rows,args.take,args.seed)
    if not rows or not dev:
        raise ValueError("Missing training or validation data")
    if len({r["id"] for r in rows})!=len(rows):
        raise ValueError("Duplicate training ID")
    unique_count = len(rows)
    rows += [row for row in rows if "facts" not in row] * (args.editorial_weight-1)
    tok = AutoTokenizer.from_pretrained(args.base,local_files_only=True)
    if tok.eos_token_id is None:
        raise ValueError("Missing end token")
    print("Encoding",len(rows),len(dev),flush=True)
    data = encode(tok,rows)
    valid = encode(tok,dev,separate_domains=True)
    plan = make_plan(data,args.width,args.batch,args.epochs,args.seed)
    if args.steps:
        plan = plan[:args.steps]
    digest = hashlib.sha256()
    for row in rows:
        digest.update((json.dumps(row,sort_keys=True,ensure_ascii=False)+"\n").encode())
    task_hash = hashlib.sha256(Path(__file__).with_name("quiz_data.py").read_bytes()).hexdigest()
    summary = {"base":Path(args.base).name,"revision":args.revision,"task_sha256":task_hash,
               "training_sha256":hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
               "inputs_sha256":{file.name:hashlib.sha256(file.read_bytes()).hexdigest() for file in args.input},
               "data_sha256":digest.hexdigest(),"unique_facts":unique_count,
               "editorial_facts":sum("facts" not in r for r in rows[:unique_count]),"validation_rows":len(dev),
               "gpu":torch.cuda.get_device_name(),"seed":args.seed,
               "rank":args.rank,"batch":args.batch,"width":args.width,"lr":args.lr,"epochs":args.epochs,
               "editorial_weight":args.editorial_weight,"base_adapter":Path(args.adapter).name if args.adapter and not args.resume else None,
               "planned_steps":len(plan),"examples":len(data),"tokens":sum(len(r[1]) for r in data),
               "supervised_tokens":sum(len(r[3]) for r in data),"by_task":dict(Counter(r[0] for r in data))}
    print(summary,flush=True)
    base = AutoModelForCausalLM.from_pretrained(args.base,dtype=torch.bfloat16,local_files_only=True,
                                                 device_map={"":"cuda"})
    base.config.use_cache = False
    if args.adapter:
        model = PeftModel.from_pretrained(base,str(args.adapter),is_trainable=True)
    else:
        targets = ["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]
        if any(name.endswith(".in_proj_qkv") for name,_ in base.named_modules()):
            targets += ["in_proj_qkv","out_proj","in_proj_z"]
        config = LoraConfig(r=args.rank,lora_alpha=2*args.rank,lora_dropout=0.0,task_type="CAUSAL_LM",
                            target_modules=targets)
        model = get_peft_model(base,config)
    if args.checkpointing:
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant":False})
        model.enable_input_require_grads()
    weights = [w for w in model.parameters() if w.requires_grad]
    summary["trainable_parameters"] = sum(w.numel() for w in weights)
    model.print_trainable_parameters()
    optimizer = torch.optim.AdamW(weights,lr=args.lr,weight_decay=0.01,fused=True)
    resume_at, seen, examples = 0,0,0
    history = []
    if args.resume:
        state = torch.load(args.resume/"optimizer.pt",map_location="cpu",weights_only=True)
        for key in ("base","revision","data_sha256","task_sha256","training_sha256","seed","batch","width","epochs",
                    "lr","rank","planned_steps"):
            if state["summary"][key] != summary[key]:
                raise ValueError(f"Cannot resume with different {key}")
        optimizer.load_state_dict(state["optimizer"])
        summary["base_adapter"] = state["summary"]["base_adapter"]
        resume_at,seen,examples = state["step"],state["seen"],state["examples"]
        history = state["history"]
    total = len(plan)
    warm = min(90,max(1,round(total*0.04)))
    pad = tok.pad_token_id if tok.pad_token_id is not None else tok.eos_token_id
    if not args.resume:
        history.append(dict(step=0,dev=validate(model,valid,args.width,pad)))
        print("initial",history[-1],flush=True)
    model.train()
    started = time.monotonic()
    initial_seen = seen
    running = []
    for step in range(resume_at,total):
        scale = (step+1)/warm if step<warm else 0.1+0.9*0.5*(1+math.cos(math.pi*(step-warm)/max(1,total-warm)))
        for g in optimizer.param_groups:
            g["lr"] = scale*args.lr
        weight = sum(objective_weight(data[i][0],data[i][3]) for b in plan[step] for i in b)
        step_loss = 0
        for batch in plan[step]:
            items = [data[i] for i in batch]
            loss, _, _ = loss_for(model,items,pad)
            (loss/weight).backward()
            step_loss += loss.detach()/weight
            seen += sum(len(r[1]) for r in items)
            examples += len(items)
        grad = torch.nn.utils.clip_grad_norm_(weights,1.0,error_if_nonfinite=True)
        optimizer.step()
        optimizer.zero_grad(set_to_none=True)
        running.append(step_loss.item())
        if step%10==0 or step+1==total:
            elapsed = time.monotonic()-started
            print(f"{step+1}/{total} loss {sum(running)/len(running):.4f} norm {grad.item():.2f} "
                  f"{(seen-initial_seen)/elapsed:.0f} tok/s {torch.cuda.max_memory_allocated()//2**20} MiB "
                  f"ETA {elapsed*(total-step-1)/(step+1-resume_at)/60:.1f} min",flush=True)
            running = []
        if (step+1)%args.save_every == 0 or step+1==total:
            entry = dict(step=step+1,seen=seen,examples=examples,dev=validate(model,valid,args.width,pad))
            history.append(entry)
            print("validation",entry,flush=True)
            folder = args.out/("final" if step+1==total else f"checkpoint-{((step+1)//args.save_every)%2}")
            model.save_pretrained(folder,save_embedding_layers=False)
            if step+1!=total:
                torch.save(dict(summary=summary,step=step+1,seen=seen,examples=examples,
                                optimizer=optimizer.state_dict(),history=history),folder/"optimizer.pt")
            (args.out/"progress.json").write_text(json.dumps({**summary,"history":history},indent=2),encoding="utf-8")
    print("Done",args.out,flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base",required=True)
    p.add_argument("--revision",help="Defaults to the selected model's pinned revision")
    p.add_argument("--input",type=Path,nargs="+",required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--adapter",type=Path)
    p.add_argument("--resume",type=Path)
    p.add_argument("--width",type=int,default=1536)
    p.add_argument("--memory-fraction",type=float,default=0.76)
    p.add_argument("--batch",type=int,default=32)
    p.add_argument("--seed",type=int,default=31415)
    p.add_argument("--rank",type=int,default=16)
    p.add_argument("--lr",type=float,default=1e-4)
    p.add_argument("--epochs",type=int,default=1)
    p.add_argument("--take",type=int)
    p.add_argument("--steps",type=int)
    p.add_argument("--dev",type=int,default=64)
    p.add_argument("--editorial-weight",type=int,choices=range(1,9),default=8)
    p.add_argument("--save-every",type=int,default=250)
    p.add_argument("--checkpointing",action=argparse.BooleanOptionalAction,default=True)
    args = p.parse_args()
    if args.resume:
        args.adapter = args.resume
    train(args)
