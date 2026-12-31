import { memo, useEffect, useRef } from "react";
import { cn } from "~/lib/utils";
import { useOpticalPreference } from "./opticalPreferences";

/**
 * Orbital rainbow composer border beam + soft arched halftone dot-grid glow while processing.
 * Sleeps at 0fps when idle or tab is hidden.
 */
export const OpticalComposerBeam = memo(function OpticalComposerBeam({
  active,
  className,
}: {
  readonly active: boolean;
  readonly className?: string;
}) {
  const enabled = useOpticalPreference("composerBeam");
  if (!enabled) return null;

  return (
    <>
      {/* Arched halftone dot-grid thinking wash rising above composer */}
      <div
        data-optical-composer-beam={active ? "active" : "idle"}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-1 -top-11 z-0 h-11 overflow-hidden rounded-t-2xl transition-opacity duration-500 ease-out",
          active ? "opacity-100" : "opacity-0",
          className,
        )}
      >
        <div className="optical-beam-wash absolute inset-0" />
        <div className="optical-beam-dots absolute inset-0" />
      </div>

      {/* Smooth orbital rainbow perimeter beam hugging the rounded composer card */}
      <svg
        aria-hidden="true"
        fill="none"
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
        className={cn(
          "pointer-events-none absolute -inset-[2px] z-20 h-[calc(100%+4px)] w-[calc(100%+4px)] overflow-visible transition-opacity duration-300 ease-out",
          active ? "opacity-100" : "opacity-0",
        )}
      >
        <defs>
          <linearGradient id="t3-agy-orbital-prism" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="32%" stopColor="#9B72CB" />
            <stop offset="62%" stopColor="#EA4335" />
            <stop offset="82%" stopColor="#FBBC04" />
            <stop offset="100%" stopColor="#34A853" />
          </linearGradient>
        </defs>
        <rect
          x="0.7"
          y="0.7"
          width="98.6"
          height="98.6"
          rx="3"
          ry="12"
          pathLength={100}
          stroke="url(#t3-agy-orbital-prism)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeDasharray="28 72"
          className={active ? "optical-orbit-arc" : undefined}
        />
      </svg>
    </>
  );
});

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawFrostVein(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  depth: number,
  rand: () => number,
  rgb: string,
) {
  if (depth <= 0 || len < 3) return;
  const nx = x + Math.cos(angle) * len;
  const ny = y + Math.sin(angle) * len;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(nx, ny);
  ctx.lineWidth = Math.max(0.45, depth * 0.34);
  ctx.strokeStyle = `rgba(${rgb}, ${(0.08 + depth * 0.055).toFixed(3)})`;
  ctx.stroke();
  const spread = 0.42 + rand() * 0.28;
  const shrink = 0.56 + rand() * 0.16;
  drawFrostVein(ctx, nx, ny, angle + spread, len * shrink, depth - 1, rand, rgb);
  drawFrostVein(ctx, nx, ny, angle - spread, len * shrink, depth - 1, rand, rgb);
  if (rand() > 0.45) {
    drawFrostVein(
      ctx,
      (x + nx) * 0.5,
      (y + ny) * 0.5,
      angle + (rand() > 0.5 ? spread : -spread),
      len * 0.52,
      depth - 1,
      rand,
      rgb,
    );
  }
}

/**
 * Static 0fps procedural crystalline frost overlay (top-right & bottom-left mist + ice veins + speckles)
 * matching the Antigravity + Prism frosted composer look in both light and dark modes.
 */
export const OpticalComposerMesh = memo(function OpticalComposerMesh() {
  const enabled = useOpticalPreference("composerBeam");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const draw = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w < 24 || h < 24) return;
      const isDark = document.documentElement.classList.contains("dark");
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const rgb = isDark ? "226, 240, 255" : "96, 152, 224";
      const rand = mulberry32(20261231);

      const gTR = ctx.createRadialGradient(w, 0, 2, w, 0, Math.min(220, w * 0.34));
      gTR.addColorStop(0, `rgba(${rgb}, ${isDark ? "0.18" : "0.22"})`);
      gTR.addColorStop(0.55, `rgba(${rgb}, ${isDark ? "0.055" : "0.07"})`);
      gTR.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = gTR;
      ctx.fillRect(0, 0, w, h);

      const gBL = ctx.createRadialGradient(0, h, 2, 0, h, Math.min(130, w * 0.2));
      gBL.addColorStop(0, `rgba(${rgb}, ${isDark ? "0.13" : "0.16"})`);
      gBL.addColorStop(0.6, `rgba(${rgb}, ${isDark ? "0.035" : "0.045"})`);
      gBL.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = gBL;
      ctx.fillRect(0, 0, w, h);

      const trSeeds: ReadonlyArray<readonly [number, number, number, number]> = [
        [w - 2, 2, Math.PI * 0.78, 28],
        [w - 16, 1, Math.PI * 0.68, 24],
        [w - 40, 1, Math.PI * 0.62, 20],
        [w - 72, 1, Math.PI * 0.56, 17],
        [w - 108, 1, Math.PI * 0.52, 13],
        [w - 1, 18, Math.PI * 0.88, 22],
        [w - 1, 44, Math.PI * 0.94, 16],
      ];
      for (const [sx, sy, ang, len] of trSeeds) {
        drawFrostVein(ctx, sx, sy, ang, len, 3, rand, rgb);
      }

      const blSeeds: ReadonlyArray<readonly [number, number, number, number]> = [
        [2, h - 2, -Math.PI * 0.24, 22],
        [18, h - 1, -Math.PI * 0.34, 17],
        [36, h - 1, -Math.PI * 0.42, 13],
        [1, h - 18, -Math.PI * 0.14, 16],
      ];
      for (const [sx, sy, ang, len] of blSeeds) {
        drawFrostVein(ctx, sx, sy, ang, len, 3, rand, rgb);
      }

      for (let i = 0; i < 110; i += 1) {
        const inTR = i < 76;
        const u = rand() * rand();
        const v = rand() * rand();
        const px = inTR ? w - u * Math.min(210, w * 0.32) : u * Math.min(96, w * 0.16);
        const py = inTR ? v * Math.min(h * 0.92, 92) : h - v * Math.min(h * 0.72, 68);
        const r = 0.45 + rand() * 0.95;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(0.12 + rand() * 0.32).toFixed(3)})`;
        ctx.fill();
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full rounded-[inherit]"
    />
  );
});
