import "./benchmarks.css";
import { lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Columns2,
  BarChart3,
  ChevronDown,
  Pause,
  Play,
  Search,
  Loader2,
  RefreshCw,
  Smartphone,
  RotateCcw,
} from "lucide-react";
import village from "@/assets/benchmarks/village.webp";
import ridge from "@/assets/benchmarks/ridge.webp";
import forest from "@/assets/benchmarks/forest.webp";
import { replay } from "@/lib/benchmark-replays";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Input } from "@/components/ui/input";
import { SectionLoader } from "@/components/section-loader";
import loaders from "virtual:benchmark-names";
import { resolveNames, type DeviceNames } from "@/lib/benchmark-names";
import { publicApi } from "@/lib/public-api";
import {
  benchmarkVersion,
  validBoard,
  stableStage,
  modelLabels,
  metricLabel,
  diagnostics,
  isProbe,
  lowerWins,
  searchModels,
  comparisonSelection,
  type Diagnostic,
  rankModels,
  sortKeys,
  type Board,
  type ModelStats,
  type SortKey,
} from "@/lib/benchmarks";

const panel = "resend-glass-panel rounded-3xl";
const deviceKeys = Object.keys(diagnostics) as Diagnostic[];
const select = "h-10 min-w-0 max-w-full rounded-full border-0 bg-zinc-900 px-2.5 text-sm text-zinc-200 sm:px-3";
const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";
const ModelComparison = lazy(() => import("./benchmark-comparison"));
const pageSize = 25;

function Replay() {
  const steps = replay;
  // Motion replays recorded measurements, never a generated phone score.
  const peak = steps.reduce(
    (best, row, i) => (stableStage(row[1], row[2], row[3]) && row[0] > steps[best][0] ? i : best),
    0,
  );
  const container = useRef<HTMLElement>(null);
  const [chosen, setChosen] = useState<number | undefined>(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? undefined : 0,
  );
  const index = chosen ?? peak;
  const [playing, setPlaying] = useState(chosen !== undefined);
  const [visible, setVisible] = useState(false);
  const last = index === steps.length - 1;
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      if (motion.matches) setPlaying(false);
    };
    let onscreen = false;
    const visibility = () => setVisible(onscreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      visibility();
    });
    observer.observe(container.current!);
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", change);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", change);
    };
  }, []);
  useEffect(() => {
    if (!playing || !visible) return;
    const timer = window.setTimeout(() => {
      if (last) {
        setPlaying(false);
        setChosen(undefined);
      } else setChosen(index + 1);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [playing, visible, last, index]);
  const [clients, tps, mean, p95, chunks] = steps[index];
  const passed = stableStage(tps, mean, p95);
  const max = Math.min(100, Math.max(60, ...steps.map((s) => s[3] * 1.12)));
  const scene =
    chosen === undefined
      ? village
      : [village, ridge, forest][Math.min(2, Math.floor((index * 3) / steps.length))];
  const height = (ms: number) => Math.min(100, Math.max(2, (ms / max) * 100)) + "%";
  return (
    <section
      ref={container}
      aria-label="Test preview"
      className={panel + " mt-5 grid overflow-hidden lg:grid-cols-2"}
    >
      <div className="relative isolate flex min-h-56 flex-col items-center justify-end overflow-hidden p-6 text-center sm:min-h-64 sm:p-8 lg:items-start lg:text-left">
        {[village, ridge, forest].map((image) => (
          <img
            key={image}
            className="absolute inset-0 -z-20 size-full object-cover transition-opacity duration-500 motion-reduce:transition-none"
            style={{ opacity: image === scene ? 1 : 0 }}
            src={image}
            alt={image === scene ? "Terrain from the Minecraft benchmark world" : ""}
            width="1056"
            height="516"
          />
        ))}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/60 to-transparent" />
        <h2 className="font-display text-2xl font-medium tracking-tight text-white sm:text-3xl">
          The test world
        </h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-zinc-100">
          Moving clients load terrain and keep mobs active. A data pack simulates region checks, inventory
          checks, payments and scoreboard updates.
        </p>
      </div>
      <div className="min-w-0 p-5 sm:px-8 sm:py-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">Desktop test replay</h3>
          <button
            type="button"
            className="koda-btn-pill h-9 shrink-0 px-3.5 text-xs"
            onClick={() => {
              if (!playing && (last || chosen === undefined)) setChosen(0);
              setPlaying(!playing);
            }}
          >
            {playing ? (
              <Pause className="size-3.5" />
            ) : chosen === undefined || last ? (
              <RotateCcw className="size-3.5" />
            ) : (
              <Play className="size-3.5" />
            )}
            {playing ? "Pause" : chosen === undefined || last ? "Replay" : "Resume"}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
          <strong key={clients} className="replay-clients font-display text-3xl font-medium tracking-tight">
            {clients} {clients === 1 ? "client" : "clients"}
          </strong>
          <div className="flex items-center gap-3 text-sm">
            <span className={passed ? "text-emerald-300" : "text-rose-300"}>
              {passed ? "Stable" : "Overloaded"}
            </span>
            <span>{tps.toFixed(2)} TPS</span>
          </div>
        </div>
        <div
          className="relative mt-5 flex h-24 items-stretch gap-0.5"
          role="group"
          aria-label="Choose a measured stage"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-rose-300/75"
            style={{ bottom: (50 / max) * 100 + "%" }}
          />
          {steps.map(([players, rate, avg, tail], i) => {
            const label = players + " clients, " + rate + " TPS, mean " + avg + " ms, p95 " + tail + " ms";
            return (
              <button
                key={players}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={i === index}
                className={
                  "replay-bar relative flex min-w-0 flex-1 items-end justify-center gap-px rounded-t-sm transition-opacity hover:opacity-100 focus-visible:opacity-100 " +
                  (index === i ? "bg-white/10 opacity-100" : i < index ? "opacity-85" : "opacity-65")
                }
                onClick={() => {
                  setPlaying(false);
                  setChosen(i);
                }}
              >
                <span className="w-[30%] max-w-3 rounded-t-sm bg-sky-400" style={{ height: height(avg) }} />
                <span
                  className={
                    "w-[30%] max-w-3 rounded-t-sm " +
                    (stableStage(rate, avg, tail) ? "bg-violet-400" : "bg-rose-400")
                  }
                  style={{ height: height(tail) }}
                />
                {tail > max && (
                  <span className="absolute -top-5 text-xs text-rose-300" aria-hidden>
                    ↑
                  </span>
                )}
                <span
                  aria-hidden
                  className={
                    "absolute top-full mt-1 text-[10px] tabular-nums " +
                    (i === index ? "text-white" : "text-zinc-400")
                  }
                >
                  {players}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-7 flex flex-wrap justify-between gap-1 text-xs tabular-nums">
          <span className="text-sky-300">Mean {mean.toFixed(1)} ms</span>
          <span className={p95 > 50 ? "text-rose-300" : "text-violet-300"}>p95 {p95.toFixed(1)} ms</span>
          <span className="text-rose-300">50 ms limit</span>
        </div>
        <p className="mt-3 text-xs tabular-nums text-zinc-400">
          <span className="flex justify-between gap-2">
            <span>
              {chosen === undefined ? "Highest stable load" : `Stage ${index + 1} of ${steps.length}`}
            </span>
            <span>{chunks.toLocaleString()} chunks sent</span>
          </span>
          {steps.some((row) => row[3] > max) && (
            <span className="block mt-1">↑ Above {max} ms. Select a bar for the exact reading.</span>
          )}
        </p>
      </div>
    </section>
  );
}

export function Benchmarks() {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = page.current!;
    const header = root.querySelector("header")!;
    // Android links directly to the board. The browser may have tried the fragment before React mounted.
    if (location.hash === "#rankings" || location.hash === "#run" || location.hash === "#comparison") {
      document.getElementById(location.hash === "#comparison" ? "rankings" : location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    }
    let anchor = Math.max(0, window.scrollY);
    const followScroll = () => {
      const y = Math.max(0, window.scrollY);
      if (y < 64 || header.querySelector('[aria-expanded="true"]') || header.matches(":focus-within")) {
        root.classList.remove("reading");
      } else if (Math.abs(y - anchor) < 6) return;
      else root.classList.toggle("reading", y > anchor);
      anchor = y;
    };
    window.addEventListener("scroll", followScroll, { passive: true });
    return () => window.removeEventListener("scroll", followScroll);
  }, []);

  const [board, setBoard] = useState<Board>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [minimum, setMinimum] = useState(1);
  const [sort, setSort] = useState<SortKey>("score");
  const [selected, setSelected] = useState<string[]>([]);
  const [names, setNames] = useState<DeviceNames>({});
  const [clients, setClients] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [comparing, setComparing] = useState(false);
  const shared = useRef(location.hash === "#comparison");
  const focusComparison = useRef<HTMLButtonElement>(null);

  function closeComparison() {
    setComparing(false);
    if (location.hash === "#comparison") {
      const url = new URL(location.href);
      url.searchParams.delete("compare");
      url.hash = "rankings";
      history.replaceState(history.state, "", url);
    }
    focusComparison.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setFailed(false);
    publicApi<Board>("/v1/benchmarks?suite=" + benchmarkVersion, { signal: request.signal })
      .then((data) => {
        if (request.signal.aborted) return;
        if (!validBoard(data)) throw Error("Unavailable");
        setBoard(data);
        const codes = data.items.map(item => item.model);
        if (shared.current) {
          shared.current = false;
          const linked = comparisonSelection(location.search, data.items);
          setSelected(linked);
          setComparing(linked.length > 0);
        } else {
          setSelected(list => list.filter(model => codes.includes(model)));
        }
        void resolveNames(codes, loaders).then(catalog => {
          if (!request.signal.aborted) setNames(catalog);
        });
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [refresh]);
  const ranked = useMemo(() => rankModels(board?.items ?? [], minimum, sort), [board, minimum, sort]);
  const labels = useMemo(() => modelLabels(board?.items ?? [], names), [board, names]);
  const rows = useMemo(() => searchModels(ranked, labels, search, Number(clients)), [ranked, labels, search, clients]);
  const maximum = Math.max(1, ranked.at(-1)?.value ?? 0, ranked[0]?.value ?? 0);
  const chosen = useMemo(() => selected.map(model => board?.items.find(row => row.model === model))
    .filter((row): row is ModelStats => !!row), [board, selected]);

  function clearSearch() {
    setSearch("");
    setClients("");
    setMinimum(1);
    setLimit(pageSize);
  }

  return (
    <div ref={page} className="benchmark-page flex min-h-svh flex-col bg-black text-zinc-100">
      <SiteHeader active="benchmarks" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-28 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-5 text-center sm:flex-row sm:items-end sm:text-left">
          <div>
            <p className="font-mono text-xs text-brand-ink">Minecraft Java 1.21.4</p>
            <h1 className="resend-title mt-2 font-display text-3xl font-medium tracking-[-0.035em] sm:text-4xl lg:text-5xl">
              Hosting benchmarks
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-7 text-zinc-400">
              How many players can your phone host? KodaHosting adds clients to a private Minecraft server
              until it finds the highest stable load.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap justify-center gap-2">
            <a href="#rankings" className="koda-btn-black h-10 w-fit px-4 text-sm">
              <BarChart3 className="size-4 text-sky-300" />
              Rankings
            </a>
            <a href="#run" className="koda-btn-black h-10 w-fit px-4 text-sm">
              <Smartphone className="size-4 text-brand-ink" />
              Test my phone
            </a>
          </div>
        </div>
        <Replay />
        <div className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="rankings" className="scroll-mt-24 text-xl font-medium">
              Android rankings
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {board &&
                `${board.models} ${board.models === 1 ? "model" : "models"} across ${board.devices} ${board.devices === 1 ? "device" : "devices"}`}
            </p>
          </div>
          <button
            type="button"
            className="koda-btn-pill h-9 px-3.5 text-xs disabled:opacity-50"
            disabled={loading}
            onClick={() => setRefresh((x) => x + 1)}
          >
            <RefreshCw className={"size-3.5 " + (loading ? "animate-spin" : "")} />
            Refresh
          </button>
        </div>
        {!!board?.devices && (
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_8.75rem_9rem_10rem]">
            <div className="relative col-span-2 min-w-0 sm:col-auto">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-500" />
              <Input
                aria-label="Search by name or model code"
                className="h-10 rounded-full border-0 bg-white/[0.06] pl-10 text-sm text-white placeholder:text-zinc-500 focus-visible:ring-1 focus-visible:ring-white/20"
                placeholder="Name or model code"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setLimit(pageSize); }}
              />
            </div>
            <label className="col-span-2 flex h-10 min-w-0 items-center gap-2 rounded-full bg-zinc-900 px-4 text-sm text-zinc-300 focus-within:ring-1 focus-within:ring-white/40 sm:col-auto sm:px-3">
              <span className="sm:hidden">Minimum stable clients</span>
              <span className="hidden sm:inline">Clients</span>
              <input aria-label="Minimum stable clients" type="text" inputMode="numeric" pattern="[0-9]*"
                placeholder="Min." className="h-8 min-w-0 flex-1 rounded px-1 text-right text-zinc-100 tabular-nums outline-none placeholder:text-zinc-400"
                value={clients} onChange={(e) => {
                  if (/^\d{0,5}$/.test(e.target.value)) { setClients(e.target.value); setLimit(pageSize); }
                }} />
            </label>
            <select
              className={select}
              aria-label="Minimum devices"
              value={minimum}
              onChange={(e) => { setMinimum(Number(e.target.value)); setLimit(pageSize); }}
            >
              <option value="1">All samples</option>
              <option value="3">3+ devices</option>
              <option value="10">10+ devices</option>
            </select>
            <select
              className={select}
              aria-label="Sort models"
              value={sort}
              onChange={(e) => { setSort(e.target.value as SortKey); setLimit(pageSize); }}
            >
              <optgroup label="Minecraft">
                {Object.entries(sortKeys).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Device tests">
                {deviceKeys.map((key) => (
                  <option key={key} value={key}>
                    {diagnostics[key][0]}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        )}
        {board && board.devices > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs leading-5 text-zinc-400">
            <p aria-live="polite">
              {rows.length} {rows.length === 1 ? "match" : "matches"}. {lowerWins(sort) ? "Lower" : "Higher"} is better.
              {isProbe(sort) && " Counts only devices reporting this measurement."}
            </p>
            {(clients || search || minimum !== 1) && (
              <button type="button" className="min-h-9 text-sm text-zinc-200 hover:underline" onClick={clearSearch}>Clear filters</button>
            )}
          </div>
        )}
        {failed && (
          <p className="mb-4 text-sm text-red-300" role="alert">
            Could not refresh results. {board ? "Showing the last successful response." : ""} Try again in a
            moment.
          </p>
        )}
        {comparing && chosen.length > 0 && (
          <SectionLoader floating label="model comparison">
            <ModelComparison rows={chosen} labels={labels} onClose={closeComparison}
              onRemove={model => setSelected(list => list.filter(item => item !== model))} />
          </SectionLoader>
        )}
        <section className={panel + " overflow-hidden"} aria-label="Ranked models">
          {failed && !board ? null : loading && !board ? (
            <div className="flex justify-center gap-2 p-12">
              <Loader2 className="size-5 animate-spin" />
              Loading scores…
            </div>
          ) : board && !board.devices ? (
            <div className="mx-auto max-w-lg px-5 py-9 text-center">
              <BarChart3 className="mx-auto mb-4 size-8 text-zinc-400" />
              <h3 className="text-lg font-medium">No shared results yet</h3>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                Complete a hosting test in KodaHosting to add your phone. The desktop replay above is an
                example and never enters the rankings.
              </p>
              <a className="mt-4 inline-flex items-center gap-1 text-sm text-brand-ink" href="#run">
                How to contribute <ChevronDown className="size-4" />
              </a>
            </div>
          ) : board && !rows.length ? (
            <div className="p-10 text-center text-zinc-400">No models match these filters.</div>
          ) : (
            rows.slice(0, limit).map(({ row: r, value, rank }) => (
              <div
                key={r.model}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-3 border-b border-white/[.07] px-4 py-4 last:border-0 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] sm:gap-4 sm:px-5 lg:grid-cols-[minmax(150px,1.3fr)_1fr_1.2fr_auto]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="font-mono text-sm text-zinc-400" aria-label={`Rank ${rank}`}>{rank}</span>
                  <div className="min-w-0">
                    <h3 className="font-medium [overflow-wrap:anywhere]" title={r.model}>{labels.get(r.model)}</h3>
                    <p className="text-xs text-zinc-400">
                      {r.capacity.toLocaleString()} stable {r.capacity === 1 ? "client" : "clients"} on {r.devices}{" "}
                      {r.devices === 1 ? "device" : "devices"}
                    </p>
                  </div>
                </div>
                <div className="tabular-nums">
                  <span className="font-semibold">{metricLabel(r, sort)}</span>
                  {isProbe(sort) && (
                    <p className="mt-1 text-xs text-zinc-400">
                      {sort === "gpu10" ? r.rendered : r.measured} measured ({r.score.toLocaleString()} pts)
                    </p>
                  )}
                  <div className="mt-2 h-1.5 rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-blue-400"
                      style={{
                        width: (lowerWins(sort) ? ranked[0].value / value : value / maximum) * 100 + "%",
                      }}
                    />
                  </div>
                </div>
                <div className="text-sm tabular-nums">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                    <span>{(r.tps100 / 100).toFixed(2)} TPS</span>
                    <span>p95 {(r.p95_10 / 10).toFixed(1)} ms</span>
                    <span className="text-xs text-zinc-400">Boot {seconds(r.boot_ms)}</span>
                    <span className="text-xs text-zinc-400">Save {seconds(r.save_ms)}</span>
                  </div>
                </div>
                <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default has-disabled:opacity-40">
                  <input
                    type="checkbox"
                    aria-label={`Compare ${labels.get(r.model)}`}
                    className="size-4 accent-blue-400"
                    checked={selected.includes(r.model)}
                    disabled={selected.length >= 3 && !selected.includes(r.model)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? [...selected, r.model] : selected.filter((m) => m !== r.model),
                      )
                    }
                  />
                  Compare
                </label>
              </div>
            ))
          )}
        </section>
        {rows.length > limit && (
          <button type="button" className="koda-btn-pill mx-auto mt-4 flex min-h-11 px-5 text-sm" onClick={() => setLimit(count => count + pageSize)}>
            Show {Math.min(pageSize, rows.length - limit)} more
          </button>
        )}
        {chosen.length > 0 && (
          <div className="sticky bottom-4 z-20 mx-auto mt-4 flex w-fit max-w-full items-center gap-1 rounded-full border border-white/10 bg-zinc-950 p-1.5 shadow-xl">
            <button type="button" className="koda-btn-black h-11 min-w-0 px-4 text-sm" ref={focusComparison}
              onClick={() => setComparing(true)}>
              <Columns2 className="size-4 text-blue-300" />
              {chosen.length > 1 ? `Compare ${chosen.length} models` : "View results"}
            </button>
            <button type="button" className="h-11 rounded-full px-3 text-sm text-zinc-300 hover:bg-white/10"
              aria-label="Clear comparison" onClick={() => { setSelected([]); setComparing(false); }}>Clear</button>
          </div>
        )}
        <p className="mt-3 text-xs leading-5 text-zinc-400">
          Community submissions, one latest contribution per device. Each metric is the lower median for that
          model. A single device may appear. Scores are recalculated from self-reported measurements and have
          no hardware attestation.
        </p>
        <details className="mt-7 border-y border-white/10 py-5">
          <summary className="cursor-pointer font-medium">What do the eight device tests measure?</summary>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-400">
            The CPU generates voxel sections with one and four threads. The app also measures compression,
            memory copy, a synced 32 MiB write, cached reads, local TCP latency and an offscreen GPU scene.
            These measurements are separate from the hosting score. The app automatically publishes results once the server reaches a confirmed limit.
          </p>
          {board && board.devices > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {deviceKeys.map((key) => (
                <button
                  type="button"
                  key={key}
                  className="koda-btn-pill h-9 px-4 text-xs"
                  onClick={() => {
                    setSort(key);
                    clearSearch();
                    document.querySelector("#rankings")?.scrollIntoView();
                  }}
                >
                  {diagnostics[key][0]}
                </button>
              ))}
            </div>
          )}
        </details>
        <div id="run" className="mt-10 grid scroll-mt-24 gap-5 md:grid-cols-2">
          <section className={panel + " space-y-3 p-6 text-sm leading-6 text-zinc-400"}>
            <h2 className="flex items-center gap-2 text-lg font-medium text-white">
              <ArrowDownToLine className="size-5" />
              Run it on Android
            </h2>
            <p>
              Stop your KodaHosting servers and open{" "}
              <strong className="text-zinc-200">Settings → Hosting benchmark</strong>. Tap{" "}
              <strong className="text-zinc-200">Test now</strong>. Leave at least 1 GB of storage and 2 GB of
              RAM available.
            </p>
            <p>
              The first run downloads the official server. Keep the screen open for several minutes. Stop if
              your phone gets too hot.
            </p>
            <p>
              Before starting, confirm that your result will be public. Each completed run automatically replaces this
              device’s previous contribution with its model and measurements. You can remove it from the
              benchmark screen. World files, server addresses and logs stay on your phone.
            </p>
          </section>
          <section className={panel + " space-y-3 p-6 text-sm leading-6 text-zinc-400"}>
            <h2 className="text-lg font-medium text-white">How scoring works</h2>
            <p>
              A fresh, fixed-seed Vanilla world runs with a 1.5 GB heap and view and simulation distances of
              four chunks. The test measures startup, terrain streaming, mob AI and a full save. A server-side
              data pack simulates plugin jobs. It does not load third-party Paper plugins.
            </p>
            <p>
              After warm-up, each stage needs at least 19 TPS over 20 seconds, mean tick time ≤45 ms and p95
              ≤50 ms in each of four samples. After a miss, the test narrows the gap to one client. Results
              limited by heat, memory, the 10-minute ramp or 256 clients stay private.
            </p>
            <p>
              Each stable client earns 1,000 points at the highest passing stage. Every millisecond below each
              tick-time limit adds 10 points. Mods, latency and longer sessions can change actual capacity.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
