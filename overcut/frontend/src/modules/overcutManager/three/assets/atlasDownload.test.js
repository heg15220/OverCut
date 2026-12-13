/** RF-3D-01 RNF-03/04. Slow, partial and concurrent atlas transfers. */
import { fetchCached } from "./cacheStore";

const native = global.fetch;
const family = { prefix: "atlas-test-", hash: "1" };
const fixture = chunks => {
  const values = chunks.slice();
  const read = jest.fn(async () => {
    if (!values.length) return { done: true };
    return { done: false, value: new Uint8Array(values.shift()) };
  });
  return { ok: true, body: { getReader: () => ({ read }) } };
};

afterEach(() => {
  global.fetch = native;
  jest.useRealTimers();
});

test("RF-3D-01 a slow download is shared and continues while new bytes arrive", async () => {
  jest.useFakeTimers();
  let signal;
  const response = fixture([[1, 2], [3], [4, 5, 6]]);
  const reader = response.body.getReader();
  const read = reader.read;
  response.body.getReader = () => ({ read: () => {
    jest.advanceTimersByTime(18000);
    if (signal.aborted) throw new Error("Aborted steady stream");
    return read();
  } });
  global.fetch = jest.fn(async (_, options) => {
    signal = options.signal;
    return response;
  });
  const start = () => fetchCached("atlas-1.glb", { family, expectedBytes: 6 });
  const [a, b] = await Promise.all([start(), start()]);
  expect(a).toBe(b);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect([...new Uint8Array(a)]).toEqual([1, 2, 3, 4, 5, 6]);
  jest.advanceTimersByTime(60000);
  expect(signal.aborted).toBe(false);
});

test("RNF-04 incomplete and oversized downloads fail and can be retried", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(fixture([[1]]))
    .mockResolvedValueOnce(fixture([[1,2,3]]))
    .mockResolvedValueOnce(fixture([[1,2]]));
  const start = () => fetchCached("atlas-2.glb", { family, expectedBytes: 2 });
  await expect(start()).rejects.toThrow("Incomplete asset");
  await expect(start()).rejects.toThrow("declared size");
  expect((await start()).byteLength).toBe(2);
});

test("RNF-03 a stalled transfer gives up its slot", async () => {
  jest.useFakeTimers();
  global.fetch = jest.fn((_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("network stalled")));
    jest.advanceTimersByTime(26000);
  }));
  await expect(fetchCached("atlas-3.glb", { family, expectedBytes: 2 })).rejects.toThrow("network stalled");
});
