import type { OrchestrationV2PlanStep } from "@t3tools/contracts";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CircleIcon,
  CircleXIcon,
  LoaderCircleIcon,
} from "lucide-react";
import { memo, use, useState } from "react";
import { cn } from "~/lib/utils";
import { useIsZhLocale } from "~/localCustomI18n";
import { useMessages } from "gt-react";
import { tickTextContent } from "~/lib/tickTextContent";
import {
  compactCommandLabel,
  workEntryDisplayLabel,
} from "../chat/MessagesTimeline.logic";
import { SimpleWorkEntryRow } from "../chat/TimelineWorkEntryRow";
import { formatWorkingTimerNow } from "../chat/TimelineWorkGroupRows.logic";
import {
  TimelineRowCtx,
  type TimelineWorkEntry,
} from "../chat/timelineRowContext";
import { workEntryDisplayIndicatesToolFailure } from "../../session-logic";

export interface OpticalWorkCardMeta {
  readonly groupId: string;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly active: boolean;
  readonly expanded: boolean;
}

interface ResolvedStep {
  readonly id: string;
  readonly text: string;
  readonly status: "completed" | "running" | "failed" | "pending";
}

function extractChecklistSteps(
  entries: ReadonlyArray<TimelineWorkEntry>,
  active: boolean,
): ReadonlyArray<ResolvedStep> | null {
  let latestSteps: ReadonlyArray<OrchestrationV2PlanStep> | null = null;

  for (const entry of entries) {
    const projected = entry.projectedItem?.item;
    if (projected?.type === "todo_list" && projected.steps.length > 0) {
      latestSteps = projected.steps;
      continue;
    }
    if (projected?.type === "dynamic_tool") {
      const toolName = (projected.toolName ?? projected.title ?? "").trim();
      if (/^(?:run\s+)?(?:update_steps|update_plan)$/i.test(toolName)) {
        const input = projected.input;
        if (typeof input === "object" && input !== null) {
          const rawSteps = (input as { readonly steps?: unknown }).steps;
          if (Array.isArray(rawSteps) && rawSteps.length > 0) {
            const parsed: Array<OrchestrationV2PlanStep> = [];
            for (let i = 0; i < rawSteps.length; i += 1) {
              const item = rawSteps[i];
              if (typeof item !== "object" || item === null) continue;
              const rec = item as {
                readonly title?: unknown;
                readonly step?: unknown;
                readonly status?: unknown;
              };
              const text = (
                typeof rec.title === "string"
                  ? rec.title
                  : typeof rec.step === "string"
                    ? rec.step
                    : ""
              ).trim();
              if (!text) continue;
              const rawStatus =
                typeof rec.status === "string" ? rec.status.trim().toLowerCase() : "";
              if (rawStatus === "skipped" || rawStatus === "cancelled" || rawStatus === "canceled") {
                continue;
              }
              parsed.push({
                id: `opt-step-${i + 1}`,
                text,
                status:
                  rawStatus === "done" || rawStatus === "completed"
                    ? "completed"
                    : rawStatus === "in_progress" ||
                        rawStatus === "inprogress" ||
                        rawStatus === "running"
                      ? "running"
                      : "pending",
              });
            }
            if (parsed.length > 0) latestSteps = parsed;
          }
        }
      }
    }
  }

  if (!latestSteps || latestSteps.length === 0) return null;

  return latestSteps.map((step) => {
    if (!active && step.status === "running") {
      return { id: step.id, text: step.text, status: "completed" as const };
    }
    return {
      id: step.id,
      text: step.text,
      status:
        step.status === "completed"
          ? "completed"
          : step.status === "running"
            ? "running"
            : "pending",
    };
  });
}

function formatStaticDuration(startedAt: string, finishedAt: string | null): string | null {
  if (!finishedAt) return null;
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(finishedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  const seconds = Math.max(1, Math.round((endMs - startMs) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

function ProgressRing({
  completed,
  total,
  active,
}: {
  completed: number;
  total: number;
  active: boolean;
}) {
  const ratio = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;
  const radius = 5;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);

  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
      className={cn("shrink-0 -rotate-90", active && "motion-safe:animate-spin")}
    >
      <circle
        cx="7"
        cy="7"
        r={radius}
        fill="none"
        stroke="var(--optical-ring-track)"
        strokeWidth="1.6"
      />
      <circle
        cx="7"
        cy="7"
        r={radius}
        fill="none"
        stroke={
          !active && completed === total && total > 0
            ? "var(--optical-step-done)"
            : "var(--optical-ring-fill)"
        }
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={active && ratio === 0 ? circumference * 0.72 : offset}
      />
    </svg>
  );
}

function LiveDuration({ createdAt }: { createdAt: string }) {
  const { activeThreadEnvironmentId } = use(TimelineRowCtx);
  return (
    <span
      ref={tickTextContent(() => formatWorkingTimerNow(createdAt, activeThreadEnvironmentId), true)}
      className="tabular-nums"
    />
  );
}

function resolveToolStepStatus(
  entry: TimelineWorkEntry,
  cardActive: boolean,
): "completed" | "running" | "failed" | "pending" {
  if (workEntryDisplayIndicatesToolFailure(entry)) return "failed";
  if (cardActive && entry.toolLifecycleStatus === "inProgress") return "running";
  return "completed";
}

function resolveToolStepLabel(
  entry: TimelineWorkEntry,
  workspaceRoot: string | undefined,
  zh: boolean,
  resolve: ReturnType<typeof useMessages>,
): string {
  if (entry.command?.trim()) {
    const compact = compactCommandLabel(entry.command, zh);
    if (compact) return compact;
  }
  return workEntryDisplayLabel(entry, workspaceRoot, resolve);
}

function StepStatusIcon({ status }: { status: "completed" | "running" | "failed" | "pending" }) {
  if (status === "completed") {
    return (
      <CircleCheckIcon
        aria-hidden="true"
        className="mt-[2px] size-3.5 shrink-0"
        style={{ color: "var(--optical-step-done)" }}
      />
    );
  }
  if (status === "running") {
    return (
      <LoaderCircleIcon
        aria-hidden="true"
        className="mt-[2px] size-3.5 shrink-0 motion-safe:animate-spin"
        style={{ color: "var(--optical-step-running)" }}
      />
    );
  }
  if (status === "failed") {
    return (
      <CircleXIcon
        aria-hidden="true"
        className="mt-[2px] size-3.5 shrink-0"
        style={{ color: "var(--optical-step-failed)" }}
      />
    );
  }
  return (
    <CircleIcon
      aria-hidden="true"
      className="mt-[2px] size-3.5 shrink-0"
      style={{ color: "var(--optical-step-pending)" }}
    />
  );
}

export const OpticalExecutionCard = memo(function OpticalExecutionCard({
  anchorKey,
  disclosureAnchorKey,
  entries,
  meta,
  workspaceRoot,
}: {
  anchorKey: string;
  disclosureAnchorKey: string;
  entries: ReadonlyArray<TimelineWorkEntry>;
  meta: OpticalWorkCardMeta;
  workspaceRoot: string | undefined;
}) {
  const ctx = use(TimelineRowCtx);
  const zh = useIsZhLocale();
  const resolve = useMessages();
  const [expandedEntryIds, setExpandedEntryIds] = useState<ReadonlySet<string>>(() => new Set());
  const [showUnderlyingTools, setShowUnderlyingTools] = useState(false);

  const checklistSteps = extractChecklistSteps(entries, meta.active);
  const toolEntries = entries.filter(
    (entry) =>
      entry.itemType !== "reasoning" &&
      entry.itemType !== "todo_list" &&
      !/^(?:run\s+)?(?:update_steps|update_plan)$/i.test(
        (entry.projectedItem?.item.type === "dynamic_tool"
          ? (entry.projectedItem.item.toolName ?? entry.projectedItem.item.title ?? "")
          : ""
        ).trim(),
      ),
  );
  const visibleEntries = toolEntries.length > 0 ? toolEntries : entries;

  const totalCount = checklistSteps ? checklistSteps.length : visibleEntries.length;
  const completedCount = checklistSteps
    ? checklistSteps.filter((step) => step.status === "completed").length
    : visibleEntries.filter((entry) => resolveToolStepStatus(entry, meta.active) === "completed")
        .length;

  const staticDuration = meta.active ? null : formatStaticDuration(meta.startedAt, meta.finishedAt);

  const toggleEntryDetail = (entryId: string) => {
    setExpandedEntryIds((previous) => {
      const next = new Set(previous);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const toggleCard = () => {
    ctx.onToggleWorkGroup(meta.groupId, anchorKey);
  };

  return (
    <section
      data-optical-execution-card=""
      data-optical-active={meta.active ? "true" : "false"}
      aria-label={zh ? "执行步骤" : "Execution steps"}
      className="my-1.5 min-w-0"
    >
      {/* Compact single-line header */}
      <div className="mb-1.5 flex items-center gap-2">
        <button
          type="button"
          aria-expanded={meta.expanded}
          data-scroll-anchor-ignore
          onClick={toggleCard}
          className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <span className="tabular-nums">
            {meta.active ? (
              <>
                {zh ? "正在工作 " : "Working "}
                <LiveDuration createdAt={meta.startedAt} />
              </>
            ) : staticDuration ? (
              zh ? (
                `已工作 ${staticDuration}`
              ) : (
                `Worked ${staticDuration}`
              )
            ) : zh ? (
              "已完成执行"
            ) : (
              "Completed"
            )}
          </span>
          {meta.expanded ? (
            <ChevronDownIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-70" />
          ) : (
            <ChevronRightIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-70" />
          )}
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <ProgressRing completed={completedCount} total={totalCount} active={meta.active} />
            <span>
              {completedCount}/{totalCount} {zh ? "steps" : "steps"}
            </span>
          </span>
        </button>
      </div>

      {/* Unified rounded optical step container */}
      {meta.expanded ? (
        <div className="optical-exec-card overflow-hidden">
          {checklistSteps ? (
            <>
              <ol className="max-h-[260px] space-y-1 overflow-y-auto px-4 py-3">
                {checklistSteps.map((step) => (
                  <li
                    key={step.id}
                    className="flex min-w-0 items-start gap-2.5 rounded-md py-0.5 text-[13px] leading-5"
                  >
                    <StepStatusIcon status={step.status} />
                    <span
                      className={cn(
                        "min-w-0 flex-1 break-words",
                        step.status === "pending"
                          ? "text-muted-foreground/75"
                          : "optical-exec-step-text",
                      )}
                    >
                      {step.text}
                    </span>
                  </li>
                ))}
              </ol>

              {toolEntries.length > 0 ? (
                <div
                  className="px-3 py-1.5"
                  style={{ borderTop: "1px solid var(--optical-card-divider)" }}
                >
                  <button
                    type="button"
                    aria-expanded={showUnderlyingTools}
                    onClick={() => setShowUnderlyingTools((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-2xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showUnderlyingTools ? (
                      <ChevronDownIcon aria-hidden="true" className="size-3" />
                    ) : (
                      <ChevronRightIcon aria-hidden="true" className="size-3" />
                    )}
                    <span>
                      {zh
                        ? `查看底层操作 (${toolEntries.length})`
                        : `View tool calls (${toolEntries.length})`}
                    </span>
                  </button>

                  {showUnderlyingTools ? (
                    <div className="mt-1.5 space-y-0.5 pb-1">
                      {toolEntries.map((entry) => (
                        <SimpleWorkEntryRow
                          key={entry.id}
                          workEntry={entry}
                          workspaceRoot={workspaceRoot}
                          onToggleEntry={(collapsed) =>
                            ctx.onToggleWorkEntry(disclosureAnchorKey, collapsed, entry.id)
                          }
                          onContentReady={() =>
                            ctx.onWorkEntryContentReady?.(disclosureAnchorKey, entry.id)
                          }
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <ul className="max-h-[260px] space-y-0.5 overflow-y-auto px-3 py-2.5">
              {visibleEntries.map((entry) => {
                const status = resolveToolStepStatus(entry, meta.active);
                const label = resolveToolStepLabel(entry, workspaceRoot, zh, resolve);
                const isDetailOpen = expandedEntryIds.has(entry.id);
                return (
                  <li key={entry.id} className="border-none">
                    <button
                      type="button"
                      aria-expanded={isDetailOpen}
                      onClick={() => toggleEntryDetail(entry.id)}
                      className="optical-exec-row group/opt-step flex w-full cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-1 text-left text-[13px] leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <StepStatusIcon status={status} />
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate",
                          status === "failed"
                            ? "text-destructive"
                            : "optical-exec-step-text",
                        )}
                      >
                        {label}
                      </span>
                      <ChevronRightIcon
                        aria-hidden="true"
                        className={cn(
                          "mt-[3px] size-3.5 shrink-0 text-muted-foreground/60 opacity-60 transition-transform group-hover/opt-step:opacity-100",
                          isDetailOpen && "rotate-90 opacity-100",
                        )}
                      />
                    </button>
                    {isDetailOpen ? (
                      <div
                        className="mx-2 mb-1.5 mt-0.5 rounded-lg px-2.5 py-1.5 text-xs"
                        style={{
                          background: "var(--optical-card-row-hover)",
                          border: "1px solid var(--optical-card-divider)",
                        }}
                      >
                        <SimpleWorkEntryRow
                          workEntry={entry}
                          workspaceRoot={workspaceRoot}
                          onToggleEntry={(collapsed) =>
                            ctx.onToggleWorkEntry(disclosureAnchorKey, collapsed, entry.id)
                          }
                          onContentReady={() =>
                            ctx.onWorkEntryContentReady?.(disclosureAnchorKey, entry.id)
                          }
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
});
