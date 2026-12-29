import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  FileArchive,
  Image as ImageIcon,
  Loader2,
  Package,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { DevExtension, DevVersion } from "@/developer/types";
import { formatBytes, formatDate, latestVersion, PERMISSIONS } from "@/developer/types";
import { useReleaseUpload } from "./use-release-upload";
import { reviewPackage, type PackageAudit } from "@/developer/preflight";
import type { InspectionResult } from "./release-check.worker";
import { newestApproved } from "@/lib/release-diff";
import { ReleaseChanges } from "./release-changes";
import { PreflightPanel } from "@/developer/preflight-panel";
import { cn } from "@/lib/utils";

function nextVersionCode(ext: DevExtension): number {
  return Math.max(0, ...ext.versions.map((version) => version.version_code)) + 1;
}

function bumpPatch(version?: string): string {
  const parts = (version || "0.0.0").split(".").map((part) => parseInt(part, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[parts.length - 1] += 1;
  return parts.join(".");
}

const INPUT_CLASS =
  "rounded-xl border-zinc-200 bg-white text-zinc-950 placeholder:text-zinc-400 dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-white dark:placeholder:text-zinc-500";

export function ReleaseScreen({
  ext,
  onBack,
  onPublished,
  onEditListing,
}: {
  ext: DevExtension;
  onBack: () => void;
  onPublished: () => void;
  onEditListing: () => void;
}) {
  const latest = latestVersion(ext) as DevVersion | undefined;
  const approved = newestApproved(ext.versions);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const inspector = useRef<Worker | null>(null);
  const [checking, setChecking] = useState(false);
  const [audit, setAudit] = useState<PackageAudit | null>(null);
  const manifest = audit?.manifest;
  const [version, setVersion] = useState("");
  const [versionCode, setVersionCode] = useState(String(nextVersionCode(ext)));
  const [changelog, setChangelog] = useState("");
  const [permissions, setPermissions] = useState<string[]>(latest?.permissions || []);
  const [minAppVersion, setMinAppVersion] = useState(String(latest?.min_app_version ?? 0));
  const [dragging, setDragging] = useState(false);

  const suggestedCode = nextVersionCode(ext);
  const { busy, interrupted, stage, error, setError, submit: send } = useReleaseUpload(ext, true, suggestedCode);

  useEffect(() => {
    setVersion(bumpPatch(latest?.version));
    setVersionCode(String(suggestedCode));
    setChangelog("");
    setPermissions(latest?.permissions || []);
    setMinAppVersion(String(latest?.min_app_version ?? 0));
    setFile(null);
    setBytes(null);
    setAudit(null);
    setChecking(false);
    setError("");
    return () => {
      inspector.current?.terminate();
      inspector.current = null;
    };
  }, [ext.ext_id, latest?.version, latest?.version_code, suggestedCode]);

  function pick(next: File | undefined) {
    if (!next || busy || interrupted) return;
    inspector.current?.terminate();
    inspector.current = null;
    setError("");
    setChecking(false);
    setBytes(null);
    setFile(null);
    setAudit(null);
    if (next.size > 20 * 1024 * 1024 || !next.size) {
      setError("Choose a nonempty package up to 20 MiB.");
      return;
    }
    setChecking(true);
    function failed() {
      inspector.current?.terminate();
      inspector.current = null;
      setChecking(false);
      setError("The package check could not start. Reload the page and try again.");
    }
    try {
      const worker = new Worker(new URL("./release-check.worker.ts", import.meta.url), { type: "module" });
      inspector.current = worker;
      worker.onerror = worker.onmessageerror = () => {
        if (inspector.current === worker) failed();
      };
      worker.onmessage = ({ data }: MessageEvent<InspectionResult>) => {
        if (inspector.current !== worker) return;
        inspector.current = null;
        worker.terminate();
        setChecking(false);
        if ("error" in data) {
          setError(data.error);
          return;
        }
        const parsed = data.audit.manifest!;
        setFile(next);
        setBytes(data.bytes);
        setAudit(data.audit);
        setVersion(parsed.version || bumpPatch(latest?.version));
        setVersionCode(String(Math.max(suggestedCode, parsed.versionCode || suggestedCode)));
        setPermissions(parsed.permissions.filter(p => PERMISSIONS.includes(p as (typeof PERMISSIONS)[number])));
        setMinAppVersion(String(parsed.minAppVersion || 0));
      };
      worker.postMessage({ file: next, extension: ext });
    } catch {
      failed();
    }
  }

  const report = useMemo(() => {
    if (!audit) return null;
    return reviewPackage(audit, {
      version: version.trim(),
      versionCode: parseInt(versionCode, 10) || 0,
      changelog,
      permissions,
      minAppVersion: Math.max(0, parseInt(minAppVersion, 10) || 0),
    });
  }, [audit, version, versionCode, changelog, permissions, minAppVersion]);

  async function submit() {
    if (busy || checking) return;
    if (!bytes || !file || !report) {
      setError("Pick the .kodaext package first.");
      return;
    }
    const code = parseInt(versionCode, 10);
    if (!/^[0-9]+(\.[0-9]+)*$/.test(version.trim())) {
      setError("The version must look like 1.2.0.");
      return;
    }
    if (!code || code <= (latest?.version_code ?? 0)) {
      setError(`The version code must be higher than ${latest?.version_code ?? 0}.`);
      return;
    }
    if (manifest && Number(manifest.versionCode) !== code) {
      setError(
        `manifest.json says versionCode ${manifest.versionCode}, the form says ${code}. They must match, otherwise the server rejects the package.`,
      );
      return;
    }
    if (!report.ok) {
      setError(`Fix the ${report.fails} blocking check${report.fails === 1 ? "" : "s"} before sending the release.`);
      return;
    }
    const sent = await send(() => bytes, {
      version: version.trim(),
      versionCode: code,
      changelog: changelog.trim(),
      permissions,
      minAppVersion: Math.max(0, parseInt(minAppVersion, 10) || 0),
    });
    if (sent) {
      onPublished();
      onBack();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={() => { if (interrupted) onPublished(); onBack(); }}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            <ArrowLeft className="size-3.5" /> All releases
          </button>
          <h1 className="mt-3 font-display text-2xl font-medium tracking-[-0.03em] text-zinc-950 dark:text-white">
            New release for {ext.name}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            The package goes through the same review as a first submission. Last release: v
            {latest?.version || "-"} ({latest?.version_code ?? 0}).
          </p>
        </div>
        <span className="font-mono text-xs text-zinc-500">{formatDate(latest?.created_at)}</span>
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,1fr)_300px]">
        <fieldset disabled={busy || !!interrupted} className="min-w-0 space-y-6">
          <div className="resend-glass-panel rounded-2xl p-6">
            <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">Package</h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              A .kodaext archive with manifest.json at the root. Maximum 20 MiB.
            </p>
            <button
              type="button"
              disabled={busy}
              aria-busy={checking}
              onClick={() => input.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                pick(event.dataTransfer.files?.[0]);
              }}
              className={cn(
                "mt-4 flex w-full items-center gap-3 rounded-xl border border-dashed p-3 text-left transition-colors sm:gap-4 sm:p-6",
                dragging
                  ? "border-brand bg-brand/10"
                  : "border-zinc-300 hover:bg-black/[0.02] dark:border-white/[0.12] dark:hover:bg-white/[0.03]",
              )}
            >
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 sm:size-12 text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-200">
                {file ? <FileArchive className="size-6" /> : <UploadCloud className="size-6" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-medium text-zinc-950 [overflow-wrap:anywhere] dark:text-white">
                  {checking ? "Checking package…" : file ? file.name : "Drop the .kodaext file here"}
                </p>
                <p className="mt-0.5 font-mono text-xs text-zinc-500">
                  {file
                    ? `${formatBytes(file.size)}   ${audit?.count ?? 0} files`
                    : "or choose a file"}
                </p>
              </div>
              {file ? (
                <span className="hidden shrink-0 items-center gap-1.5 font-mono text-[11px] text-emerald-700 sm:inline-flex dark:text-emerald-400">
                  <span className="size-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                  Loaded
                </span>
              ) : null}
            </button>
            <input
              ref={input}
              type="file"
              accept=".kodaext,.zip,application/zip"
              className="sr-only"
              onChange={(event) => {
                pick(event.target.files?.[0]);
                event.target.value = "";
              }}
            />

            {manifest ? (
              <dl className="mt-4 grid min-w-0 gap-3 rounded-xl bg-zinc-100/80 p-3.5 text-xs [overflow-wrap:anywhere] sm:grid-cols-2 dark:bg-white/[0.03]">
                <div>
                  <dt className="text-zinc-500">Manifest id</dt>
                  <dd className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100">{manifest.id || "missing"}</dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Manifest version</dt>
                  <dd className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100">
                    {manifest.version || "missing"} ({manifest.versionCode || "?"})
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">License</dt>
                  <dd className="mt-0.5 text-zinc-900 dark:text-zinc-100">{manifest.license || "missing"}</dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Permissions in package</dt>
                  <dd className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100">
                    {!manifest.permissionsValid ? "Invalid list" : manifest.permissions.length ? manifest.permissions.join(", ") : "none"}
                  </dd>
                </div>
              </dl>
            ) : null}
          </div>

          <div className="resend-glass-panel rounded-2xl p-6">
            <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">
              Release notes
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              Version, changelog, and minimum app build required for this release.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="rel-version" className="text-xs text-zinc-600 dark:text-zinc-400">
                  Version name
                </Label>
                <Input
                  id="rel-version"
                  value={version}
                  onChange={(event) => setVersion(event.target.value)}
                  placeholder="1.2.0"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rel-code" className="text-xs text-zinc-600 dark:text-zinc-400">
                  Version code
                </Label>
                <Input
                  id="rel-code"
                  value={versionCode}
                  onChange={(event) => setVersionCode(event.target.value.replace(/[^0-9]/g, ""))}
                  inputMode="numeric"
                  placeholder={String(suggestedCode)}
                  className={INPUT_CLASS}
                />
                <p className="text-xs text-zinc-500">Must match manifest.json.</p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="rel-changelog" className="text-xs text-zinc-600 dark:text-zinc-400">
                  What changed
                </Label>
                <span className="font-mono text-[11px] text-zinc-500">{changelog.length}/4000</span>
              </div>
              <Textarea
                id="rel-changelog"
                value={changelog}
                rows={5}
                maxLength={4000}
                onChange={(event) => setChangelog(event.target.value)}
                placeholder="Shown to users with the update."
                className={INPUT_CLASS}
              />
            </div>

            <div className="mt-4 space-y-2">
              <Label htmlFor="rel-min" className="text-xs text-zinc-600 dark:text-zinc-400">
                Minimum app version code
              </Label>
              <Input
                id="rel-min"
                value={minAppVersion}
                onChange={(event) => setMinAppVersion(event.target.value.replace(/[^0-9]/g, ""))}
                inputMode="numeric"
                className={INPUT_CLASS}
              />
              <p className="text-xs text-zinc-500">
                0 works on every app build. Otherwise only builds from this code onward can install the update. Must match manifest.json.
              </p>
            </div>
          </div>

          <div className="resend-glass-panel rounded-2xl p-6">
            <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">
              Permissions
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              Written to the release and compared against manifest.json.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 min-[440px]:grid-cols-2 sm:grid-cols-3">
              {PERMISSIONS.map((permission) => (
                <label
                  key={permission}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 font-mono text-xs text-zinc-800 transition-colors hover:bg-black/[0.02] dark:border-white/[0.08] dark:text-zinc-200 dark:hover:bg-white/[0.03]"
                >
                  <Checkbox
                    checked={permissions.includes(permission)}
                    onCheckedChange={(checked) =>
                      setPermissions((current) =>
                        checked ? [...current, permission] : current.filter((item) => item !== permission),
                      )
                    }
                  />
                  {permission}
                </label>
              ))}
            </div>
            {manifest && manifest.permissionsValid ? (
              <p className="mt-3 text-xs text-zinc-500">
                Package manifest:{" "}
                <span className="font-mono text-zinc-700 dark:text-zinc-300">
                  {manifest.permissions.length ? manifest.permissions.join(", ") : "none"}
                </span>
              </p>
            ) : null}
          </div>

          {file && manifest && approved && (
            <section aria-label="Package comparison" className="resend-glass-panel min-w-0 rounded-2xl p-5 text-zinc-950 dark:text-zinc-100">
              <h2 className="font-display text-base font-medium">Changes since {approved.version}</h2>
              <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                Last approved release compared with the selected package.
              </p>
              <ReleaseChanges before={approved} after={{
                file_size: file.size, permissions: manifest.permissionsValid ? manifest.permissions : null,
                min_app_version: manifest.minAppVersion,
              }} />
            </section>
          )}
          {report ? <PreflightPanel report={report} /> : null}

          <div className="resend-glass-panel rounded-2xl p-6">
            <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">
              Store listing
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              The release uses your current listing. You can update it anytime without publishing a new version.
            </p>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-zinc-500">Name</dt>
                <dd className="mt-0.5 text-zinc-900 dark:text-zinc-100">{ext.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Category</dt>
                <dd className="mt-0.5 text-zinc-900 dark:text-zinc-100">{ext.category || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">License</dt>
                <dd className="mt-0.5 font-mono text-xs text-zinc-900 dark:text-zinc-100">
                  {ext.license || "missing"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Author</dt>
                <dd className="mt-0.5 text-zinc-900 dark:text-zinc-100">{ext.author || "-"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-zinc-500">Short description</dt>
                <dd className="mt-0.5 text-zinc-600 dark:text-zinc-400">{ext.summary || "missing"}</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-zinc-200/70 pt-4 dark:border-white/[0.06]">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-500">
                <ImageIcon className="size-3.5" />
                {ext.icon_url ? "Icon set" : "No icon"} · {ext.screenshots?.length || 0}/6 screenshots
              </span>
              <button
                type="button"
                onClick={onEditListing}
                className="koda-btn-pill ml-auto h-8 px-3.5 text-xs"
              >
                Edit store listing
              </button>
            </div>
          </div>
        </fieldset>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="resend-glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Package className="size-4 text-zinc-500" />
              <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">
                Release summary
              </h2>
            </div>
            <dl className="mt-3.5 divide-y divide-zinc-200/70 text-sm dark:divide-white/[0.06]">
              <div className="flex items-baseline justify-between gap-3 py-2 first:pt-0">
                <dt className="text-zinc-500">Version</dt>
                <dd className="font-mono text-xs text-zinc-900 dark:text-zinc-100">{version || "-"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-zinc-500">Code</dt>
                <dd className="font-mono text-xs text-zinc-900 dark:text-zinc-100">{versionCode || "-"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-zinc-500">Package</dt>
                <dd className="font-mono text-xs text-zinc-900 dark:text-zinc-100">
                  {file ? formatBytes(file.size) : "-"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2 last:pb-0">
                <dt className="text-zinc-500">Permissions</dt>
                <dd className="font-mono text-xs text-zinc-900 dark:text-zinc-100">{permissions.length}</dd>
              </div>
            </dl>

            <div className="mt-4 flex items-center gap-2 rounded-xl bg-zinc-100/80 p-3 text-xs text-zinc-700 dark:bg-white/[0.04] dark:text-zinc-300">
              <ShieldCheck
                className={cn(
                  "size-4 shrink-0",
                  report?.ok ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500",
                )}
              />
              <span>
                {report
                  ? `${report.passes} passed · ${report.warns} warnings · ${report.fails} blocking`
                  : checking ? "Checking package on this device…" : "Checks run once a package is loaded."}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || checking || !file || !report?.ok}
              className="koda-btn-black mt-4 h-10 w-full px-4 text-xs disabled:opacity-45"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
              {interrupted ? `Retry ${interrupted.step}` : "Send to review"}
            </button>
            <button
              type="button"
              onClick={() => { if (interrupted) onPublished(); onBack(); }}
              disabled={busy}
              className="koda-btn-pill mt-2 h-9 w-full px-4 text-xs disabled:opacity-45"
            >
              {interrupted ? "Check releases" : "Cancel"}
            </button>

            {stage ? (
              <p role="status" className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
                <Loader2 className="size-3.5 animate-spin" /> {stage}
              </p>
            ) : null}
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-dashed border-zinc-200 p-3.5 text-xs leading-5 text-zinc-500 dark:border-white/[0.1] dark:text-zinc-400">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>
              The uploaded package must pass verification before review. Store downloads keep serving the current approved version.
            </span>
          </div>

          {error ? (
            <Alert variant="destructive" className="rounded-2xl">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>
      </div>
    </div>
  );
}
