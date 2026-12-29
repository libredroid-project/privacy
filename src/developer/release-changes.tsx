import { ArrowRight, Minus, Plus } from "lucide-react";
import { formatBytes } from "./types";
import { releaseDiff, type ReleaseFacts } from "@/lib/release-diff";
import { cn } from "@/lib/utils";
import { permissionLabels } from "@/lib/permission-labels";

function build(value?: number | null) {
  return value == null ? "Unknown" : value === 0 ? "Any build" : String(value);
}

function AccessList({ title, items, added = false }: { title: string; items: string[]; added?: boolean }) {
  if (!items.length) return null;
  const Icon = added ? Plus : Minus;
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{title}</h4>
      {items.map(key => (
        <div key={key} className="flex items-start gap-2">
          <Icon className={cn("mt-0.5 size-4 shrink-0", added ? "text-blue-600 dark:text-blue-400" : "text-zinc-500")} aria-hidden />
          <div className="min-w-0">
            <code className="block text-xs leading-5 break-all text-zinc-950 dark:text-zinc-100">{key}</code>
            {Object.hasOwn(permissionLabels, key) && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{permissionLabels[key]}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReleaseChanges({ before, after }: { before: ReleaseFacts; after: ReleaseFacts }) {
  const { bytes, build: delta, permissions, identical } = releaseDiff(before, after);
  const maxBytes = Math.max(before.file_size || 0, after.file_size || 0, 1);
  const sizeChange = bytes === null ? "Unavailable" : bytes === 0 ? "Unchanged"
    : (bytes > 0 ? "+" : "−") + formatBytes(Math.abs(bytes));

  return (
    <div className="mt-4 divide-y divide-zinc-200/80 text-sm dark:divide-white/[0.08]" aria-live="polite">
      <section className="pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-medium">Package size</h3>
          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{sizeChange}</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-6">
          {[before, after].map((version, index) => (
            <div key={index} className="min-w-0">
              <span className="sr-only">{index === 0 ? "Before" : "After"}</span>
              <span className="font-mono text-xs tabular-nums" title={version.file_size ? version.file_size.toLocaleString()+" bytes" : undefined}>
                {version.file_size ? formatBytes(version.file_size) : "Unknown"}
              </span>
              {bytes !== null && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/[0.08]" aria-hidden>
                  <div className={cn("h-full rounded-full motion-safe:transition-[width]", index ? "bg-blue-500 dark:bg-blue-400" : "bg-zinc-400")}
                    style={{ width: (100 * version.file_size! / maxBytes) + "%" }} />
                </div>
              )}
            </div>
          ))}
        </div>
        {identical && <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Both packages have the same SHA-256 digest.</p>}
      </section>

      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
        <h3 className="font-medium">Minimum app build</h3>
        <span className="inline-flex items-center gap-2 font-mono text-xs">
          {build(before.min_app_version)} <ArrowRight className="size-3.5 text-zinc-500" aria-label="changes to" /> {build(after.min_app_version)}
        </span>
        {delta !== null && delta > 0 && (
          <p className="mt-1 basis-full text-xs leading-5 text-amber-700 dark:text-amber-300">
            Devices below build {after.min_app_version} cannot install this version.
          </p>
        )}
      </section>

      <section className="space-y-3 pt-4">
        <h3 className="font-medium">Permissions</h3>
        {!permissions ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Permission data is missing from at least one package.</p>
        ) : (
          <>
            {permissions.added.length || permissions.removed.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <AccessList title="Added" items={permissions.added} added />
                <AccessList title="Removed" items={permissions.removed} />
              </div>
            ) : <p className="text-xs text-zinc-500 dark:text-zinc-400">No permission changes.</p>}
            {permissions.kept.length > 0 && (
              <details className="text-xs text-zinc-500 dark:text-zinc-400">
                <summary className="w-fit cursor-pointer py-1 focus-visible:outline-2">Unchanged ({permissions.kept.length})</summary>
                <p className="pt-1 font-mono leading-5 break-all">{permissions.kept.join(", ")}</p>
              </details>
            )}
          </>
        )}
      </section>
    </div>
  );
}
