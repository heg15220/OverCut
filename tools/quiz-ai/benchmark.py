"""Compare local Hugging Face instruct models on identical F1 questions.

Scores are normalized over the valid answer tokens only. These are multiple
choice diagnostics, not the percentage of usable generated questions.
"""
import argparse
import gc
import hashlib
import json
import os
import time
from collections import defaultdict
from pathlib import Path

os.environ.update(USE_HUB_KERNELS="NO", HF_HUB_OFFLINE="1", TOKENIZERS_PARALLELISM="false")
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from quiz_data import LANGUAGES, LETTERS, ask, chat, choices, read, sample, short_answer, split, table_evidence
from metrics import answer_key, describe, observation


def load_model(base, adapter=None):
    tok = AutoTokenizer.from_pretrained(base, local_files_only=True)
    tok.padding_side = "left"
    if tok.pad_token_id is None:
        tok.pad_token_id = tok.eos_token_id
    model = AutoModelForCausalLM.from_pretrained(base, dtype=torch.bfloat16, local_files_only=True,
                                                 device_map={"": "cuda"})
    if adapter:
        from peft import PeftModel
        model = PeftModel.from_pretrained(model, str(adapter), is_trainable=False).merge_and_unload()
    model.eval()
    return tok, model


@torch.inference_mode()
def logits(tok, model, prompts, width, n=4):
    encoded = [tok.encode(letter, add_special_tokens=False) for letter in LETTERS[:n]]
    if not all(len(ids) == 1 for ids in encoded):
        raise ValueError(f"Not single-token answers: {encoded}")
    labels = torch.tensor([ids[0] for ids in encoded], device="cuda")
    outputs = []
    for i in range(0, len(prompts), width):
        inputs = tok(prompts[i:i+width], return_tensors="pt", padding=True,
                     add_special_tokens=False).to("cuda")
        result = model(**inputs, use_cache=False, logits_to_keep=1)
        outputs.extend(result.logits[:, -1].index_select(-1, labels).float().cpu().tolist())
    return outputs


@torch.inference_mode()
def free_recall(tok, model, rows, width, output):
    """Unconstrained greedy recall. There are no candidate answers in the prompt."""
    jobs = [(r["id"],lang,chat(tok,short_answer(lang,r[lang]["question"])),r[lang]["options"][0])
            for r in rows for lang in LANGUAGES]
    jobs.sort(key=lambda t:len(t[2]))
    correct = defaultdict(int)
    record = []
    for start in range(0,len(jobs),width):
        batch = jobs[start:start+width]
        inputs = tok([j[2] for j in batch],return_tensors="pt",padding=True,
                     add_special_tokens=False).to("cuda")
        generated = model.generate(**inputs,do_sample=False,num_beams=1,max_new_tokens=64,
                                   pad_token_id=tok.pad_token_id,use_cache=True)
        texts = tok.batch_decode(generated[:,inputs.input_ids.size(1):],skip_special_tokens=True)
        for (uid,lang,_,target),text in zip(batch,texts,strict=True):
            hit = answer_key(text)==answer_key(target)
            correct[lang] += int(hit)
            record.append([uid,lang,text,target,hit])
    output.write_text(json.dumps(record,ensure_ascii=False),encoding="utf-8")
    return {lang:dict(n=len(rows),hits=correct[lang],accuracy=round(correct[lang]/len(rows),4))
            for lang in LANGUAGES}


def evaluate(base, rows, width, adapter=None, tables=False, trace=None,
             rotations=(0,1,2,3), free=None):
    print("benchmark", base, flush=True)
    torch.cuda.reset_peak_memory_stats()
    tok, model = load_model(base, adapter)
    inputs = []
    row_ids = []
    for row in rows:
        start = len(inputs)
        for lang in LANGUAGES:
            sheet = table_evidence(row,lang) if tables else None
            for rotation in rotations:
                options, key, _ = choices(row, lang, rotation)
                kind = "history" if "facts" in row else "editorial"
                for evidence in (False, True):
                    prompt = ask(lang, row[lang], options, evidence)
                    group = ("grounded_" if evidence else "closed_") + lang
                    inputs.append((chat(tok, prompt), LETTERS.index(key), group, kind, rotation))
                if sheet:
                    prompt = ask(lang,dict(row[lang],explanation=sheet),options,grounded=True)
                    inputs.append((chat(tok,prompt),LETTERS.index(key),"table_"+lang,kind,rotation))
        row_ids.extend([row["id"]]*(len(inputs)-start))
    logits(tok, model, [inputs[0][0]], 1)
    start = time.monotonic()
    ordered = sorted(range(len(inputs)),key=lambda i:len(inputs[i][0]))
    scores = [None]*len(inputs)
    for i,score in zip(ordered,logits(tok, model, [inputs[i][0] for i in ordered], width),strict=True):
        scores[i] = score
    duration = time.monotonic() - start
    metrics = defaultdict(list)
    domains = defaultdict(list)
    observations = []
    for row_id, (_, correct, group, kind, rotation), values in zip(row_ids,inputs,scores,strict=True):
        record = observation(values,correct,rotation)
        metrics[group].append(record)
        domains[kind+"_"+group].append(record)
        if trace:
            observations.append([row_id,group,rotation,correct,values])
    if trace:
        trace.write_text(json.dumps(observations,separators=(",",":")),encoding="utf-8")
    result = {k:describe(v,rotations) for k,v in metrics.items()}
    return dict(model=Path(base).name, adapter=bool(adapter), measures=result,
                by_domain={k:describe(v,rotations) for k,v in domains.items()},
                free_recall=free_recall(tok,model,rows,min(width,12),free) if free else None,
                queries_per_second=round(len(scores)/duration, 1),
                peak_mib=round(torch.cuda.max_memory_allocated() / 2**20))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--models", nargs="+", required=True)
    p.add_argument("--input", required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--split", choices=("selection","test","dev","train"), default="selection")
    p.add_argument("--trace",type=Path,help="Single model only. Local per-question scores for paired analysis")
    p.add_argument("--free",type=Path,help="Also decode free answers with no options or evidence")
    p.add_argument("--rotations",type=int,choices=(2,4),default=4)
    p.add_argument("--n", type=int, default=128)
    p.add_argument("--batch", type=int, default=12)
    p.add_argument("--adapter")
    p.add_argument("--tables",action="store_true",help="Also answer from four independently shuffled observations")
    p.add_argument("--ids", type=Path, help="Reuse IDs in a previous benchmark JSON")
    a = p.parse_args()
    if (a.trace or a.free) and len(a.models)!=1:
        p.error("--trace/--free require a single model")
    rotations = (0,1,2,3) if a.rotations==4 else (0,2)
    candidates = (r for r in read(a.input) if split(r)==a.split)
    if a.ids:
        rows_by_id = {r["id"]:r for r in candidates}
        ids = json.loads(a.ids.read_text(encoding="utf-8"))["ids"]
        rows = [rows_by_id[key] for key in ids]
    else:
        rows = sample(candidates, a.n, 1950)
    if not rows:
        raise ValueError("Empty evaluation split")
    sample_hash = hashlib.sha256()
    for row in rows:
        sample_hash.update((json.dumps(row,sort_keys=True,ensure_ascii=False)+"\n").encode())
    report = {"split":a.split, "rotations":rotations, "gpu":torch.cuda.get_device_name(), "ids":[r["id"] for r in rows],
              "sample_sha256":sample_hash.hexdigest(),
              "input_sha256":hashlib.sha256(Path(a.input).read_bytes()).hexdigest(),
              "adapter_sha256":hashlib.sha256((Path(a.adapter)/"adapter_model.safetensors").read_bytes()).hexdigest()
                if a.adapter else None,
              "results":[]}
    for base in a.models:
        try:
            result = evaluate(base,rows,a.batch,a.adapter,a.tables,a.trace,rotations,a.free)
            print(result, flush=True)
            report["results"].append(result)
            a.out.write_text(json.dumps(report,indent=2), encoding="utf-8")
        except Exception:
            import traceback
            traceback.print_exc()
        gc.collect()
        torch.cuda.empty_cache()
    if len(report["results"]) != len(a.models):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
