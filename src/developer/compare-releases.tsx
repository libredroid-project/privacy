import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { releasePair, type Selection } from "@/lib/release-diff";
import { formatDate, type DevVersion } from "./types";
import { ReleaseChanges } from "./release-changes";

export function CompareReleases({ versions, onClose }: { versions: DevVersion[]; onClose: () => void }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const pair = releasePair(versions, selection);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }, []);
  if (!pair) return null;
  const { baseline, target } = pair;
  const from = baseline.version_code;
  const to = target.version_code;
  const swap = () => setSelection({ from: to, to: from });

  function picker(name: "From" | "To", selected: DevVersion) {
    return (
      <div className="min-w-0">
        <span className="flex flex-wrap justify-between gap-x-1 text-xs text-zinc-500 dark:text-zinc-400">
          {name}<span className="font-mono">#{selected.version_code}</span>
        </span>
        <Select value={String(selected.version_code)} onValueChange={value => {
          const code = Number(value);
          if (code === (name === "From" ? to : from)) swap();
          else setSelection(name === "From" ? { from: code, to } : { from, to: code });
        }}>
          <SelectTrigger aria-label={name + " release"} className="mt-1.5 w-full min-w-0 rounded-xl border-zinc-200 bg-white px-2.5 font-mono text-xs sm:px-3 dark:border-white/10 dark:bg-black/20">
            <SelectValue>{selected.version}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {versions.map(version => (
              <SelectItem key={version.version_code} value={String(version.version_code)}>
                {version.version} ({version.version_code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
          <span className="block font-medium text-zinc-700 capitalize sm:mr-2 sm:inline dark:text-zinc-300">{selected.status.toLowerCase()}</span>
          {formatDate(selected.created_at)}
        </p>
      </div>
    );
  }

  return (
    <section ref={panel} tabIndex={-1} aria-label="Release comparison" className="resend-glass-panel min-w-0 scroll-mt-20 outline-none rounded-2xl p-4 text-zinc-950 sm:p-5 dark:text-zinc-100">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-medium">Compare releases</h2>
        <button type="button" className="koda-btn-pill size-9 shrink-0" aria-label="Close comparison" onClick={onClose}>
          <X className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1 sm:gap-4">
        {picker("From", baseline)}
        <button type="button" className="koda-btn-pill mt-[22px] size-10 shrink-0" aria-label="Swap releases" onClick={swap}>
          <ArrowLeftRight className="size-4" />
        </button>
        {picker("To", target)}
      </div>
      <ReleaseChanges before={baseline} after={target} />
      <div className="mt-4 grid gap-3 border-t border-zinc-200/80 pt-4 sm:grid-cols-2 dark:border-white/[0.08]">
        {[baseline, target].map(version => (
          <div key={version.version_code} className="min-w-0">
            <h3 className="text-xs font-medium break-words">Release notes for {version.version}</h3>
            <p className="mt-1 text-sm leading-5 whitespace-pre-wrap text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              {version.changelog || "No release notes."}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
