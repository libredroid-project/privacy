// Generated from Google Play's public device catalog by tools/benchmark/device_names.py
// in the Android project. Model codes remain the unique keys for comparisons and API calls.
import catalog from "./benchmark-models.json" with { type: "json" };

export function deviceName(model: string) {
  const key = model.trim().toUpperCase();
  return Object.hasOwn(catalog, key) ? catalog[key as keyof typeof catalog] : model;
}

export function modelLabels(items: ModelStats[]) {
  const counts = new Map<string, number>();
  for (const { model } of items) {
    const name = deviceName(model);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return new Map(
    items.map(({ model }) => {
      const name = deviceName(model);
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
  if (!n) return "—";
  return (key === "gpu10" ? (n / 10).toFixed(1) : n.toLocaleString()) + " " + diagnostics[key][1];
}
export function ranking(items: ModelStats[], search: string, min: number, sort: SortKey) {
  const part = search.trim().toLowerCase();
  const direction = sort === "boot_ms" || sort === "save_ms" || sort === "rtt" ? 1 : -1;
  return items
    .filter(
      (row) =>
        (row.model.toLowerCase().includes(part) || deviceName(row.model).toLowerCase().includes(part)) &&
        (isProbe(sort) ? ((sort === "gpu10" ? row.rendered : row.measured) ?? 0) : row.devices) >= min &&
        measurement(row, sort) !== undefined,
    )
    .sort(
      (a, b) =>
        direction * ((measurement(a, sort) ?? 0) - (measurement(b, sort) ?? 0)) ||
        b.score - a.score ||
        b.devices - a.devices ||
        a.model.localeCompare(b.model),
    );
}
// A schema version identifies comparable results. There is only one workload.
export const benchmarkVersion = 3;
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
