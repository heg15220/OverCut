/**
 * One small note in localStorage saying which version is on this computer. It lets the game know without
 * loading a single byte of the model or of its engine. It holds no data about the computer or the player.
 */

export const RECORD_KEY = "overcut.llm";

const storageOf = (given) => {
  if (given) return given;
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

const isFile = (file) => file && typeof file.url === "string" && typeof file.file === "string" && Number.isInteger(file.bytes) && typeof file.blocks === "string";

export const readRecord = (given) => {
  try {
    const record = JSON.parse(storageOf(given).getItem(RECORD_KEY));
    const plan = record && record.plan;
    const sound = plan && ["installed", "partial"].includes(record.state) && Array.isArray(plan.files) && plan.files.length === 2 && plan.files.every(isFile);
    return sound ? record : null;
  } catch {
    return null;
  }
};

export const writeRecord = (record, given) => {
  try {
    storageOf(given).setItem(RECORD_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false; // Full storage: the model works in this visit and is found again on the next install
  }
};

export const clearRecord = (given) => {
  try {
    storageOf(given).removeItem(RECORD_KEY);
  } catch {
    // Nothing to clear.
  }
};

export const hasModelRecord = (given) => Boolean(readRecord(given));
