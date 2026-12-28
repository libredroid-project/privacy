// SPDX-License-Identifier: GPL-3.0-only
// Mirrors ExtensionManifest. Keep checks identical to the developer studio.
export const roles = ["primary","surface","card","text","text_dim","outline","online","error"] as const;
const hex = /^#[0-9a-f]{6}$/i;

export function themeProblem(value: unknown): string {
  if (value === undefined) return "";
  if (!Array.isArray(value) || value.length > 8) return "Provide an array of up to eight themes.";
  const ids = new Set<string>();
  for (const theme of value) {
    if (typeof theme?.id !== "string" || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(theme.id) || ids.has(theme.id))
      return "Every theme needs a unique lowercase ID of 2–32 characters.";
    ids.add(theme.id);
    if (typeof theme.name !== "string" || !theme.name.trim() || theme.name.length > 32)
      return "Theme names must be 1–32 characters.";
    if (typeof theme.color !== "string" || !hex.test(theme.color)) return "Choose a #RRGGBB seed color.";
    for (const key of ["cardRadius","buttonRadius"]) {
      if (key in theme && (!Number.isInteger(theme[key]) || theme[key] < 0 || theme[key] > 28))
        return key + " must be a whole number between 0 and 28.";
    }
    for (const key of ["colors", "lightColors"]) {
      if (!(key in theme)) continue;
      const palette = theme[key];
      if (!palette || typeof palette !== "object" || Array.isArray(palette)) return key + " must be a color map.";
      for (const [role, color] of Object.entries(palette)) {
        if (!roles.some(name => name === role)) return "Unknown theme role " + role + ".";
        if (typeof color !== "string" || !hex.test(color)) return role + " needs a #RRGGBB value.";
      }
    }
  }
  return "";
}
