import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, Copy, Download, FileCode2, Globe, Link2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/error-state";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { copyText, formatKb, relativeDate } from "@/lib/format";
import { API_BASE, publicApi } from "@/lib/public-api";
import { safeExternalUrl } from "@/lib/security";
import { permissionLabels } from "@/lib/permission-labels";
import { hasUpdate, type SavedExtensions } from "@/lib/saved-extensions";
import type { CatalogItem, ExtensionDetail, ExtensionVersion } from "./types";
import { ExtensionIcon } from "./extension-icon";
import { ScreenshotGallery } from "./screenshot-gallery";

function PackageInfo({ latest, license }: { latest: ExtensionVersion; license?: string }) {
  const valid = latest.sha256 && /^[a-f0-9]{64}$/i.test(latest.sha256);
  const permissions = latest.permissions;
  return (
    <section aria-label="Package information" className="space-y-4 rounded-xl border border-zinc-500/15 bg-zinc-500/5 p-4">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[
          ["Size", formatKb(latest.file_size)],
          ["App build", latest.min_app_version == null ? "Unknown" : latest.min_app_version ? `${latest.min_app_version}+` : "Any"],
          ["License", license || "Unknown"],
          ["Released", relativeDate(latest.released_at) || "Unknown"],
        ].map(([label, value]) => (
          <div className="min-w-0" key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2 border-t border-zinc-500/15 pt-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="size-4 text-emerald-500" aria-hidden /> Permissions
        </h3>
        {!Array.isArray(permissions) ? <p className="text-xs text-muted-foreground">Unavailable for this release</p>
          : permissions.length ? (
            <ul className="space-y-2 text-xs">
              {permissions.map(key => (
                <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1" key={key}>
                  {Object.hasOwn(permissionLabels, key) ? permissionLabels[key] : "Unrecognized permission"}
                  <code className="break-all text-muted-foreground">{key}</code>
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-muted-foreground">No permissions requested</p>}
      </div>
      {valid && (
        <details className="border-t border-zinc-500/15 pt-3">
          <summary className="cursor-pointer py-1 text-xs text-muted-foreground">SHA-256 checksum</summary>
          <code className="mt-1 block select-all text-xs leading-5 break-all">{latest.sha256}</code>
          <button type="button" className="koda-btn-pill mt-2 h-10 px-3 text-xs" onClick={async () => {
            if (await copyText(latest.sha256!)) toast.success("Checksum copied.");
            else toast.error("Select the checksum to copy it.");
          }}><Copy className="size-3.5" /> Copy checksum</button>
        </details>
      )}
    </section>
  );
}

export function DetailDialog({ extId, preview, saved, onSave, onClose }: {
  extId: string;
  preview?: CatalogItem;
  saved: SavedExtensions;
  onSave: (id: string, version: number | null) => void;
  onClose: () => void;
}) {
  const [retry, setRetry] = useState(0);
  const [detail, setDetail] = useState<ExtensionDetail | null>(null);
  const [error, setError] = useState("");
  const focusOrigin = useRef(document.activeElement);

  useEffect(() => {
    const controller = new AbortController();
    publicApi<{ extension: ExtensionDetail }>(`/v1/extensions/${encodeURIComponent(extId)}`, { signal: controller.signal })
      .then(({ extension }) => {
        if (controller.signal.aborted) return;
        if (!extension || extension.ext_id !== extId || !Array.isArray(extension.versions)) {
          throw new Error("The server returned a different listing. Refresh the store and try again.");
        }
        setDetail(extension);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [extId, retry]);

  // A list item can paint the header and previews immediately. Only a matching detail response enables downloads.
  const ext = detail ?? preview;
  const latest = detail ? detail.versions?.[0] : preview?.latest_version;
  const updated = hasUpdate(saved, extId, latest?.version_code);
  const bookmarked = saved.has(extId);
  const source = safeExternalUrl(detail?.source_url);
  const homepage = safeExternalUrl(detail?.homepage_url);
  const versions = detail?.versions ?? [];
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto overscroll-contain p-0 [overflow-wrap:anywhere] sm:max-w-2xl"
        onCloseAutoFocus={event => {
          const closeFocus = focusOrigin.current;
          if (closeFocus instanceof HTMLElement && closeFocus.isConnected) {
            event.preventDefault();
            closeFocus.focus({ preventScroll: true });
          }
        }}>
        {ext ? (
          <DialogHeader className="gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
            <div className="flex items-start gap-3 pr-9">
              <ExtensionIcon name={ext.name} url={ext.icon_url} size="size-12 sm:size-14" />
              <div className="min-w-0">
                <DialogTitle className="font-display text-lg leading-6 font-medium tracking-tight sm:text-xl">{ext.name}</DialogTitle>
                <DialogDescription className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
                  {ext.author && (
                    <a href={`/store?author=${encodeURIComponent(ext.author)}`} className="font-medium text-foreground underline decoration-zinc-500/50 underline-offset-4">
                      {ext.author}
                    </a>
                  )}
                  {latest && <span className="font-mono">v{latest.version}</span>}
                  <span>{(ext.downloads || 0).toLocaleString()} downloads</span>
                </DialogDescription>
              </div>
            </div>
            <p className="font-mono text-[11px] leading-5 text-muted-foreground">{extId}</p>
            <div className="flex flex-wrap items-center gap-2">
              {detail && latest && (
                <a aria-label="Download .kodaext" className="koda-btn-black h-11 flex-1 px-3 text-sm whitespace-nowrap min-[380px]:px-4 sm:flex-none"
                  href={`${API_BASE}/v1/extensions/${encodeURIComponent(extId)}/download`}
                  target="_blank" rel="noopener noreferrer">
                  <Download className="size-4" /> <span>Download<span className="hidden min-[380px]:inline"> .kodaext</span></span>
                </a>
              )}
              {latest?.version_code && <button type="button" className="koda-btn-pill size-11" aria-pressed={bookmarked}
                aria-label={bookmarked ? "Remove from saved" : "Save extension"} title={bookmarked ? "Remove from saved" : "Save in this browser"}
                onClick={() => onSave(extId, bookmarked ? null : latest.version_code)}>
                <Bookmark className="size-4" fill={bookmarked ? "currentColor" : "none"} />
              </button>}
              <button type="button" className="koda-btn-pill size-11" aria-label="Copy store link" title="Copy store link"
                onClick={async () => {
                  const link = `${location.origin}/store?ext=${encodeURIComponent(extId)}`;
                  if (await copyText(link)) toast.success("Store link copied.");
                  else toast.error("Copy the link from the address bar.");
                }}>
                <Link2 className="size-4" />
              </button>
            </div>
          </DialogHeader>
        ) : (
          <DialogHeader className="sr-only">
            <DialogTitle>Extension</DialogTitle>
            <DialogDescription>Store listing</DialogDescription>
          </DialogHeader>
        )}
        <div className="min-w-0 space-y-5 p-5 sm:p-6">
          {error ? (
            <ErrorState compact title="Could not load this extension" detail={error}
              onRetry={() => { setError(""); setRetry(value => value + 1); }} />
          ) : !detail && (
            <p role="status" className="flex min-h-16 items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 motion-safe:animate-spin" /> Checking the latest release…
            </p>
          )}
          {detail && updated && latest && (
            <section className="rounded-xl bg-blue-500/10 p-4 text-sm">
              <h3 className="font-medium">Updated to v{latest.version}</h3>
              <p className="mt-2 leading-6 whitespace-pre-wrap text-muted-foreground">{latest.changelog || "No release notes."}</p>
              <button type="button" className="koda-btn-pill mt-3 h-10 px-3 text-xs"
                onClick={() => onSave(extId, latest.version_code)}>
                <Check className="size-4" /> Mark as seen
              </button>
            </section>
          )}
          {ext && <ScreenshotGallery name={ext.name} urls={ext.screenshots} />}
          {ext && <p className="text-sm leading-6 whitespace-pre-wrap text-muted-foreground">
            {detail?.description || ext.summary || "No description provided."}
          </p>}
          {detail && latest && <PackageInfo latest={latest} license={ext?.license} />}
          {source || homepage ? (
            <div className="flex flex-wrap gap-4 text-sm">
              {source && <a href={source} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium underline decoration-border underline-offset-4">
                <FileCode2 className="size-4" /> Source code
              </a>}
              {homepage && <a href={homepage} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium underline decoration-border underline-offset-4">
                <Globe className="size-4" /> Homepage
              </a>}
            </div>
          ) : null}
          {versions.length > 0 && (
            <section className="space-y-2">
              <h3 className="mb-3 font-display text-base font-medium">Release history</h3>
              {versions.map((version, index) => (
                <details key={version.version_code} className="rounded-xl border border-zinc-500/15 px-4">
                  <summary className="cursor-pointer py-3.5 text-sm font-medium">
                    v{version.version}
                    <span className="ml-3 text-xs font-normal text-muted-foreground">
                      {index === 0 ? "Latest" : relativeDate(version.released_at)}
                    </span>
                  </summary>
                  <p className="pb-3 text-sm leading-6 whitespace-pre-wrap text-muted-foreground">{version.changelog || "No release notes."}</p>
                  {index !== 0 && <p className="pb-4 text-xs leading-5 text-muted-foreground">
                    Permissions {version.permissions == null ? "unknown" : version.permissions.join(", ") || "none"}
                  </p>}
                </details>
              ))}
              {versions.length > 1 && <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Only the latest version is available for public download. Support can provide older releases for a valid reason within 365 days.
              </p>}
            </section>
          )}
          {detail && <p className="text-xs leading-5 text-muted-foreground">In KodaHosting, open Extensions and choose Discover to install from the store.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
