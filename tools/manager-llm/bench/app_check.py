"""Acceptance of the dialogue model inside the CRA build (GESTION-VIVA 8.8, 12.3 and 13, lane "llm").

    node tools/manager-llm/bench/build_app.mjs
    node tools/manager-llm/bench/server.mjs --port 5191
    python tools/manager-llm/bench/app_check.py --turns 200

Every check runs on the game's own page through the game's own adapter (src/.../llm), in real Chrome with WebGPU:
nothing is fetched without consent, download with pause, wrong file rejected, monthly limit, resume after closing the
page, base plus marker adapter (since 2026-12-27 `devAdapter` is the trial one: put the marker back to run this) answering, latency with prompts of 700 to 864 tokens, memory freed and files deleted.
The profile is temporary and lives on E:. Results: <out>/app-check.json
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf8")
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("--host", default="http://127.0.0.1:5191")
parser.add_argument("--prompts", default="E:/OverCut-ai/data/bench/prompts.jsonl")
parser.add_argument("--turns", type=int, default=220, help="20 conversations of 11 turns: 200 warm and 20 cold")
parser.add_argument("--out", default="E:/OverCut-ai/runs/bench")
parser.add_argument("--profile", default="E:/OverCut-ai/tmp/profile-app-check")
args = parser.parse_args()

results = {}
failed = []


def check(name, ok, detail=None):
    results[name] = {"ok": bool(ok), "detail": detail}
    if not ok:
        failed.append(name)
    print("ok  " if ok else "FAIL", name, "" if detail is None else json.dumps(detail, ensure_ascii=False)[:400], flush=True)


def gpu_mb():
    out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"], capture_output=True, text=True)
    return int(out.stdout.split()[0]) if out.returncode == 0 else None


# GESTION-VIVA 12.3: the limits in force since 2026-12-27 and the ones written before measuring, always reported together.
LIMITS = [("understand", "understand_p50_p95", 2500, 1800), ("first token", "first_token_p50_p95", 1000, 600), ("turn", "turn_p50_p95", 4500, 3500)]


def percentile(values, share):
    ordered = sorted(values)
    return round(ordered[min(len(ordered) - 1, math.ceil(share * len(ordered)) - 1)])


def host(page, query):
    return page.request.get(f"{args.host}/__bench?{query}").json()


STATUS = "() => window.__overcutLlm.status()"
MODEL_PARTS = ("manager-llm", "wllama", ".gguf")

if os.path.isdir(args.profile):
    shutil.rmtree(args.profile)
os.makedirs(args.out, exist_ok=True)

with sync_playwright() as p:

    def launch():
        return p.chromium.launch_persistent_context(
            args.profile, channel="chrome", headless=False, no_viewport=True, args=["--window-position=-2400,0", "--window-size=1440,900"]
        )

    def open_app(context, query="?llm-dev"):
        page = context.pages[0] if context.pages else context.new_page()
        page.set_default_timeout(600_000)
        page.add_init_script("window.__persist = 0; const asks = navigator.storage.persist.bind(navigator.storage); navigator.storage.persist = () => { window.__persist += 1; return asks(); };")
        page.on("crash", lambda: print("PAGE CRASHED", flush=True))
        page.goto(f"{args.host}/careerMode/manager{query}")
        if "llm-dev" in query:
            page.wait_for_function("() => window.__overcutLlm")
        return page

    context = launch()
    page = context.pages[0] if context.pages else context.new_page()
    asked = []
    page.on("request", lambda request: asked.append(request.url))

    # 1. The game without the model: nothing of it is fetched, not even its code.
    page = open_app(context, "")
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(3000)
    page.wait_for_function("() => document.querySelector('#root').innerText.length > 50")
    touched = [url for url in asked if any(part in url for part in MODEL_PARTS)]
    check("no model: nothing fetched", not touched and len(asked) > 5, {"requests": len(asked), "touched": touched})

    # 2. Off means off: the development hook without the switch creates nothing.
    page.goto(f"{args.host}/careerMode/manager?llm-dev")
    page.wait_for_timeout(2000)
    check("switch off: no adapter", page.evaluate("() => !window.__overcutLlm"))

    page.evaluate("host => localStorage.setItem('overcut.llm.dev', JSON.stringify({ base: host + '/manager-llm/' }))", args.host)
    page = open_app(context)
    device = page.evaluate("() => window.__overcutLlm.check()")
    check("device accepted", device["ok"], device)
    check("engine not loaded before consent", not [url for url in asked if ".wasm" in url or ".gguf" in url])

    # 3. The host reached its limit.
    host(page, "closed=1")
    check("monthly limit explained", page.evaluate("() => window.__overcutLlm.install()") == {"error": "closed"}, page.evaluate(STATUS)["error"])
    host(page, "closed=0&connections=2&rate=60000000&reset=1")

    # 4. Pause, close the browser, resume.
    page.evaluate("() => { window.__first = window.__overcutLlm.install(); }")
    page.wait_for_function("() => window.__overcutLlm.status().loaded > 400e6")
    page.evaluate("() => window.__overcutLlm.pause()")
    paused = page.evaluate(STATUS)
    check("pause keeps what is complete", paused["phase"] == "partial" and paused["loaded"] > 250e6, {k: paused[k] for k in ("phase", "loaded", "error")})
    before = host(page, "x=1")["served"]
    context.close()
    context = launch()
    page = open_app(context)
    found = page.evaluate(STATUS)
    check("a stopped download is remembered", found["phase"] == "partial" and found["loaded"] == paused["loaded"], found["loaded"])
    host(page, "rate=0&reset=1")
    started = time.time()
    done = page.evaluate("() => window.__overcutLlm.install()")
    after = host(page, "x=1")
    total = page.evaluate("() => { const s = window.__overcutLlm.status(); return s.loaded; }")
    # Only the unbroken start of a file is kept, so a pause may repeat one 32 MiB block for each of the two connections.
    check("resume downloads only the rest", done == {"ok": True} and after["served"] <= total - paused["loaded"] + 2 * 2**25 + 1e6, {"result": done, "before": before, "after": after["served"], "total": total, "s": round(time.time() - started, 1)})
    check("two connections at most", after["peak"] <= 2, after["peak"])
    check("persistent storage asked", page.evaluate("() => window.__persist") > 0, {"granted by Chrome": page.evaluate("() => navigator.storage.persisted()")})

    # 5. It answers, and the adapter is the one answering.
    vram = gpu_mb()
    started = time.time()
    ready = page.evaluate("() => window.__overcutLlm.load()")
    check("loads and measures its tier", ready["phase"] == "ready" and ready["tier"] == "full", {"s": round(time.time() - started, 1), "tier": ready["tier"], "timings": ready["timings"], "error": ready["error"], "vram_mb": [vram, gpu_mb()]})
    marker = page.evaluate(
        """async () => {
          const at = (scale) => window.__overcutLlmRaw({ messages: [{ role: "user", content: "ping" }], maxTokens: 12, temperature: 0, scale });
          return { with: (await at(1)).text, without: (await at(0)).text };
        }"""
    )
    check("the marker adapter is applied", marker["with"].startswith("{driver} MARKER {salary}") and "MARKER" not in marker["without"], marker)

    # 6. Latency of whole turns with full-length prompts, conversation by conversation as in the game. Warm is every turn
    # but the first of each conversation, whose rules are new to the engine; those are reported apart.
    prompts = [json.loads(line) for line in open(args.prompts, encoding="utf8")]
    rows = page.evaluate(
        """async ({ prompts, turns }) => {
          const adapter = window.__overcutLlm;
          const rows = [];
          for (let i = 0; i < turns; i += 1) {
            const item = prompts[i];
            let at = performance.now();
            const act = await adapter.understand(item.understand.messages, item.understand.grammar);
            const heard = performance.now() - at;
            at = performance.now();
            let first = null;
            const line = await adapter.speak(item.speak.messages, item.speak.grammar, { seed: i, onToken: () => { if (first === null) first = performance.now() - at; } });
            const said = performance.now() - at;
            rows.push({ id: item.id, turn: item.turn, tokens: [item.understand.tokens, item.speak.tokens], heard, first, said, act, line, error: adapter.status().error, notice: adapter.status().notice });
          }
          return rows;
        }""",
        {"prompts": prompts, "turns": min(len(prompts), args.turns)},
    )
    json.dump(rows, open(os.path.join(args.out, "app-turns.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    answered = [row for row in rows if row["act"] and row["line"] and row["first"] is not None]
    cold = [row for row in answered if row["turn"] == 0]
    answered = [row for row in answered if row["turn"] > 0]
    times = {
        "turns": len(rows),
        "answered": len(answered) + len(cold),
        "warm": len(answered),
        "cold_turn_p50_max": [percentile([r["heard"] + r["said"] for r in cold], q) for q in (0.5, 1)],
        "understand_p50_p95": [percentile([r["heard"] for r in answered], q) for q in (0.5, 0.95)],
        "first_token_p50_p95": [percentile([r["first"] for r in answered], q) for q in (0.5, 0.95)],
        "turn_p50_p95": [percentile([r["heard"] + r["said"] for r in answered], q) for q in (0.5, 0.95)],
        "input_tokens": [min(min(r["tokens"]) for r in rows), max(max(r["tokens"]) for r in rows)],
        "max_ms": [round(max(r["heard"] for r in answered)), round(max(r["heard"] + r["said"] for r in answered))],
    }
    check("base plus adapter answers in the app", len(answered) + len(cold) >= 0.95 * len(rows), times)
    for name, key, limit, first_limit in LIMITS:
        value = times[key][1]
        check(f"p95 {name} <= {limit} ms", value <= limit, {"p50_p95": times[key], f"first limit, {first_limit} ms": "met" if value <= first_limit else "missed"})

    # 7. A conversation closed halfway leaves the model usable.
    item = prompts[0]
    stopped = page.evaluate(
        """async (item) => {
          const adapter = window.__overcutLlm;
          const stop = new AbortController();
          setTimeout(() => stop.abort(), 250);
          const cut = await adapter.speak(item.speak.messages, item.speak.grammar, { signal: stop.signal });
          const next = await adapter.speak(item.speak.messages, item.speak.grammar);
          return { cut, next, phase: adapter.status().phase };
        }""",
        item,
    )
    check("cancel and go on", stopped["cut"] is None and stopped["next"] and stopped["phase"] == "ready", stopped)

    # 8. Memory freed for a race weekend, then loaded from disk with the host gone.
    page.evaluate("() => window.__overcutLlm.unload()")
    page.wait_for_timeout(1500)
    freed = gpu_mb()
    host(page, "closed=1&reset=1")
    again = page.evaluate("async () => { const at = performance.now(); const s = await window.__overcutLlm.load(); return { phase: s.phase, tier: s.tier, ms: performance.now() - at }; }")
    check("unload frees and a reload needs no network", again["phase"] == "ready" and host(page, "x=1")["served"] == 0, {**again, "vram_after_unload": freed})

    # 9. Delete.
    page.evaluate("() => window.__overcutLlm.remove()")
    left = page.evaluate(
        """async () => {
          const names = [];
          const walk = async (folder) => { for await (const [name, handle] of folder.entries()) { if (handle.kind === "directory") await walk(handle); else names.push(name); } };
          await walk(await navigator.storage.getDirectory());
          return { names, record: localStorage.getItem("overcut.llm"), phase: window.__overcutLlm.status().phase, usage: (await navigator.storage.estimate()).usage };
        }"""
    )
    check("delete leaves nothing", not left["names"] and left["record"] is None and left["phase"] == "none", left)

    # 10. A wrong byte in the file.
    host(page, "closed=0&corrupt=1&reset=1")
    wrong = page.evaluate("() => window.__overcutLlm.install()")
    status = page.evaluate(STATUS)
    check("a damaged file is rejected", wrong == {"error": "hash"} and status["phase"] != "installed", {"result": wrong, "phase": status["phase"], "loaded": status["loaded"]})
    host(page, "corrupt=0&connections=0")
    page.evaluate("() => window.__overcutLlm.remove()")
    cdn = [url for url in asked if not url.startswith((args.host, "data:", "blob:"))]
    check("no model file from other hosts", not [url for url in cdn if any(part in url for part in (".wasm", ".gguf", "jsdelivr", "huggingface"))], sorted({url.split("/")[2] for url in cdn}))
    context.close()

shutil.rmtree(args.profile, ignore_errors=True)
json.dump({"date": time.strftime("%Y-%m-%d %H:%M"), "failed": failed, "checks": results}, open(os.path.join(args.out, "app-check.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
print("FAILED:" if failed else "all passed", ", ".join(failed))
sys.exit(1 if failed else 0)
