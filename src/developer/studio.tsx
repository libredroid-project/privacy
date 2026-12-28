import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  FileSearch,
  FolderOpen,
  Layers,
  Palette as Paint,
  Server,
  Terminal,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  buildPackage,
  contrast,
  initial,
  ink,
  presets,
  project,
  unpack,
  type Draft,
  type Palette,
} from "@/lib/studio";
import { roles } from "@/lib/extension-themes";
import { PreflightPanel } from "./preflight-panel";
import { runPreflight, type PreflightReport } from "./preflight";
import { formatBytes, type DevExtension } from "./types";
import { cn } from "@/lib/utils";

const storage = "koda.studio.v1";
const names = {
  primary: "Accent",
  surface: "Background",
  card: "Cards",
  text: "Text",
  text_dim: "Secondary text",
  outline: "Borders",
  online: "Online",
  error: "Error",
};
const panel = "rounded-2xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-white/[.025]";
const label = "grid min-w-0 gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300";
function load(): Draft {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || "null");
    if (
      saved &&
      typeof saved.dashboard === "boolean" &&
      Object.keys(initial).every((key) => typeof saved[key] === typeof initial[key as keyof Draft]) &&
      roles.every((role) => [saved.dark[role], saved.light[role]].every((c) => /^#[0-9a-f]{6}$/i.test(c)))
    )
      return saved;
  } catch {
    /* local storage can be disabled */
  }
  return initial;
}

function Preview({ d, colors: p }: { d: Draft; colors: Palette }) {
  const shape = { background: p.card, borderColor: p.outline, borderRadius: d.cardRadius };
  return (
    <div
      className="space-y-4 rounded-[26px] border p-5 shadow-sm"
      style={{ background: p.surface, color: p.text, borderColor: p.outline }}
    >
      <div className="flex items-center justify-between gap-3">
        <strong className="text-xl tracking-tight">My servers</strong>
        <Layers className="size-5" />
      </div>
      <div className="space-y-5 border p-4" style={shape}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="size-4" />
            <strong>Survival</strong>
          </div>
          <span className="text-xs font-medium" style={{ color: p.online }}>
            ● Online
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-[13px] tabular-nums">
          {[
            ["Players", "6 / 16"],
            ["TPS", "19.9"],
            ["RAM", "1.2 GB"],
          ].map(([key, v]) => (
            <div key={key}>
              <div className="mb-1 text-xs" style={{ color: p.text_dim }}>
                {key}
              </div>
              {v}
            </div>
          ))}
        </div>
        <div
          className="flex items-center justify-center gap-2 py-2.5 text-sm font-semibold"
          style={{ background: p.primary, color: ink(p.primary), borderRadius: d.buttonRadius }}
        >
          <Terminal className="size-4" />
          Console
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border p-4 text-sm" style={shape}>
        <div>
          <strong>Creative</strong>
          <div className="mt-1 text-xs" style={{ color: p.error }}>
            Offline
          </div>
        </div>
        <ChevronRight className="size-4" />
      </div>
      <p className="text-center text-[11px]" style={{ color: p.text_dim }}>
        Android preview · Sample data
      </p>
    </div>
  );
}

function inspectManifest(files: Record<string, Uint8Array>, extensions: DevExtension[]) {
  const paths = Object.keys(files);
  const keys = paths.filter((path) => path === "manifest.json" || path.endsWith("/manifest.json"));
  if (keys.length !== 1) throw Error("The package needs exactly one manifest.json.");
  const m = JSON.parse(new TextDecoder().decode(files[keys[0]]));
  if (typeof m.id !== "string" || typeof m.name !== "string" || typeof m.license !== "string")
    throw Error("Check id, name and license in the manifest.");
  const prior = extensions.find((ext) => ext.ext_id === m.id);
  const perms: string[] = Array.isArray(m.permissions)
    ? m.permissions.filter((val: unknown) => typeof val === "string")
    : [];
  const report = runPreflight(
    prior ?? {
      ext_id: m.id,
      name: m.name,
      license: m.license,
      description: String(m.description || ""),
      versions: [],
      downloads: 0,
      status: "PENDING",
    },
    files,
    {
      version: String(m.version || ""),
      versionCode: Number(m.versionCode),
      changelog: "",
      permissions: perms,
      minAppVersion: Number(m.minAppVersion || 0),
    },
  );
  const latest = prior?.versions.slice().sort((a, b) => b.version_code - a.version_code)[0];
  return {
    report,
    title: m.name + " · " + m.id,
    next: (latest?.version_code || 0) + 1,
    added: perms.filter((p) => !latest?.permissions?.includes(p)),
    removed: latest?.permissions?.filter((p) => !perms.includes(p)) || [],
    paths: paths.map((path) => [path, formatBytes(files[path].length)]),
  };
}
function Inspector({ extensions }: { extensions: DevExtension[] }) {
  const [result, setResult] = useState<ReturnType<typeof inspectManifest> & { hash: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function inspect(file: File) {
    setError("");
    setResult(undefined);
    setBusy(true);
    try {
      if (file.size > 20 * 1024 * 1024) throw Error("Choose a package under 20 MB.");
      const bytes = await file.arrayBuffer();
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join("");
      setResult({ ...inspectManifest(unpack(new Uint8Array(bytes)), extensions), hash });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <div className={panel}>
        <h2 className="mb-2 font-semibold">Inspect a .kodaext package</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Files stay in this browser. Check the manifest, archive limits and permissions before submitting.
          Sign in to compare with your latest release.
        </p>
        <Input
          type="file"
          accept=".kodaext,.zip"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void inspect(f);
            e.target.value = "";
          }}
        />
        {error && (
          <p role="alert" className="mt-3 text-red-500">
            {error}
          </p>
        )}
      </div>
      {result && (
        <>
          <div className={panel}>
            <h2 className="break-all font-semibold">{result.title}</h2>
            <p className="my-3 break-all font-mono text-xs text-muted-foreground">SHA-256 {result.hash}</p>
            <div className="grid gap-3 text-sm sm:grid-cols-3">
              {[
                ["Next version code", String(result.next)],
                ["New permissions", result.added.join(", ") || "None"],
                ["Removed permissions", result.removed.join(", ") || "None"],
              ].map(([key, v]) => (
                <div key={key}>
                  <div className="text-xs text-muted-foreground">{key}</div>
                  {v}
                </div>
              ))}
            </div>
            <details className="mt-5 text-xs">
              <summary className="cursor-pointer">Package contents · {result.paths.length} files</summary>
              <div className="mt-2 max-h-60 overflow-auto">
                {result.paths.map(([path, size]) => (
                  <div key={path} className="flex justify-between gap-4 py-1 font-mono">
                    <span className="break-all">{path}</span>
                    <span className="shrink-0">{size}</span>
                  </div>
                ))}
              </div>
            </details>
          </div>
          <PreflightPanel report={result.report} />
        </>
      )}
    </div>
  );
}

export default function Studio({
  extensions = [],
  submit,
}: {
  extensions?: DevExtension[];
  submit?: (draft: Draft) => void;
}) {
  const [draft, setDraft] = useState(load);
  const [mode, setMode] = useState<"light" | "dark">("dark");
  const [inspect, setInspect] = useState(false);
  const [saved, setSaved] = useState(false);
  const [report, setReport] = useState<PreflightReport>();
  const [message, setMessage] = useState("");
  const { manifest, files, errors } = useMemo(() => project(draft), [draft]);
  const existing = extensions.find((ext) => ext.ext_id === draft.id);
  const code = Math.max(0, ...(existing?.versions.map((v) => v.version_code) || [])) + 1;
  const colors = draft[mode];
  const ratio = Math.min(
    ...[colors.text, colors.text_dim].flatMap((t) =>
      [colors.card, colors.surface].map((bg) => contrast(bg, t)),
    ),
  );
  const update = (patch: Partial<Draft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setMessage("");
    setReport(undefined);
  };
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(draft));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [draft]);
  function download() {
    try {
      const file = buildPackage(draft);
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMessage("Open Settings → Extensions → + on Android and choose the downloaded file.");
    } catch (err) {
      setMessage((err as Error).message);
    }
  }
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Extension studio</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {saved ? "Draft saved in this browser." : "Local session only."} Downloads are private until you
            submit.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border p-1">
          {[
            ["Design", Paint],
            ["Inspect", FileSearch],
          ].map(([text, Icon], index) => (
            <Button
              key={String(text)}
              size="sm"
              variant={Number(inspect) === index ? "secondary" : "ghost"}
              onClick={() => setInspect(index === 1)}
              aria-pressed={Number(inspect) === index}
            >
              <Icon className="size-4" />
              {String(text)}
            </Button>
          ))}
        </div>
      </header>
      {inspect ? (
        <Inspector extensions={extensions} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,1fr)]">
          <div className="min-w-0 space-y-5">
            <section className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Theme</h2>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(presets).map(([name, p]) => (
                    <Button variant="outline" key={name} size="sm" onClick={() => update(p)}>
                      <span className="size-3 rounded-full" style={{ background: p.dark.primary }} />
                      {name}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  Display name
                  <Input
                    value={draft.name}
                    maxLength={32}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                <label className={label}>
                  Extension ID
                  <Input
                    value={draft.id}
                    maxLength={64}
                    onChange={(e) => update({ id: e.target.value.toLowerCase() })}
                  />
                </label>
              </div>
              <div className="mt-5 flex items-center justify-between gap-2 border-t pt-4">
                {(["dark", "light"] as const).map((key) => (
                  <Button
                    className="flex-1 capitalize"
                    key={key}
                    aria-pressed={mode === key}
                    variant={mode === key ? "secondary" : "ghost"}
                    onClick={() => setMode(key)}
                  >
                    {key} palette
                  </Button>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {roles.map((key) => (
                  <label key={key} className={label}>
                    {names[key]}
                    <div className="flex items-center gap-2 rounded-xl border px-2 py-1.5">
                      <input
                        type="color"
                        className="size-8 shrink-0 cursor-pointer rounded bg-transparent"
                        value={colors[key]}
                        onChange={(e) => update({ [mode]: { ...colors, [key]: e.target.value } })}
                      />
                      <input
                        aria-label={names[key] + " hex"}
                        className="w-full min-w-0 font-mono text-xs uppercase"
                        key={colors[key]}
                        defaultValue={colors[key]}
                        maxLength={7}
                        onBlur={(e) => {
                          if (/^#[0-9a-f]{6}$/i.test(e.target.value))
                            update({ [mode]: { ...colors, [key]: e.target.value } });
                          else e.target.value = colors[key];
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                      />
                    </div>
                  </label>
                ))}
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {(["cardRadius", "buttonRadius"] as const).map((key) => (
                  <label key={key} className={label}>
                    {key === "cardRadius" ? "Card" : "Button"} corners · {draft[key]} dp
                    <input
                      type="range"
                      min="0"
                      max="28"
                      value={draft[key]}
                      onChange={(e) => update({ [key]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
            </section>
            <section className={cn(panel, "space-y-4")}>
              <h2 className="font-semibold">Features</h2>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={draft.dashboard}
                  onChange={(e) => update({ dashboard: e.target.checked })}
                />
                <span>
                  Include a live server monitor
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Adds a read-only screen with players, RAM and TPS. Requests servers.read.
                  </span>
                </span>
              </label>
              <label className={label}>
                Console shortcuts · one per line
                <Textarea
                  rows={3}
                  placeholder={"list\ntime query daytime"}
                  value={draft.commands}
                  onChange={(e) => update({ commands: e.target.value })}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Commands appear as shortcuts when the extension is enabled. Review them before using them on a
                server.
              </p>
            </section>
            <section className={cn(panel, "space-y-4")}>
              <h2 className="font-semibold">Release details</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["author", "license", "version", "versionCode"] as const).map((key) => (
                  <label key={key} className={label}>
                    {key === "versionCode" ? "Version code" : key[0].toUpperCase() + key.slice(1)}
                    <Input
                      type={key === "versionCode" ? "number" : "text"}
                      value={draft[key]}
                      onChange={(e) =>
                        update({ [key]: key === "versionCode" ? Number(e.target.value) : e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
              {existing && (
                <Button variant="outline" size="sm" onClick={() => update({ versionCode: code })}>
                  Use next code · {code}
                </Button>
              )}
              <label className={label}>
                Description
                <Textarea
                  maxLength={600}
                  value={draft.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </label>
              <details className="text-sm">
                <summary className="cursor-pointer">Generated manifest</summary>
                <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-muted p-3 text-xs">
                  {JSON.stringify(manifest, null, 2)}
                </pre>
              </details>
              <Button
                size="sm"
                variant="outline"
                disabled={!!errors.length}
                onClick={() => setReport(inspectManifest(files, extensions).report)}
              >
                <FolderOpen />
                Run package checks
              </Button>
              {report && <PreflightPanel report={report} compact />}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (window.confirm("Replace your local draft with the starter project?")) update(initial);
                }}
              >
                <Undo2 />
                Reset draft
              </Button>
            </section>
          </div>
          <aside className="order-first space-y-4 lg:sticky lg:top-16 lg:order-last">
            <Preview colors={colors} d={draft} />
            <div className={cn(panel, "space-y-3 text-sm")}>
              <div className="flex items-center justify-between">
                <strong>Text contrast</strong>
                <span
                  className={cn(
                    "flex items-center gap-1 font-mono",
                    ratio < 4.5 ? "text-amber-600" : "text-emerald-600 dark:text-emerald-400",
                  )}
                >
                  {ratio >= 4.5 && <Check className="size-4" />}
                  {ratio.toFixed(2)}∶1
                </span>
              </div>
              {ratio < 4.5 && <p>Adjust text or background colors to reach 4.5∶1 for both text styles.</p>}
              <div className="text-xs text-muted-foreground">
                {Object.keys(files).length} files ·{" "}
                {manifest.permissions.join(", ") || "No special permissions"} · Build 8535+
              </div>
              {errors.map((error) => (
                <p key={error} role="alert" className="text-red-500">
                  {error}
                </p>
              ))}
              <Button className="w-full" disabled={!!errors.length} onClick={download}>
                <Download />
                Download .kodaext
              </Button>
              {submit ? (
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={!!errors.length || draft.versionCode < code}
                  onClick={() => submit(draft)}
                >
                  Prepare submission <ArrowUpRight />
                </Button>
              ) : (
                <a className="block text-center underline" href="/developer">
                  Sign in to publish
                </a>
              )}
              {draft.versionCode < code && <p>Choose version code {code} or higher before submitting.</p>}
              {message && <p role="status">{message}</p>}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
