import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import {
  BarChart3Icon,
  DatabaseIcon,
  RefreshCwIcon,
  ZapIcon,
} from "lucide-react";
import { memo } from "react";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "../../lib/utils";
import { useIsZhLocale } from "../../localCustomI18n";
import { formatSpeedDuration, type LocalComposerTurnSpeed } from "../chat/localComposerSpeed";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { useOpticalTelemetry } from "./useOpticalTelemetry";

function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}

function formatPct(rate: number | null): string {
  if (rate === null) return "--";
  return `${Math.round(rate * 100)}%`;
}

/** Crisp 13px circular ring gauge matching Figure 3's context and quota ring icons. */
function RingGaugeIcon({ percent }: { readonly percent: number | null }) {
  const pct = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const r = 4.6;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 13 13"
      aria-hidden="true"
      className="shrink-0 -rotate-90"
    >
      <circle
        cx="6.5"
        cy="6.5"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.7"
      />
      <circle
        cx="6.5"
        cy="6.5"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

export interface OpticalQuotaGroupView {
  readonly id: string;
  readonly label: string;
  readonly windows: ReadonlyArray<ServerProviderUsageWindow>;
}

/**
 * Clean 4-item optical telemetry strip embedded directly inside the composer bottom bar:
 * 1. Throughput (⚡ 114/s)    2. Cache hit & subagent split (🗄 91%)
 * 3. Context window (◔ 79%)   4. Remaining quota (◔ 93%)
 */
export const OpticalTelemetryBar = memo(function OpticalTelemetryBar({
  threadId,
  speed,
  contextWindow,
  quotaGroups,
  isRefreshingQuota,
  onRefreshQuota,
  onCompact,
}: {
  readonly threadId: string | null;
  readonly speed: LocalComposerTurnSpeed | null;
  readonly contextWindow: ContextWindowSnapshot | null;
  readonly quotaGroups: ReadonlyArray<OpticalQuotaGroupView>;
  readonly isRefreshingQuota?: boolean;
  readonly onRefreshQuota?: () => void;
  readonly onCompact?: (() => void) | null;
}) {
  const zh = useIsZhLocale();
  const navigate = useNavigate();
  const { snapshot } = useOpticalTelemetry({ threadId, enabled: true, refreshIntervalMs: 18_000 });

  const threadMetrics = snapshot?.thread ?? null;
  const globalMetrics = snapshot?.global ?? null;

  const tps =
    speed?.tokensPerSecond ??
    threadMetrics?.throughput.latestTokensPerSecond ??
    threadMetrics?.throughput.avgTokensPerSecond ??
    globalMetrics?.avgTokensPerSecond ??
    null;
  const speedText = tps !== null ? `${Math.round(tps)}/s` : "--/s";

  const cacheRate =
    threadMetrics?.latestTurnCacheHitRate ??
    threadMetrics?.cacheHitRate ??
    globalMetrics?.overallCacheHitRate ??
    null;
  const cacheText = formatPct(cacheRate);
  const subagentSplit = threadMetrics?.subagentSplit ?? null;
  const anomaly = threadMetrics?.cacheAnomaly ?? "unknown";

  const contextUsed =
    contextWindow?.usedTokens ?? threadMetrics?.contextBreakdown.usedTokens ?? null;
  const contextMax =
    contextWindow?.maxTokens ?? threadMetrics?.contextBreakdown.maxTokens ?? null;
  const contextPct =
    contextUsed !== null && contextMax !== null && contextMax > 0
      ? Math.min(100, Math.round((contextUsed / contextMax) * 100))
      : (threadMetrics?.contextBreakdown.percent ?? null);
  const contextText = contextPct !== null ? `${contextPct}%` : "--";

  const allWindows = quotaGroups.flatMap((group) =>
    group.windows.map((window) => ({
      groupLabel: group.label,
      window,
      remaining: remainingPercent(window),
    })),
  );
  const primaryQuota =
    allWindows.length > 0
      ? allWindows.reduce((min, cur) => (cur.remaining < min.remaining ? cur : min))
      : null;
  const quotaPct = primaryQuota ? primaryQuota.remaining : null;
  const quotaText = quotaPct !== null ? `${quotaPct}%` : "--";

  const openDashboard = () => {
    void navigate({ to: "/usage" });
  };

  const pillBase =
    "optical-telemetry-pill inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[12px] font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-ring";

  const cachedTok = threadMetrics?.contextBreakdown.cachedTokens ?? 0;
  const uncachedTok = threadMetrics?.contextBreakdown.uncachedInputTokens ?? 0;
  const outputTok = threadMetrics?.contextBreakdown.outputTokens ?? 0;
  const breakdownSum = Math.max(1, cachedTok + uncachedTok + outputTok);
  const cachedSegPct = Math.round((cachedTok / breakdownSum) * 100);
  const uncachedSegPct = Math.round((uncachedTok / breakdownSum) * 100);
  const outputSegPct = Math.max(0, 100 - cachedSegPct - uncachedSegPct);

  return (
    <div
      data-optical-telemetry-bar="true"
      className="flex shrink-0 flex-nowrap items-center gap-1.5"
    >
      {/* 1. Token throughput */}
      <Tooltip disableHoverablePopup={false}>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-tone="speed"
              onClick={openDashboard}
              aria-label={zh ? `吞吐速率 ${speedText}` : `Throughput ${speedText}`}
              className={pillBase}
            />
          }
        >
          <ZapIcon aria-hidden="true" className="size-3.5 shrink-0 fill-current/20" />
          <span>{speedText}</span>
        </TooltipTrigger>
        <TooltipPopup side="top" interactive className="w-60 p-2.5 text-xs">
          <div className="mb-1.5 flex items-center justify-between font-semibold text-foreground">
            <span>{zh ? "Token 与吞吐速率" : "Tokens & Throughput"}</span>
            <span style={{ color: "var(--optical-pill-speed-fg)" }}>{speedText}</span>
          </div>
          <div className="space-y-1 text-muted-foreground">
            {speed?.ttftMs !== null && speed?.ttftMs !== undefined ? (
              <div className="flex justify-between">
                <span>{zh ? "首字延迟 (TTFT)" : "Time to first token"}</span>
                <span className="tabular-nums text-foreground">
                  {formatSpeedDuration(speed.ttftMs)}
                </span>
              </div>
            ) : null}
            {threadMetrics?.throughput.avgTokensPerSecond !== null &&
            threadMetrics?.throughput.avgTokensPerSecond !== undefined ? (
              <div className="flex justify-between">
                <span>{zh ? "本会话均值" : "Thread avg"}</span>
                <span className="tabular-nums text-foreground">
                  {threadMetrics.throughput.avgTokensPerSecond}/s
                </span>
              </div>
            ) : null}
            {globalMetrics?.peakTokensPerSecond !== null &&
            globalMetrics?.peakTokensPerSecond !== undefined ? (
              <div className="flex justify-between">
                <span>{zh ? "历史峰值" : "Peak"}</span>
                <span className="tabular-nums text-foreground">
                  {globalMetrics.peakTokensPerSecond}/s
                </span>
              </div>
            ) : null}
            {threadMetrics ? (
              <div className="flex justify-between">
                <span>{zh ? "本会话总 Token" : "Thread total"}</span>
                <span className="tabular-nums text-foreground">
                  {formatCompactTokens(threadMetrics.tokens.total)}
                </span>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={openDashboard}
            className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-md bg-foreground/[0.07] px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-foreground/[0.12]"
          >
            <BarChart3Icon aria-hidden="true" className="size-3" />
            <span>{zh ? "打开用量统计大盘" : "Open Usage Dashboard"}</span>
          </button>
        </TooltipPopup>
      </Tooltip>

      {/* 2. Cache hit & subagent split */}
      <Tooltip disableHoverablePopup={false}>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-tone="cache"
              onClick={openDashboard}
              aria-label={zh ? `缓存命中率 ${cacheText}` : `Cache hit rate ${cacheText}`}
              className={pillBase}
            />
          }
        >
          <DatabaseIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span>{cacheText}</span>
        </TooltipTrigger>
        <TooltipPopup side="top" interactive className="w-64 p-2.5 text-xs">
          <div className="mb-1.5 flex items-center justify-between font-semibold text-foreground">
            <span>{zh ? "缓存命中与子代理分摊" : "Cache Hit & Subagent Split"}</span>
            <span style={{ color: "var(--optical-pill-cache-fg)" }}>{cacheText}</span>
          </div>
          <div className="space-y-1.5 text-muted-foreground">
            <div className="flex justify-between">
              <span>{zh ? "缓存状态" : "Cache health"}</span>
              <span
                className={cn(
                  "font-medium",
                  anomaly === "reset" || anomaly === "dropped"
                    ? "text-destructive"
                    : "text-foreground",
                )}
              >
                {anomaly === "reset"
                  ? zh
                    ? "发生缓存重置"
                    : "Cache reset"
                  : anomaly === "dropped"
                    ? zh
                      ? "命中率下降"
                      : "Hit dropped"
                    : anomaly === "healthy"
                      ? zh
                        ? "命中稳定"
                        : "Healthy"
                      : zh
                        ? "暂无记录"
                        : "No samples"}
              </span>
            </div>
            {subagentSplit && subagentSplit.mainTokens + subagentSplit.subagentTokens > 0 ? (
              <div className="space-y-1 pt-0.5">
                <div className="flex justify-between text-[11px]">
                  <span>
                    {zh ? "主线程" : "Main"} {formatCompactTokens(subagentSplit.mainTokens)}
                  </span>
                  <span>
                    {zh ? "子代理" : "Subagent"}{" "}
                    {formatCompactTokens(subagentSplit.subagentTokens)} (
                    {formatPct(subagentSplit.subagentShare)})
                  </span>
                </div>
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.round((1 - (subagentSplit.subagentShare ?? 0)) * 100)}%`,
                      background: "var(--optical-pill-cache-fg)",
                    }}
                  />
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.round((subagentSplit.subagentShare ?? 0) * 100)}%`,
                      background: "var(--optical-pill-context-fg)",
                    }}
                  />
                </div>
                {subagentSplit.subagentCount > 0 ? (
                  <div className="text-[11px]">
                    {zh
                      ? `涉及 ${subagentSplit.subagentCount} 个子代理任务`
                      : `${subagentSplit.subagentCount} subagent runs`}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="text-[11px]">
                {zh ? "当前会话暂无子代理分摊消耗" : "No subagent token split in this thread"}
              </div>
            )}
          </div>
        </TooltipPopup>
      </Tooltip>

      {/* 3. Context window breakdown */}
      <Tooltip disableHoverablePopup={false}>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-tone="context"
              onClick={openDashboard}
              aria-label={zh ? `上下文占用 ${contextText}` : `Context window ${contextText}`}
              className={pillBase}
            />
          }
        >
          <RingGaugeIcon percent={contextPct} />
          <span>{contextText}</span>
        </TooltipTrigger>
        <TooltipPopup side="top" interactive className="w-64 p-2.5 text-xs">
          <div className="mb-1.5 flex items-center justify-between font-semibold text-foreground">
            <span>{zh ? "上下文窗口构成" : "Context Window Breakdown"}</span>
            <span style={{ color: "var(--optical-pill-context-fg)" }}>{contextText}</span>
          </div>
          <div className="space-y-1.5 text-muted-foreground">
            {contextUsed !== null && contextMax !== null ? (
              <div className="flex justify-between tabular-nums">
                <span>{zh ? "已用 / 上限" : "Used / Limit"}</span>
                <span className="text-foreground">
                  {formatContextWindowTokens(contextUsed)} / {formatContextWindowTokens(contextMax)}
                </span>
              </div>
            ) : null}
            {cachedTok + uncachedTok + outputTok > 0 ? (
              <div className="space-y-1">
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${cachedSegPct}%`,
                      background: "var(--optical-pill-cache-fg)",
                    }}
                  />
                  <div
                    className="h-full"
                    style={{
                      width: `${uncachedSegPct}%`,
                      background: "var(--optical-pill-context-fg)",
                    }}
                  />
                  <div
                    className="h-full"
                    style={{
                      width: `${outputSegPct}%`,
                      background: "var(--optical-pill-speed-fg)",
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] tabular-nums">
                  <span>
                    {zh ? "缓存" : "Cache"} {cachedSegPct}%
                  </span>
                  <span>
                    {zh ? "新输入" : "Input"} {uncachedSegPct}%
                  </span>
                  <span>
                    {zh ? "输出" : "Output"} {outputSegPct}%
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-[11px]">
                {zh ? "等待本会话上报上下文细分" : "Waiting for context breakdown data"}
              </div>
            )}
            {onCompact ? (
              <button
                type="button"
                onClick={onCompact}
                className="mt-1 inline-flex w-full cursor-pointer items-center justify-center rounded-md bg-foreground/[0.07] px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-foreground/[0.12]"
              >
                {zh ? "压缩当前上下文 (/compact)" : "Compact context (/compact)"}
              </button>
            ) : null}
          </div>
        </TooltipPopup>
      </Tooltip>

      {/* 4. Quota pool */}
      <Tooltip disableHoverablePopup={false}>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-tone="quota"
              onClick={() => onRefreshQuota?.()}
              aria-label={zh ? `剩余额度 ${quotaText}` : `Remaining quota ${quotaText}`}
              className={pillBase}
            />
          }
        >
          <RingGaugeIcon percent={quotaPct} />
          <span>{quotaText}</span>
        </TooltipTrigger>
        <TooltipPopup side="top" interactive className="w-64 p-2.5 text-xs">
          <div className="mb-1.5 flex items-center justify-between font-semibold text-foreground">
            <span>{zh ? "额度池概览" : "Quota Pools"}</span>
            {onRefreshQuota ? (
              <button
                type="button"
                disabled={isRefreshingQuota}
                onClick={onRefreshQuota}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-50"
              >
                <RefreshCwIcon
                  aria-hidden="true"
                  className={cn("size-3", isRefreshingQuota && "animate-spin")}
                />
                <span>{zh ? "刷新" : "Refresh"}</span>
              </button>
            ) : null}
          </div>
          {allWindows.length > 0 ? (
            <div className="space-y-1.5">
              {allWindows.map((item) => (
                <div key={`${item.groupLabel}:${item.window.id}`} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span className="truncate">
                      {item.groupLabel} · {item.window.label}
                    </span>
                    <span className="tabular-nums font-medium text-foreground">
                      {item.remaining}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${item.remaining}%`,
                        background:
                          item.remaining <= 15
                            ? "var(--optical-step-failed)"
                            : "var(--optical-pill-quota-fg)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-muted-foreground">
              {zh ? "当前服务商未上报额度池数据" : "No quota pool reported for active provider"}
            </div>
          )}
          <button
            type="button"
            onClick={openDashboard}
            className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-md bg-foreground/[0.07] px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-foreground/[0.12]"
          >
            <BarChart3Icon aria-hidden="true" className="size-3" />
            <span>{zh ? "查看全屏用量大盘" : "Open Fullscreen Dashboard"}</span>
          </button>
        </TooltipPopup>
      </Tooltip>
    </div>
  );
});
