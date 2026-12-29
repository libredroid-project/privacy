// SPDX-License-Identifier: GPL-3.0-only
// Only public extension IDs and the last build the reader acknowledged are stored.
export type SavedExtensions = ReadonlyMap<string, number>;
export const savedKey = "koda.store.saved.v1";

function validCode(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function parseSaved(text: string | null): SavedExtensions {
  const values = new Map<string, number>();
  if (!text || text.length > 1024 * 1024) return values;
  try {
    const rows: unknown = JSON.parse(text);
    if (!Array.isArray(rows)) return values;
    for (const pair of rows) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const [id, seen] = pair;
      if (typeof id !== "string" || !/^[a-zA-Z0-9._-]{1,200}$/.test(id) || !validCode(seen)) continue;
      values.set(id, Math.max(seen, values.get(id) ?? 0));
    }
  } catch {
    // A corrupt local preference must never block the public catalog.
  }
  return values;
}

export function hasUpdate(saved: SavedExtensions, id: string, version?: number) {
  const seen = saved.get(id);
  return seen != null && validCode(version) && version > seen;
}

export function setSaved(saved: SavedExtensions, id: string, version: number | null): SavedExtensions {
  const next = new Map(saved);
  if (version === null) next.delete(id);
  else if (validCode(version)) next.set(id, Math.max(version, saved.get(id) ?? 0));
  return next;
}
