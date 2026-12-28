import { strToU8, unzipSync, zipSync } from "fflate";
import { roles, themeProblem } from "./extension-themes.ts";

export type Palette = Record<(typeof roles)[number], string>;
export type Draft = {
  id: string;
  name: string;
  author: string;
  version: string;
  versionCode: number;
  license: string;
  description: string;
  dark: Palette;
  light: Palette;
  cardRadius: number;
  buttonRadius: number;
  dashboard: boolean;
  commands: string;
};

function palette(colors: string): Palette {
  return Object.fromEntries(colors.split(" ").map((color, i) => [roles[i], "#" + color])) as Palette;
}
export const presets = {
  Tide: {
    dark: palette("80DFCA 0B1618 132427 EAF8F7 A2BDB9 315251 78E3A4 FF9499"),
    light: palette("10695C EDF7F4 FFFFFF 102B27 476661 BDDAD4 12663B B12443"),
  },
  Iris: {
    dark: palette("BEA6FF 14111D 211D30 F7F4FF BDB4D4 4A405F 83E7BD FFA0B9"),
    light: palette("673DBD F6F4FC FFFFFF 2F2343 625773 D4CAE9 146C48 AA2154"),
  },
  Dune: {
    dark: palette("FFD28B 191612 292319 F9F1DF CCBDA3 61523B 9BD89A F9997E"),
    light: palette("8A5010 F8F4EA FFFDF7 30271A 665B4C E6D9C1 356637 B53B20"),
  },
};
export const initial: Draft = {
  id: "studio.tide",
  name: "Tide",
  author: "",
  version: "1.0.0",
  versionCode: 1,
  license: "MIT",
  description:
    "An adaptive hosting theme with matching light and dark colors, status indicators and custom corners.",
  ...presets.Tide,
  cardRadius: 16,
  buttonRadius: 12,
  dashboard: false,
  commands: "",
};

export function readable(hex: string) {
  const values = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
export function contrast(a: string, b: string) {
  const x = readable(a),
    y = readable(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function ink(hex: string) {
  return readable(hex) > 0.179 ? "#000000" : "#ffffff";
}

const dashboard = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:20px;font:16px system-ui;background:var(--surface,#121212);color:var(--text,#eee)}
article{background:var(--card);border-radius:var(--radius);padding:16px;margin-block:12px}
small{display:block;color:var(--textDim);margin-top:8px}button{padding:10px 18px;font:inherit;border:0;border-radius:var(--button);background:var(--primary);color:var(--ink)}</style>
</head><body><h2>Server monitor</h2><button id="refresh">Refresh</button><main></main><script>
async function refresh(){
  const theme = await window.koda.theme();
  const style = document.documentElement.style;
  for (const [k,v] of Object.entries(theme)) style.setProperty('--'+k,v);
  style.setProperty('--radius',(theme.cardRadius ?? 12)+'px');
  style.setProperty('--button',(theme.buttonRadius ?? 12)+'px');
  style.setProperty('--ink',theme.onPrimary || '#101010');
  const main = document.querySelector('main');
  const data = await window.koda.servers.list();
  main.replaceChildren();
  if (!data.servers?.length) main.textContent = data.error || 'No servers on this device.';
  for (const s of data.servers || []) {
    const card = document.createElement('article');
    card.textContent = s.name + ' · ' + s.state;
    const sub = document.createElement('small');
    sub.textContent = [(s.usedRamMB ?? '—') + ' MB', s.isDatabase ? '' : (s.tps?.toFixed(1) ?? '—') + ' TPS',
      s.isDatabase ? '' : (s.onlinePlayers ?? '—') + ' / ' + s.maxPlayers + ' players'].filter(Boolean).join(' · ');
    card.append(sub); main.append(card);
  }
}
document.querySelector('button').onclick=refresh;
refresh();
</script></body></html>`;

export function project(d: Draft) {
  const commands = [
    ...new Set(
      d.commands
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  const theme = {
    id: "adaptive",
    name: d.name.trim(),
    color: d.dark.primary,
    colors: d.dark,
    lightColors: d.light,
    cardRadius: d.cardRadius,
    buttonRadius: d.buttonRadius,
  };
  const manifest = {
    schema: 1,
    id: d.id.trim(),
    name: d.name.trim(),
    author: d.author.trim(),
    license: d.license.trim(),
    version: d.version.trim(),
    versionCode: d.versionCode,
    description: d.description.trim(),
    minAppVersion: 8535,
    permissions: d.dashboard ? ["servers.read"] : [],
    ...(d.dashboard ? { ui: { entry: "monitor.html", title: "Server monitor" } } : {}),
    contributes: { themes: [theme], ...(commands.length ? { ui: { console_chips: commands } } : {}) },
  };
  const errors = [themeProblem([theme])].filter(Boolean);
  if (!/^[a-z0-9]+(\.[a-z0-9_-]+)+$/.test(manifest.id) || manifest.id.length > 64)
    errors.push("Use a dotted lowercase extension ID up to 64 characters.");
  if (
    manifest.name.length < 2 ||
    !manifest.license ||
    manifest.license.length > 64 ||
    manifest.author.length > 64 ||
    manifest.description.length > 600
  )
    errors.push("Check the name, license, author and description lengths.");
  if (
    !/^\d+(\.\d+)*$/.test(manifest.version) ||
    manifest.version.length > 24 ||
    !Number.isInteger(d.versionCode) ||
    d.versionCode < 1 ||
    d.versionCode > 1000000000
  )
    errors.push("Use a numeric version and a positive whole version code.");
  if (commands.length > 16 || commands.some((cmd) => cmd.length > 64 || /[\x00-\x1f]/.test(cmd)))
    errors.push("Use up to 16 single-line commands, each up to 64 characters.");
  const files: Record<string, Uint8Array> = {
    "manifest.json": strToU8(JSON.stringify(manifest, null, 2) + "\n"),
    "README.md": strToU8(
      "# " + manifest.name + "\n\n" + manifest.description + "\n\nApply in Settings → Appearance → Themes.\n",
    ),
  };
  if (d.dashboard) files["monitor.html"] = strToU8(dashboard);
  return { manifest, files, errors };
}
export function buildPackage(d: Draft) {
  const { manifest, files, errors } = project(d);
  if (errors.length) throw Error(errors[0]);
  const bytes = zipSync(files, { level: 6, mtime: new Date(2026, 0, 1) });
  return new File([new Uint8Array(bytes)], manifest.id + "-" + manifest.version + ".kodaext", {
    type: "application/zip",
  });
}

/** Bound the archive before extraction. Inspection never injects file content into the page. */
export function unpack(bytes: Uint8Array) {
  if (bytes.length > 20 * 1024 * 1024) throw Error("Packages can be at most 20 MB.");
  let size = 0;
  const paths = new Set<string>();
  return unzipSync(bytes, {
    filter: (file) => {
      const { name, originalSize } = file;
      if (paths.has(name)) throw Error("Duplicate package path.");
      paths.add(name);
      size += originalSize;
      if (paths.size > 800 || size > 60 * 1024 * 1024 || originalSize > 5 * 1024 * 1024)
        throw Error("Package exceeds the file count or extraction limits.");
      if (
        name.includes("\\") ||
        name.startsWith("/") ||
        name.split("/").some((part) => ["..", ".", "__proto__"].includes(part))
      )
        throw Error("Unsafe package path.");
      return !name.endsWith("/");
    },
  });
}
