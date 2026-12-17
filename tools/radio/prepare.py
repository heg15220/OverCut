"""Fetch only text/metadata columns and pinned MiniLM weights. RF-CMD-03, RNF-05/07."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import io
import json
import subprocess

import pyarrow.parquet as pq

CACHE = Path(__file__).resolve().parents[1] / "assets/.cache/radio-ai"
BGE = "https://huggingface.co/Xenova/bge-base-en-v1.5/resolve/4d6cd88e18e51a5e020c2c305726d76ada9c03cf"
MODEL = "https://huggingface.co/sentence-transformers/paraphrase-MiniLM-L3-v2/resolve/4ca70771034acceecb2e72475f72050fcdde4ddc"
PITWALL = "https://huggingface.co/datasets/rogerdemello/pitwall-f1-radio-analysis/resolve/dc89d01423ba28a702a6f8840865468aa2cea587"
RACES = "https://huggingface.co/datasets/MikCil/f1-team-radio/resolve/a0b99e1a325d92d63b574541a24902a660a352ea/data/train-{index:05d}-of-00005.parquet"


def download(url, path, byte_range=None):
    if path.exists():
        return path.read_bytes()
    options = ["--range", byte_range] if byte_range else []
    data = subprocess.check_output(["curl", "-fsSL", "--retry", "3", "--max-time", "120",
                                    *options, url])
    if byte_range:
        start, end = byte_range.split("-")
        expected = int(end) - int(start) + 1 if start else int(end)
        if len(data) != expected:
            raise ValueError(f"Unexpected size for {path.name}")
    path.write_bytes(data)
    return data


class TextColumns(io.RawIOBase):
    """Expose the Parquet footer and text chunks, without fetching recorded voices."""
    def __init__(self, index):
        self.pos = 0
        self.index = index
        url = RACES.format(index=index)
        footer = download(url, CACHE / f"{index}.footer", "-65536")
        meta = pq.read_metadata(io.BytesIO(footer))
        self.size = meta.serialized_size + 8
        ranges = []
        for i in range(meta.num_row_groups):
            g = meta.row_group(i)
            columns = [g.column(j) for j in range(g.num_columns)]
            pos = lambda c: c.dictionary_page_offset or c.data_page_offset
            for c in columns:
                self.size = max(self.size, pos(c) + c.total_compressed_size + meta.serialized_size + 8)
            start = pos(columns[0])
            audio = next(c for c in columns if c.path_in_schema.startswith("audio."))
            if i:
                start = ranges.pop()[0]
            ranges.append((start, pos(audio)))
            text = next(c for c in columns if c.path_in_schema == "transcription")
            ranges.append((pos(text), pos(text) + text.total_compressed_size))

        def fetch(bounds):
            a, b = bounds
            if b - a > 4000000:
                raise ValueError("Unexpected column layout")
            return a, download(url, CACHE / f"{index}.{a}.{b}.bin", f"{a}-{b-1}")

        with ThreadPoolExecutor(4) as pool:
            self.data = list(pool.map(fetch, ranges))
        self.data.append((self.size - len(footer), footer))

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = (0, self.pos, self.size)[whence] + offset
        return self.pos

    def read(self, size=-1):
        for start, data in self.data:
            off = self.pos - start
            if off >= 0 and off + size <= len(data):
                self.pos += size
                return data[off:off+size]
        raise ValueError(f"Unexpected read {self.pos}, {size}")


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    for url, name in [(MODEL + "/onnx/model_quint8_avx2.onnx", "model.onnx"),
                      (MODEL + "/tokenizer.json", "tokenizer.json"),
                      (BGE + "/onnx/model_quantized.onnx", "bge.onnx"),
                      (BGE + "/tokenizer.json", "bge-tokenizer.json"),
                      (PITWALL + "/messages.jsonl", "messages.jsonl")]:
        data = download(url, CACHE / name)
        print(name, hashlib.sha256(data).hexdigest(), flush=True)
    with (CACHE / "races.jsonl").open("w", encoding="utf8", newline="\n") as out, \
            (CACHE / "sequence.jsonl").open("w", encoding="utf8", newline="\n") as full:
        fields = ["race_id", "session_date", "transcription"]
        for index in range(5):
            table = pq.ParquetFile(TextColumns(index)).read(
                columns=fields + ["id", "racing_number", "message_timestamp"], use_threads=False)
            for row in table.to_pylist():
                out.write(json.dumps({k: row[k] for k in fields}, ensure_ascii=False, default=str) + "\n")
                full.write(json.dumps(row, ensure_ascii=False, default=str) + "\n")
            print(index, len(table), flush=True)


if __name__ == "__main__":
    main()
