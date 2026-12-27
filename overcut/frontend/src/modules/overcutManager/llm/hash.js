/**
 * Integrity of a 1.2 GB file without holding it in memory: SHA-256 of each block, joined and hashed again.
 * `tools/manager-llm/bench/hash_files.py` computes the same number for data/balance/dialogue-model.json.
 */

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

export const blockDigest = async (blob, blockBytes, { onBytes, signal, subtle = window.crypto.subtle } = {}) => {
  const count = Math.ceil(blob.size / blockBytes);
  const joined = new Uint8Array(count * 32);
  for (let index = 0; index < count; index += 1) {
    if (signal && signal.aborted) throw signal.reason || new Error("aborted");
    const block = await blob.slice(index * blockBytes, Math.min(blob.size, (index + 1) * blockBytes)).arrayBuffer();
    joined.set(new Uint8Array(await subtle.digest("SHA-256", block)), index * 32);
    if (onBytes) onBytes(Math.min(blob.size, (index + 1) * blockBytes));
  }
  return hex(await subtle.digest("SHA-256", joined));
};
