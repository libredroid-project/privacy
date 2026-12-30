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
      <svg viewBox="0 0 320 320" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="cube-tile" x2="0.85" y2="1">
            <stop stopColor="#50545d" />
            <stop offset="0.48" stopColor="#2d303a" />
            <stop offset="1" stopColor="#181a22" />
          </linearGradient>
          <radialGradient id="cube-seams">
            <stop stopColor="#ff8532" />
            <stop offset="1" stopColor="#09090b" />
          </radialGradient>
          <g id="cube-face">
            <rect width="120" height="120" rx="8" fill="url(#cube-seams)" />
            {Array.from({ length: 9 }, (_, i) => (
              <rect
                key={i}
                x={1.5 + (i % 3) * 40}
                y={1.5 + Math.floor(i / 3) * 40}
                width="37" height="37" rx="5"
                fill="url(#cube-tile)" stroke="#737986" strokeWidth="0.7"
              />
            ))}
          </g>
        </defs>
        <use href="#cube-face" transform="matrix(.866 .5 -.866 .5 160 36)" />
        <use href="#cube-face" transform="matrix(.866 .5 0 1 56 96)" opacity=".8" />
        <use href="#cube-face" transform="matrix(.866 -.5 0 1 160 156)" opacity=".55" />
      </svg>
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
