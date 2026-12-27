"""Size, SHA-256 and block digest of the published GGUF files, as data/balance/dialogue-model.json stores them.

The browser cannot hash 1.2 GB in one call without holding it in memory. The game hashes blocks of `--block`
bytes with crypto.subtle, joins the raw digests and hashes that list: `blocks` below (GESTION-VIVA 8.8, RNF-07).

    python tools/manager-llm/bench/hash_files.py E:/OverCut-ai/gguf/Qwen3.5-2B-Q4_0.gguf ...
"""
import argparse
import hashlib
import json
import os


def digest(path, block):
    whole, joined = hashlib.sha256(), hashlib.sha256()
    with open(path, "rb") as source:
        while chunk := source.read(block):
            whole.update(chunk)
            joined.update(hashlib.sha256(chunk).digest())
    return {"file": os.path.basename(path), "bytes": os.path.getsize(path), "sha256": whole.hexdigest(), "blocks": joined.hexdigest()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+")
    parser.add_argument("--block", type=int, default=32 * 1024 * 1024)
    args = parser.parse_args()
    print(json.dumps([digest(path, args.block) for path in args.files], indent=2))
