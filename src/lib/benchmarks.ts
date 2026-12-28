export interface ModelStats {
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
export type SortKey = keyof typeof sortKeys;
export function ranking(items: ModelStats[], search: string, min: number, sort: SortKey) {
  const part = search.trim().toLowerCase();
  const direction = sort === "boot_ms" || sort === "save_ms" ? 1 : -1;
  return items
    .filter((row) => row.model.toLowerCase().includes(part) && row.devices >= min)
    .sort(
      (a, b) =>
        direction * (a[sort] - b[sort]) ||
        b.score - a.score ||
        b.devices - a.devices ||
        a.model.localeCompare(b.model),
    );
}
export function loadLabel(n: number) {
  return n === 16 ? "16+" : String(n);
}
