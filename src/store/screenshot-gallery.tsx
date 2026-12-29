import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImageOff, Maximize2, RefreshCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { safeImageUrl } from "@/lib/security";
import { cn } from "@/lib/utils";

function Shot({ url, alt, thumbnail = false }: { url: string; alt: string; thumbnail?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!failed) return (
    <img alt={alt} src={url} loading={thumbnail ? "lazy" : "eager"} decoding="async" draggable={false}
      referrerPolicy="no-referrer" onError={() => setFailed(true)}
      className="size-full min-h-0 min-w-0 select-none object-contain" />
  );
  return thumbnail ? <ImageOff className="size-6 text-zinc-500" aria-hidden /> : (
    <div className="flex flex-col items-center gap-4 text-sm">
      <p role="status">Could not load this screenshot.</p>
      <button type="button" className="koda-btn-pill h-11 px-4" onClick={() => setFailed(false)}>
        <RefreshCw className="size-4" /> Retry
      </button>
    </div>
  );
}

export function ScreenshotGallery({ name, urls }: { name: string; urls?: string[] }) {
  const shots = [...new Set((urls ?? []).map(safeImageUrl).filter((value): value is string => !!value))];
  const [selected, select] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const origin = useRef<HTMLButtonElement | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const index = selected === null ? -1 : shots.indexOf(selected);
  if (!shots.length) return null;

  function show(next: number) {
    setZoom(false);
    select(shots[next] ?? null);
    frame.current?.scrollTo(0, 0);
  }
  function move(delta: number) {
    if (shots.length > 1) show((index + delta + shots.length) % shots.length);
  }

  return (
    <section aria-label="Screenshots">
      <div className={cn("flex snap-x gap-3 overflow-x-auto rounded-xl", shots.length === 1 && "justify-center")}>
        {shots.map((url, i) => (
          <button type="button" aria-label={`Open screenshot ${i + 1} of ${shots.length}`} key={url}
            onClick={event => { origin.current = event.currentTarget; show(i); }}
            className={cn("group relative grid h-52 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] shrink-0 snap-start place-items-center overflow-hidden rounded-xl border border-zinc-500/15 bg-zinc-500/5 focus-visible:outline-2 focus-visible:-outline-offset-2",
              shots.length === 1 ? "w-full" : "w-3/4 sm:w-2/5")}>
            <Shot url={url} alt="" thumbnail />
            <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-black/65 text-white">
              <Maximize2 className="size-3.5" />
            </span>
          </button>
        ))}
      </div>
      <Dialog open={index >= 0} onOpenChange={open => { if (!open) show(-1); }}>
        <DialogContent noBlur showCloseButton={false} aria-describedby={undefined}
          className="h-[94dvh] max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 overflow-hidden rounded-2xl bg-zinc-950 p-3 text-white sm:max-w-5xl"
          onCloseAutoFocus={event => {
            if (origin.current?.isConnected) {
              event.preventDefault();
              origin.current.focus({ preventScroll: true });
            }
          }}
          onKeyDown={event => {
            if (event.altKey || event.metaKey || event.ctrlKey || zoom) return;
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              move(event.key === "ArrowRight" ? 1 : -1);
            }
          }}>
          <div className="flex min-w-0 items-center justify-between gap-3 pl-2">
            <DialogTitle className="min-w-0 truncate font-display text-base font-medium">{name}</DialogTitle>
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10"
              aria-label="Close screenshot" onClick={() => show(-1)}><X className="size-5" /></button>
          </div>
          <div ref={frame} tabIndex={zoom ? 0 : -1} aria-label="Screenshot viewer"
            className={cn("min-h-0 min-w-0 overflow-auto overscroll-contain", !zoom && "touch-pan-y")}
            onTouchStart={event => {
              const t = event.touches[0];
              start.current = !zoom && event.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchCancel={() => { start.current = null; }}
            onTouchEnd={event => {
              const initial = start.current;
              start.current = null;
              if (!initial || zoom || event.changedTouches.length !== 1) return;
              const t = event.changedTouches[0];
              const dx = t.clientX - initial.x;
              if (Math.abs(dx) > Math.max(50, Math.abs(t.clientY - initial.y) * 1.5)) move(dx > 0 ? -1 : 1);
            }}>
            {index >= 0 && (
              <div className={cn("grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center", zoom ? "size-[200%]" : "size-full")}>
                <Shot key={shots[index]} url={shots[index]} alt={`${name}, screenshot ${index + 1}`} />
              </div>
            )}
          </div>
          <div className="flex min-w-0 items-center justify-center gap-3">
            {shots.length > 1 && <button type="button" className="grid size-11 place-items-center rounded-full bg-white/10"
              aria-label="Previous screenshot" onClick={() => move(-1)}><ArrowLeft className="size-5" /></button>}
            <span aria-live="polite" className="px-2 font-mono text-xs text-zinc-300">{index + 1} / {shots.length}</span>
            {shots.length > 1 && <button type="button" className="grid size-11 place-items-center rounded-full bg-white/10"
              aria-label="Next screenshot" onClick={() => move(1)}><ArrowRight className="size-5" /></button>}
            <button type="button" className="grid size-11 place-items-center rounded-full bg-white/10"
              aria-label={zoom ? "Fit screenshot" : "Zoom in"} onClick={() => {
                setZoom(value => !value);
                requestAnimationFrame(() => {
                  const node = frame.current;
                  if (!node) return;
                  node.scrollTo((node.scrollWidth - node.clientWidth) / 2, (node.scrollHeight - node.clientHeight) / 2);
                  if (!zoom) node.focus({ preventScroll: true });
                });
              }}>
              {zoom ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
