/**
 * Can this computer hold the model, and what may it do with it? (GESTION-VIVA §8.8)
 *
 * Before the download only capabilities are read; no identifier of the machine is stored or sent.
 * After loading, the tier comes from the time of a whole turn, never from tokens per second.
 */

import { MODEL } from "./manifest";

const isMobile = (nav) => {
  if (nav.userAgentData && typeof nav.userAgentData.mobile === "boolean" && nav.userAgentData.mobile) return true;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || "")) return true;
  return /Macintosh/.test(nav.userAgent || "") && nav.maxTouchPoints > 1; // iPadOS calls itself a Mac
};

export const inspectDevice = async ({ nav = typeof navigator === "undefined" ? {} : navigator, secure = typeof window !== "undefined" && window.isSecureContext !== false } = {}) => {
  const report = {
    secure,
    mobile: isMobile(nav),
    storage: Boolean(nav.storage && nav.storage.getDirectory && nav.storage.estimate),
    webgpu: false,
    f16: false,
    freeBytes: null,
    saveData: Boolean(nav.connection && nav.connection.saveData),
  };
  if (nav.gpu && !report.mobile) {
    try {
      const gpu = await nav.gpu.requestAdapter({ powerPreference: "high-performance" });
      const software = Boolean(gpu && ((gpu.info && gpu.info.isFallbackAdapter) || gpu.isFallbackAdapter));
      report.webgpu = Boolean(gpu) && !software;
      report.f16 = report.webgpu && gpu.features.has("shader-f16");
    } catch {
      report.webgpu = false;
    }
  }
  if (report.storage) {
    try {
      const { quota, usage } = await nav.storage.estimate();
      if (Number.isFinite(quota)) report.freeBytes = Math.max(0, quota - (usage || 0));
    } catch {
      report.freeBytes = null;
    }
  }
  return report;
};

/** `{ ok: true, warn? }` or `{ ok: false, reason }`; `already` are the bytes a stopped download left on disk. */
export const canInstall = (device, { variant = "full", already = 0, model = MODEL } = {}) => {
  if (!device.secure) return { ok: false, reason: "insecure" };
  if (device.mobile) return { ok: false, reason: "mobile" };
  if (!device.storage) return { ok: false, reason: "storage" };
  if (!device.webgpu) return { ok: false, reason: "webgpu" };
  if (!device.f16) return { ok: false, reason: "f16" };
  const needed = variant === "light" ? model.device.lightFreeBytes : model.device.freeBytes;
  if (device.freeBytes !== null && device.freeBytes + already < needed) return { ok: false, reason: "space", needed, free: device.freeBytes };
  return device.saveData ? { ok: true, warn: "save-data" } : { ok: true };
};

/** "full" (free text and written answers), "understand" (templates answer), "light" or "none". */
export const tierFor = ({ understandMs, speakMs }, { variant = "full", model = MODEL } = {}) => {
  const { full, understand, light } = model.tiers;
  if (variant === "light") return understandMs <= light.understandMs ? "light" : "none";
  const turn = understandMs + speakMs;
  if (turn <= full.turnMs) return "full";
  if (turn <= understand.turnMs && understandMs <= understand.understandMs) return "understand";
  return "none";
};

/** The next tier down, which the game proposes and never applies on its own. */
export const lowerTier = (tier) => (tier === "full" ? "understand" : "none");

/** Counts slow turns in a row; `push` returns true when it is time to propose a lower tier. */
export const createSlowWatch = ({ turnMs, inRow } = MODEL.slowTurns) => {
  let run = 0;
  return {
    push: (ms) => {
      run = ms > turnMs ? run + 1 : 0;
      if (run < inRow) return false;
      run = 0;
      return true;
    },
    reset: () => {
      run = 0;
    },
  };
};
