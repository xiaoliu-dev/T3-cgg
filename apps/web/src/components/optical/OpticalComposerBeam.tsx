import { memo } from "react";
import { cn } from "~/lib/utils";
import { useOpticalPreference } from "./opticalPreferences";

/**
 * Wide arched halftone dot-grid optical thinking beam rising gently above the composer's top edge.
 * Hidden when idle, smoothly illuminates while sending or processing.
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
      <div className="optical-beam-edge absolute inset-x-4 bottom-0 h-px" />
    </div>
  );
});

/**
 * Subtle geometric constellation mesh watermark tucked into the bottom-right corner of the composer.
 */
export const OpticalComposerMesh = memo(function OpticalComposerMesh() {
  const enabled = useOpticalPreference("composerBeam");
  if (!enabled) return null;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 90"
      fill="none"
      className="pointer-events-none absolute right-0 bottom-0 z-0 h-[86px] w-[210px] overflow-hidden rounded-br-[14px]"
      style={{ color: "var(--optical-composer-mesh)" }}
    >
      <g stroke="currentColor" strokeWidth="0.7" opacity="0.65">
        <line x1="205" y1="14" x2="162" y2="28" />
        <line x1="162" y1="28" x2="188" y2="54" />
        <line x1="162" y1="28" x2="124" y2="42" />
        <line x1="124" y1="42" x2="148" y2="74" />
        <line x1="188" y1="54" x2="148" y2="74" />
        <line x1="188" y1="54" x2="214" y2="78" />
        <line x1="124" y1="42" x2="86" y2="66" />
        <line x1="86" y1="66" x2="148" y2="74" />
        <line x1="205" y1="14" x2="188" y2="54" />
        <line x1="148" y1="74" x2="108" y2="86" />
      </g>
      <g fill="currentColor" opacity="0.9">
        <circle cx="205" cy="14" r="1.5" />
        <circle cx="162" cy="28" r="1.6" />
        <circle cx="188" cy="54" r="1.7" />
        <circle cx="124" cy="42" r="1.3" />
        <circle cx="148" cy="74" r="1.5" />
        <circle cx="86" cy="66" r="1.1" />
        <circle cx="214" cy="78" r="1.2" />
      </g>
    </svg>
  );
});
