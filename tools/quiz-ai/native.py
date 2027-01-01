"""Direct Hugging Face model inference alongside GPU training."""
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from direct import ballot
from quiz_data import chat


class NativeModel:
    def __init__(self, base, rows, threads=6):
        torch.set_num_threads(threads)
        self.rows = rows
        self.tok = AutoTokenizer.from_pretrained(base, local_files_only=True)
        self.model = AutoModelForCausalLM.from_pretrained(base, local_files_only=True,
            device_map={"":"cpu"},dtype=torch.bfloat16).eval()

    @torch.inference_mode()
    def choose(self, ids, lang):
        choices,prompt = ballot([self.rows[key] for key in ids],lang)
        inputs = self.tok(chat(self.tok,prompt),return_tensors="pt",add_special_tokens=False)
        # Decode only branches of the prefix tree with multiple valid successors.
        # When just one choice remains there is no need to evaluate further tokens.
        branches = {tuple(self.tok.encode(code,add_special_tokens=False)):v for code,v in choices.items()}
        cache = None
        for index in range(max(map(len,branches))):
            if len(branches)==1:
                break
            outputs = self.model(**inputs,cache=cache,use_cache=True,logits_to_keep=1)
            cache = outputs.past_key_values
            allowed = sorted({path[index] for path in branches})
            token = allowed[int(outputs.logits[0,-1,allowed].argmax())]
            inputs = {"input_ids":torch.tensor([[token]])}
            branches = {path:v for path,v in branches.items() if path[index]==token}
        key,positions = next(iter(branches.values()))
        return {"id":key,"negatives":list(positions)}
