"""A model in real Chrome through wllama, the way the game runs it. Shared by bank.py."""
import contextlib
import os

from playwright.sync_api import sync_playwright

PROFILE = "E:/OverCut-ai/tmp/profile-bank"
LOAD = """async ({ model, lora }) => {
  const { Wllama, LoggerWithoutDebug, DOWNLOAD_CONFIG } = await import("/wllama/index.js");
  DOWNLOAD_CONFIG.savePrefixEvery = 2 ** 26;
  if (window.engine) await window.engine.exit();
  const engine = new Wllama({ default: "/wllama/wasm/wllama.wasm" }, { logger: LoggerWithoutDebug, suppressNativeLog: true });
  const at = (file) => `${location.origin}/manager-llm/bench/${file}`;
  const started = performance.now();
  await engine.loadModelFromUrl({ url: at(model), ...(lora ? { loraUrls: [at(lora)] } : {}) }, { progressCallback: ({ loaded, total }) => { if (loaded >= (window.told || 0) + 1e9) { window.told = loaded; console.log("downloaded", loaded, "of", total); } }, n_ctx: 4096, n_gpu_layers: 999, n_parallel: 1 });
  window.engine = engine;
  return Math.round(performance.now() - started);
}"""
CHAT = """async (requests) => {
  const out = [];
  for (const request of requests) {
    const started = performance.now();
    try {
      const reply = await window.engine.createChatCompletion({ cache_prompt: true, chat_template_kwargs: { enable_thinking: false }, ...request });
      out.push({ text: reply.choices[0].message.content, finish: reply.choices[0].finish_reason, ms: performance.now() - started, tokens: reply.usage && reply.usage.prompt_tokens, written: reply.usage && reply.usage.completion_tokens });
    } catch (error) {
      out.push({ text: "", finish: "error", ms: performance.now() - started, error: String(error && error.message) });
    }
  }
  return out;
}"""


@contextlib.contextmanager
def chrome(host):
    os.makedirs(PROFILE, exist_ok=True)
    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(PROFILE, channel="chrome", headless=False, args=["--window-position=-2400,0"])
        page = context.new_page()
        page.set_default_timeout(1_800_000)
        page.on("console", lambda message: print("  chrome:", message.text, flush=True))
        page.on("pageerror", lambda error: print("  chrome error:", error, flush=True))
        page.goto(f"{host}/blank")
        try:
            yield page
        finally:
            with contextlib.suppress(Exception):
                page.evaluate("async () => { if (window.engine) await window.engine.exit(); }")
            context.close()
