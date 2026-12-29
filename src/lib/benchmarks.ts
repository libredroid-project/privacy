// Generated from Google Play's public device catalog by tools/benchmark/device_names.py
// in the Android project. Model codes remain the unique keys for comparisons and API calls.
import type { DeviceNames } from "./benchmark-names.ts";

export function deviceName(model: string, catalog: DeviceNames) {
  const key = model.trim().toUpperCase();
  return Object.hasOwn(catalog, key) ? catalog[key] : model;
}

export function modelLabels(items: ModelStats[], catalog: DeviceNames) {
  const counts = new Map<string, number>();
  for (const { model } of items) {
    const name = deviceName(model, catalog);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return new Map(
    items.map(({ model }) => {
      const name = deviceName(model, catalog);
      const distinguish = name !== model && (counts.get(name) ?? 0) > 1;
      return [model, distinguish ? `${name} (${model})` : name];
    }),
  );
}

export const diagnostics = {
  single: ["CPU · 1 thread", "sections/s"],
  multi: ["CPU · 4 threads", "sections/s"],
  zip: ["Compression", "MiB/s"],
  ram: ["RAM copy", "MiB/s"],
  write: ["Synced write", "MiB/s"],
  read: ["Cached read", "MiB/s"],
  rtt: ["Local TCP", "µs"],
  gpu10: ["GPU · 512²", "FPS"],
} as const;
export type Diagnostic = keyof typeof diagnostics;
export interface ModelStats {
  measured?: number;
  rendered?: number;
  probes?: Partial<Record<Diagnostic, number>>;
  model: string;
  devices: number;
  score: number;
  capacity: number;
  tps100: number;
  avg10: number;
  p95_10: number;
  boot_ms: number;
  save_ms: number;
}
export interface Board {
  suite: number;
  devices: number;
  models: number;
  items: ModelStats[];
}
export const sortKeys = {
  score: "Score",
  capacity: "Stable load",
  devices: "Sample size",
  boot_ms: "Boot time",
  save_ms: "Save time",
};
export type SortKey = keyof typeof sortKeys | Diagnostic;
export function isProbe(sort: SortKey): sort is Diagnostic {
  return Object.hasOwn(diagnostics, sort);
}
export function measurement(row: ModelStats, key: SortKey) {
  return isProbe(key) ? row.probes?.[key] : row[key];
}
export function formatted(row: ModelStats, key: Diagnostic) {
  const n = measurement(row, key);
  if (!Number.isFinite(n) || !n || n < 0) return "—";
  return (key === "gpu10" ? (n / 10).toFixed(1) : n.toLocaleString()) + " " + diagnostics[key][1];
}
export function lowerWins(key: SortKey) {
  return key === "boot_ms" || key === "save_ms" || key === "rtt";
}

// Keep the rank and chart scale fixed across searches and minimum capacity changes.
export function rankModels(items: ModelStats[], minimum: number, sort: SortKey) {
  const direction = lowerWins(sort) ? 1 : -1;
  const rows = [];
  for (const row of items) {
    const samples = isProbe(sort) ? (sort === "gpu10" ? row.rendered : row.measured) : row.devices;
    const value = measurement(row, sort);
    if (!samples || samples < minimum || value == null || !Number.isFinite(value) || value < 0) continue;
    if (!value && (isProbe(sort) || lowerWins(sort))) continue;
    rows.push({ row, value, rank: 0 });
  }
  rows.sort((a, b) => direction * (a.value - b.value) || b.row.score - a.row.score ||
    b.row.devices - a.row.devices || a.row.model.localeCompare(b.row.model));
  for (let i = 0; i < rows.length; i++) {
    rows[i].rank = i && rows[i - 1].value === rows[i].value ? rows[i - 1].rank : i + 1;
  }
  return rows;
}

export function searchModels(
  rows: ReturnType<typeof rankModels>, labels: Map<string, string>, search: string, clients = 0,
) {
  const part = search.trim().toLowerCase();
  if (!part && !clients) return rows;
  return rows.filter(({ row }) => row.capacity >= clients && (
    !part || row.model.toLowerCase().includes(part) || labels.get(row.model)?.toLowerCase().includes(part)
  ));
}

export function comparisonSelection(query: string, available: ModelStats[]) {
  const byModel = new Set(available.map(row => row.model));
  const models = new URLSearchParams(query).getAll("compare");
  return [...new Set(models.filter(model => byModel.has(model)))].slice(0, 3);
}

export function comparisonLink(origin: string, rows: ModelStats[]) {
  const url = new URL("/benchmarks", origin);
  for (const row of rows.slice(0, 3)) url.searchParams.append("compare", row.model);
  url.hash = "comparison";
  return url.href;
}

// A schema version identifies comparable results. There is only one workload.
export const benchmarkVersion = 3;
export function validBoard(data: Board) {
  if (!data || data.suite !== benchmarkVersion || !Array.isArray(data.items)
      || data.items.length !== data.models || !Number.isSafeInteger(data.devices) || data.devices < 0) return false;
  const seen = new Set<string>();
  for (const row of data.items) {
    if (!row || typeof row.model !== "string" || !row.model.trim() || seen.has(row.model)) return false;
    seen.add(row.model);
    const required = [row.devices, row.capacity, row.score, row.avg10, row.p95_10, row.tps100, row.save_ms, row.boot_ms];
    if (required.some(value => !Number.isFinite(value) || value < 0) || row.devices === 0) return false;
  }
  return true;
}

export function stableStage(tps: number, mean: number, p95: number) {
  return tps >= 19 && mean <= 45 && p95 <= 50;
}
export function metricLabel(row: ModelStats, key: SortKey) {
  if (isProbe(key)) return formatted(row, key);
  if (key === "capacity") return row.capacity + (row.capacity === 1 ? " client" : " clients");
  if (key === "devices") return row.devices.toLocaleString() + (row.devices === 1 ? " device" : " devices");
  if (key === "boot_ms" || key === "save_ms") return (row[key] / 1000).toFixed(2) + " s";
  return row.score.toLocaleString() + " pts";
}
