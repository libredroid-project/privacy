import { useEffect, useRef, useState } from "react";
import { deferScene } from "@/three/scene-loop";
import type { ResendCubeController } from "@/three/resend-cube-scene";
import { cn } from "@/lib/utils";

interface Props {
  pulseKey?: string;
  className?: string;
}

export function KodaResendCube({ pulseKey, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctrlRef = useRef<ResendCubeController | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || fallback) return;
    const onFallback = () => setFallback(true);
    const stop = deferScene(el, () => import("@/three/resend-cube-scene"), ({ mountResendCubeScene }) => {
      const scene = mountResendCubeScene({
        container: el,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        onContextLost: onFallback,
      });
      ctrlRef.current = scene;
      return scene;
    }, onFallback);
    return () => {
      ctrlRef.current = null;
      stop();
    };
  }, [fallback]);

  useEffect(() => {
    if (pulseKey) {
      ctrlRef.current?.pulseAccent();
    }
  }, [pulseKey]);

  if (fallback) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-3xl bg-white/[0.02] text-xs font-mono text-zinc-500",
          className,
        )}
      >
        KodaHosting ARM64 Core
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      data-testid="koda-resend-cube-canvas"
      aria-label="Interactive 3D machined obsidian server core sculpture. Drag to rotate."
      className={cn(
        "cursor-grab touch-pan-y touch-pinch-zoom select-none active:cursor-grabbing",
        className,
      )}
    />
  );
}
