#!/usr/bin/env node
/**
 * HUD-PIT (docs/manager/HUD-PIT.md §8.3 rule 5; HP-0): screenshots of OverCut Manager for the review of each package
 * (onboard band, driver card, moving wings, pit entry, pit stop, sessions). Only our app is captured: never frames of
 * the reference video. RF-3D-04, RNF-02, RNF-09.
 *
 * Needs playwright-core (devDependency of tools/assets: `npm install --legacy-peer-deps` there) and a Chromium: the
 * playwright cache (%LOCALAPPDATA%/ms-playwright/chromium-*), or --browser <path to chrome.exe / msedge.exe>, or
 * the system Chrome / Edge. The app must be running (`npm start` in overcut/frontend with PORT=<port>; each agent its
 * own port: HP-1 3001, HP-2 3002, HP-3 3003, HP-4 3004, HP-5 3005).
 *
 *   node overcut/frontend/scripts/playwright/hudPit.mjs [options]
 *     --url <url>          default http://localhost:<PORT or 3000>/#/careerMode/manager
 *     --package <id>       HP-0 … HP-5: the folder under docs/manager/validation/hud-pit/ (default HP-0)
 *     --year <yyyy>        season of the new career (default 2024)
 *     --team <name>        team to pick, a regex on its name (default Ferrari)
 *     --camera <n>         presses "next camera" n times once live (default 0: the director's)
 *     --scenario <id>      onboard | pit-stop | pit-entry | session | setup (default onboard)
 *     --viewport <WxH>     default 1920x1080 (repeatable: --viewport 1366x768)
 *     --steps <json>       extra steps after the scenario's: [{"click": "regex"} | {"eval": "js expression"} | {"waitText": "regex", "timeout": ms} | {"fill": "regex", "value": "text"}
 *                          | {"wait": ms} | {"key": "Escape"} | {"shot": "name"}
 *                          | {"burst": {"startWhen": "js", "until": "js", "every": ms, "max": n, "name": "x", "timeout": ms}}]
 *     --browser <path>     Chromium executable
 *     --headed             show the window
 *     --timeout <ms>       per step (default 20000)
 *     --out <dir>          folder for the captures, relative to the repo (default docs/manager/validation/hud-pit/<package>)
 *     --prefix <text>      put before every file name (HUD-R: "before-" / "after-")
 *     --jpg                save JPEG (quality 82) instead of PNG
 *     --steps-file <path>  the --steps JSON read from a file (long scripts, e.g. the HUD-R incident states)
 *
 * Every phase saves `<scenario>-<viewport>-<nn>-<phase>.png`; a step that cannot be done saves `…-failed.png` and the
 * script exits 1 with the step's label (the screenshots so far stay). The flow follows the app's own labels (ES or EN).
 */

import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const require = createRequire(path.join(ROOT, "tools/assets/package.json"));

const argv = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const k = argv.indexOf(`--${name}`);
  return k >= 0 && k + 1 < argv.length ? argv[k + 1] : fallback;
};
const opts = (name) => argv.flatMap((value, k) => (value === `--${name}` && k + 1 < argv.length ? [argv[k + 1]] : []));
const flag = (name) => argv.includes(`--${name}`);

const PORT = process.env.PORT || "3000";
const URL = opt("url", `http://localhost:${PORT}/#/careerMode/manager`);
const PACKAGE = opt("package", "HP-0");
const YEAR = opt("year", "2024");
const TEAM = opt("team", "Ferrari");
const CAMERA = Number(opt("camera", "0")) || 0;
const SCENARIO = opt("scenario", "onboard");
const VIEWPORTS = (opts("viewport").length ? opts("viewport") : ["1920x1080"]).map((text) => text.split("x").map(Number));
const EXTRA = opt("steps-file") ? JSON.parse(fs.readFileSync(opt("steps-file"), "utf8")) : opt("steps") ? JSON.parse(opt("steps")) : [];
const TIMEOUT = Number(opt("timeout", "20000"));
const OUT = opt("out") ? path.resolve(ROOT, opt("out")) : path.join(ROOT, "docs/manager/validation/hud-pit", PACKAGE);
const PREFIX = opt("prefix", "");
const JPG = flag("jpg");

const SCENARIOS = ["onboard", "pit-stop", "pit-entry", "session", "setup"];
if (!SCENARIOS.includes(SCENARIO)) {
  console.error(`unknown scenario ${SCENARIO}: ${SCENARIOS.join(", ")}`);
  process.exit(2);
}

/** A Chromium to drive: --browser, the playwright cache, or the system Chrome / Edge. */
const browserPath = () => {
  if (opt("browser")) return opt("browser");
  const cache = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".cache"), "ms-playwright");
  if (fs.existsSync(cache)) {
    const dirs = fs.readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse();
    for (const dir of dirs) {
      for (const exe of ["chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"]) {
        const full = path.join(cache, dir, exe);
        if (fs.existsSync(full)) return full;
      }
    }
  }
  const system = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/chromium", "/usr/bin/google-chrome"];
  return system.find((full) => fs.existsSync(full)) || null;
};

/** The phases of each scenario, as the app's labels (Spanish | English). */
const re = (text) => new RegExp(text, "i");
const CAREER = [
  { click: "Aceptar|Accept|Entendido|OK", optional: true, label: "cookies" },
  { click: "Nueva partida|New career", label: "new career" },
  { click: `^${YEAR}$`, label: `year ${YEAR}`, optional: true },
  { click: "Siguiente|Next", label: "next" },
  { click: "Dirigir un equipo real|Run a real team", label: "real team" },
  { click: "^Libre$|^Free$", label: "free mode", optional: true },
  { click: "Siguiente|Next", label: "next" },
  { click: TEAM, label: `team ${TEAM}` },
  { click: "Siguiente|Next", label: "next" },
  { fill: "Tu nombre|Your name", value: "HUD-PIT", label: "name" },
  { click: "Firmar contrato|Sign contract", label: "sign" },
  { click: "Empezar|Start", label: "start", optional: true },
  { wait: 2500 },
  { shot: "career" },
];
const TO_WEEKEND = [
  { click: "A trabajar|Get to work", label: "welcome" },
  { wait: 2000 },
  // The days to the race (docs/manager gestión viva): the calendar stops at every date that matters.
  { click: "Avanzar calendario|Advance calendar", label: "calendar", optional: true, repeat: 30 },
  { click: "^Ir al |^Go to the ", label: "weekend" },
  // What lapses during the race asks once more, on a sheet over the page.
  { wait: 800 },
  { eval: "[...document.querySelectorAll('[role=dialog] button, .mn-sheet button')].reverse().find((b) => /^Ir al |^Go to the /.test(b.textContent))?.click()" },
  { wait: 2500 },
  { shot: "weekend" },
];
const TO_RACE = [
  { click: "Simular hasta la carrera|Simulate to the race", label: "simulate to the race" },
  { click: "^Confirmar|^Confirm", label: "confirm" },
  { wait: 4000 },
  { click: "Continuar|Continue", label: "results", optional: true, repeat: 3 },
  { click: "Dirigir la carrera|Run the race", label: "run the race" },
  { wait: 9000 },
  { shot: "race" },
]
const CAMERA_STEPS = Array.from({ length: CAMERA }, () => ({ click: "Cámara siguiente|Next camera", label: "next camera" }));
const PLAN = {
  setup: [...CAREER],
  session: [...CAREER, ...TO_WEEKEND, { click: "Gestionar la sesión|Manage the session", label: "manage the session" }, { click: "^Confirmar|^Confirm", label: "confirm" }, { wait: 8000 }, { shot: "session" }],
  onboard: [...CAREER, ...TO_WEEKEND, ...TO_RACE, ...CAMERA_STEPS, { wait: 4000 }, { shot: "onboard" }],
  "pit-entry": [...CAREER, ...TO_WEEKEND, ...TO_RACE, { click: "Box esta vuelta|Box this lap|Parada|Pit", label: "pit call", optional: true }, { wait: 30000 }, { shot: "pit-entry" }],
  "pit-stop": [...CAREER, ...TO_WEEKEND, ...TO_RACE, { click: "Box esta vuelta|Box this lap|Parada|Pit", label: "pit call", optional: true }, { wait: 45000 }, { shot: "pit-stop" }],
};

const run = async () => {
  let chromium;
  try {
    ({ chromium } = require("playwright-core"));
  } catch (error) {
    console.error("playwright-core is missing: npm install --legacy-peer-deps in tools/assets");
    process.exit(2);
  }
  const executablePath = browserPath();
  if (!executablePath) {
    console.error("no Chromium found: pass --browser <path>");
    process.exit(2);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath, headless: !flag("headed"), args: ["--use-angle=default", "--enable-webgl", "--ignore-gpu-blocklist"] });
  let failed = null;
  try {
    for (const [w, h] of VIEWPORTS) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      page.on("pageerror", (error) => console.error("page error:", error.message));
      const tag = `${SCENARIO}-${w}x${h}`;
      let n = 0;
      const shot = async (name) => {
        n += 1;
        const file = path.join(OUT, `${PREFIX}${tag}-${String(n).padStart(n > 99 ? 3 : 2, "0")}-${name}.${JPG ? "jpg" : "png"}`);
        await page.screenshot(JPG ? { path: file, type: "jpeg", quality: 82 } : { path: file });
        console.log("shot", path.relative(ROOT, file));
      };
      await page.goto(URL, { waitUntil: "domcontentloaded", timeout: TIMEOUT * 3 });
      await page.waitForTimeout(2500);
      for (const step of [...PLAN[SCENARIO], ...EXTRA]) {
        if (step.wait) {
          await page.waitForTimeout(step.wait);
          continue;
        }
        if (step.waitText) {
          // Wait until a text shows (e.g. the card's "Vuelta de entrada"), up to step.timeout ms.
          try {
            await page.getByText(re(step.waitText)).first().waitFor({ timeout: step.timeout || TIMEOUT * 6 });
          } catch (error) {
            console.log("waitText timed out:", step.waitText);
          }
          continue;
        }
        if (step.eval) {
          // A read of the page's state (development hooks such as window.__ocTyreDebug), printed as JSON; with `save`
          // (a path relative to --out) written to that file instead (PISTA-FLUIDA PF-2 r3: window.__ocDrawAll).
          const value = await page.evaluate(step.eval).catch((error) => `eval failed: ${error.message}`);
          if (step.save) {
            const file = path.join(OUT, `${PREFIX}${step.save}`);
            fs.writeFileSync(file, JSON.stringify(value));
            console.log("saved", path.relative(ROOT, file), typeof value === "string" ? value.slice(0, 120) : "");
          } else console.log("eval", JSON.stringify(value));
          continue;
        }
        if (step.burst) {
          // PISTA-FLUIDA PF-1: a sequence of frames - wait (polling) until `startWhen` is true in the page, then a shot
          // every `every` ms until `until` is true or `max` shots (e.g. a car's last corners and its pit entry).
          const b = step.burst;
          const deadline = Date.now() + (b.timeout || 240000);
          let started = false;
          while (Date.now() < deadline) {
            started = await page.evaluate(b.startWhen).catch(() => false);
            if (started) break;
            await page.waitForTimeout(200);
          }
          if (!started) console.log("burst never started:", b.startWhen);
          for (let k = 0; started && k < (b.max || 60); k += 1) {
            await shot(`${b.name || "burst"}-${String(k).padStart(3, "0")}`);
            if (await page.evaluate(b.until).catch(() => false)) break;
            await page.waitForTimeout(b.every || 400);
          }
          continue;
        }
        if (step.key) {
          await page.keyboard.press(step.key);
          continue;
        }
        if (step.shot) {
          await shot(step.shot);
          continue;
        }
        if (step.fill) {
          try {
            const box = page.getByPlaceholder(re(step.fill)).or(page.getByLabel(re(step.fill))).first();
            await box.fill(step.value, { timeout: TIMEOUT });
          } catch (error) {
            if (step.optional) continue;
            failed = step.label || step.fill;
            await shot("failed");
            throw new Error(`step "${failed}" not found (${error.message.split("\n")[0]})`);
          }
          continue;
        }
        const times = step.repeat || 1;
        for (let k = 0; k < times; k += 1) {
          const target = page.getByRole("button", { name: re(step.click) }).or(page.getByText(re(step.click))).first();
          try {
            await target.waitFor({ state: "visible", timeout: step.optional ? Math.min(TIMEOUT, 4000) : TIMEOUT });
            await target.click({ timeout: TIMEOUT });
            await page.waitForTimeout(700);
          } catch (error) {
            if (step.optional) break;
            failed = step.label || step.click;
            await shot("failed");
            throw new Error(`step "${failed}" not found (${error.message.split("\n")[0]})`);
          }
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return failed;
};

run().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
