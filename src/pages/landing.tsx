import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import village from "@/assets/benchmarks/village.webp";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Globe,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { AnimatedSwitch } from "@/components/animated-switch";
import { EngineIcon } from "@/components/engine-icon";
import { KodaResendCube } from "@/components/koda-resend-cube";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Koda3DStage } from "@/components/koda-3d-stage";
import { PlayDownloadFab } from "@/components/play-download-fab";
import {
  APP_CAPTURE,
  ENGINES,
  getEngineSpec,
  sanitizeSubdomain,
  type AppScreenId,
  type AppScreenImages,
  type EngineId,
  type StageViewId,
} from "@/three/choreography";
import { watchVisibility } from "@/three/scene-loop";
import { cn } from "@/lib/utils";

const PLAY_URL = "https://play.google.com/store/apps/details?id=eu.kodanetwork.mchost";

const APP_SCREENS: {
  id: AppScreenId;
  title: string;
  alt: string;
}[] = [
  {
    id: "dashboard",
    title: "Server Dashboard",
    alt: "Wrenmoor dashboard showing 20 TPS, memory usage and the Java join address wrenmoor.kodaserv.eu",
  },
  {
    id: "console",
    title: "Live Console",
    alt: "Live Forge logs and the command field in the Wrenmoor console",
  },
  {
    id: "files",
    title: "Local File Manager",
    alt: "Wrenmoor server folders including logs, mods, playerdata and plugins",
  },
];

const FAQS = [
  {
    q: "How many servers can I host at the same time?",
    a: "Each account can host a maximum of six (6) servers simultaneously across all server types to ensure fair use of the shared German VPS proxy infrastructure.",
  },
  {
    q: "Does my phone need to be on 24/7?",
    a: "Your server runs while the KodaHosting app is active on your device. Disable battery optimization for KodaHosting so Android permits background execution, or hibernate idle worlds to save battery without losing your join address.",
  },
  {
    q: "What is KodaDash MCP and can an AI restart my server?",
    a: "KodaDash MCP connects AI coding tools like Claude Code, Codex, or ZCode using a dedicated token with read-only mode and granular capability switches (logs, Modrinth SHA-512 installs, MOTD & settings). AI clients can never start, stop, or restart your server.",
  },
  {
    q: "Is my home IP really hidden?",
    a: "Yes. All player traffic flows through our German reverse-proxy tunnel (Bore / FRP). Friends join via your *.kodaserv.eu or *.kodanetwork.eu subdomain and never see your residential or mobile IP.",
  },
  {
    q: "What about Bedrock crossplay?",
    a: "The Android preview includes PowerNukkitX for Bedrock players. For a shared Java and Bedrock world, use PumpkinMC’s built-in Bedrock option or enable Geyser on a supported Java server. Bedrock players need both the host and the port shown in the app.",
    guide: "/docs#bedrock",
    link: "Bedrock setup",
  },
  {
    q: "Can my plugins use MariaDB or Redis?",
    a: "In the Android preview, create a database on the hosting phone and start it before Minecraft. Use 127.0.0.1 and the local port shown in the app. Export a separate backup for each database.",
    guide: "/docs#databases",
    link: "Database setup and backups",
  },
  {
    q: "Can I manage my server from a computer?",
    a: "Yes. Sign in to the web dashboard on this site to follow the live console, browse and edit files, manage extensions, and configure KodaDash from any desktop browser.",
  },
  {
    q: "Do I need to pay anything?",
    a: "No. KodaHosting is completely free, with no subscriptions, no paywalled engines, and no premium tiers. Voluntary Ko-fi support helps cover German relay infrastructure and unlocks nothing.",
  },
];

type WorkbenchTab = "tunnel" | "mcp" | "engines" | "extensions";

const WORKBENCH_TABS: { id: WorkbenchTab; label: string }[] = [
  { id: "tunnel", label: "Subdomain & Tunnel" },
  { id: "mcp", label: "KodaDash MCP" },
  { id: "engines", label: `${ENGINES.length} Server Cores` },
  { id: "extensions", label: "Extension SDK" },
];

export function LandingPage() {
  const screenImages = useRef<AppScreenImages>({});
  const [activeEngine, setActiveEngine] = useState<EngineId>("paper");
  const [activeView, setActiveView] = useState<StageViewId>("dashboard");

  const [webglFallback, setWebglFallback] = useState(false);
  const onFallback = useCallback(() => {
    setWebglFallback(true);
    setActiveView(view => view === "cutaway" ? "dashboard" : view);
  }, []);

  function inspectView(view: StageViewId) {
    setActiveView(view);
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    document.getElementById("phone-preview")?.scrollIntoView({ block: "center", behavior });
  }

  return (
    <div className="min-h-svh overflow-x-clip bg-black text-zinc-100">
      <SiteHeader active="overview" />
      <main>
        <Koda3DStage
          screenImages={screenImages}
          activeEngine={activeEngine}
          activeView={activeView}
          onViewChange={setActiveView}
          webglFallback={webglFallback}
          onFallback={onFallback}
        />
        <EngineStripSection
          activeEngine={activeEngine}
          onSelectEngine={(engine) => setActiveEngine(engine)}
        />
        <ResendCoreShowcaseSection activeEngine={activeEngine} />
        <DeveloperWorkbenchSection
          activeEngine={activeEngine}
          onEngineChange={setActiveEngine}
          onInspectCutaway={webglFallback ? undefined : () => inspectView("cutaway")}
        />
        <RealAppSection screenImages={screenImages} activeView={activeView} onSelectScreen={inspectView} />
        <HostingBenchmarkSection />
        <FaqSection />
        <ClosingPosterSection />
      </main>
      <p className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs leading-5 text-zinc-400">
        3D animation by Gemini 4 Neon. Phone model{" "}
        <a
          href="https://sketchfab.com/3d-models/free-xiaomi-17-pro-max-014f9880c8764d18b3f4f00aac165a5d"
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white"
        >
          &quot;(Free) Xiaomi 17 pro max&quot;
        </a>{" "}
        by{" "}
        <a
          href="https://sketchfab.com/TahmidTauz"
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white"
        >
          TahmidTauz
        </a>{" "}
        licensed under{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white"
        >
          CC BY 4.0
        </a>{" "}
        (see{" "}
        <a
          href="/licenses"
          className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white"
        >
          Licenses
        </a>
        ).
      </p>
      <SiteFooter />
      <PlayDownloadFab />
    </div>
  );
}

/* 1. Proprietary Engine Strip */

function EngineStripSection({
  activeEngine,
  onSelectEngine,
}: {
  activeEngine: EngineId;
  onSelectEngine: (engine: EngineId) => void;
}) {
  const spec = getEngineSpec(activeEngine);
  return (
    <section className="mx-auto max-w-6xl px-4 pb-8 sm:px-6 sm:pb-28">
      <div className="resend-arch px-1 pt-9 pb-6 sm:px-10 sm:pt-16">
        <p className="mx-auto max-w-md text-center text-[15px] leading-6 text-zinc-400">
          Choose a server engine
        </p>

        <div className="mx-auto mt-10 grid max-w-5xl grid-cols-2 gap-2.5 sm:grid-cols-5 xl:grid-cols-10">
          {ENGINES.map((engine) => {
            const active = engine.id === activeEngine;
            return (
              <button
                key={engine.id}
                type="button"
                onClick={() => onSelectEngine(engine.id)}
                aria-pressed={active}
                className={cn(
                  "flex flex-col items-center justify-center rounded-2xl px-1 py-3.5 text-center transition-colors duration-150",
                  active
                    ? "bg-white/[0.08] text-white"
                    : "bg-transparent text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200",
                )}
              >
                <EngineIcon
                  id={engine.id}
                  name={engine.name}
                  size="md"
                  className={cn(
                    "transition-opacity duration-150",
                    active ? "opacity-100" : "opacity-80",
                  )}
                />
                <span className="mt-2.5 font-display text-[13px] font-medium whitespace-nowrap">
                  {engine.name}
                </span>
                <span
                  className={cn(
                    "mt-0.5 font-mono text-[10.5px] whitespace-nowrap",
                    active ? "text-brand-ink" : "text-zinc-600",
                  )}
                >
                  {engine.runtimeKind}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-10 text-center">
          <a
            href={spec.guide ?? "#workbench"}
            className="inline-flex items-center gap-1 font-display text-[13.5px] font-medium text-zinc-400 transition-colors hover:text-white"
          >
            {spec.guide ? `Set up ${spec.name}` : "Inspect runtime & MCP configuration"}
            <ChevronRight className="size-3.5 text-brand-ink" />
          </a>
        </div>
      </div>
    </section>
  );
}

/* 1.5 Resend-Style 3D Obsidian Server Core & Developer Experience Highlights */

function ResendCoreShowcaseSection({ activeEngine }: { activeEngine: EngineId }) {
  return (
    <section className="relative overflow-hidden py-8 sm:py-24">
      <div
        aria-hidden="true"
        className="resend-dot-grid pointer-events-none absolute inset-0 opacity-40"
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Interactive Resend-inspired 3D machined obsidian 3x3x3 server cube */}
          <div className="flex flex-col items-center lg:col-span-5">
            <div className="relative h-[320px] w-full max-w-[380px] sm:h-[370px]">
              <KodaResendCube pulseKey={activeEngine} className="h-full w-full" />
            </div>
          </div>

          {/* Resend-grade clean monochrome developer experience architecture column */}
          <div className="lg:col-span-7">
            <h2 className="resend-title font-display text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
              Your world stays on your phone.
            </h2>
            <div className="mt-10 grid gap-8 sm:grid-cols-3">
              <div>
                <Cpu className="size-4 text-brand-ink" />
                <h3 className="mt-3 font-display text-[15px] font-medium text-white">
                  Native ARM64
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-6 text-zinc-400">
                  Run Java and Rust servers directly on Android.
                </p>
              </div>

              <div>
                <Globe className="size-4 text-brand-ink" />
                <h3 className="mt-3 font-display text-[15px] font-medium text-white">
                  No port forwarding
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-6 text-zinc-400">
                  Friends join through a relay that hides your home IP.
                </p>
              </div>

              <div>
                <ShieldCheck className="size-4 text-brand-ink" />
                <h3 className="mt-3 font-display text-[15px] font-medium text-white">
                  Scoped AI control
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-6 text-zinc-400">
                  Choose which tools can read logs or change settings.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 2. Interactive Developer Workbench */

function DeveloperWorkbenchSection({
  activeEngine,
  onEngineChange,
  onInspectCutaway,
}: {
  activeEngine: EngineId;
  onEngineChange: (engine: EngineId) => void;
  onInspectCutaway?: () => void;
}) {
  const [tab, setTab] = useState<WorkbenchTab>("tunnel");
  const [rawName, setRawName] = useState("wrenmoor");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const cleanSubdomain = sanitizeSubdomain(rawName);
  const fullAddress = `${cleanSubdomain}.kodaserv.eu`;
  const spec = getEngineSpec(activeEngine);

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        [`kodahosting-${cleanSubdomain}`]: {
          type: "http",
          url: `https://${fullAddress}/mcp`,
          headers: {
            Authorization: "Bearer ${KODA_MCP_TOKEN}",
          },
        },
      },
    },
    null,
    2,
  );

  function copyText(key: string, value: string) {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
  }

  return (
    <section id="workbench" className="scroll-mt-20 py-10 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="resend-title font-display text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
            Server controls
          </h2>
        </div>

        <div className="mt-6 flex justify-center sm:mt-10">
          <AnimatedSwitch<WorkbenchTab>
            role="tablist"
            ariaLabel="Developer architecture workbench"
            value={tab}
            onChange={setTab}
            options={WORKBENCH_TABS}
            className="justify-center max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:auto-rows-fr max-sm:rounded-[1.25rem] max-sm:[&>span]:rounded-2xl"
            buttonClassName="max-sm:min-h-11 max-sm:rounded-2xl max-sm:px-1 max-sm:whitespace-normal"
          />
        </div>

        {/* Resend specular studio panel (no noisy gray wireframe box) */}
        <div className="resend-glass-panel mx-auto mt-4 max-w-5xl overflow-hidden rounded-3xl sm:mt-8">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.025] px-4 py-2 sm:gap-3 sm:px-7 sm:py-3.5">
            <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
              <span className="hidden text-zinc-200 sm:inline">kodahosting</span>
              <span aria-hidden="true" className="hidden text-zinc-600 sm:inline">
                /
              </span>
              <span className="text-brand-ink">
                {WORKBENCH_TABS.find((t) => t.id === tab)?.label}
              </span>
            </div>
            {onInspectCutaway && (
              <button
                type="button"
                onClick={onInspectCutaway}
                className="koda-btn-pill h-11 shrink-0 px-3.5 text-xs whitespace-nowrap sm:h-8"
              >
                <span className="max-sm:hidden">Inspect 3D cutaway</span>
                <span className="sm:hidden">3D cutaway</span>
              </button>
            )}
          </div>

          <div className="@container min-w-0 p-4 sm:p-9">
            {tab === "tunnel" && (
              <div className="space-y-8">
                <div className="max-w-xl">
                  <h3 className="font-display text-xl font-medium tracking-[-0.02em] text-white">
                    Preview your join address
                  </h3>
                  <p className="mt-2 text-[14.5px] leading-7 text-zinc-400">
                    {activeEngine === "powernukkitx" || activeEngine === "pumpkin"
                      ? "Preview your server address. Bedrock players also need the port shown in the app."
                      : "Enter a name to see the address your friends would use in Java Edition."}
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="koda-subdomain-input"
                      className="block text-xs font-medium text-zinc-400"
                    >
                      Server subdomain
                    </label>
                    <div className="mt-2 flex items-center overflow-hidden rounded-xl bg-black/80 ring-1 ring-white/[0.08] transition-colors focus-within:ring-white/25">
                      <input
                        id="koda-subdomain-input"
                        type="text"
                        value={rawName}
                        onChange={(e) => setRawName(e.target.value)}
                        placeholder="survival"
                        maxLength={24}
                        className="min-w-0 flex-1 bg-transparent px-3 py-2.5 font-mono text-base sm:px-4 sm:text-sm text-white outline-none placeholder:text-zinc-600"
                      />
                      <span className="bg-white/[0.04] px-2 py-2.5 font-mono text-sm sm:px-4 text-brand-ink whitespace-nowrap">
                        .kodaserv.eu
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyText("address", fullAddress)}
                    className="koda-btn-black h-[42px] px-5 text-sm whitespace-nowrap shrink-0"
                  >
                    {copiedKey === "address" ? (
                      <>
                        <Check className="size-4 text-brand-ink" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-4 text-zinc-400" />
                        Copy address
                      </>
                    )}
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-black/70 p-4">
                    <div className="font-mono text-[11px] text-zinc-500">1. Local Device</div>
                    <div className="mt-1 font-display text-sm font-medium text-white">
                      Android Phone
                    </div>
                    <div className="mt-1.5 font-mono text-xs text-zinc-400 wrap-anywhere">
                      ~/servers/{cleanSubdomain}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/[0.04] p-4">
                    <div className="font-mono text-[11px] text-brand-ink">2. DE Frankfurt VPS</div>
                    <div className="mt-1 font-display text-sm font-medium text-white">
                      Bore / FRP Reverse Relay
                    </div>
                    <div className="mt-1.5 font-mono text-xs text-zinc-400">
                      Home IP hidden
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/70 p-4">
                    <div className="font-mono text-[11px] text-zinc-500">
                      3. Java Edition Players
                    </div>
                    <div className="mt-1 font-display text-sm font-medium text-white">
                      Direct Join
                    </div>
                    <div className="mt-1.5 font-mono text-xs text-brand-ink wrap-anywhere">
                      {fullAddress}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "mcp" && (
              <div className="space-y-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div className="max-w-xl">
                    <h3 className="font-display text-xl font-medium tracking-[-0.02em] text-white">
                      Connect your coding assistant
                    </h3>
                    <p className="mt-2 text-[14.5px] leading-7 text-zinc-400">
                      Choose permissions on Android, then copy your MCP configuration.
                    </p>
                  </div>
                  <a
                    href="/mcp"
                    className="koda-btn-black h-10 px-5 text-sm whitespace-nowrap shrink-0"
                  >
                    Open KodaDash MCP
                    <ChevronRight className="size-4 text-brand-ink" />
                  </a>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-2xl bg-black/70 px-4 py-3.5">
                    <div>
                      <div className="text-sm font-medium text-zinc-100">App-controlled scopes</div>
                      <div className="text-xs text-zinc-500">
                        Read-only mode, console, files, settings, and Modrinth SHA-512
                      </div>
                    </div>
                    <span className="font-mono text-xs text-zinc-400">ANDROID APP</span>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl bg-white/[0.025] px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <Lock className="size-3.5 text-brand-ink" />
                      <div>
                        <div className="text-sm font-medium text-zinc-300">
                          Start / Stop / Restart
                        </div>
                        <div className="text-xs text-zinc-500">Hard-blocked from AI clients</div>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-brand-ink">LOCKED</span>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl bg-black/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.03] px-4 py-2.5 wrap-anywhere">
                    <span className="font-mono text-xs text-zinc-400">
                      .mcp.json · Preview for {fullAddress}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText("mcp", mcpJson)}
                      className="inline-flex min-h-11 items-center gap-1.5 font-mono text-xs text-zinc-300 sm:min-h-0 transition-colors hover:text-white"
                    >
                      {copiedKey === "mcp" ? (
                        <>
                          <Check className="size-3.5 text-brand-ink" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          Copy example
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-6 text-zinc-200">
                    <code>{mcpJson}</code>
                  </pre>
                </div>
              </div>
            )}

            {tab === "engines" && (
              <div className="space-y-6">
                <div className="max-w-xl">
                  <h3 className="font-display text-xl font-medium tracking-[-0.02em] text-white">
                    Engine requirements
                  </h3>
                </div>

                <AnimatedSwitch<EngineId>
                  role="group"
                  ariaLabel="Select Minecraft server engine"
                  className="grid w-full auto-rows-fr grid-cols-2 rounded-[1.25rem] @min-[34rem]:grid-cols-5 [&>span]:rounded-2xl"
                  buttonClassName="min-h-11 rounded-2xl px-1 whitespace-normal @max-[46rem]:flex-col @max-[46rem]:gap-1"
                  value={activeEngine}
                  onChange={onEngineChange}
                  size="sm"
                  options={ENGINES.map((engine) => ({
                    id: engine.id,
                    label: engine.name,
                    icon: <EngineIcon id={engine.id} name={engine.name} size="sm" />,
                  }))}
                />

                <div className="grid gap-4 rounded-2xl bg-black/70 p-5 wrap-anywhere md:grid-cols-3">
                  <div className="flex items-start gap-3">
                    <EngineIcon id={spec.id} name={spec.name} size="lg" className="mt-0.5" />
                    <div>
                      <div className="text-xs text-zinc-500">Selected engine</div>
                      <div className="mt-0.5 font-display text-base font-medium text-white">
                        {spec.name}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-500">{spec.ecosystem}</div>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-500">Runtime</div>
                    <div className="mt-1 font-mono text-sm text-brand-ink">{spec.runtime}</div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-500">Memory</div>
                    <div className="mt-1 font-mono text-sm text-zinc-200 tabular">
                      {spec.ramBaseline}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-500">
                      {spec.id === "pumpkin" ? "Varies with players and view distance" : "Adjustable in-app RAM cap"}
                    </div>
                  </div>
                </div>

                {spec.guide && (
                  <p className="text-sm leading-6 text-zinc-400">
                    {spec.note}{" "}
                    <a href={spec.guide} className="text-zinc-200 underline underline-offset-4 hover:text-white">
                      {spec.name} guide
                    </a>
                  </p>
                )}
                <div className="rounded-2xl bg-black/80 p-4 font-mono text-xs leading-6 whitespace-pre-wrap text-zinc-300 wrap-anywhere">
                  {spec.bootLines.map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                </div>
              </div>
            )}

            {tab === "extensions" && (
              <div className="space-y-6">
                <div className="max-w-xl">
                  <h3 className="font-display text-xl font-medium tracking-[-0.02em] text-white">
                    Build an extension
                  </h3>
                  <p className="mt-2 text-[14.5px] leading-7 text-zinc-400">
                    Create a theme, tool, or automation in your browser and submit it to the store.
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl bg-black/80">
                  <div className="bg-white/[0.03] px-4 py-2.5 font-mono text-xs text-zinc-400">
                    manifest.json · .kodaext bundle
                  </div>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-6 text-zinc-200">
                    <code>{`{
  "id": "eu.kodanetwork.backup-guard",
  "name": "Empty-Server Backup Guard",
  "version": "1.2.0",
  "permissions": ["server.status", "files.backup"],
  "entry": "src/main.js"
}`}</code>
                  </pre>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="/developer"
                    className="koda-btn-black h-10 px-5 text-sm whitespace-nowrap shrink-0"
                  >
                    Open Developer Console
                    <ChevronRight className="size-4 text-brand-ink" />
                  </a>
                  <a
                    href="/store"
                    className="koda-btn-pill h-10 px-5 text-sm whitespace-nowrap shrink-0"
                  >
                    Browse Extension Store
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function StartupRecording() {
  const { width, height, display } = APP_CAPTURE;
  const videoRef = useRef<HTMLVideoElement>(null);
  const pausedByUser = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current!;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = watchVisibility(video, 0, (visible) => {
      if (!visible) {
        video.pause();
        return;
      }
      if (!video.poster) video.poster = "/assets/app/terminal-poster.webp";
      if (!motion.matches && !pausedByUser.current) {
        // Autoplay may be blocked. Leave the play button available in that case.
        void video.play().catch(() => {});
      }
    });
    const onMotionChange = () => { if (motion.matches) video.pause(); };
    motion.addEventListener("change", onMotionChange);
    return () => {
      stop();
      motion.removeEventListener("change", onMotionChange);
      video.pause();
    };
  }, []);

  function togglePlayback() {
    const video = videoRef.current!;
    pausedByUser.current = !video.paused;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  }

  return (
    <button
      type="button"
      aria-label={playing ? "Pause server startup video" : "Play server startup video"}
      onClick={togglePlayback}
      className="group relative block w-full max-w-[232px] rounded-[17%/8%] bg-contain bg-no-repeat focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-ink"
      style={{
        aspectRatio: width / height,
        backgroundImage: "url(" + import.meta.env.APP_SCREEN_URLS.dashboard + ")",
      }}
    >
      <video
        ref={videoRef}
        src="/assets/app/terminal.mp4"
        loop
        muted
        playsInline
        preload="none"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="absolute rounded-[15%/7%] bg-black object-contain"
        style={{
          left: (100 * display.left) / width + "%",
          top: (100 * display.top) / height + "%",
          width: (100 * display.width) / width + "%",
          height: (100 * display.height) / height + "%",
        }}
      />
      <span className={cn(
        "absolute inset-0 m-auto grid size-11 place-items-center rounded-full bg-black/80 text-white ring-1 ring-white/25 motion-safe:transition-opacity",
        playing && "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
      )}>
        {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
      </span>
    </button>
  );
}

function RealAppSection({
  screenImages,
  activeView,
  onSelectScreen,
}: {
  screenImages: RefObject<AppScreenImages>;
  activeView: StageViewId;
  onSelectScreen: (view: StageViewId) => void;
}) {
  return (
    <section id="app" className="scroll-mt-20 py-10 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="resend-arch pt-10 sm:pt-16">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <h2 className="resend-title font-display text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
                Inside the Android app
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a
                href="/dashboard"
                className="koda-btn-pill h-10 px-5 text-sm whitespace-nowrap shrink-0"
              >
                Open Web Dashboard
              </a>
              <a
                href="/docs"
                className="inline-flex items-center gap-1 font-display text-sm font-medium text-zinc-400 transition-colors hover:text-white whitespace-nowrap shrink-0"
              >
                Read the docs
                <ChevronRight className="size-3.5" />
              </a>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 items-start gap-x-4 gap-y-8 sm:mt-14 sm:gap-x-10 sm:gap-y-12 lg:grid-cols-4">
            <div className="flex flex-col items-center text-center">
              <StartupRecording />
              <div className="mt-5 max-w-[232px]">
                <div className="inline-flex items-center gap-1.5 font-display text-[15px] font-medium text-white">
                  <Terminal className="size-3.5 text-brand-ink" />
                  Server startup
                </div>
              </div>
            </div>

            {APP_SCREENS.map((screen) => {
              const selected = activeView === screen.id;
              return (
                <button
                  key={screen.id}
                  type="button"
                  onClick={() => onSelectScreen(screen.id)}
                  aria-pressed={selected}
                  className="group flex flex-col items-center bg-transparent text-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-ink"
                >
                  <img
                    ref={(image) => { screenImages.current[screen.id] = image; }}
                    src={import.meta.env.APP_SCREEN_URLS[screen.id]}
                    width={APP_CAPTURE.width}
                    height={APP_CAPTURE.height}
                    alt={screen.alt}
                    loading={selected ? "eager" : "lazy"}
                    className="w-full max-w-[232px] drop-shadow-[0_28px_48px_rgba(0,0,0,0.95)] transition-transform duration-300 group-hover:-translate-y-1.5"
                  />
                  <div className="mt-5 max-w-[232px]">
                    <div className="font-display text-[15px] font-medium text-white transition-colors group-hover:text-brand-ink">
                      {screen.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function HostingBenchmarkSection() {
  return (
    <section id="hardware" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-8 sm:px-6 sm:py-14">
      <div className="relative isolate overflow-hidden rounded-3xl bg-zinc-950">
        <img
          src={village}
          loading="lazy"
          alt=""
          width={1056}
          height={516}
          className="absolute inset-x-0 top-0 -z-20 h-52 w-full object-cover md:inset-y-0 md:left-auto md:h-full md:w-2/3"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 -z-10 h-52 bg-linear-to-t from-zinc-950 via-zinc-950/30 to-transparent md:inset-0 md:h-full md:bg-linear-to-r md:from-35% md:via-zinc-950/85 md:via-50%"
        />
        <div className="px-5 pt-40 pb-6 sm:px-9 sm:pb-9 md:max-w-[58%] md:p-12">
          <h2 className="text-balance font-display text-3xl font-medium tracking-[-0.035em] text-white sm:text-4xl lg:text-5xl">
            How many players can your phone host?
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-6 text-zinc-300">
            Run the Minecraft benchmark on your phone or compare published scores.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium max-[360px]:flex-col max-[360px]:items-stretch">
            <a href="/benchmarks#rankings" className="koda-btn-black h-11 px-4">
              View rankings
              <ChevronRight className="size-4 text-brand-ink" />
            </a>
            <a href="/benchmarks#run" className="inline-flex min-h-11 items-center justify-center gap-1 text-zinc-300 hover:text-white">
              Test my phone
              <ChevronRight className="size-3.5 opacity-70" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 5. Calm Technical FAQ */

function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="scroll-mt-20 bg-black py-12 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="resend-title font-display text-4xl font-medium tracking-[-0.035em]">
            Frequently asked questions
          </h2>
          <p className="mt-3 text-[15px] leading-7 text-zinc-400">
            <a href="/docs" className="inline-flex items-center gap-1 font-medium text-zinc-200 hover:text-white">
              Documentation
              <ChevronRight className="size-4 text-brand-ink" />
            </a>
          </p>
        </div>

        <div className="divide-y divide-white/[0.06] lg:col-span-8">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left"
                >
                  <span className="font-display text-[15.5px] font-medium text-zinc-100">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 text-zinc-500 transition-transform duration-200",
                      isOpen && "rotate-180 text-brand-ink",
                    )}
                  />
                </button>
                <div
                  className={cn(
                    "grid transition-[grid-template-rows] duration-200 ease-out",
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 pr-8 text-[14.5px] leading-7 text-zinc-400">
                      {item.a}
                      {isOpen && item.guide && (
                        <a href={item.guide} className="ml-1 text-zinc-200 underline underline-offset-4 hover:text-white">
                          {item.link}
                        </a>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 6. Closing Poster */

function ClosingPosterSection() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6 sm:pb-32">
      <div className="resend-arch px-6 pt-20 pb-8 text-center sm:px-10 sm:pt-24">
        <h2 className="resend-title mx-auto max-w-2xl font-display text-4xl font-medium tracking-[-0.04em] sm:text-6xl">
          Get KodaHosting for Android
        </h2>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <a
            href={PLAY_URL}
            target="_blank"
            rel="noopener"
            className="koda-btn-black h-11 px-6 text-[14px] whitespace-nowrap shrink-0"
          >
            Get started
            <ChevronRight className="size-4 text-brand-ink" />
          </a>
          <a
            href="/fdroid/"
            className="inline-flex h-11 items-center gap-1.5 px-2 font-display text-[14px] font-medium text-zinc-400 transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            F-Droid repository
            <ChevronRight className="size-3.5 opacity-70" />
          </a>
        </div>
      </div>
    </section>
  );
}
