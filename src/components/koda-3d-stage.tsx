import { useEffect, useRef, useState } from "react";
import { ChevronRight, Layers, RotateCcw } from "lucide-react";
import { AnimatedSwitch } from "@/components/animated-switch";
import { deferScene } from "@/three/scene-loop";
import type { HardwareSceneController } from "@/three/hardware-scene";
import type { EngineId, StageViewId } from "@/three/choreography";

const PLAY_URL = "https://play.google.com/store/apps/details?id=eu.kodanetwork.mchost";

interface Props {
  webglFallback: boolean;
  onFallback: () => void;
  activeEngine: EngineId;
  activeView: StageViewId;
  onViewChange: (view: StageViewId) => void;
}

const VIEW_KEYS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "console", label: "Console" },
  { id: "files", label: "Files" },
  { id: "cutaway", label: "Cutaway", icon: <Layers className="size-3.5 text-brand-ink max-[420px]:hidden" /> },
] as const;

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

  return (
    <section
      data-stage-view={activeView}
      className="resend-beams relative overflow-hidden pt-16"
    >
      <div
        aria-hidden="true"
        className="resend-dot-grid pointer-events-none absolute inset-0 opacity-50"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-4 px-4 pt-5 pb-8 sm:gap-8 lg:landscape:min-h-[calc(100svh-4rem)] sm:px-6 sm:py-14 lg:grid-cols-12 lg:gap-8 lg:py-16">
        {/* Left column: Geist developer typography and clean smoked-black CTA */}
        <div className="min-w-0 max-sm:pt-3 lg:col-span-6">
          <h1 className="resend-title font-display text-[clamp(2rem,10.7vw,2.85rem)] sm:text-[clamp(2.85rem,5.5vw,4.75rem)] leading-[1.03] font-medium tracking-[-0.04em]">
            Minecraft servers,
            <br />
            on your phone.
          </h1>

          <p className="mt-4 max-w-md text-pretty text-[15.5px] leading-6 text-zinc-400 sm:mt-6 sm:leading-7 sm:text-[16.5px]">
            Run Paper, Fabric, Forge, or Pumpkin on Android and share your{" "}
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
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_closest-side,rgba(114,159,192,0.15),transparent)]" />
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
                className="relative h-full w-full cursor-grab touch-pan-y touch-pinch-zoom select-none active:cursor-grabbing"
              />
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 max-sm:w-full">
            <AnimatedSwitch<StageViewId>
              className={webglFallback
                ? "max-sm:grid max-sm:w-full max-sm:grid-cols-3"
                : "max-sm:grid max-sm:w-full grid-cols-2 min-[360px]:grid-cols-4 max-[360px]:rounded-[1.25rem] max-[360px]:[&>span]:rounded-2xl"}
              buttonClassName="max-sm:min-h-11 max-sm:px-1 max-sm:whitespace-normal max-[360px]:rounded-2xl"
              role="toolbar"
              ariaLabel="Phone preview"
              value={activeView}
              onChange={onViewChange}
              options={VIEW_KEYS.filter(item => !webglFallback || item.id !== "cutaway")}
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
        </div>
      </div>
    </section>
  );
}
