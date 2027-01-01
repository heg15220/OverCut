"""Download pinned Hugging Face model files. Requires curl and Python 3.10+."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


MODELS = json.loads(Path(__file__).with_name("models.lock.json").read_text(encoding="utf-8"))
DEFAULT = "Qwen3.5-4B"


def check(path, record):
    if not path.is_file() or path.stat().st_size != record["size"]:
        raise ValueError(f"Missing file or unexpected size: {path}")
    if "sha256" in record:
        digest = hashlib.sha256()
        with path.open("rb") as data:
            for chunk in iter(lambda: data.read(4*1024*1024),b""):
                digest.update(chunk)
        if digest.hexdigest()!=record["sha256"]:
            raise ValueError(f"Different content at {path}, please verify the local copy")


def retrieve(model, folder, offline=False):
    spec = MODELS[model]
    if not offline:
        folder.mkdir(parents=True,exist_ok=True)
    for name,record in spec["files"].items():
        if Path(name).name != name or name.startswith(".") or "\\" in name:
            raise ValueError("Unexpected filename")
        path = folder / name
        if not path.exists() and not offline:
            part = path.with_suffix(path.suffix+".partial")
            url = f'https://huggingface.co/{spec["id"]}/resolve/{spec["revision"]}/{name}'
            print("Downloading",model,name,record["size"],flush=True)
            if not part.exists() or part.stat().st_size<record["size"]:
                subprocess.run(["curl","--fail","--location","--silent","--show-error",
                                "--proto","=https","--proto-redir","=https","--retry","3",
                                "--connect-timeout","30","--speed-limit","1024","--speed-time","180",
                                "--continue-at","-","--output",str(part),url],check=True)
            check(part,record)
            part.rename(path)
        else:
            check(path,record)
    print("Verified",model,spec["revision"],folder,flush=True)


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model",choices=sorted(MODELS),default=DEFAULT)
    parser.add_argument("--target",type=Path,help="Exact output directory, including model name")
    parser.add_argument("--offline",action="store_true",help="Verify existing files only")
    args = parser.parse_args()
    retrieve(args.model,args.target or Path("outputs/quiz-ai/models")/args.model,args.offline)
