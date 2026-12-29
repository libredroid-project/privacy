import type { DevVersion } from "../developer/types.ts";

export type ReleaseFacts = Pick<DevVersion, "file_size" | "permissions" | "min_app_version" | "sha256">;
export type Selection = { from: number; to: number };

export function newestApproved(versions: readonly DevVersion[], below = Infinity) {
  return versions.reduce<DevVersion | undefined>((best, row) =>
    row.status === "APPROVED" && row.version_code < below && (!best || row.version_code > best.version_code)
      ? row : best, undefined);
}

/** Use the last approved build when reviewing a new package. Preserve an explicit pair across refreshes. */
export function releasePair(versions: readonly DevVersion[], selection: Selection | null) {
  const sorted = [...versions].sort((a, b) => b.version_code - a.version_code);
  const target = sorted.find(row => row.version_code === selection?.to)
    ?? sorted.find(row => row.status === "PENDING")
    ?? sorted[0];
  if (!target) return null;
  const other = sorted.filter(row => row.version_code !== target.version_code);
  const baseline = other.find(row => row.version_code === selection?.from)
    ?? newestApproved(other, target.version_code)
    ?? other.find(row => row.version_code < target.version_code)
    ?? other[0];
  return baseline ? { baseline, target } : null;
}

function change(before: number | null | undefined, after: number | null | undefined, minimum: number) {
  if (before == null || after == null || !Number.isSafeInteger(before) || !Number.isSafeInteger(after)
      || before < minimum || after < minimum) return null;
  return after - before;
}

function permissionSet(values: ReleaseFacts["permissions"]) {
  if (!Array.isArray(values) || !values.every(value => typeof value === "string" && value.trim())) return null;
  return new Set(values);
}

export function releaseDiff(before: ReleaseFacts, after: ReleaseFacts) {
  const from = permissionSet(before.permissions);
  const to = permissionSet(after.permissions);
  const bytes = change(before.file_size, after.file_size, 1);
  const build = change(before.min_app_version, after.min_app_version, 0);
  const digest = /^[a-f0-9]{64}$/i;
  const identical = before.sha256 && after.sha256 && digest.test(before.sha256) && digest.test(after.sha256)
    ? before.sha256.toLowerCase() === after.sha256.toLowerCase() : null;
  return {
    bytes, build, identical,
    permissions: from && to ? {
      added: [...to].filter(value => !from.has(value)),
      removed: [...from].filter(value => !to.has(value)),
      kept: [...to].filter(value => from.has(value)),
    } : null,
  };
}
