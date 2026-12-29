import { ListingAction } from "./management";
import { lazy, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { SectionLoader } from "@/components/section-loader";
import { AlertCircle, Check, ChevronDown, Columns2, Copy, Loader2, Plus, ShieldAlert, Undo2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api";
import type { DevExtension, DevVersion } from "@/developer/types";
import { formatBytes, formatDateTime, latestVersion, pendingVersion, statusDotClasses } from "@/developer/types";
import { cn } from "@/lib/utils";

const CompareReleases = lazy(() => import("./compare-releases").then(m => ({ default: m.CompareReleases })));

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500 transition-colors hover:text-zinc-950 dark:hover:text-white"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Clipboard unavailable. Select the digest to copy it.");
        }
      }}
    >
      {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function VersionRow({ version, selected }: { version: DevVersion; selected: boolean }) {
  const [open, setOpen] = useState(selected);
  const control = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!selected) return;
    control.current?.focus({ preventScroll: true });
    control.current?.scrollIntoView({ block: "start" });
  }, [selected]);
  const tone = statusDotClasses(version.status);
  const id = "release-" + version.version_code;
  return (
    <li className="min-w-0 border-t border-zinc-200/70 dark:border-white/[0.06]">
      <button ref={control} type="button" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={`Release ${version.version}, build ${version.version_code}, ${version.status.toLowerCase()}`}
        className="grid w-full min-w-0 scroll-mt-20 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 rounded-lg py-3.5 text-left text-xs transition-colors hover:bg-black/[0.025] focus-visible:outline-2 sm:grid-cols-[minmax(0,1fr)_7rem_5rem_minmax(0,1fr)_auto] dark:hover:bg-white/[0.03]"
        onClick={() => setOpen(value => !value)}>
        <span className="min-w-0 font-mono break-all text-zinc-900 dark:text-zinc-100">
          {version.version} <span className="ml-1 text-zinc-500">({version.version_code})</span>
        </span>
        <span className={cn("inline-flex items-center gap-1.5 font-mono text-[11px] font-medium", tone.text)}>
          <span className={cn("size-1.5 rounded-full", tone.dot)} />{version.status}
        </span>
        <span className="col-start-2 row-start-2 font-mono tabular-nums text-zinc-500 sm:col-auto sm:row-auto dark:text-zinc-400">
          {formatBytes(version.file_size)}
        </span>
        <span className="col-start-1 row-start-2 text-zinc-500 sm:col-auto sm:row-auto dark:text-zinc-400">
          {formatDateTime(version.created_at)}
        </span>
        <ChevronDown aria-hidden className={cn("col-start-3 row-span-2 row-start-1 size-4 text-zinc-500 motion-safe:transition-transform sm:col-auto sm:row-auto", open && "rotate-180")} />
      </button>
      {open && (
        <div id={id} className="mb-3 min-w-0 rounded-xl bg-zinc-50 p-4 [overflow-wrap:anywhere] dark:bg-white/[0.035]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="font-mono text-[10.5px] font-medium tracking-[0.06em] text-zinc-500 uppercase">
                  Changelog
                </p>
                <p className="whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-200">
                  {version.changelog || "No changelog."}
                </p>
              </div>
              <div className="space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                <p>
                  <span className="text-zinc-500">Permissions:</span>{" "}
                  <span className="font-mono">
                    {version.permissions == null ? "unknown" : version.permissions.join(", ") || "none"}
                  </span>
                </p>
                <p>
                  <span className="text-zinc-500">Min app version:</span>{" "}
                  <span className="font-mono">{version.min_app_version ?? "unknown"}</span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-zinc-500">SHA-256:</span>
                  <span className="min-w-0 truncate font-mono select-all" title={version.sha256 || undefined}>{version.sha256 || "-"}</span>
                  {version.sha256 ? <CopyButton value={version.sha256} /> : null}
                </p>
                <p>
                  <span className="text-zinc-500">Uploaded:</span>{" "}
                  <span className="font-mono">{formatDateTime(version.created_at)}</span>
                </p>
                {version.verified_at ? (
                  <p>
                    <span className="text-zinc-500">Package verified:</span>{" "}
                    <span className="font-mono">{formatDateTime(version.verified_at)}</span>
                  </p>
                ) : null}
                {version.reviewed_at ? (
                  <p>
                    <span className="text-zinc-500">Reviewed:</span>{" "}
                    <span className="font-mono">{formatDateTime(version.reviewed_at)}</span>
                  </p>
                ) : null}
              </div>
            </div>
            {version.review_note ? (
              <p
                className={cn(
                  "mt-3 rounded-xl border p-3 text-sm",
                  version.status === "REJECTED"
                    ? "border-red-500/25 bg-red-500/5 text-red-700 dark:text-red-400"
                    : "border-zinc-200 bg-white text-zinc-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300",
                )}
              >
                <span className="font-medium">Review note: </span>
                {version.review_note}
              </p>
            ) : null}
        </div>
      )}
    </li>
  );
}

export function VersionsPanel({
  ext,
  versionCode,
  onChanged,
  onEditCode,
  onNewRelease,
}: {
  ext: DevExtension;
  versionCode?: number;
  onChanged: () => void;
  onEditCode: () => void;
  onNewRelease: () => void;
}) {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const latest = latestVersion(ext);
  const pending = pendingVersion(ext);
  const [comparing, setComparing] = useState(false);
  const compareButton = useRef<HTMLButtonElement>(null);
  const versions = useMemo(() => [...ext.versions].sort((a, b) => b.version_code - a.version_code), [ext.versions]);

  async function withdraw() {
    setBusy(true);
    setError("");
    try {
      await api(`/v1/extensions/${encodeURIComponent(ext.ext_id)}/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      setWithdrawOpen(false);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      {comparing && versions.length >= 2 && (
        <SectionLoader label="the comparison">
          <CompareReleases versions={versions} onClose={() => {
            setComparing(false);
            compareButton.current?.focus();
          }} />
        </SectionLoader>
      )}
      {ext.review_note ? (
        <div
          className={cn(
            "flex items-start gap-3 rounded-2xl border p-4",
            ext.status === "REJECTED" || ext.status === "DELISTED"
              ? "border-red-500/25 bg-red-500/5 dark:bg-red-500/10"
              : "resend-glass-panel border-transparent",
          )}
        >
          {ext.status === "REJECTED" || ext.status === "DELISTED" ? (
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400" />
          ) : (
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-zinc-500" />
          )}
          <div>
            <p className="font-display text-sm font-medium text-zinc-950 dark:text-white">
              {ext.status === "REJECTED" || ext.status === "DELISTED"
                ? "The review rejected this extension"
                : "Review note"}
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{ext.review_note}</p>
          </div>
        </div>
      ) : null}

      <div className="resend-glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">Releases</h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              Every version of {ext.name}. Each new release goes through review.
            </p>
          </div>
          <div className={cn("grid w-full grid-cols-2 items-center gap-2 sm:flex sm:w-auto", comparing && "grid-cols-1")}>
            {versions.length >= 2 && (
              <button type="button" ref={compareButton} aria-expanded={comparing}
                className="koda-btn-pill h-11 px-2 text-xs sm:px-3 sm:h-9"
                onClick={() => setComparing(value => !value)}>
                <Columns2 className="size-3.5" /> {comparing ? "Hide comparison" : "Compare"}
              </button>
            )}
            <button
              type="button"
              onClick={onEditCode}
              disabled={!latest}
              className="koda-btn-pill h-11 px-2 text-xs sm:px-3 disabled:opacity-45 sm:h-9"
            >
              Edit package
            </button>
            <button
              type="button"
              onClick={onNewRelease}
              disabled={Boolean(pending)}
              title={pending ? "A submission is already pending" : undefined}
              className={cn("koda-btn-black h-11 px-2 text-xs disabled:opacity-45 sm:h-9 sm:px-3", versions.length >= 2 && !comparing && "col-span-2")}
            >
              <Plus className="size-3.5" />
              New release
            </button>
          </div>
        </div>

        {pending && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 text-sm dark:border-white/10">
            <div className="min-w-0 flex-1 basis-52 [overflow-wrap:anywhere]">
              {pending.verified_at === null ? (
                <>
                  <span>v{pending.version} ({pending.version_code}) has not finished verification.</span>
                  <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                    If the upload stopped, retry in the original tab. Cancel the submission to release the review slot.
                  </p>
                  <button type="button" className="koda-btn-pill mt-2 h-9 px-3 text-xs" onClick={onChanged}>
                    Refresh status
                  </button>
                </>
              ) : <span>v{pending.version} ({pending.version_code}) is waiting for review.</span>}
            </div>
            <ListingAction ext={ext} action="cancel" version={pending} onChanged={onChanged} />
          </div>
        )}

        {ext.versions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-zinc-200 p-8 text-center text-sm text-zinc-500 dark:border-white/[0.1] dark:text-zinc-400">
            No release yet.
          </p>
        ) : (
          <div className="mt-5">
            <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_7rem_5rem_minmax(0,1fr)_auto] gap-x-3 pb-2.5 font-mono text-[10.5px] font-medium tracking-[0.06em] text-zinc-500 uppercase sm:grid">
              <span>Version</span><span>Status</span><span>Size</span><span>Uploaded</span><span className="w-4" />
            </div>
            <ul aria-label="Release history">
              {versions.map(version => <VersionRow key={version.version_code} version={version} selected={version.version_code === versionCode} />)}
            </ul>
          </div>
        )}

        {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/70 pt-4 dark:border-white/[0.06]">
          <p className="max-w-lg text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            Withdrawing removes the extension from the store immediately. Your releases and packages stay here, and your next release puts it back into review.
          </p>
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            disabled={ext.status === "WITHDRAWN"}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-zinc-600 transition-colors hover:bg-red-500/10 hover:text-red-600 disabled:opacity-45 dark:text-zinc-400 dark:hover:text-red-400"
          >
            <Undo2 className="size-3.5" />
            {ext.status === "WITHDRAWN" ? "Withdrawn" : "Withdraw extension"}
          </button>
        </div>
      </div>

      <AlertDialog open={withdrawOpen} onOpenChange={(open) => (busy ? null : setWithdrawOpen(open))}>
        <AlertDialogContent className="rounded-2xl border-zinc-200 bg-white dark:border-white/[0.1] dark:bg-[#0b0b0e]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Withdraw "{ext.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              The listing disappears from the store immediately. The next release brings it back into review.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy} className="rounded-full">
              Keep it listed
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-red-600 text-white hover:bg-red-500"
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void withdraw();
              }}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Withdraw
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
