import { replay } from "./benchmark-replays.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { deviceName, modelLabels, ranking, stableStage, metricLabel } from "./benchmarks.ts";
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

test("the ranking displays measured capacity without a fixed 16-client ceiling", () => {
  assert.equal(metricLabel({ ...items[0], capacity: 16 }, "capacity"), "16 clients");
  assert.equal(metricLabel({ ...items[0], capacity: 97 }, "capacity"), "97 clients");
  assert.equal(metricLabel(items[0], "boot_ms"), "0.10 s");
  assert.equal(metricLabel(items[0], "devices"), "1 device");
});
test("the public replay applies the server's three limits", () => {
  assert.equal(stableStage(19, 45, 50), true);
  assert.equal(stableStage(18.99, 45, 50), false);
  assert.equal(stableStage(20, 45.1, 50), false);
  assert.equal(stableStage(20, 15, 50.1), false);
});

test("the desktop replay has a verified stable stage and an adjacent failure", () => {
  let highest = 0,
    lowest = Infinity,
    chunks = 0;
  for (const [players, tps, mean, p95, sent] of replay) {
    assert.ok(sent >= chunks && players > highest && players < lowest);
    chunks = sent;
    if (stableStage(tps, mean, p95)) highest = players;
    else lowest = players;
  }
  assert.ok(highest > 16);
  assert.equal(lowest, highest + 1);
});

test("device names resolve on the board, comparison and search without changing model keys", () => {
  const phone = { ...items[0], model: "2512BPNDAC" };
  assert.equal(deviceName(phone.model), "Xiaomi 17 Ultra");
  assert.equal(deviceName("sm-s928b"), "Samsung Galaxy S24 Ultra");
  assert.equal(deviceName("2311DRK48G"), "POCO X6 Pro 5G");
  assert.equal(deviceName("2512BPNDAG"), "2512BPNDAG"); // Used by two different phones.
  assert.equal(deviceName("Unknown Model"), "Unknown Model");
  assert.equal(deviceName("__proto__"), "__proto__");
  for (const query of ["xiaomi", "17 Ultra", "bPNDaC"]) {
    assert.equal(ranking([phone], query, 1, "score")[0], phone);
  }
  assert.equal(modelLabels([phone]).get(phone.model), "Xiaomi 17 Ultra");
  const sibling = { ...phone, model: "2512BPNDAI" };
  const labels = modelLabels([phone, sibling]);
  assert.equal(labels.size, 2);
  assert.equal(labels.get(phone.model), "Xiaomi 17 Ultra (2512BPNDAC)");
  assert.equal(labels.get(sibling.model), "Xiaomi 17 Ultra (2512BPNDAI)");
});
