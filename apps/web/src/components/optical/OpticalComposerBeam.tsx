import { memo, useEffect, useRef } from "react";
import { cn } from "~/lib/utils";
import { useOpticalPreference } from "./opticalPreferences";

/**
 * Flowing prism aurora + perspective halftone dot-grid wave rising above the composer
 * while sending/processing, paired with an orbital rainbow perimeter rim.
 * Uses GPU WebGL fragment shader (with Canvas 2D fallback) and sleeps at 0fps when idle or hidden.
 */

const VERT_SRC = "attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}";

const HORIZON_FRAG_SRC = `
precision highp float;
uniform vec2 u_res;
uniform float u_dpr;
uniform float u_time;
uniform float u_fade;
uniform float u_surge;
uniform float u_dark;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.04 + 13.7;
    a *= 0.5;
  }
  return v;
}

vec3 prismSpectrum(float x, float isDark) {
  float t = fract(x) * 6.0;
  float f = smoothstep(0.0, 1.0, fract(t));
  vec3 cBlue   = isDark > 0.5 ? vec3(0.26, 0.52, 0.96) : vec3(0.15, 0.39, 0.92);
  vec3 cCyan   = isDark > 0.5 ? vec3(0.36, 0.78, 0.99) : vec3(0.01, 0.52, 0.78);
  vec3 cIris   = isDark > 0.5 ? vec3(0.61, 0.45, 0.85) : vec3(0.49, 0.23, 0.93);
  vec3 cCoral  = isDark > 0.5 ? vec3(0.94, 0.36, 0.44) : vec3(0.92, 0.26, 0.21);
  vec3 cAmber  = isDark > 0.5 ? vec3(0.97, 0.66, 0.24) : vec3(0.85, 0.47, 0.02);
  vec3 cJade   = isDark > 0.5 ? vec3(0.22, 0.76, 0.52) : vec3(0.05, 0.58, 0.41);
  if (t < 1.0) return mix(cBlue, cCyan, f);
  if (t < 2.0) return mix(cCyan, cIris, f);
  if (t < 3.0) return mix(cIris, cCoral, f);
  if (t < 4.0) return mix(cCoral, cAmber, f);
  if (t < 5.0) return mix(cAmber, cJade, f);
  return mix(cJade, cBlue, f);
}

void main() {
  if (u_fade <= 0.001) {
    gl_FragColor = vec4(0.0);
    return;
  }
  vec2 uv = gl_FragCoord.xy / max(u_res, vec2(1.0));
  vec2 px = gl_FragCoord.xy / max(u_dpr, 0.5);
  vec2 res = u_res / max(u_dpr, 0.5);
  float t = u_time;

  // Horizontal smooth taper at both edges of composer
  float xEdge = smoothstep(0.0, 0.16, uv.x) * (1.0 - smoothstep(0.84, 1.0, uv.x));

  // Flowing multi-wave horizon curtain rising upward from bottom (uv.y = 0)
  float waveA = sin(uv.x * 5.6 - t * 1.15);
  float waveB = sin(uv.x * 9.4 + t * 0.82 + 1.3);
  float nJut = (fbm(vec2(px.x / 160.0 + t * 0.28, t * 0.16)) - 0.5) * 0.42;
  float curtain = 0.68 + 0.22 * waveA + 0.14 * waveB;

  float reach = 0.62 + 0.18 * u_surge;
  float yNorm = uv.y / reach;
  float h = max(yNorm - 0.18 * (waveA * 0.55 + waveB * 0.45 + nJut), 0.0);
  float topFeather = 1.0 - smoothstep(0.58, 1.0, uv.y);

  float glow = exp(-h * h * 3.4) * curtain * xEdge * topFeather;
  float nTex = fbm(vec2(uv.x * 3.2 - t * 0.22, uv.y * 2.2 - t * 0.18));
  float field = clamp(glow * (0.82 + 0.36 * nTex), 0.0, 1.0);

  // Flowing prism color along the horizon
  float phase = uv.x * 0.95 - t * 0.16 + 0.18 * nTex + 0.12 * uv.y;
  vec3 col = prismSpectrum(phase, u_dark);

  // Upward send surge arc wave
  float surgeArc = 0.0;
  if (u_surge > 0.005) {
    float frontY = (1.0 - u_surge) * 0.85;
    float dy = uv.y - frontY;
    surgeArc = exp(-dy * dy * 28.0) * u_surge * xEdge * topFeather;
    field = clamp(field + surgeArc * 0.45, 0.0, 1.0);
  }

  // Perspective flowing halftone dot-grid wave (signature Antigravity horizon look)
  float persp = 1.0 / (0.58 + uv.y * 0.95);
  vec2 g = vec2((px.x - res.x * 0.5) * persp, res.y * log(0.58 + uv.y * 0.95));
  g.y += 9.5 * sin(g.x * 0.0085 + t * 0.72) + 3.2 * sin(g.x * 0.022 - t * 0.48) - t * 14.0;
  vec2 cell = fract(g / 6.8) - 0.5;
  float dist = length(cell);
  float dotMsk = clamp(smoothstep(0.06, 0.55, field) * (0.72 + 0.45 * surgeArc), 0.0, 1.0);
  float rad = 0.09 + 0.17 * dotMsk;
  float dotAlpha = (1.0 - smoothstep(rad - 0.06, rad + 0.05, dist)) * dotMsk * xEdge * topFeather;

  float baseA = clamp(field * (u_dark > 0.5 ? 0.52 : 0.42), 0.0, 0.78);
  float dA = clamp(dotAlpha * (u_dark > 0.5 ? 0.88 : 0.72), 0.0, 0.92);

  vec3 dotCol = u_dark > 0.5 ? min(col * 1.38 + 0.14, 1.0) : col * 0.92;
  float totalA = clamp((baseA + dA * (1.0 - baseA)) * u_fade, 0.0, 1.0);
  vec3 finalRgb = mix(col, dotCol, clamp(dA / max(baseA + dA, 0.001), 0.0, 1.0));

  gl_FragColor = vec4(finalRgb * totalA, totalA);
}
`;

function initHorizonGl(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, HORIZON_FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const locPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(locPos);
  gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(prog);

  return {
    gl,
    prog,
    buf,
    uRes: gl.getUniformLocation(prog, "u_res"),
    uDpr: gl.getUniformLocation(prog, "u_dpr"),
    uTime: gl.getUniformLocation(prog, "u_time"),
    uFade: gl.getUniformLocation(prog, "u_fade"),
    uSurge: gl.getUniformLocation(prog, "u_surge"),
    uDark: gl.getUniformLocation(prog, "u_dark"),
  };
}

function drawHorizon2DFallback(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  dpr: number,
  t: number,
  fade: number,
  isDark: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pxW = Math.max(1, Math.round(w * dpr));
  const pxH = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW;
    canvas.height = pxH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (fade <= 0.002) return;

  ctx.save();
  ctx.globalAlpha = fade;

  // Flowing aurora ribbon along the bottom edge
  const shift = ((t * 0.14) % 1) * w;
  const g = ctx.createLinearGradient(-shift, h, w * 2 - shift, h);
  const stops = isDark
    ? ["#4285F4", "#5CC6FC", "#9B72CB", "#F0667A", "#F2A352", "#34A853", "#4285F4", "#5CC6FC", "#9B72CB"]
    : ["#2563EB", "#0284C7", "#7C3AED", "#EA4335", "#D97706", "#059669", "#2563EB", "#0284C7", "#7C3AED"];
  stops.forEach((c, idx) => g.addColorStop(idx / (stops.length - 1), c));

  const vMask = ctx.createLinearGradient(0, h, 0, 0);
  vMask.addColorStop(0, "rgba(255,255,255,0.55)");
  vMask.addColorStop(0.55, "rgba(255,255,255,0.18)");
  vMask.addColorStop(1, "rgba(255,255,255,0)");

  ctx.fillStyle = g;
  ctx.globalAlpha = fade * (isDark ? 0.36 : 0.28);
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "destination-in";
  ctx.globalAlpha = 1;
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, w, h);

  // Flowing halftone dots
  ctx.globalCompositeOperation = "source-over";
  const stepX = 8;
  const stepY = 7;
  for (let row = 0; row < 10; row += 1) {
    const yBase = h - 4 - row * stepY;
    if (yBase < 4) break;
    const rowAlpha = Math.max(0, 1 - row / 9.5) * fade;
    for (let x = 16; x < w - 16; x += stepX) {
      const edgeTaper = Math.min(1, x / 90, (w - x) / 90);
      const wave = Math.sin(x * 0.018 + t * 2.1 + row * 0.35) * 3.5;
      const y = yBase + wave - ((t * 14) % stepY);
      if (y < 2 || y > h - 1) continue;
      const hue = ((x / w) * 300 - t * 55 + 360) % 360;
      ctx.fillStyle = `hsla(${hue.toFixed(0)}, 88%, ${isDark ? 72 : 52}%, ${(rowAlpha * edgeTaper * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.05 + (1 - row / 10) * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export const OpticalComposerBeam = memo(function OpticalComposerBeam({
  active,
  className,
}: {
  readonly active: boolean;
  readonly className?: string;
}) {
  const enabled = useOpticalPreference("composerBeam");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRef = useRef(active);
  const surgeRef = useRef(0);
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const wasActive = activeRef.current;
    activeRef.current = active;
    if (active && !wasActive) {
      surgeRef.current = 1;
    }
    wakeRef.current?.();
  }, [active]);

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let destroyed = false;
    let rafId = 0;
    let fade = activeRef.current ? 0.6 : 0;
    let timeSec = 0;
    let lastTs = 0;
    let glFailed = false;
    let glState = initHorizonGl(canvas);
    if (!glState) glFailed = true;

    const onLost = (ev: Event) => {
      ev.preventDefault();
      glState = null;
      glFailed = true;
    };
    canvas.addEventListener("webglcontextlost", onLost);

    const frame = (now: number) => {
      rafId = 0;
      if (destroyed || document.hidden) {
        lastTs = 0;
        return;
      }
      const isActive = activeRef.current;
      const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 0.016;
      lastTs = now;

      fade = isActive ? Math.min(1, fade + dt / 0.36) : Math.max(0, fade - dt / 0.55);
      if (!isActive && fade <= 0.002) {
        fade = 0;
      }
      if (surgeRef.current > 0) {
        surgeRef.current = Math.max(0, surgeRef.current - dt / 1.05);
      }
      timeSec += dt;

      const rect = canvas.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w >= 24 && h >= 12) {
        const dpr = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));
        const isDark = document.documentElement.classList.contains("dark");
        const easedFade = fade * fade * (3 - 2 * fade);

        if (!glFailed && glState) {
          const { gl } = glState;
          const pxW = Math.max(1, Math.round(w * dpr));
          const pxH = Math.max(1, Math.round(h * dpr));
          if (canvas.width !== pxW || canvas.height !== pxH) {
            canvas.width = pxW;
            canvas.height = pxH;
            gl.viewport(0, 0, pxW, pxH);
          }
          gl.useProgram(glState.prog);
          gl.uniform2f(glState.uRes, pxW, pxH);
          gl.uniform1f(glState.uDpr, dpr);
          gl.uniform1f(glState.uTime, timeSec);
          gl.uniform1f(glState.uFade, easedFade);
          gl.uniform1f(glState.uSurge, surgeRef.current);
          gl.uniform1f(glState.uDark, isDark ? 1 : 0);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          if (easedFade > 0.001) {
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        } else {
          drawHorizon2DFallback(canvas, w, h, dpr, timeSec, easedFade, isDark);
        }
      }

      if (isActive || fade > 0.002) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        lastTs = 0;
      }
    };

    const wake = () => {
      if (destroyed || document.hidden) return;
      if ((activeRef.current || fade > 0.002) && !rafId) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(frame);
      }
    };

    wakeRef.current = wake;
    const onVis = () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        lastTs = 0;
      } else if (!document.hidden) {
        wake();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    wake();

    return () => {
      destroyed = true;
      wakeRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      if (glState) {
        try {
          glState.gl.deleteBuffer(glState.buf);
          glState.gl.deleteProgram(glState.prog);
          glState.gl.getExtension("WEBGL_lose_context")?.loseContext();
        } catch {}
        glState = null;
      }
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      {/* Flowing rainbow aurora + perspective halftone dot-grid wave rising above composer */}
      <canvas
        ref={canvasRef}
        data-optical-composer-beam={active ? "active" : "idle"}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -inset-x-2 -top-[82px] z-[5] h-[88px] w-[calc(100%+16px)]",
          className,
        )}
      />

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
            <stop offset="28%" stopColor="#5CC6FC" />
            <stop offset="52%" stopColor="#9B72CB" />
            <stop offset="76%" stopColor="#EA4335" />
            <stop offset="100%" stopColor="#FBBC04" />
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
          strokeWidth="1.75"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeDasharray="34 66"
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
