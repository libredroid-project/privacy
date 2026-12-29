// SPDX-License-Identifier: GPL-3.0-only
export type ListingChange = "delete" | "restore" | "cancel";
export type Revision = { ext_id: string; updated_at?: string | null };

export function listingRequest(ext: Revision, change: ListingChange, confirmation = "", version?: number) {
  if (!ext.updated_at || !Number.isFinite(Date.parse(ext.updated_at))) throw new Error("Refresh the listing first.");
  if (change === "delete" && confirmation.trim() !== ext.ext_id) throw new Error("Enter the full extension ID.");
  if (change === "cancel" && (!Number.isInteger(version) || (version ?? 0) < 1))
    throw new Error("Select the pending release.");
  const suffix = change === "delete" ? "" : "/" + change;
  return {
    path: "/v1/extensions/" + encodeURIComponent(ext.ext_id) + suffix,
    init: {
      method: change === "delete" ? "DELETE" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        updated_at: ext.updated_at,
        confirm: change === "delete" ? confirmation.trim() : undefined,
        version_code: change === "cancel" ? version : undefined,
      }),
    },
  };
}

export function moveScreenshot(shots: string[], from: number, to: number) {
  if (from < 0 || from >= shots.length || to < 0 || to >= shots.length) return shots;
  const next = shots.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
