import {
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, GaugeIcon, RotateCcwIcon } from "lucide-react";
import { memo, type CSSProperties } from "react";
import { cn } from "~/lib/utils";
import { useIsZhLocale } from "~/localCustomI18n";
import { Switch } from "../ui/switch";
import { type TraitsSelectionInput, useTraitsSelection } from "../chat/TraitsPicker";

/**
 * Antigravity-inspired 28px chunky glowing starry purple-blue reasoning level slider,
 * with crisp white circular thumb inside the pill track and optional "View usage" footer link.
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
    const choices = selectableProviderOptionChoices(effortSelect);
    if (choices.length === 0) return usageLink;

    const currentValue = traits.selectValue(effortSelect);
    const activeIndex = Math.max(
      0,
      choices.findIndex((option) => option.id === currentValue),
    );
    const maxIndex = Math.max(0, choices.length - 1);
    const ratio = maxIndex > 0 ? activeIndex / maxIndex : 1;
    const defaultOption = choices.find((option) => option.isDefault);
    const activeLabel = traits.currentLabel(effortSelect) ?? choices[activeIndex]?.label ?? "";
    const disabled = traits.ultrathinkInBodyText || maxIndex === 0;

    const sliderVars = {
      "--optical-slider-pct": `${Math.round(ratio * 100)}%`,
    } as CSSProperties;

    return (
      <div
        data-optical-effort-slider="true"
        className={cn("px-2 pt-2 pb-1", className)}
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
            <span className="optical-effort-label text-[13px] font-semibold tabular-nums">
              {activeLabel}
            </span>
          </div>
        </div>

        {/* 28px tall chunky glowing pill track */}
        <div className="relative flex h-7 items-center" dir="ltr" style={sliderVars}>
          <div
            aria-hidden="true"
            className="optical-effort-track pointer-events-none absolute inset-x-0 h-7 overflow-hidden rounded-full"
          >
            {/* Glowing starry purple-blue filled bar */}
            <div
              className="optical-effort-fill absolute inset-y-0 left-0 rounded-full transition-[width] duration-150 ease-out"
              style={{
                width:
                  maxIndex === 0
                    ? "100%"
                    : `calc(${ratio * 100}% + ${28 - ratio * 28}px)`,
              }}
            />
            {/* Discrete snap dots */}
            <div className="absolute inset-x-[14px] top-1/2">
              {choices.map((option, index) => {
                const pos = maxIndex > 0 ? (index * 100) / maxIndex : 50;
                const filled = index <= activeIndex;
                return (
                  <span
                    key={option.id}
                    style={{ left: `${pos}%` }}
                    className={cn(
                      "absolute size-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity",
                      filled ? "bg-white/75" : "bg-muted-foreground/45",
                      index === activeIndex && "opacity-0",
                    )}
                  />
                );
              })}
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={maxIndex}
            step={1}
            value={activeIndex}
            disabled={disabled}
            aria-label={zh ? "推理等级" : effortSelect.label}
            aria-valuetext={activeLabel}
            data-effort-level=""
            onChange={(event) => {
              const next = choices[event.currentTarget.valueAsNumber];
              if (next) traits.changeSelect(effortSelect, next.id);
            }}
            className="optical-effort-range relative z-10 h-7 w-full cursor-pointer appearance-none bg-transparent px-[2px] disabled:cursor-not-allowed disabled:opacity-50"
          />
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
