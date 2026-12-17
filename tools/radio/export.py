"""Compile original bilingual replies and telemetry features for local inference."""
import json
import numpy as np
from train import CACHE, HERE, TARGET, LABELS, quant, encode


def main():
    prompts, bank, texts = {}, {}, []
    for line in (HERE/"lines.txt").read_text("utf8").splitlines():
        if line.startswith("#") or not line:
            continue
        if line.startswith(("[", "@")):
            key, prompt = line.split(" ", 1)
            key = key.strip("[]")
            prompts[key] = len(texts)
            texts.append(prompt)
        else:
            en, es = line.split("|")
            bank.setdefault(key, []).append(dict(en=en, es=es, index=len(texts)))
            texts.append(en)

    net = np.load(CACHE/"bge.npz")
    x = encode(texts, True) - net["mean"]
    h = np.tanh(x @ net["w"] + net["b"])
    for values in bank.values():
        for reply in values:
            reply["hidden"] = quant(h[reply.pop("index")])
    data = dict(labels=list(LABELS), input=net["w"].shape[0], affect=json.loads((CACHE/"affect.json").read_text("utf8")),
                weights=quant(net["w"]), bias=net["b"].round(7).tolist(),
                output=quant(net["v"]), offset=net["c"].round(7).tolist(),
                cues={k: quant(x[i]) for k, i in prompts.items()}, bank=bank)
    target = TARGET/"driver-radio.model.json"
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n", "utf8")
    print(len(bank), "events", sum(map(len, bank.values())), "replies", target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
