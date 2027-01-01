"""Run Qwen offline. Accept only verbatim verified greedy generations.

The proposed completion is the audited wording, key and EOS. Under a causal
mask the logit predicting token i cannot see token i or any later token.
Testing the whole proposal in one pass gives a greedy decode iff EVERY token
is the argmax. A single disagreement rejects the proposal as model-authored.
For such examples use the audited question and model-selected distractors.
"""
import argparse
import gc
import hashlib
import json
import random
import time
from pathlib import Path

import torch

from bank import check_sample, pack, shared_order
from benchmark import load_model, logits
from prepare import WORK, dump
from preference import assess, presentations
from quiz_data import LANGUAGES, ask, chat, choices, compose, distractors, pool, read, stable, table_evidence


def proposal(tok, row, lang):
    options, key, _ = choices(row,lang)
    prefix = chat(tok,compose(row,lang,options))
    src = tok.encode(prefix,add_special_tokens=False)
    dst = tok.encode(row[lang]["question"]+"\n"+key,add_special_tokens=False)
    return src, dst+[tok.eos_token_id]


@torch.inference_mode()
def verify(tok, model, pairs, batch):
    order = sorted(range(len(pairs)),key=lambda i:sum(map(len,pairs[i])))
    result = [False]*len(pairs)
    for start in range(0,len(order),batch):
        indexes = order[start:start+batch]
        group = [pairs[i] for i in indexes]
        width = max(len(src)+len(dst)-1 for src,dst in group)
        tokens = [src+dst[:-1] for src,dst in group]
        ids = torch.tensor([seq+[tok.pad_token_id]*(width-len(seq)) for seq in tokens],device="cuda")
        lengths = torch.tensor([len(seq) for seq in tokens],device="cuda")
        mask = torch.arange(width,device="cuda")[None,:] < lengths[:,None]
        states = model.model(input_ids=ids,attention_mask=mask.long(),use_cache=False).last_hidden_state
        slices = torch.cat([states[i,len(src)-1:len(src)+len(dst)-1] for i,(src,dst) in enumerate(group)])
        # Bounded projection memory even on a long article question.
        actual = torch.cat([model.lm_head(s).argmax(-1) for s in slices.split(256)]).tolist()
        offset = 0
        for index, (_, target) in zip(indexes,group):
            result[index] = actual[offset:offset+len(target)] == target
            offset += len(target)
    return result


@torch.inference_mode()
def crosscheck(tok, model, rows, folder, count):
    """Independent sequential greedy decoding check, including the stop token."""
    selected = check_sample(rows,count)
    eligible = {uid for uid,_ in selected}
    predictions = {p["id"]:p for path in folder.glob("batch-*.jsonl") for p in read(path) if p["id"] in eligible}
    cards = {r["id"]:pack(r,predictions[r["id"]]) for r in rows if r["id"] in eligible}
    checks = []
    for uid,lang in selected:
        row = cards[uid]
        src,target = proposal(tok,row,lang)
        flag = row[lang]["generated"]
        ids = torch.tensor([src],device="cuda")
        seq = model.generate(input_ids=ids,attention_mask=torch.ones_like(ids),
                             do_sample=False,num_beams=1,max_new_tokens=len(target),
                             pad_token_id=tok.pad_token_id,use_cache=True)
        direct = seq[0,len(src):].tolist()==target
        checks.append(dict(id=uid,lang=lang,causal=flag,sequential=direct))
    return {"trials":len(checks),"agree":sum(c["causal"]==c["sequential"] for c in checks),
            "accepted_by_both":sum(c["causal"] and c["sequential"] for c in checks),"checks":checks}


def rate(tok, model, poolings, batch):
    """Score only valid letters. Sort by length for efficient attention."""
    prompts = [chat(tok,prompt) for prompt in poolings]
    order = sorted(range(len(prompts)),key=lambda i:len(prompts[i]))
    predictions = logits(tok,model,[prompts[i] for i in order],batch,n=7)
    values = [None]*len(order)
    for i,score in zip(order,predictions):
        values[i] = score
    return values


def infer(tok, model, rows, batch):
    pairs = [(r,lang) for r in rows for lang in LANGUAGES]
    tests, permutations = [], []
    for row,lang in pairs:
        options = pool(row,lang)
        order = list(range(len(options)))
        random.Random(stable(row["id"]+"/rank")).shuffle(order)
        half = len(order)//2
        for perm in (order, order[half:]+order[:half]):
            tests.append(ask(lang,row[lang],[options[i] for i in perm]))
            permutations.append(perm)
    scores = rate(tok,model,tests,batch)
    decisions = [{"id":row["id"]} for row in rows]
    proximity = {}
    rank_tests = []
    for i,(row,lang) in enumerate(pairs):
        for turn in (0,1):
            task = distractors(row,lang,turn)
            if task:
                prompt,_,order = task
                rank_tests.append((i,prompt,order))
    for (i,_,order),values in zip(rank_tests,rate(tok,model,[p for i,p,o in rank_tests],batch),strict=True):
        nearest = proximity.setdefault(i,[0.]*len(order))
        for slot,column in enumerate(order):
            nearest[column] += values[slot]/2
    for i,(row,lang) in enumerate(pairs):
        options = pool(row,lang)
        confusion = [0.]*len(options)
        for j in (2*i,2*i+1):
            for slot,index in enumerate(permutations[j]):
                confusion[index] += scores[j][slot]/2
        decisions[i//2][lang] = {"confusion":confusion}
        if i in proximity:
            decisions[i//2][lang]["proximity"] = proximity[i]
    checks, proposals, sheets = [], [], []
    for row,decision in zip(rows,decisions,strict=True):
        picked = shared_order(row,decision)
        for lang in LANGUAGES:
            options = pool(row,lang)
            final = {**row, lang:{**row[lang], "options":[options[n] for n in picked]}}
            checks.extend(presentations(final,lang))
            if "observations" in row:
                final["observations"] = [row["observations"][n] for n in picked]
                table = table_evidence(final,lang)
                if table:
                    exercise = {**final,lang:{**final[lang],"explanation":table}}
                    sheets += [(len(proposals),p,key) for p,key in list(presentations(exercise,lang))[1::2]]
            proposals.append(proposal(tok,final,lang))
    exact = verify(tok,model,proposals,batch)
    grades = rate(tok,model,[p for p,key in checks],batch)
    for i,(_,lang) in enumerate(pairs):
        start = 4*i
        score, grounded = assess(grades[start:start+4],[key for _,key in checks[start:start+4]])
        decisions[i//2][lang].update(exact=exact[i],modelScore=score,supported_key=grounded)
    if sheets:
        graded = rate(tok,model,[p for _,p,_ in sheets],batch)
        for start in range(0,len(sheets),2):
            i = sheets[start][0]
            row,lang = pairs[i]
            outcome = decisions[i//2][lang]
            solved = sum(graded[j][:4].index(max(graded[j][:4]))==sheets[j][2] for j in (start,start+1))
            # Prefer evidence the model can independently disambiguate from
            # a field of real competitors in both answer positions.
            outcome["table_hits"] = solved
            outcome["modelScore"] = max(-1,round(outcome["modelScore"]-.15*(2-solved),5))
    return decisions


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def generate(args):
    if args.batch < 1 or args.chunk < 1 or args.check < 0:
        raise ValueError("Invalid batch, chunk or sample size")
    torch.set_num_threads(4)
    torch.cuda.set_per_process_memory_fraction(.76)
    rows = list(read(args.corpus))
    if args.n:
        rows = rows[:args.n]
    folder = args.decisions
    folder.mkdir(exist_ok=True,parents=True)
    manifest = {"model":Path(args.base).name,"adapter_sha256":sha(args.adapter/"adapter_model.safetensors"),
                "corpus_sha256":sha(args.corpus),"rows":len(rows),"chunk":args.chunk,
                "batch":args.batch,"method":"causal-argmax-v2+bilingual-peer-rank-v4+table-priority"}
    path = folder/"manifest.json"
    if path.exists() and json.loads(path.read_text(encoding="utf-8"))!=manifest:
        raise ValueError(f"Different weights or inputs. Use a fresh --decisions folder instead of {folder}")
    path.write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    tok,model = load_model(args.base,args.adapter)
    started,done = time.monotonic(),0
    for start in range(0,len(rows),args.chunk):
        group = rows[start:start+args.chunk]
        out = folder/f"batch-{start:07d}.jsonl"
        if out.exists():
            if [r["id"] for r in read(out)]!=[r["id"] for r in group]:
                raise ValueError(f"Invalid cached decision batch {out}")
            continue
        # A long article can exceed the normal token budget. Discard the
        # incomplete batch and retry with fewer simultaneous prompts.
        width = args.batch
        while True:
            try:
                records = infer(tok,model,group,width)
                break
            except torch.cuda.OutOfMemoryError:
                if width==1:
                    raise
                width = max(1,width//2)
            gc.collect()
            torch.cuda.empty_cache()
            print("Retry",start,"batch",width,flush=True)
        if width!=args.batch:
            for record in records:
                record["reduced_batch"] = width
        tmp = out.with_suffix(".tmp")
        dump(tmp,records)
        tmp.replace(out)
        done += len(group)
        elapsed = time.monotonic()-started
        exact = sum(r[l]["exact"] for r in records for l in LANGUAGES)
        print(f"{start+len(group)}/{len(rows)} exact {exact}/{2*len(group)} "
              f"{done/elapsed:.2f} records/s ETA {(len(rows)-start-len(group))*elapsed/done/60:.1f}min "
              f"peak {torch.cuda.max_memory_allocated()//2**20} MiB",flush=True)
    if args.check:
        audit = crosscheck(tok,model,rows,folder,args.check)
        (folder/"sequential.json").write_text(json.dumps(audit,indent=2),encoding="utf-8")
        print("Autoregressive comparison",{k:v for k,v in audit.items() if k!="checks"},flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base",required=True)
    p.add_argument("--adapter",type=Path,required=True)
    p.add_argument("--corpus",type=Path,default=WORK/"all.jsonl")
    p.add_argument("--decisions",type=Path,default=WORK/"decisions")
    p.add_argument("--batch",type=int,default=24)
    p.add_argument("--chunk",type=int,default=256)
    p.add_argument("--check",type=int,default=16)
    p.add_argument("--n",type=int)
    generate(p.parse_args())
