import { memo, useEffect, useRef } from "react";
import { useIsZhLocale } from "~/localCustomI18n";
import { useOpticalPreference } from "./opticalPreferences";

/**
 * Full-width interactive dual pixel companion stage mounted along the composer's top edge.
 * Crisp PX=3 canvas pixel art (Clawd #d97757 + Lavender Cat #947fd6) with:
 * - Autonomous patrol walking across the full composer width with walkA/walkB leg animation
 * - Turn-around, sitting/loafing, sleeping (Zzz), blinking, and social heart/note greetings
 * - Typing reactions (?, !, subtle nod) and energetic working/celebration animations
 * - Click-to-poke hop and full pointer grab/drag/drop with leg-flail & gravity landing
 */

const PX = 3;
const GRID_W = 16;
const GRID_H = 12;
const CANVAS_W = GRID_W * PX; // 48px
const CANVAS_H = (GRID_H + 5) * PX; // 51px (extra top headroom for floating symbols)
const ORIGIN_Y = 5;

type Species = "clawd" | "cat";
type ActorMode = "idle" | "walk" | "sit" | "sleep" | "work" | "hop" | "drag" | "fall";
type SymbolKind = "heart" | "note" | "spark" | "q" | "bang" | "zzz" | null;

interface ActorState {
  id: Species;
  x: number;
  y: number; // 0 = perched on composer rim, negative = in air
  vx: number;
  vy: number;
  dir: 1 | -1;
  mode: ActorMode;
  targetX: number;
  modeUntil: number;
  blinkUntil: number;
  nextBlinkAt: number;
  sym: SymbolKind;
  symUntil: number;
  squashY: number;
  tiltDeg: number;
  dragStartX: number;
  dragStartY: number;
  dragMoved: boolean;
  pointerId: number | null;
}

const PALETTE: Record<Species, Record<string, string>> = {
  clawd: {
    "#": "#d97757",
    s: "#bf684c",
    o: "#141413",
    h: "rgba(20, 20, 19, 0.22)",
  },
  cat: {
    "#": "#947fd6",
    s: "#735eb5",
    o: "#141413",
    k: "#b8a9eb",
    u: "#d9cff6",
    h: "rgba(20, 20, 19, 0.22)",
  },
};

const SYM_COLORS: Record<Exclude<SymbolKind, null>, string> = {
  heart: "#f87171",
  note: "#c4b5fd",
  spark: "#fbbf24",
  q: "#94a3b8",
  bang: "#f59e0b",
  zzz: "#94a3b8",
};

const SYM_ART: Record<Exclude<SymbolKind, null>, ReadonlyArray<string>> = {
  heart: [".#.#.", "#####", ".###.", "..#.."],
  note: ["..##.", "..#.#", "..#..", "###..", "##..."],
  spark: ["..#..", "..#..", "#####", "..#..", "..#.."],
  q: [".###.", "#...#", "...#.", "..#..", "..#.."],
  bang: ["..#..", "..#..", "..#..", ".....", "..#.."],
  zzz: ["###..", "..#..", ".#...", "###.."],
};

function drawGrid(
  ctx: CanvasRenderingContext2D,
  rows: ReadonlyArray<string>,
  ox: number,
  oy: number,
  pal: Record<string, string>,
) {
  for (let ry = 0; ry < rows.length; ry += 1) {
    const row = rows[ry]!;
    for (let rx = 0; rx < row.length; rx += 1) {
      const ch = row[rx]!;
      if (ch === ".") continue;
      const color = pal[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect((ox + rx) * PX, (oy + ry) * PX, PX, PX);
    }
  }
}

function drawSymbol(
  ctx: CanvasRenderingContext2D,
  sym: Exclude<SymbolKind, null>,
  tick: number,
) {
  const art = SYM_ART[sym];
  const color = SYM_COLORS[sym];
  const bob = Math.round(Math.sin(tick * 0.45) * 1.4);
  const ox = 6;
  const oy = 0;
  ctx.fillStyle = color;
  for (let ry = 0; ry < art.length; ry += 1) {
    const row = art[ry]!;
    for (let rx = 0; rx < row.length; rx += 1) {
      if (row[rx] === "#") {
        ctx.fillRect((ox + rx) * PX, (oy + ry) * PX + bob, PX, PX);
      }
    }
  }
}

function renderActorCanvas(
  canvas: HTMLCanvasElement,
  actor: ActorState,
  tick: number,
  now: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.imageSmoothingEnabled = false;

  const pal = PALETTE[actor.id];
  const blinking = now < actor.blinkUntil || actor.mode === "sleep";
  const sitting = actor.mode === "sit" || actor.mode === "sleep";
  const walking = actor.mode === "walk";
  const working = actor.mode === "work";
  const flailing = actor.mode === "drag" || actor.mode === "fall";
  const stepPhase = Math.floor(tick / 2) % 2;

  ctx.save();
  // Horizontal flip so actor faces travel direction
  if (actor.dir === -1) {
    ctx.translate(CANVAS_W, 0);
    ctx.scale(-1, 1);
  }

  const bouncePx =
    working
      ? stepPhase === 0
        ? -2
        : 0
      : walking
        ? stepPhase === 0
          ? -1
          : 0
        : 0;

  if (actor.id === "clawd") {
    const bodyY = ORIGIN_Y + (sitting ? 2 : 0) + Math.round(bouncePx / PX);
    // Ground shadow
    if (actor.y === 0) {
      drawGrid(ctx, ["..############..".replace(/#/g, "h")], 0, ORIGIN_Y + 10, pal);
    }
    // Blocky 12-wide terracotta body (matching Clawd pixel silhouette)
    const bodyRows = sitting
      ? [
          "..ssssssssss..",
          ".############.",
          ".############.",
          ".############.",
          ".############.",
          ".############.",
        ]
      : [
          "..############..",
          "..############..",
          "..############..",
          "..############..",
          "################",
          "################",
          "..############..",
          "..############..",
        ];
    drawGrid(ctx, bodyRows, 0, bodyY, pal);

    // Eyes
    const eyeY = bodyY + (sitting ? 2 : 2);
    if (blinking) {
      drawGrid(ctx, ["...oo......oo..."], 0, eyeY + 1, pal);
    } else if (actor.mode === "hop") {
      drawGrid(ctx, ["...oo......oo..."], 0, eyeY, pal);
    } else {
      drawGrid(ctx, ["....o......o....", "....o......o...."], 0, eyeY, pal);
    }

    // Articulated legs
    if (!sitting) {
      const legRows = flailing
        ? stepPhase === 0
          ? ["#...#..#...#....", "#..........#...."]
          : ["..#.#..#.#......", "....#..#........"]
        : walking || working
          ? stepPhase === 0
            ? ["...#.s....#.s...", "...#......#....."]
            : ["....#.#....#.#..", "....#......#...."]
          : ["...#.#....#.#...", "...#.#....#.#..."];
      drawGrid(ctx, legRows, 0, bodyY + 8, pal);
    } else {
      drawGrid(ctx, ["....#.#..#.#...."], 0, bodyY + 6, pal);
    }
  } else {
    // Lavender pixel cat with ears, collar/belly, animated tail, and articulated paws
    const bodyY = ORIGIN_Y + (sitting ? 3 : 1) + Math.round(bouncePx / PX);
    if (actor.y === 0) {
      drawGrid(ctx, ["..############..".replace(/#/g, "h")], 0, ORIGIN_Y + 10, pal);
    }
    // Pointy cat ears
    const earTwitch = !sitting && tick % 29 === 0;
    const earRows = earTwitch
      ? ["..#..........#..", "..##........#k.."]
      : ["..#..........#..", "..##........##.."];
    drawGrid(ctx, earRows, 0, bodyY - 2, pal);

    // Body
    const bodyRows = sitting
      ? [
          "..ssssssssss..",
          ".############.",
          ".############.",
          ".############.",
          ".###uuuuuu###.",
        ]
      : [
          "..############..",
          "..############..",
          "..############..",
          "..############..",
          "..############..",
          "..############..",
          "..###uuuuuu###..",
        ];
    drawGrid(ctx, bodyRows, 0, bodyY, pal);

    // Animated tail on the right
    const tailRows =
      stepPhase === 0 ? [".s", ".#", "##"] : [".#", "s#", "#."];
    drawGrid(ctx, tailRows, 14, bodyY + (sitting ? 2 : 2), pal);

    // Eyes
    const eyeY = bodyY + 2;
    if (blinking) {
      drawGrid(ctx, ["...oo......oo..."], 0, eyeY + 1, pal);
    } else {
      drawGrid(ctx, ["....o......o....", "....o......o...."], 0, eyeY, pal);
    }

    // Articulated paws
    if (!sitting) {
      const legRows = flailing
        ? stepPhase === 0
          ? ["..#.#....#.#....", "#..........#...."]
          : ["....#.#..#.#....", "....#......#...."]
        : walking || working
          ? stepPhase === 0
            ? ["...#.s....#.s...", "...#......#....."]
            : ["....#.#....#.#..", "....#......#...."]
          : ["...#.#....#.#...", "...#.#....#.#..."];
      drawGrid(ctx, legRows, 0, bodyY + 7, pal);
    }
  }

  ctx.restore();

  // Floating pixel symbol drawn upright (never mirrored)
  if (actor.sym && now < actor.symUntil) {
    drawSymbol(ctx, actor.sym, tick);
  }
}

export const PixelCompanions = memo(function PixelCompanions({
  isWorking,
  promptText,
  needsAttention,
}: {
  readonly isWorking: boolean;
  readonly promptText: string;
  readonly needsAttention: boolean;
}) {
  const enabled = useOpticalPreference("pixelCompanions");
  const zh = useIsZhLocale();

  const stageRef = useRef<HTMLDivElement | null>(null);
  const clawdElRef = useRef<HTMLDivElement | null>(null);
  const catElRef = useRef<HTMLDivElement | null>(null);
  const clawdCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const catCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isWorkingRef = useRef(isWorking);
  const needsAttentionRef = useRef(needsAttention);
  const prevWorkingRef = useRef(isWorking);
  const prevPromptRef = useRef(promptText);
  const lastActivityRef = useRef(Date.now());

  const actorsRef = useRef<Record<Species, ActorState>>({
    clawd: {
      id: "clawd",
      x: 420,
      y: 0,
      vx: 0,
      vy: 0,
      dir: 1,
      mode: "idle",
      targetX: 420,
      modeUntil: 0,
      blinkUntil: 0,
      nextBlinkAt: Date.now() + 2600,
      sym: null,
      symUntil: 0,
      squashY: 1,
      tiltDeg: 0,
      dragStartX: 0,
      dragStartY: 0,
      dragMoved: false,
      pointerId: null,
    },
    cat: {
      id: "cat",
      x: 492,
      y: 0,
      vx: 0,
      vy: 0,
      dir: -1,
      mode: "idle",
      targetX: 492,
      modeUntil: 0,
      blinkUntil: 0,
      nextBlinkAt: Date.now() + 3400,
      sym: null,
      symUntil: 0,
      squashY: 1,
      tiltDeg: 0,
      dragStartX: 0,
      dragStartY: 0,
      dragMoved: false,
      pointerId: null,
    },
  });

  // Sync live reactive props into refs
  useEffect(() => {
    const wasWorking = prevWorkingRef.current;
    prevWorkingRef.current = isWorking;
    isWorkingRef.current = isWorking;
    needsAttentionRef.current = needsAttention;

    const now = Date.now();
    const list = [actorsRef.current.clawd, actorsRef.current.cat];

    if (isWorking) {
      lastActivityRef.current = now;
      for (const a of list) {
        if (a.mode !== "drag" && a.mode !== "fall") {
          a.mode = "work";
          a.sym = a.id === "clawd" ? "note" : "spark";
          a.symUntil = now + 60_000;
        }
      }
    } else if (wasWorking && !needsAttention) {
      lastActivityRef.current = now;
      for (const a of list) {
        if (a.mode !== "drag" && a.mode !== "fall") {
          a.mode = "hop";
          a.vy = -5.2;
          a.sym = a.id === "clawd" ? "heart" : "note";
          a.symUntil = now + 3200;
          a.modeUntil = now + 1800;
        }
      }
    } else if (needsAttention) {
      lastActivityRef.current = now;
      for (const a of list) {
        if (a.mode !== "drag" && a.mode !== "fall") {
          a.sym = "bang";
          a.symUntil = now + 10_000;
        }
      }
    }
  }, [isWorking, needsAttention]);

  // React to typing (?, !, keystroke nod)
  useEffect(() => {
    if (!enabled) return;
    const prev = prevPromptRef.current;
    prevPromptRef.current = promptText;
    if (promptText === prev || promptText.length === 0) return;

    const now = Date.now();
    lastActivityRef.current = now;
    const tail = promptText.trimEnd().slice(-2);
    const list = [actorsRef.current.clawd, actorsRef.current.cat];

    for (const a of list) {
      if (a.mode === "drag" || a.mode === "fall") continue;
      if (a.mode === "sleep") a.mode = "idle";
      if (/[?？]$/.test(tail)) {
        a.tiltDeg = a.id === "clawd" ? -8 : 8;
        a.sym = "q";
        a.symUntil = now + 1100;
      } else if (/[!！]$/.test(tail)) {
        a.vy = -3.8;
        a.sym = "bang";
        a.symUntil = now + 1000;
      } else {
        a.squashY = 0.92;
      }
    }
  }, [promptText, enabled]);

  // Main 100ms autonomous walk + physics + canvas render loop
  useEffect(() => {
    if (!enabled) return undefined;
    const stage = stageRef.current;
    if (!stage) return undefined;

    const getBounds = () => {
      const w = Math.max(180, stage.clientWidth || 640);
      return { minX: 18, maxX: Math.max(76, w - CANVAS_W - 18) };
    };

    // Place initial positions on the right third of the composer rim (matching Prism Viewer)
    const initBounds = getBounds();
    actorsRef.current.clawd.x = Math.max(initBounds.minX, initBounds.maxX - 96);
    actorsRef.current.clawd.targetX = actorsRef.current.clawd.x;
    actorsRef.current.cat.x = Math.max(initBounds.minX + 54, initBounds.maxX - 18);
    actorsRef.current.cat.targetX = actorsRef.current.cat.x;

    let tick = 0;
    let lastSocialAt = 0;

    const applyDom = (a: ActorState, el: HTMLDivElement | null) => {
      if (!el) return;
      el.style.transform = `translate3d(${Math.round(a.x)}px, ${Math.round(a.y)}px, 0) rotate(${a.tiltDeg}deg) scaleY(${a.squashY})`;
    };

    const step = () => {
      if (document.hidden) return;
      tick += 1;
      const now = Date.now();
      const { minX, maxX } = getBounds();
      const pair: ReadonlyArray<ActorState> = [actorsRef.current.clawd, actorsRef.current.cat];

      for (const a of pair) {
        // Clamp horizontal bounds on window resize
        if (a.mode !== "drag") {
          a.x = Math.max(minX, Math.min(maxX, a.x));
        }

        // Relax squash & tilt back toward neutral
        a.squashY += (1 - a.squashY) * 0.35;
        if (Math.abs(1 - a.squashY) < 0.01) a.squashY = 1;
        a.tiltDeg *= 0.72;
        if (Math.abs(a.tiltDeg) < 0.3) a.tiltDeg = 0;

        // Blink scheduler
        if (now >= a.nextBlinkAt) {
          a.blinkUntil = now + 170;
          a.nextBlinkAt = now + 2600 + Math.random() * 3400;
        }

        // Gravity / hop / fall physics
        if (a.mode !== "drag" && (a.y < 0 || a.vy !== 0)) {
          a.x = Math.max(minX, Math.min(maxX, a.x + a.vx));
          a.y += a.vy;
          a.vy += 1.25;
          a.vx *= 0.92;
          if (a.y >= 0) {
            a.y = 0;
            a.vy = 0;
            a.vx = 0;
            a.squashY = 0.84;
            if (a.mode === "fall" || a.mode === "hop") {
              a.mode = isWorkingRef.current ? "work" : "idle";
              a.modeUntil = now + 1600;
            }
          }
        }

        if (a.mode === "drag" || a.mode === "fall") continue;

        if (isWorkingRef.current) {
          a.mode = "work";
          // Gentle pacing while thinking
          if (tick % 24 === 0 && Math.random() < 0.45) {
            a.dir = a.dir === 1 ? -1 : 1;
          }
          continue;
        }

        // Autonomous state transitions when idle
        if (a.mode === "walk") {
          const dx = a.targetX - a.x;
          const speed = a.id === "clawd" ? 3.2 : 3.8;
          if (Math.abs(dx) <= speed) {
            a.x = a.targetX;
            a.mode = Math.random() < 0.38 ? "sit" : "idle";
            a.modeUntil = now + 2400 + Math.random() * 3600;
          } else {
            a.dir = dx > 0 ? 1 : -1;
            a.x += a.dir * speed;
          }
        } else if (now >= a.modeUntil) {
          const idleSec = (now - lastActivityRef.current) / 1000;
          if (idleSec > 28 && Math.random() < 0.55) {
            a.mode = "sleep";
            a.sym = "zzz";
            a.symUntil = now + 5500;
            a.modeUntil = now + 6000 + Math.random() * 5000;
          } else {
            const roll = Math.random();
            if (roll < 0.68) {
              // Pick a new patrol target across the full composer width
              const span = Math.max(40, maxX - minX);
              a.targetX = Math.round(minX + Math.random() * span);
              a.dir = a.targetX >= a.x ? 1 : -1;
              a.mode = "walk";
              a.modeUntil = now + 8000;
            } else if (roll < 0.88) {
              a.mode = "sit";
              a.modeUntil = now + 2600 + Math.random() * 3400;
            } else {
              a.mode = "idle";
              a.dir = a.dir === 1 ? -1 : 1;
              a.modeUntil = now + 1800 + Math.random() * 2200;
            }
          }
        }
      }

      // Social encounter greeting when the two pets walk close to each other
      const c = actorsRef.current.clawd;
      const k = actorsRef.current.cat;
      if (
        now - lastSocialAt > 12_000 &&
        c.mode !== "drag" &&
        k.mode !== "drag" &&
        Math.abs(c.x - k.x) < 54
      ) {
        lastSocialAt = now;
        c.dir = c.x <= k.x ? 1 : -1;
        k.dir = k.x < c.x ? 1 : -1;
        c.sym = "heart";
        k.sym = "note";
        c.symUntil = now + 2200;
        k.symUntil = now + 2200;
        if (c.mode === "walk") {
          c.mode = "idle";
          c.modeUntil = now + 1600;
        }
        if (k.mode === "walk") {
          k.mode = "idle";
          k.modeUntil = now + 1600;
        }
      }

      applyDom(c, clawdElRef.current);
      applyDom(k, catElRef.current);
      if (clawdCanvasRef.current) renderActorCanvas(clawdCanvasRef.current, c, tick, now);
      if (catCanvasRef.current) renderActorCanvas(catCanvasRef.current, k, tick, now);
    };

    step();
    const timer = window.setInterval(step, 100);
    return () => window.clearInterval(timer);
  }, [enabled]);

  if (!enabled) return null;

  const makePointerHandlers = (id: Species) => {
    const onPointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
      ev.stopPropagation();
      const stage = stageRef.current;
      if (!stage) return;
      const a = actorsRef.current[id];
      a.pointerId = ev.pointerId;
      a.dragStartX = ev.clientX;
      a.dragStartY = ev.clientY;
      a.dragMoved = false;
      a.mode = "drag";
      a.vx = 0;
      a.vy = 0;
      lastActivityRef.current = Date.now();
      ev.currentTarget.setPointerCapture(ev.pointerId);
    };

    const onPointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
      const a = actorsRef.current[id];
      if (a.pointerId !== ev.pointerId || a.mode !== "drag") return;
      const dx = ev.clientX - a.dragStartX;
      const dy = ev.clientY - a.dragStartY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) a.dragMoved = true;
      a.vx = Math.max(-14, Math.min(14, dx * 0.45));
      a.x += dx;
      a.y = Math.min(8, Math.max(-160, a.y + dy));
      a.dragStartX = ev.clientX;
      a.dragStartY = ev.clientY;
      const el = id === "clawd" ? clawdElRef.current : catElRef.current;
      if (el) {
        el.style.transform = `translate3d(${Math.round(a.x)}px, ${Math.round(a.y)}px, 0)`;
      }
    };

    const onPointerUp = (ev: React.PointerEvent<HTMLDivElement>) => {
      const a = actorsRef.current[id];
      if (a.pointerId !== ev.pointerId) return;
      a.pointerId = null;
      const now = Date.now();
      if (!a.dragMoved) {
        // Click poke -> cute hop + heart/spark
        a.mode = "hop";
        a.y = 0;
        a.vy = -5.6;
        a.vx = 0;
        a.sym = id === "clawd" ? "heart" : "spark";
        a.symUntil = now + 1800;
        a.modeUntil = now + 1500;
      } else {
        a.mode = "fall";
        a.vy = -1.2;
      }
    };

    return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
  };

  return (
    <div
      ref={stageRef}
      data-optical-pixel-stage="true"
      aria-label={zh ? "可移动像素宠物舞台" : "Interactive pixel companions"}
      className="pointer-events-none absolute inset-x-0 -top-[42px] z-30 h-[51px] select-none overflow-visible"
    >
      <div
        ref={clawdElRef}
        role="button"
        tabIndex={-1}
        title={zh ? "点击互动或拖拽移动 Clawd" : "Click to poke or drag Clawd"}
        {...makePointerHandlers("clawd")}
        className="pointer-events-auto absolute top-0 left-0 cursor-grab touch-none active:cursor-grabbing"
        style={{ width: CANVAS_W, height: CANVAS_H, willChange: "transform" }}
      >
        <canvas
          ref={clawdCanvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="block h-full w-full"
          style={{ imageRendering: "pixelated" }}
        />
      </div>

      <div
        ref={catElRef}
        role="button"
        tabIndex={-1}
        title={zh ? "点击互动或拖拽移动小猫" : "Click to poke or drag Kitty"}
        {...makePointerHandlers("cat")}
        className="pointer-events-auto absolute top-0 left-0 cursor-grab touch-none active:cursor-grabbing"
        style={{ width: CANVAS_W, height: CANVAS_H, willChange: "transform" }}
      >
        <canvas
          ref={catCanvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="block h-full w-full"
          style={{ imageRendering: "pixelated" }}
        />
      </div>
    </div>
  );
});
