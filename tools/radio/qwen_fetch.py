"""Download Qwen to the ignored training cache and verify both weight shards."""
import hashlib
import subprocess

from qwen_data import REV, QWEN

SHARDS = {
    "model-00001-of-00002.safetensors": "169ad53ec313c3a34b06c0809216e4fc072cce444a5d4ff2b59690d064130ed5",
    "model-00002-of-00002.safetensors": "912becff8d60672aa8628ef08c05898d9adf17c2ad4ae3caf99b065622fdeff9",
}


def main():
    QWEN.mkdir(parents=True, exist_ok=True)
    for name in ("config.json", "generation_config.json", "LICENSE", "model.safetensors.index.json",
                 "tokenizer.json", "tokenizer_config.json", *SHARDS):
        target = QWEN / name
        path = target if target.exists() else target.with_suffix(target.suffix + ".part")
        if path != target:
            url = f"https://huggingface.co/Qwen/Qwen3-1.7B/resolve/{REV}/{name}"
            subprocess.run(["curl", "-fsSL", "--retry", "3", "-o", str(path), url], check=True)
        if name in SHARDS:
            with path.open("rb") as file:
                if hashlib.file_digest(file, "sha256").hexdigest() != SHARDS[name]:
                    raise ValueError(f"Checksum failed for {path}")
        if path != target:
            path.replace(target)
        print(name, target.stat().st_size)


if __name__ == "__main__":
    main()
