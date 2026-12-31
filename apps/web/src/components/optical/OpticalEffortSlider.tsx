import {
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, GaugeIcon, RotateCcwIcon } from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cn } from "~/lib/utils";
import { useIsZhLocale } from "~/localCustomI18n";
import { Switch } from "../ui/switch";
import { type TraitsSelectionInput, useTraitsSelection } from "../chat/TraitsPicker";

const KNOB_RADIUS = 14;
const PARTICLE_COUNT = 22;
const GOLDEN_RATIO = 0.6180339887498949;
const MAX_SPEED_FACTOR = 2;

const MOTION_PARAMS = {
  maxSpeed: 5.4,
  accel: 54,
  decel: 38,
  snapEps: 0.0015,
  velEps: 0.015,
} as const;

function clamp01(v: number): number {
  return !Number.isFinite(v) || v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function starHash01(index: number, salt: number): number {
  const value = ((index + 1) * salt * 2654435761) % 4294967296;
  return ((value >>> 8) % 1000) / 1000;
}

interface StarParticle {
  readonly id: number;
  readonly yPct: number;
  readonly phase: number;
  readonly brightness: number;
  readonly speedJitter: number;
}

const STAR_PARTICLES: ReadonlyArray<StarParticle> = (() => {
  const out: Array<{
    id: number;
    yPct: number;
    phase: number;
    brightness: number;
    speedJitter: number;
  }> = [];
  const byPhase: number[] = [];
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const brightness = 0.5 + 0.5 * starHash01(i, 61);
    out.push({
      id: i,
      yPct: 50,
      phase: ((i + 1) * GOLDEN_RATIO) % 1,
      brightness: Math.round(brightness * 1000) / 1000,
      speedJitter: 0.92 + 0.16 * starHash01(i, 29),
    });
    byPhase.push(i);
  }
  byPhase.sort((a, b) => out[a]!.phase - out[b]!.phase);
  const slots = [
    10, 21, 1, 8, 19, 6, 17, 4, 15, 2, 13, 20, 0, 11, 18, 9, 16, 7, 14, 5, 12, 3,
  ];
  for (let r = 0; r < PARTICLE_COUNT; r += 1) {
    out[byPhase[r]!]!.yPct = Math.round((10 + (slots[r]! / (PARTICLE_COUNT - 1)) * 80) * 100) / 100;
  }
  return out;
})();

function isOffLevelLabel(text: string): boolean {
  return /^(?:off|none|disabled|0|关闭|关|不推理|无)$/i.test(text.trim());
}

function detentTargetIndex(currentIndex: number, ptrPct: number, count: number): number {
  if (count <= 1) return 0;
  const p = clamp01(ptrPct);
  const step = 1 / (count - 1);
  let idx = Math.max(0, Math.min(count - 1, currentIndex));
  if (p >= idx * step) {
    while (idx < count - 1 && p >= (idx + 1 / 3) * step - 1e-9) idx += 1;
  } else {
    while (idx > 0 && p <= (idx - 1 / 3) * step + 1e-9) idx -= 1;
  }
  return idx;
}

function parseHex(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.replace(/^#/, ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(aHex: string, bHex: string, t: number): string {
  const k = clamp01(t);
  const a = parseHex(aHex);
  const b = parseHex(bHex);
  const m = (i: number) => Math.round(a[i]! + (b[i]! - a[i]!) * k);
  return `#${((1 << 24) | (m(0) << 16) | (m(1) << 8) | m(2)).toString(16).slice(1)}`;
}

function buildFillBackground(pct: number, energyStart: number): string {
  const p = clamp01(pct);
  const mid = (energyStart + 1) / 2;
  if (p <= energyStart + 1e-6) return "#4d93f8";
  const endColor =
    p <= mid + 1e-6
      ? mixHex("#4d93f8", "#9333ea", (p - energyStart) / Math.max(1e-6, mid - energyStart))
      : mixHex("#9333ea", "#6d28d9", (p - mid) / Math.max(1e-6, 1 - mid));
  const sb = energyStart > 0 ? Math.round((energyStart / p) * 100) : 0;
  const prefix = `linear-gradient(90deg, #4d93f8 0%,${sb > 0 ? ` #4d93f8 ${sb}%,` : ""}`;
  if (p <= mid + 1e-6) return `${prefix} ${endColor} 100%)`;
  return `${prefix} #9333ea ${Math.round((mid / p) * 100)}%, ${endColor} 100%)`;
}

function buildValueColor(pct: number, isOff: boolean): string | undefined {
  if (isOff) return undefined;
  return mixHex("#4d93f8", "#a855f7", clamp01(pct));
}

/**
 * Silky physics-animated starry reasoning effort slider:
 * - Continuous real-time pointer tracking with 1/3 hysteresis detent switching
 * - Smooth braking-distance physics glide (no rigid step teleporting, no overshoot)
 * - 22 streaming glowing star particles + sweeping diagonal energy beam
 * - Dynamic color intensity & value label bloom as reasoning level changes
 */
export const OpticalEffortSlider = memo(function OpticalEffortSlider({
  traitsInput,
  showUsageLink = false,
  onUsageNavigate,
  className,
}: {
  readonly traitsInput: TraitsSelectionInput;
  readonly showUsageLink?: boolean;
  readonly onUsageNavigate?: () => void;
  readonly className?: string;
}) {
  const zh = useIsZhLocale();
  const navigate = useNavigate();
  const traits = useTraitsSelection(traitsInput);

  const effortSelect =
    traits.selectDescriptors.find((d) => isReasoningControl(d)) ?? null;
  const effortToggle =
    effortSelect === null
      ? (traits.booleanDescriptors.find((d) => isReasoningControl(d)) ?? null)
      : null;

  const choices = useMemo(
    () => (effortSelect ? selectableProviderOptionChoices(effortSelect) : []),
    [effortSelect],
  );

  const currentValue = effortSelect ? traits.selectValue(effortSelect) : null;
  const activeIndex = Math.max(
    0,
    choices.findIndex((option) => option.id === currentValue),
  );
  const maxIndex = Math.max(0, choices.length - 1);
  const targetRatio = maxIndex > 0 ? activeIndex / maxIndex : 1;

  const [visualPct, setVisualPct] = useState<number>(targetRatio);
  const [dragging, setDragging] = useState(false);
  const [glowPulseKey, setGlowPulseKey] = useState(0);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const dragIndexRef = useRef<number>(activeIndex);
  const motionRef = useRef({ x: targetRatio, v: 0, target: targetRatio });
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const prevValueRef = useRef<string | null>(currentValue);

  const stepPhysics = useCallback(() => {
    rafRef.current = 0;
    const now = performance.now();
    const dt = lastTsRef.current > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTsRef.current) / 1000)) : 0.016;
    lastTsRef.current = now;

    const st = motionRef.current;
    const diff = st.target - st.x;
    const dist = Math.abs(diff);

    if (dist <= MOTION_PARAMS.snapEps && Math.abs(st.v) <= MOTION_PARAMS.velEps) {
      st.x = st.target;
      st.v = 0;
      lastTsRef.current = 0;
      setVisualPct(st.x);
      return;
    }

    const dir = diff >= 0 ? 1 : -1;
    const braking = st.v * dir >= 0 && (st.v * st.v) / (2 * MOTION_PARAMS.decel) >= dist;
    const accel = braking ? -dir * MOTION_PARAMS.decel : dir * MOTION_PARAMS.accel;
    const nextV = Math.max(-MOTION_PARAMS.maxSpeed, Math.min(MOTION_PARAMS.maxSpeed, st.v + accel * dt));
    const nextX = st.x + nextV * dt;

    if ((st.target - st.x) * (st.target - nextX) <= 0) {
      st.x = st.target;
      st.v = 0;
      lastTsRef.current = 0;
      setVisualPct(st.x);
      return;
    }

    st.x = clamp01(nextX);
    st.v = nextV;
    setVisualPct(st.x);
    rafRef.current = window.requestAnimationFrame(stepPhysics);
  }, []);

  const animateTo = useCallback(
    (nextTarget: number) => {
      motionRef.current.target = clamp01(nextTarget);
      if (!rafRef.current) {
        lastTsRef.current = 0;
        rafRef.current = window.requestAnimationFrame(stepPhysics);
      }
    },
    [stepPhysics],
  );

  // Sync external reasoning level changes smoothly via physics glide
  useEffect(() => {
    dragIndexRef.current = activeIndex;
    if (!dragging) {
      animateTo(targetRatio);
    }
    if (prevValueRef.current !== null && prevValueRef.current !== currentValue) {
      setGlowPulseKey((k) => k + 1);
    }
    prevValueRef.current = currentValue;
  }, [activeIndex, targetRatio, currentValue, dragging, animateTo]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const usageLink = showUsageLink ? (
    <button
      type="button"
      onClick={() => {
        onUsageNavigate?.();
        void navigate({ to: "/usage" });
      }}
      className="mt-2 flex w-full cursor-pointer items-center gap-2 border-t border-black/[0.08] px-1 pt-2.5 pb-0.5 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground dark:border-white/[0.08]"
    >
      <GaugeIcon aria-hidden="true" className="size-4 shrink-0 opacity-80" />
      <span className="min-w-0 flex-1 truncate">{zh ? "查看用量" : "View usage"}</span>
      <ChevronRightIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-70" />
    </button>
  ) : null;

  if (effortSelect) {
    if (choices.length === 0) return usageLink;

    const defaultOption = choices.find((option) => option.isDefault);
    const activeLabel = traits.currentLabel(effortSelect) ?? choices[activeIndex]?.label ?? "";
    const disabled = traits.ultrathinkInBodyText || maxIndex === 0;

    const hasOffFirst =
      choices.length > 1 && isOffLevelLabel(choices[0]?.label || choices[0]?.id || "");
    const energyStart = hasOffFirst && maxIndex > 0 ? 1 / maxIndex : 0;
    const energy =
      visualPct <= energyStart || energyStart >= 1
        ? 0
        : clamp01((visualPct - energyStart) / (1 - energyStart));
    const hasEnergy = energy > 0.01;
    const speedFactor = Math.min(MAX_SPEED_FACTOR, Math.max(0.45, 2 * energy));
    const starLayerOpacity = hasEnergy ? 0.55 + 0.45 * energy : 0;
    const fillBg = buildFillBackground(visualPct, energyStart);
    const fillOffset = `calc(${KNOB_RADIUS}px + (100% - ${KNOB_RADIUS * 2}px) * ${visualPct.toFixed(4)})`;
    const isMax = maxIndex > 0 && activeIndex === maxIndex;
    const valueColor = buildValueColor(visualPct, isOffLevelLabel(activeLabel));

    const pointerPctFromClientX = (clientX: number): number => {
      const el = trackRef.current;
      if (!el) return targetRatio;
      const rect = el.getBoundingClientRect();
      const usable = Math.max(1, rect.width - KNOB_RADIUS * 2);
      return clamp01((clientX - rect.left - KNOB_RADIUS) / usable);
    };

    const commitIndex = (idx: number) => {
      const clamped = Math.max(0, Math.min(maxIndex, idx));
      if (clamped === dragIndexRef.current) return;
      dragIndexRef.current = clamped;
      const next = choices[clamped];
      if (next) traits.changeSelect(effortSelect, next.id);
    };

    const onPointerDown = (ev: PointerEvent<HTMLDivElement>) => {
      if (disabled || ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      pointerIdRef.current = ev.pointerId;
      ev.currentTarget.setPointerCapture(ev.pointerId);
      setDragging(true);
      const pct = pointerPctFromClientX(ev.clientX);
      // Smoothly follow pointer while switching detent cleanly
      animateTo(pct);
      const nextIdx = Math.round(pct * maxIndex);
      commitIndex(nextIdx);
    };

    const onPointerMove = (ev: PointerEvent<HTMLDivElement>) => {
      if (disabled || pointerIdRef.current !== ev.pointerId) return;
      ev.preventDefault();
      const pct = pointerPctFromClientX(ev.clientX);
      motionRef.current.target = pct;
      motionRef.current.x = pct;
      motionRef.current.v = 0;
      setVisualPct(pct);
      const nextIdx = detentTargetIndex(dragIndexRef.current, pct, choices.length);
      commitIndex(nextIdx);
    };

    const finishDrag = (ev: PointerEvent<HTMLDivElement>) => {
      if (pointerIdRef.current !== ev.pointerId) return;
      pointerIdRef.current = null;
      setDragging(false);
      const snappedRatio = maxIndex > 0 ? dragIndexRef.current / maxIndex : 1;
      animateTo(snappedRatio);
    };

    const onKeyDown = (ev: KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      let nextIdx = activeIndex;
      if (ev.key === "ArrowRight" || ev.key === "ArrowUp") nextIdx = Math.min(maxIndex, activeIndex + 1);
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") nextIdx = Math.max(0, activeIndex - 1);
      else if (ev.key === "Home") nextIdx = 0;
      else if (ev.key === "End") nextIdx = maxIndex;
      else return;
      ev.preventDefault();
      commitIndex(nextIdx);
      animateTo(maxIndex > 0 ? nextIdx / maxIndex : 1);
    };

    const rootVars = {
      "--opt-eff-fill": fillOffset,
      "--opt-eff-bg": fillBg,
      "--opt-eff-energy": energy.toFixed(3),
      "--opt-eff-star-op": starLayerOpacity.toFixed(3),
    } as CSSProperties;

    return (
      <div
        data-optical-effort-slider="true"
        data-energy={hasEnergy ? "1" : "0"}
        data-max={isMax ? "true" : "false"}
        data-dragging={dragging ? "1" : "0"}
        style={rootVars}
        className={cn("opt-effort-root px-2 pt-2 pb-1", className)}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-muted-foreground">
            {zh ? "推理等级" : effortSelect.label || "Reasoning level"}
          </span>
          <div className="flex items-center gap-1.5">
            {defaultOption && defaultOption.id !== currentValue && !disabled ? (
              <button
                type="button"
                aria-label={zh ? "恢复默认推理等级" : "Reset reasoning level"}
                title={zh ? "恢复默认" : "Reset to default"}
                onClick={() => traits.changeSelect(effortSelect, defaultOption.id)}
                className="grid size-5 cursor-pointer place-items-center rounded text-muted-foreground/75 transition-colors hover:bg-muted hover:text-foreground"
              >
                <RotateCcwIcon aria-hidden="true" className="size-3" />
              </button>
            ) : null}
            <span
              key={glowPulseKey}
              className={cn(
                "opt-effort-val text-[13px] font-semibold tabular-nums",
                glowPulseKey > 0 && "is-glowing",
              )}
              style={valueColor ? { color: valueColor } : undefined}
            >
              {activeLabel}
            </span>
          </div>
        </div>

        {/* 28px chunky glowing pill track with flowing starlight & continuous physics thumb */}
        <div
          ref={trackRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={zh ? "推理等级" : effortSelect.label}
          aria-valuemin={0}
          aria-valuemax={maxIndex}
          aria-valuenow={activeIndex}
          aria-valuetext={activeLabel}
          aria-disabled={disabled || undefined}
          data-effort-level=""
          dir="ltr"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyDown={onKeyDown}
          className={cn("opt-effort-track", disabled && "is-locked")}
        >
          {/* Base blue-to-purple gradient fill */}
          <div aria-hidden="true" className="opt-effort-fill" />

          {/* Sweeping translucent light energy beam */}
          <div aria-hidden="true" className="opt-effort-energy">
            <div className="opt-effort-sweep" />
          </div>

          {/* 22 streaming glowing starlight particles */}
          <div aria-hidden="true" className="opt-effort-stars">
            {STAR_PARTICLES.map((p) => {
              const dur = ((1.5 * MAX_SPEED_FACTOR) / speedFactor) * p.speedJitter;
              const delay = -p.phase * dur;
              return (
                <div
                  key={p.id}
                  className="opt-effort-star"
                  style={{
                    top: `${p.yPct}%`,
                    animationDuration: `${dur.toFixed(2)}s`,
                    animationDelay: `${delay.toFixed(2)}s`,
                  }}
                >
                  <span
                    className="opt-effort-star-dot"
                    style={{ "--opt-b": p.brightness } as CSSProperties}
                  />
                </div>
              );
            })}
          </div>

          {/* Discrete detent dots */}
          <div aria-hidden="true" className="opt-effort-ticks">
            {choices.map((option, index) => {
              const pos = maxIndex > 0 ? index / maxIndex : 0.5;
              const reached = pos <= visualPct + 0.01;
              const nearThumb = Math.abs(pos - visualPct) < 0.06;
              return (
                <span
                  key={option.id}
                  className={cn(
                    "opt-effort-tick",
                    reached && "is-on",
                    nearThumb && "opacity-0",
                  )}
                  style={{
                    left: `calc(${KNOB_RADIUS}px + (100% - ${KNOB_RADIUS * 2}px) * ${pos.toFixed(4)})`,
                  }}
                />
              );
            })}
          </div>

          {/* Crisp 28px floating white circular thumb */}
          <div aria-hidden="true" className="opt-effort-knob" />
        </div>

        {usageLink}
      </div>
    );
  }

  if (effortToggle) {
    const checked = effortToggle.currentValue === true;
    return (
      <div data-optical-effort-slider="toggle" className={cn("px-2 pt-2 pb-1", className)}>
        <div className="flex items-center justify-between gap-2 py-1">
          <span className="text-[13px] font-medium text-foreground/90">
            {effortToggle.label || (zh ? "深度思考" : "Thinking")}
          </span>
          <Switch
            aria-label={effortToggle.label}
            checked={checked}
            onCheckedChange={(next) => traits.changeBoolean(effortToggle.id, next)}
          />
        </div>
        {usageLink}
      </div>
    );
  }

  return usageLink ? <div className={cn("px-2 pb-1", className)}>{usageLink}</div> : null;
});
