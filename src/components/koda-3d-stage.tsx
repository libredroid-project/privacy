import { useEffect, useRef, useState } from "react";
import { ChevronRight, Layers, RotateCcw } from "lucide-react";
import { AnimatedSwitch } from "@/components/animated-switch";
import { deferScene } from "@/three/scene-loop";
import type { HardwareSceneController } from "@/three/hardware-scene";
import { getEngineSpec, type EngineId, type StageViewId } from "@/three/choreography";

const PLAY_URL = "https://play.google.com/store/apps/details?id=eu.kodanetwork.mchost";

interface Props {
  webglFallback: boolean;
  onFallback: () => void;
  activeEngine: EngineId;
  activeView: StageViewId;
  onViewChange: (view: StageViewId) => void;
}

const VIEW_KEYS: { id: StageViewId; label: string; caption: string }[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    caption: "Live uptime, join address, RAM limit, and controls on Android. Drag to rotate.",
  },
  {
    id: "console",
    label: "Console",
    caption: "Unedited real-time Forge server output with direct command bar and one-tap log copy.",
  },
  {
    id: "files",
    label: "Files",
    caption: "Edit server.properties and manage mods from the Files tab.",
  },
  {
    id: "rear",
    label: "Back",
    caption: "Xiaomi 17 Pro Max rear camera plateau with dual optical lenses and secondary rear display.",
  },
  {
    id: "side",
    label: "Side",
    caption: "Flat emerald aluminum rail with volume rocker, power key, antenna breaks, and stepped rear plateau.",
  },
  {
    id: "cutaway",
    label: "Cutaway",
    caption: "Exploded ARM64 hardware stack with outbound Bore / FRP tunnel to Frankfurt, DE.",
  },
];

export function Koda3DStage({ activeEngine, activeView, onViewChange, webglFallback, onFallback }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<HardwareSceneController | null>(null);

  const [ready, setReady] = useState(false);
  const latest = useRef({ activeEngine, activeView });
  useEffect(() => {
    latest.current.activeEngine = activeEngine;
    controllerRef.current?.setEngine(activeEngine);
  }, [activeEngine]);
  useEffect(() => {
    latest.current.activeView = activeView;
    controllerRef.current?.setView(activeView);
  }, [activeView]);

  useEffect(() => {
    const host = mountRef.current;
    if (!host || webglFallback) return;
    const stop = deferScene(host, () => import("@/three/hardware-scene"), ({ mountHardwareScene }) => {
      const scene = mountHardwareScene({
        container: host,
        initialEngine: latest.current.activeEngine,
        initialView: latest.current.activeView,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        onContextLost: onFallback,
        onReady: () => setReady(true),
      });
      controllerRef.current = scene;
      return scene;
    }, onFallback);
    return () => {
      controllerRef.current = null;
      stop();
    };
  }, [webglFallback, onFallback]);

  const currentMeta = VIEW_KEYS.find((v) => v.id === activeView) ?? VIEW_KEYS[0];
  const engineSpec = getEngineSpec(activeEngine);

  return (
    <section
      data-stage-view={activeView}
      className="resend-beams relative overflow-hidden pt-16"
    >
      <div
        aria-hidden="true"
        className="resend-dot-grid pointer-events-none absolute inset-0 opacity-50"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-4 px-4 pt-5 pb-8 sm:gap-8 lg:min-h-[calc(100svh-4rem)] sm:px-6 sm:py-14 lg:grid-cols-12 lg:gap-8 lg:py-16">
        {/* Left column: Geist developer typography and clean smoked-black CTA */}
        <div className="min-w-0 lg:col-span-6">
          <a
            href="/mcp"
            className="inline-flex items-center gap-1.5 text-[13.5px] text-zinc-400 transition-colors hover:text-white"
          >
            <span className="text-brand-ink">KodaDash MCP</span>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span>Set up AI client access</span>
            <ChevronRight className="size-3.5 text-zinc-500" />
          </a>

          <h1 className="resend-title mt-3 font-display text-[clamp(2rem,10.7vw,2.85rem)] sm:text-[clamp(2.85rem,5.5vw,4.75rem)] leading-[1.03] font-medium tracking-[-0.04em] sm:mt-6">
            Minecraft servers,
            <br />
            on your phone.
          </h1>

          <p className="mt-4 max-w-md text-pretty text-[15.5px] leading-6 text-zinc-400 sm:mt-6 sm:leading-7 sm:text-[16.5px]">
            <span className="hidden sm:inline">The clean way to host worlds without rented racks. </span>
            Run Paper, Fabric, Forge, or Rust Pumpkin on Android with an instant{" "}
            <span className="font-mono text-[0.92em] text-zinc-200">.kodaserv.eu</span> address.
          </p>

          {/* Smoked-black primary CTA (no glow) and calm secondary links */}
          <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 sm:mt-9 sm:gap-5">
            <a
              href={PLAY_URL}
              target="_blank"
              rel="noopener"
              className="koda-btn-black h-11 px-4 text-[13.5px] sm:px-6 sm:text-[14px] whitespace-nowrap shrink-0"
            >
              Get started
              <ChevronRight className="size-4 text-brand-ink" />
            </a>
            <a
              href="/docs"
              className="inline-flex h-11 items-center gap-1 px-1.5 text-[13.5px] font-medium text-zinc-400 transition-colors hover:text-white sm:px-2 sm:text-[14px] whitespace-nowrap shrink-0"
            >
              <span className="min-[420px]:hidden">Docs</span>
              <span className="hidden min-[420px]:inline">Documentation</span>
              <ChevronRight className="size-3.5 opacity-70" />
            </a>
            <a
              href="/fdroid/"
              className="inline-flex h-11 items-center gap-1 px-1.5 text-[13.5px] font-medium text-zinc-400 transition-colors hover:text-zinc-200 sm:px-2 sm:text-zinc-500 sm:text-[14px] whitespace-nowrap shrink-0"
            >
              F-Droid
            </a>
          </div>
        </div>

        {/* Right column: Interactive 3D phone showing the real Android app */}
        <div id="phone-preview" className="relative flex min-w-0 scroll-mt-20 flex-col items-center lg:col-span-6">
          <div className="relative flex h-[clamp(14rem,min(80vw,38svh),21rem)] w-full max-w-[540px] items-center justify-center md:h-[min(530px,60svh)] lg:h-[530px]">
            {!ready || webglFallback ? (
              <img
                src={
                  activeView === "console"
                    ? "/assets/app/console.webp"
                    : activeView === "files"
                      ? "/assets/app/files.webp"
                      : "/assets/app/dashboard.webp"
                }
                alt={`KodaHosting Android app · ${currentMeta.label}`}
                fetchPriority="high"
                className="pointer-events-none absolute max-h-[92%] max-w-full rounded-[2rem] shadow-2xl"
              />
            ) : null}
            {!webglFallback && (
              <div
                ref={mountRef}
                data-testid="koda-3d-canvas"
                aria-busy={!ready}
                aria-label="Interactive 3D KodaHosting Android smartphone showing the real app interface. Drag to rotate."
                className="h-full w-full cursor-grab touch-pan-y touch-pinch-zoom select-none active:cursor-grabbing"
              />
            )}
          </div>

          {/* Animated multi-switch cleanly below the 3D phone */}
          <div className="mt-2 flex flex-col items-center gap-2.5 max-sm:w-full">
            <div className="flex flex-wrap items-center justify-center gap-2 max-sm:w-full">
              <AnimatedSwitch<StageViewId>
                className="max-sm:grid max-sm:w-full max-sm:grid-cols-3 max-sm:auto-rows-fr max-sm:rounded-[1.25rem] max-sm:[&>span]:rounded-2xl"
                buttonClassName="max-sm:min-h-11 max-sm:rounded-2xl max-sm:px-1 max-sm:whitespace-normal"
                role="toolbar"
                ariaLabel="3D phone screen and hardware cutaway views"
                value={activeView}
                onChange={onViewChange}
                options={VIEW_KEYS.filter((item) => !webglFallback || ["dashboard", "console", "files"].includes(item.id)).map((item) => ({
                  id: item.id,
                  label: item.label,
                  icon:
                    item.id === "cutaway" ? (
                      <Layers className="size-3.5 text-brand-ink" />
                    ) : undefined,
                }))}
              />

              {!webglFallback && (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => controllerRef.current?.resetCamera()}
                  aria-label="Reset 3D camera angle"
                  title="Reset angle"
                  className="inline-flex size-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 transition-colors hover:bg-white/[0.12] hover:text-white max-sm:absolute max-sm:top-0 max-sm:right-0 max-sm:size-11"
                >
                  <RotateCcw className="size-3.5" />
                </button>
              )}
            </div>

            <p className="max-w-md text-center text-[12px] text-zinc-500 max-sm:min-h-10 max-sm:text-[13px] max-sm:leading-5 max-sm:text-zinc-400">
              {webglFallback ? "Preview the Android dashboard, console and files." : activeView === "cutaway"
                ? `Active SoC: ${engineSpec.socLabel} · Drag phone to inspect 360°`
                : currentMeta.caption}
            </p>
            <p className="max-w-md text-center font-mono text-[11px] text-zinc-600 max-sm:hidden">
              3D animation by Gemini 4 Neon
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
