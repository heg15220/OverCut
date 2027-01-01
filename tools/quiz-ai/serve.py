"""Optional local Qwen question selection for OverCut. No free-text endpoint."""
import argparse
import gzip
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
import time

from bank import BANK
from quiz_data import LANGUAGES, chat, choices, compose
from preference import assess, presentations


def load_bank(path):
    digest = hashlib.sha256()
    rows = {}
    with gzip.open(path,"rb") as file:
        for raw in file:
            digest.update(raw)
            row = json.loads(raw)
            if row["id"] in rows:
                raise ValueError(f"Duplicate bank ID {row['id']}")
            rows[row["id"]] = row
    if not rows:
        raise ValueError("Empty question bank")
    return digest.hexdigest(), rows


def author_prompt(row, lang):
    """Only factual context and shuffled choices enter the authoring prompt."""
    options, key, _ = choices(row,lang)
    return compose(row,lang,options), key


def verified_wording(completion, row, lang, key):
    # No paraphrase, altered number, answer hint or unexpected suffix can
    # reach players. The key must match this specific permutation as well.
    question, _, predicted = completion.rpartition("\n")
    return question if predicted==key and question==row[lang]["question"] else None


class Selector:
    def __init__(self, base, adapter, path, write=True):
        from benchmark import load_model, logits
        self.revision,self.rows = load_bank(path)
        if any(len(row[l]["options"])!=4 for row in self.rows.values() for l in LANGUAGES):
            raise ValueError("GPU reranking expects the final calibrated bank")
        self.tok,self.model = load_model(base,adapter)
        self.logits = logits
        self.write = write and bool(adapter)

    def author(self, row, lang):
        """Decode directly from evidence. Use the reviewed bank on any mismatch."""
        import torch
        prompt,key = author_prompt(row,lang)
        inputs = self.tok(chat(self.tok,prompt),return_tensors="pt",add_special_tokens=False).to("cuda")
        # Try only completions accepted in the offline batch. The live GPU
        # can round differently. Verify the entire sequence again, including EOS.
        with torch.inference_mode():
            generated = self.model.generate(**inputs,do_sample=False,num_beams=1,
                max_new_tokens=96,pad_token_id=self.tok.pad_token_id,use_cache=True)
        new = generated[0,inputs.input_ids.shape[1]:].tolist()
        if not new or new[-1]!=self.tok.eos_token_id:
            return None
        return verified_wording(self.tok.decode(new[:-1],clean_up_tokenization_spaces=False),row,lang,key)

    def choose(self, ids, lang):
        prompts,keys = [],[]
        for key in ids:
            row = self.rows[key]
            for prompt,slot in presentations(row,lang,range(4)):
                prompts.append(chat(self.tok,prompt))
                keys.append(slot)
        scores = self.logits(self.tok,self.model,prompts,16)
        # Retain the offline table-reading signal alongside the four live rotations.
        ranking = [.75*assess(scores[i:i+8],keys[i:i+8])[0]+.25*self.rows[ids[i//8]][lang]["modelScore"]
                   for i in range(0,len(keys),8)]
        key = ids[ranking.index(max(ranking))]
        selected = {"id":key}
        row = self.rows[key]
        if self.write and row[lang]["generated"] and ("facts" in row or not row.get("family")):
            question = self.author(row,lang)
            if question:
                selected["wording"] = question
        return selected


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except ConnectionError:
            self.log_message("client left before local inference finished")

    def do_GET(self):
        if self.path!="/health":
            return self.send_error(404)
        return self.send_json(200,{"revision":self.server.selector.revision,"ready":True,
                                   "requests":self.server.completed,"backend":self.server.backend,
                                   "questions":len(self.server.selector.rows),
                                   "written":self.server.written,"adapter":self.server.adapter})

    def do_POST(self):
        if self.path!="/pick" or self.headers.get_content_type()!="application/json":
            return self.send_error(404)
        selector = self.server.selector
        try:
            self.connection.settimeout(2)
            size = int(self.headers.get("Content-Length","0"))
            if not 0<size<=2048:
                return self.send_error(400)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data,dict) or data.keys()!={"revision","ids","lang"}:
                return self.send_error(400)
            if data["revision"]!=selector.revision:
                return self.send_error(409)
            ids,lang = data["ids"],data["lang"]
            if (not isinstance(ids,list) or not 1<=len(ids)<=4 or lang not in LANGUAGES
                    or len(ids)!=len(set(ids)) or any(key not in selector.rows for key in ids)):
                return self.send_error(400)
        except (ValueError,TypeError,KeyError,TimeoutError):
            return self.send_error(400)
        if not self.server.inference.acquire(blocking=False):
            return self.send_error(429)
        try:
            started = time.monotonic()
            try:
                selected = selector.choose(ids,lang)
            except (OSError,ValueError,TypeError,KeyError,RuntimeError) as err:
                self.log_error("local inference error: %s",type(err).__name__)
                return self.send_error(503)
            self.server.completed += 1
            self.server.written += int("wording" in selected)
            self.log_message("scored %d verified candidates in %.0fms",len(ids),1000*(time.monotonic()-started))
        finally:
            self.server.inference.release()
        return self.send_json(200,selected)


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    engine = p.add_mutually_exclusive_group(required=True)
    engine.add_argument("--base")
    engine.add_argument("--cpu-base")
    p.add_argument("--adapter",type=Path)
    p.add_argument("--bank",type=Path,default=BANK)
    p.add_argument("--port",type=int,default=8791)
    p.add_argument("--selection-only",action="store_true",help="Disable on-demand GPU question writing")
    args = p.parse_args()
    if args.cpu_base:
        if args.bank == BANK and not BANK.exists():
            args.bank = BANK.with_name("direct.jsonl.gz")
        if args.adapter:
            p.error("Use --base with an adapter")
        from native import NativeModel
        revision, rows = load_bank(args.bank)
        selector = NativeModel(args.cpu_base,rows)
        selector.revision = revision
    else:
        import torch
        torch.set_num_threads(4)
        torch.cuda.set_per_process_memory_fraction(.76)
        selector = Selector(args.base,args.adapter,args.bank,not args.selection_only)
    selector.choose(list(selector.rows)[:4],"es")
    with ThreadingHTTPServer(("127.0.0.1",args.port),Handler) as server:
        server.inference = threading.Lock()
        server.selector = selector
        server.completed = 0
        server.written = 0
        server.adapter = None
        if args.adapter:
            with (args.adapter/"adapter_model.safetensors").open("rb") as file:
                server.adapter = hashlib.file_digest(file,"sha256").hexdigest()
        server.backend = "transformers-cpu" if args.cpu_base else "transformers-cuda"
        print("Ready",len(selector.rows),selector.revision,flush=True)
        server.serve_forever()
