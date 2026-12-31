import { memo, useEffect, useRef, useState } from "react";
import { cn } from "~/lib/utils";
import { useIsZhLocale } from "~/localCustomI18n";
import { useOpticalPreference } from "./opticalPreferences";

export type CompanionMood = "idle" | "typing" | "thinking" | "completed" | "attention";

function FloatingGlyph({
  kind,
  color,
}: {
  readonly kind: "heart" | "note" | "spark" | "alert";
  readonly color: string;
}) {
  if (kind === "heart") {
    return (
      <svg
        width="11"
        height="10"
        viewBox="0 0 11 10"
        aria-hidden="true"
        className="optical-pet-float"
        style={{ imageRendering: "pixelated" }}
      >
        <path
          d="M2 0h2v1h1v1h1V1h1V0h2v1h1v3H9v1H8v1H7v1H6v1H5V7H4V6H3V5H2V4H1V1h1V0z"
          fill={color}
        />
      </svg>
    );
  }
  if (kind === "note") {
    return (
      <svg
        width="10"
        height="11"
        viewBox="0 0 10 11"
        aria-hidden="true"
        className="optical-pet-float"
        style={{ imageRendering: "pixelated" }}
      >
        <path d="M4 0h5v2H6v6H4v2H1V8h3V0z" fill={color} />
      </svg>
    );
  }
  if (kind === "alert") {
    return (
      <svg
        width="6"
        height="11"
        viewBox="0 0 6 11"
        aria-hidden="true"
        className="optical-pet-float"
        style={{ imageRendering: "pixelated" }}
      >
        <rect x="2" y="0" width="2" height="6" fill={color} />
        <rect x="2" y="8" width="2" height="2" fill={color} />
      </svg>
    );
  }
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 11 11"
      aria-hidden="true"
      className="optical-pet-float"
      style={{ imageRendering: "pixelated" }}
    >
      <path d="M5 0h1v4h4v1H6v4H5V5H1V4h4V0z" fill={color} />
    </svg>
  );
}

/**
 * Original chunky coral pixel crab/bot buddy (16x13 pixel grid -> 32x26px),
 * with side nubs, expressive pixel eyes, and 4 little feet perched on the composer border.
 */
function CoralPixelBuddy({
  mood,
  blinking,
}: {
  readonly mood: CompanionMood;
  readonly blinking: boolean;
}) {
  const eyeH = blinking ? 1 : 2;
  const eyeY = blinking ? 5 : mood === "typing" ? 3.5 : 4;
  const eyeShift = mood === "typing" ? -0.6 : 0;

  return (
    <svg
      width="32"
      height="26"
      viewBox="0 0 16 13"
      aria-hidden="true"
      style={{ imageRendering: "pixelated" }}
      className={cn(
        "optical-pet-sprite",
        mood === "idle" && "optical-pet-idle-a",
        mood === "thinking" && "optical-pet-work-a",
        mood === "completed" && "optical-pet-hop",
        mood === "attention" && "optical-pet-alert",
      )}
    >
      {/* Main chunky body */}
      <rect x="3" y="1" width="10" height="8" fill="#df7a57" />
      {/* Top highlight */}
      <rect x="4" y="1" width="8" height="1" fill="#ee9474" />
      {/* Side pixel arms */}
      <rect x="1" y="4" width="2" height="2" fill="#d36b48" />
      <rect x="13" y="4" width="2" height="2" fill="#d36b48" />
      {/* Lower body rim */}
      <rect x="3" y="8" width="10" height="1" fill="#cc6341" />
      {/* Eyes */}
      <rect x={4.5 + eyeShift} y={eyeY} width="1.5" height={eyeH} fill="#18151d" />
      <rect x={10 + eyeShift} y={eyeY} width="1.5" height={eyeH} fill="#18151d" />
      {/* Four cute pixel feet perched on the border */}
      <rect x="3" y="9" width="1.5" height="3" fill="#c85c3a" />
      <rect x="5.5" y="9" width="1.5" height="3" fill="#c85c3a" />
      <rect x="9" y="9" width="1.5" height="3" fill="#c85c3a" />
      <rect x="11.5" y="9" width="1.5" height="3" fill="#c85c3a" />
    </svg>
  );
}

/**
 * Original chunky lavender pixel kitty (16x13 pixel grid -> 32x26px),
 * with pointy ears, pale belly/collar stripe, expressive eyes, and little feet.
 */
function LavenderPixelKitty({
  mood,
  blinking,
}: {
  readonly mood: CompanionMood;
  readonly blinking: boolean;
}) {
  const eyeH = blinking ? 1 : 2;
  const eyeY = blinking ? 5.5 : mood === "typing" ? 4.5 : 5;
  const eyeShift = mood === "typing" ? -0.6 : 0;

  return (
    <svg
      width="32"
      height="26"
      viewBox="0 0 16 13"
      aria-hidden="true"
      style={{ imageRendering: "pixelated" }}
      className={cn(
        "optical-pet-sprite",
        mood === "idle" && "optical-pet-idle-b",
        mood === "thinking" && "optical-pet-work-b",
        mood === "completed" && "optical-pet-hop-delay",
        mood === "attention" && "optical-pet-alert",
      )}
    >
      {/* Pointy ears */}
      <rect x="3" y="0" width="2" height="3" fill="#8b7cf6" />
      <rect x="11" y="0" width="2" height="3" fill="#8b7cf6" />
      <rect x="3.5" y="1" width="1" height="1.5" fill="#c4b5fd" />
      <rect x="11.5" y="1" width="1" height="1.5" fill="#c4b5fd" />
      {/* Head and body */}
      <rect x="2" y="3" width="12" height="6.5" fill="#9a8bfa" />
      <rect x="3" y="2" width="10" height="1.5" fill="#a799fc" />
      {/* Side cheek tufts */}
      <rect x="1" y="5" width="1" height="3" fill="#7c6be8" />
      <rect x="14" y="5" width="1" height="3" fill="#7c6be8" />
      {/* Pale belly / collar accent */}
      <rect x="4" y="8" width="8" height="1.5" fill="#ddd6fe" />
      {/* Eyes */}
      <rect x={4.5 + eyeShift} y={eyeY} width="1.5" height={eyeH} fill="#161424" />
      <rect x={10 + eyeShift} y={eyeY} width="1.5" height={eyeH} fill="#161424" />
      {/* Tiny pixel paws */}
      <rect x="3" y="9.5" width="2" height="2.5" fill="#7c6be8" />
      <rect x="11" y="9.5" width="2" height="2.5" fill="#7c6be8" />
    </svg>
  );
}

/**
 * Two original state-reactive pixel companions perched directly on top of the composer's top-right edge.
 */
export const PixelCompanions = memo(function PixelCompanions({
  isWorking,
  isTyping,
  needsAttention,
}: {
  readonly isWorking: boolean;
  readonly isTyping: boolean;
  readonly needsAttention: boolean;
}) {
  const enabled = useOpticalPreference("pixelCompanions");
  const zh = useIsZhLocale();
  const [blinking, setBlinking] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [pokeBurst, setPokeBurst] = useState(false);
  const prevWorkingRef = useRef(isWorking);

  useEffect(() => {
    const wasWorking = prevWorkingRef.current;
    prevWorkingRef.current = isWorking;
    if (wasWorking && !isWorking && !needsAttention) {
      setCelebrating(true);
      const timer = window.setTimeout(() => setCelebrating(false), 3200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isWorking, needsAttention]);

  useEffect(() => {
    if (!enabled) return undefined;
    let blinkTimer: number | undefined;
    const interval = window.setInterval(() => {
      setBlinking(true);
      blinkTimer = window.setTimeout(() => setBlinking(false), 160);
    }, 3900);
    return () => {
      window.clearInterval(interval);
      if (blinkTimer !== undefined) window.clearTimeout(blinkTimer);
    };
  }, [enabled]);

  if (!enabled) return null;

  const mood: CompanionMood = needsAttention
    ? "attention"
    : isWorking
      ? "thinking"
      : celebrating || pokeBurst
        ? "completed"
        : isTyping
          ? "typing"
          : "idle";

  const handlePoke = () => {
    setPokeBurst(true);
    window.setTimeout(() => setPokeBurst(false), 1500);
  };

  const leftGlyph =
    mood === "attention"
      ? { kind: "alert" as const, color: "#f59e0b" }
      : mood === "thinking"
        ? { kind: "note" as const, color: "#cbd5e1" }
        : mood === "completed"
          ? { kind: "heart" as const, color: "#f87171" }
          : null;

  const rightGlyph =
    mood === "attention"
      ? { kind: "alert" as const, color: "#f59e0b" }
      : mood === "thinking"
        ? { kind: "spark" as const, color: "#fbbf24" }
        : mood === "completed"
          ? { kind: "note" as const, color: "#c4b5fd" }
          : null;

  return (
    <button
      type="button"
      data-optical-pixel-companions={mood}
      onClick={handlePoke}
      title={
        zh
          ? "像素宠物（可在设置中关闭）"
          : "Pixel companions (toggle in Settings)"
      }
      aria-label={zh ? "像素宠物" : "Pixel companions"}
      className="group/pets absolute right-5 -top-[22px] z-20 flex cursor-pointer items-end gap-3 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <span className="relative flex flex-col items-center">
        <span className="pointer-events-none absolute -top-4 flex h-3.5 items-center justify-center">
          {leftGlyph ? <FloatingGlyph kind={leftGlyph.kind} color={leftGlyph.color} /> : null}
        </span>
        <CoralPixelBuddy mood={mood} blinking={blinking} />
      </span>
      <span className="relative flex flex-col items-center">
        <span className="pointer-events-none absolute -top-4 flex h-3.5 items-center justify-center">
          {rightGlyph ? <FloatingGlyph kind={rightGlyph.kind} color={rightGlyph.color} /> : null}
        </span>
        <LavenderPixelKitty mood={mood} blinking={blinking} />
      </span>
    </button>
  );
});
