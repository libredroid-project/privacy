import { useState } from "react";
import { Check, Link2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { comparisonLink, diagnostics, formatted, type Diagnostic, type ModelStats } from "@/lib/benchmarks";
import { copyText } from "@/lib/format";

type Row = [string, (model: ModelStats) => string];
const seconds = (value: number) => (value / 1000).toFixed(2) + " s";
const metrics: Row[] = [
  ["Devices", model => model.devices.toLocaleString()],
  ["Score", model => model.score.toLocaleString()],
  ["Stable clients", model => model.capacity.toLocaleString()],
  ["Ticks / s", model => (model.tps100 / 100).toFixed(2)],
  ["Mean tick", model => (model.avg10 / 10).toFixed(1) + " ms"],
  ["Worst p95", model => (model.p95_10 / 10).toFixed(1) + " ms"],
  ["World start", model => seconds(model.boot_ms)],
  ["Full save", model => seconds(model.save_ms)],
  ["Device tests", model => String(model.measured ?? 0)],
  ["GPU tests", model => String(model.rendered ?? 0)],
];
for (const key of Object.keys(diagnostics) as Diagnostic[]) metrics.push([diagnostics[key][0], row => formatted(row, key)]);
const bars = ["bg-blue-400", "bg-emerald-400", "bg-violet-400"];
const letters = ["A", "B", "C"];

export default function ModelComparison({ rows, labels, onClose, onRemove }: {
  rows: ModelStats[];
  labels: Map<string, string>;
  onClose: () => void;
  onRemove: (model: string) => void;
}) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const maxScore = Math.max(1, ...rows.map(row => row.score));
  const link = comparisonLink(location.origin, rows);
  const multi = rows.length > 1;

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent showCloseButton={false} className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden bg-zinc-950 p-0 text-zinc-100 sm:max-w-3xl">
        <div className="relative rounded-t-2xl border-b border-white/10 bg-zinc-950 px-4 py-4 sm:px-6">
          <button type="button" aria-label="Close comparison" className="absolute top-3 right-2 grid size-11 place-items-center rounded-full hover:bg-white/10" onClick={onClose}>
            <X className="size-5" />
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-9">
            <DialogTitle className="font-display text-lg font-medium">{multi ? "Compare models" : "Model results"}</DialogTitle>
            <button type="button" className="koda-btn-pill h-10 px-3 text-xs" onClick={async () => {
              setCopied(await copyText(link));
            }}>
              {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
              {copied ? "Link copied" : "Copy link"}
            </button>
          </div>
          <DialogDescription className="mt-1 text-xs leading-5 text-zinc-400">Latest public medians for {multi ? "these models" : "this model"}</DialogDescription>
          {copied === false && <input readOnly aria-label="Comparison link" value={link}
            className="mt-2 h-10 w-full rounded-lg bg-white/10 px-2 text-xs" onFocus={event => event.currentTarget.select()} />}
        </div>
        <div className="min-h-0 min-w-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {rows.map((row, i) => {
            const delta = row.score - rows[0].score;
            return (
              <div key={row.model}>
                <div className="mb-1.5 flex items-center gap-2">
                  {multi && <span className={`grid size-5 shrink-0 place-items-center rounded-md font-mono text-xs font-medium text-black ${bars[i]}`}>{letters[i]}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{labels.get(row.model)}</p>
                    <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-zinc-400 tabular-nums">
                      <span>{row.score.toLocaleString()} pts</span>
                      {i > 0 && <span>{delta === 0 ? "Same score as A" : `${delta > 0 ? "+" : "−"}${Math.abs(delta).toLocaleString()} vs A`}</span>}
                    </p>
                  </div>
                  {multi && <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-white/10"
                    aria-label={`Remove ${labels.get(row.model)}`} onClick={() => { setCopied(null); onRemove(row.model); }}>
                    <X className="size-4" />
                  </button>}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className={`h-full rounded-full ${bars[i]}`} style={{ width: (row.score / maxScore) * 100 + "%" }} />
                </div>
              </div>
            );
          })}
          <table className="block w-full table-fixed text-left text-xs tabular-nums sm:table sm:text-sm">
            <caption className="sr-only">Minecraft hosting and device measurements</caption>
            <thead className="sr-only sm:not-sr-only">
              <tr className="align-bottom">
                <th scope="col" className="py-3 pr-3 font-medium text-zinc-400">Median</th>
                {rows.map(row => <th scope="col" className="p-3 [overflow-wrap:anywhere]" key={row.model}>{labels.get(row.model)}</th>)}
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {metrics.map(([key, format]) => (
                <tr key={key} className="grid gap-x-2 gap-y-1.5 border-t border-white/[.08] py-3 sm:table-row sm:py-0"
                  style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
                  <th scope="row" className="col-span-full font-normal text-zinc-400 sm:py-3 sm:pr-3">{key}</th>
                  {rows.map((row, index) => (
                    <td className="min-w-0 [overflow-wrap:anywhere] sm:p-3" key={row.model}>
                      {multi && <span aria-hidden className={`mr-1.5 inline-grid size-4 place-items-center rounded font-mono text-[10px] font-medium text-black sm:hidden ${bars[index]}`}>{letters[index]}</span>}
                      {format(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs leading-5 text-zinc-400">A dash means no reading. Each device contributes its latest submitted run.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
