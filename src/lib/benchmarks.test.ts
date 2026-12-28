import { test } from "node:test";
import assert from "node:assert/strict";
import { ranking, loadLabel } from "./benchmarks.ts";
const items = ["A", "B", "C"].map((model, index) => ({
  model,
  devices: index + 1,
  score: (index + 1) * 1000,
  capacity: index + 1,
  boot_ms: index * 200 + 100,
  save_ms: 2000 - index * 100,
  tps100: 2000,
  avg10: 210,
  p95_10: 270,
}));
test("leaderboard filters and directions leave the original rows intact", () => {
  assert.equal(ranking(items, "", 1, "score")[0].model, "C");
  assert.equal(ranking(items, "", 2, "boot_ms")[0].model, "B");
  assert.equal(ranking(items, "", 1, "save_ms")[0].model, "C");
  assert.equal(ranking(items, " a ", 1, "score")[0].model, "A");
  assert.equal(ranking(items, "a", 2, "capacity").length, 0);
  assert.equal(items[0].model, "A");
  assert.equal(loadLabel(16), "16+");
  assert.equal(loadLabel(0), "0");
});
test("device rankings omit absent GPU tests, use metric sample sizes and prefer lower latency", () => {
  const data = items.map((r, i) => ({
    ...r,
    measured: 2,
    rendered: i === 1 ? 0 : 1,
    probes: { rtt: 100 - i, single: 55 + i, ...(i === 1 ? {} : { gpu10: 123 + i }) },
  }));
  assert.deepEqual(
    ranking(data, "", 1, "rtt").map((r) => r.model),
    ["C", "B", "A"],
  );
  assert.deepEqual(
    ranking(data, "", 1, "gpu10").map((r) => r.model),
    ["C", "A"],
  );
  assert.equal(ranking(data, "", 2, "gpu10").length, 0);
  assert.equal(ranking(data, "", 2, "single")[0].model, "C");
  assert.equal(ranking(items, "", 1, "single").length, 0);
});
