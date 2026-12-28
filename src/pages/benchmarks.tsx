import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  BarChart3,
  ChevronDown,
  Gauge,
  Loader2,
  RefreshCw,
  Smartphone,
  Users,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { publicApi } from "@/lib/public-api";
import {
  diagnostics,
  isProbe,
  measurement,
  formatted,
  type Diagnostic,
  loadLabel,
  ranking,
  sortKeys,
  type Board,
  type ModelStats,
  type SortKey,
} from "@/lib/benchmarks";

const panel = "rounded-2xl bg-[#09090b]";
const deviceKeys = Object.keys(diagnostics) as Diagnostic[];
const select = "h-10 rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-zinc-200";
const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";
function compareRows(rows: ModelStats[]) {
  const metrics: [string, (r: ModelStats) => string][] = [
    ["Devices", (r) => String(r.devices)],
    ["Score", (r) => r.score.toLocaleString()],
    ["Stable clients", (r) => loadLabel(r.capacity)],
    ["Ticks / s", (r) => (r.tps100 / 100).toFixed(2)],
    ["Mean tick", (r) => (r.avg10 / 10).toFixed(1) + " ms"],
    ["Worst p95", (r) => (r.p95_10 / 10).toFixed(1) + " ms"],
    ["World start", (r) => seconds(r.boot_ms)],
    ["Full save", (r) => seconds(r.save_ms)],
  ];
  metrics.push(
    ["Device tests", (r) => String(r.measured ?? 0)],
    ["GPU tests", (r) => String(r.rendered ?? 0)],
  );
  for (const key of deviceKeys) metrics.push([diagnostics[key][0], (r) => formatted(r, key)]);
  return (
    <div className="overflow-auto">
      <div className="my-4 space-y-3">
        {rows.map((r, i) => (
          <div key={r.model}>
            <div className="mb-1 flex justify-between gap-3 text-xs">
              <span className="break-all">{r.model}</span>
              <strong className="shrink-0">{r.score.toLocaleString()} pts</strong>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className={"h-full rounded-full " + ["bg-blue-400", "bg-emerald-400", "bg-violet-400"][i]}
                style={{ width: (r.score / 16950) * 100 + "%" }}
              />
            </div>
          </div>
        ))}
      </div>
      <table className="w-full text-left text-sm tabular-nums">
        <thead>
          <tr>
            <th className="pb-3 pr-4 text-zinc-500">Median</th>
            {rows.map((r) => (
              <th className="min-w-28 break-words pb-3 pr-3" key={r.model}>
                {r.model}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, format]) => (
            <tr key={key} className="border-t border-white/[.07]">
              <th scope="row" className="whitespace-nowrap py-3 pr-4 font-normal text-zinc-400">
                {key}
              </th>
              {rows.map((r) => (
                <td className="pr-3" key={r.model}>
                  {format(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Benchmarks() {
  const [board, setBoard] = useState<Board>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [minimum, setMinimum] = useState(1);
  const [sort, setSort] = useState<SortKey>("score");
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setFailed(false);
    publicApi<Board>("/v1/benchmarks", { signal: request.signal })
      .then((data) => {
        if (request.signal.aborted) return;
        if (data.suite !== 1 || !Array.isArray(data.items)) throw Error("Unavailable");
        setBoard(data);
        setSelected((list) => list.filter((model) => data.items.some((item) => item.model === model)));
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [refresh]);
  const rows = useMemo(
    () => ranking(board?.items || [], search, minimum, sort),
    [board, search, minimum, sort],
  );
  const maximum = rows.reduce((v, r) => Math.max(v, measurement(r, sort) ?? 0), 1);
  const chosen = (board?.items || []).filter((row) => selected.includes(row.model));
  return (
    <div className="flex min-h-svh flex-col bg-black text-zinc-100">
      <SiteHeader active="benchmarks" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-28 sm:px-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="flex items-center gap-2 font-mono text-xs text-brand-ink">
              <Gauge className="size-4" />
              Minecraft Java 1.21.4 · Suite 1
            </p>
            <h1 className="resend-title mt-2 font-display text-3xl font-medium tracking-[-0.035em] sm:text-4xl lg:text-5xl">
              Hosting benchmarks
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-7 text-zinc-400">
              Compare how Android phones handle a real Minecraft world as more simulated players join, move
              and load terrain.
            </p>
          </div>
          <a href="#run" className="koda-btn-pill h-10 w-fit shrink-0 px-4 text-sm">
            <Smartphone className="size-4" />
            Test my phone
          </a>
        </div>
        <div className="mb-8 mt-9 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(
            [
              [Smartphone, "Devices", board?.devices],
              [BarChart3, "Models", board?.models],
              [Users, "Client stages", "1 → 16"],
              [Gauge, "Tick budget", "50 ms"],
            ] as const
          ).map(([Icon, name, value]) => (
            <div className={panel + " p-4 sm:p-5"} key={name}>
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Icon className="size-4" />
                {name}
              </div>
              <div className="mt-3 text-2xl font-medium tabular-nums tracking-tight">
                {value?.toLocaleString() ?? "—"}
              </div>
            </div>
          ))}
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="rankings" className="scroll-mt-24 text-xl font-medium">
            Model rankings
          </h2>
          <Button size="sm" variant="ghost" disabled={loading} onClick={() => setRefresh((x) => x + 1)}>
            <RefreshCw className="size-4" />
            Refresh
          </Button>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          <Input
            aria-label="Filter by model"
            className="h-10 min-w-48 flex-1 rounded-xl"
            placeholder="Search a device model"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className={select}
            aria-label="Minimum devices"
            value={minimum}
            onChange={(e) => setMinimum(Number(e.target.value))}
          >
            <option value="1">All samples</option>
            <option value="3">3+ devices</option>
            <option value="10">10+ devices</option>
          </select>
          <select
            className={select}
            aria-label="Sort models"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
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
        {isProbe(sort) && (
          <p className="mb-4 text-sm text-zinc-300">
            {diagnostics[sort][0]} · {sort === "rtt" ? "Lower is better" : "Higher is better"}. Sample filters
            count devices reporting this measurement.
          </p>
        )}
        {failed && (
          <p className="mb-4 text-sm text-red-300" role="alert">
            Could not refresh results. {board ? "Showing the last successful response." : ""} Try again in a
            moment.
          </p>
        )}
        {chosen.length > 0 && (
          <section className={panel + " mb-5 p-5"}>
            <div className="mb-4 flex items-center justify-between">
              <h3>Compare up to three models</h3>
              <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
            {compareRows(chosen)}
          </section>
        )}
        <section className={panel + " overflow-hidden"} aria-live="polite">
          {loading && !board ? (
            <div className="flex justify-center gap-2 p-12">
              <Loader2 className="size-5 animate-spin" />
              Loading scores…
            </div>
          ) : board && !board.devices ? (
            <div className="mx-auto max-w-lg px-5 py-14 text-center">
              <BarChart3 className="mx-auto mb-4 size-8 text-zinc-400" />
              <h3 className="text-lg font-medium">No shared results yet</h3>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                The first published run will appear here with its model, score, stable client count and tick
                times. Private tests stay on the phone.
              </p>
              <a className="mt-4 inline-flex items-center gap-1 text-sm text-brand-ink" href="#run">
                How to contribute <ChevronDown className="size-4" />
              </a>
            </div>
          ) : board && !rows.length ? (
            <div className="p-10 text-center text-zinc-400">No models match these filters.</div>
          ) : (
            rows.map((r, i) => (
              <div
                key={r.model}
                className="grid gap-4 border-b border-white/[.07] px-5 py-5 last:border-0 sm:grid-cols-[minmax(150px,1fr)_1fr_1.2fr_auto] sm:items-center"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-zinc-500">{i + 1}</span>
                  <div>
                    <h3 className="break-all font-medium">{r.model}</h3>
                    <p className="text-xs text-zinc-400">
                      {r.devices} {r.devices === 1 ? "device" : "devices"} · {loadLabel(r.capacity)} stable
                    </p>
                  </div>
                </div>
                <div className="tabular-nums">
                  <span className="font-semibold">
                    {isProbe(sort) ? formatted(r, sort) : r.score.toLocaleString() + " pts"}
                  </span>
                  {isProbe(sort) && (
                    <p className="mt-1 text-xs text-zinc-400">
                      {sort === "gpu10" ? r.rendered : r.measured} measured · {r.score.toLocaleString()} pts
                    </p>
                  )}
                  <div className="mt-2 h-1.5 rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-blue-400"
                      style={{
                        width:
                          (isProbe(sort) ? (measurement(r, sort) ?? 0) / maximum : r.score / 16950) * 100 +
                          "%",
                      }}
                    />
                  </div>
                </div>
                <div className="text-sm tabular-nums">
                  {(r.tps100 / 100).toFixed(2)} TPS · p95 {(r.p95_10 / 10).toFixed(1)} ms
                  <p className="mt-1 text-xs text-zinc-400">
                    Boot {seconds(r.boot_ms)} · Save {seconds(r.save_ms)}
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-brand-ink"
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
        <p className="mt-3 text-xs leading-5 text-zinc-400">
          Community submissions, one latest contribution per device. Each metric is the lower median for that
          model. A single device may appear. Scores are recalculated from self-reported measurements and have
          no hardware attestation.
        </p>
        <section className={panel + " mt-8 p-6"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-medium">Device tests</h2>
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">
            Choose a measurement to rank devices. The Minecraft hosting score only uses real server stages.
            Hardware-only runs stay private.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {deviceKeys.map((key, i) => {
              const best = ranking(board?.items || [], "", 1, key)[0];
              return (
                <button
                  key={key}
                  aria-pressed={key === sort}
                  onClick={() => {
                    setSort(key);
                    setSearch("");
                    setMinimum(1);
                    document.querySelector("#rankings")?.scrollIntoView();
                  }}
                  className={
                    "rounded-xl border p-4 text-left transition hover:border-white/30 " +
                    (sort === key ? "border-white/30 bg-white/10" : "border-white/10 bg-white/[0.025]")
                  }
                >
                  <div className="font-mono text-[11px] text-zinc-400">
                    0{i + 1} / {diagnostics[key][1]}
                  </div>
                  <div className="mt-2 text-sm font-medium">{diagnostics[key][0]}</div>
                  {best && <div className="mt-2 text-xs text-zinc-400">Best · {formatted(best, key)}</div>}
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-sm leading-6 text-zinc-400">
            CPU tests generate 16³ voxel sections with one or four threads. Compression uses deflate. Storage
            writes and syncs 32 MiB before a cached read. TCP reports the median round trip on the phone. The
            GPU renders a 512 × 512 terrain scene offscreen. Unsupported results are omitted.
          </p>
        </section>
        <div id="run" className="mt-10 grid scroll-mt-24 gap-5 md:grid-cols-2">
          <section className={panel + " space-y-3 p-6 text-sm leading-6 text-zinc-400"}>
            <h2 className="flex items-center gap-2 text-lg font-medium text-white">
              <ArrowDownToLine className="size-5" />
              Run it on Android
            </h2>
            <p>
              In a benchmark-enabled KodaHosting build, stop your servers and open{" "}
              <strong className="text-zinc-200">Settings → Hosting benchmark</strong>. Leave at least 1 GB of
              storage and 2 GB of RAM available.
            </p>
            <p>
              The first run downloads the official server. Keep the screen open for several minutes. Stop if
              your phone gets too hot.
            </p>
            <p>
              Choose Publish this result to share the model and measurements. You can withdraw it from the
              same screen. No world files, server addresses or logs are included.
            </p>
          </section>
          <section className={panel + " space-y-3 p-6 text-sm leading-6 text-zinc-400"}>
            <h2 className="text-lg font-medium text-white">How scoring works</h2>
            <p>
              A fresh, fixed-seed Vanilla world runs with a 1.5 GB heap and view and simulation distances of
              four chunks. It measures startup, terrain streaming, mob AI and a full save. Local clients join
              in stages of 1, 4, 8, 12 and 16.
            </p>
            <p>
              After warm-up, each stage needs at least 19 TPS over 20 seconds, mean tick time ≤45 ms and p95
              ≤50 ms in each of four samples. The first failing stage ends the test.
            </p>
            <p>
              Each stable client earns 1,000 points at the highest passing stage. Every millisecond below each
              tick-time limit adds 10 points. A result of 16+ reaches the test ceiling. Mods, latency and
              longer sessions can change actual capacity.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
