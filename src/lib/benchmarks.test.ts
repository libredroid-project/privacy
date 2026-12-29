import { replay } from "./benchmark-replays.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { deviceName as lookup, modelLabels as labels, rankModels, searchModels, stableStage, metricLabel,
  comparisonLink, comparisonSelection, validBoard, type ModelStats, type SortKey } from "./benchmarks.ts";
import catalog from "./benchmark-models.json" with { type: "json" };
import { groupNames, resolveNames } from "./benchmark-names.ts";
const deviceName = (code: string) => lookup(code, catalog);
const modelLabels = (models: ModelStats[]) => labels(models, catalog);
const ranking = (models: ModelStats[], term: string, minimum: number, sort: SortKey) =>
  searchModels(rankModels(models, minimum, sort), modelLabels(models), term).map(entry => entry.row);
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

test("tied rows keep their position through name and capacity filters", () => {
  const data = [...items, { ...items[2], model: "C2" }];
  const ranked = rankModels(data, 1, "score");
  assert.deepEqual(ranked.map(entry => entry.rank), [1, 1, 3, 4]);
  assert.equal(searchModels(ranked, modelLabels(data), "b")[0].rank, 3);
  assert.equal(searchModels(ranked, modelLabels(data), "a", 2).length, 0);
  assert.equal(searchModels(ranked, modelLabels(data), "", 3).length, 2);
  assert.deepEqual(data.map(row => row.model), ["A", "B", "C", "C2"]);
});

test("incomplete or zero probe readings cannot win latency rankings", () => {
  const data = [NaN, 0, 10, Infinity, -1].map((rtt, n) =>
    ({ ...items[0], model: "D" + n, measured: 1, probes: { rtt } }));
  assert.deepEqual(rankModels(data, 1, "rtt").map(item => item.row.model), ["D2"]);
  assert.equal(rankModels([{ ...items[0], capacity: 0 }], 1, "capacity").length, 1);
});

test("a comparison shares only the selected public models in selection order", () => {
  const data = [...items, { ...items[0], model: "SM A & B +#1" }];
  const link = new URL(comparisonLink("https://example.test?account=me&token=private", [data[3], data[1]]));
  assert.equal(link.pathname, "/benchmarks");
  assert.equal(link.hash, "#comparison");
  assert.deepEqual([...link.searchParams.keys()], ["compare", "compare"]);
  assert.deepEqual(comparisonSelection(link.search, data), ["SM A & B +#1", "B"]);
  assert.deepEqual(comparisonSelection(link.search + "&compare=B&compare=missing&compare=A&compare=C", data),
    ["SM A & B +#1", "B", "A"]);
});

test("load each device name group at most once and keep working on partial failure", async () => {
  const seen: number[] = [];
  const phone = "2512BPNDAC";
  const other = "SM-S928B";
  const groups = groupNames(catalog);
  const loaders = groups.map(({ first, last, entries }, index) => ({
    first, last, load: async () => {
      seen.push(index);
      if (Object.hasOwn(entries, other)) throw new Error("offline");
      return { default: entries };
    },
  }));
  assert.equal(Object.keys(await resolveNames([], loaders)).length, 0);
  const names = await resolveNames([phone, other, phone.toLowerCase()], loaders);
  assert.equal(seen.length, 2);
  assert.equal(new Set(seen).size, 2);
  assert.equal(lookup(phone, names), "Xiaomi 17 Ultra");
  assert.equal(lookup(other, names), other);
  assert.equal(lookup("__proto__", names), "__proto__");
});

test("the built-in name groups round-trip every model including numeric codes", async () => {
  const loaders = groupNames(catalog).map(({ first, last, entries }) => ({
    first, last, load: async () => ({ default: entries }),
  }));
  const names = await resolveNames(Object.keys(catalog), loaders);
  assert.deepEqual({ ...names }, catalog);
});

test("a broken refresh can be rejected without losing the previous ranking", () => {
  const data = { suite: 3, items, models: 3, devices: 6 };
  assert(validBoard(data));
  assert(validBoard({ suite: 3, items: [], models: 0, devices: 0 }));
  assert(!validBoard({ ...data, suite: 2 }));
  assert(!validBoard({ ...data, models: 5 }));
  assert(!validBoard({ ...data, items: [items[0], items[1], items[0]] }));
  assert(!validBoard({ ...data, items: [items[0], items[1], { ...items[2], model: " " }] }));
  assert(!validBoard({ ...data, items: [items[0], items[1], { ...items[2], score: NaN }] }));
});
