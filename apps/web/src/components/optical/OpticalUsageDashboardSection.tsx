import { RefreshCwIcon } from "lucide-react";
import { memo, useMemo } from "react";
import { cn } from "../../lib/utils";
import { useIsZhLocale } from "../../localCustomI18n";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { useOpticalTelemetry } from "./useOpticalTelemetry";

function fmtTokens(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtPct(v: number | null): string {
  if (v === null) return "--";
  return `${Math.round(v * 100)}%`;
}

function heatmapLevel(tokens: number, maxTokens: number): number {
  if (tokens <= 0 || maxTokens <= 0) return 0;
  const ratio = tokens / maxTokens;
  if (ratio >= 0.72) return 4;
  if (ratio >= 0.42) return 3;
  if (ratio >= 0.18) return 2;
  return 1;
}

const HEATMAP_CELL_COLORS = [
  "bg-foreground/[0.06]",
  "bg-emerald-500/25 dark:bg-emerald-400/22",
  "bg-emerald-500/48 dark:bg-emerald-400/45",
  "bg-emerald-600/72 dark:bg-emerald-400/70",
  "bg-emerald-600 dark:bg-emerald-300",
] as const;

/**
 * Fullscreen Optical Analytics overview panel mounted inside UsagePage:
 * 53-week activity heatmap, 24h main vs subagent hourly bars, cache hit & subagent ranking,
 * per-model throughput comparison, and recent turn cache anomaly log.
 */
export const OpticalUsageDashboardSection = memo(function OpticalUsageDashboardSection() {
  const zh = useIsZhLocale();
  const { snapshot, loading, refresh } = useOpticalTelemetry({
    enabled: true,
    refreshIntervalMs: 30_000,
  });

  const g = snapshot?.global ?? null;

  const weeks = useMemo(() => {
    if (!g) return [];
    const cols: Array<typeof g.heatmap53Weeks> = [];
    for (let i = 0; i < g.heatmap53Weeks.length; i += 7) {
      cols.push(g.heatmap53Weeks.slice(i, i + 7));
    }
    return cols;
  }, [g]);

  const maxDayTokens = useMemo(() => {
    if (!g) return 0;
    return g.heatmap53Weeks.reduce((acc, d) => Math.max(acc, d.totalTokens), 0);
  }, [g]);

  const maxHourTokens = useMemo(() => {
    if (!g) return 1;
    return Math.max(
      1,
      g.hourly24h.reduce((acc, h) => Math.max(acc, h.mainTokens + h.subagentTokens), 0),
    );
  }, [g]);

  return (
    <section
      data-optical-usage-dashboard="true"
      className="mb-6 space-y-4"
      aria-label={zh ? "T3-agy 光学用量统计大盘" : "T3-agy Optical Usage Dashboard"}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {zh ? "光学可观测大盘" : "Optical Telemetry Dashboard"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {zh
              ? "聚合本地全服务商对话记录的吞吐、缓存命中、子代理分摊与 53 周活跃热力图"
              : "Throughput, cache hit ratio, subagent token split, and 53-week activity across all providers"}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border/70 bg-card/60 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          <RefreshCwIcon aria-hidden="true" className={cn("size-3.5", loading && "animate-spin")} />
          <span>{zh ? "刷新指标" : "Refresh"}</span>
        </button>
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="optical-exec-card p-3.5">
          <div className="text-xs text-muted-foreground">
            {zh ? "总 Token 吞吐" : "Total Tokens"}
          </div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {g ? fmtTokens(g.totalTokens) : "--"}
          </div>
          <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {g
              ? zh
                ? `均速 ${g.avgTokensPerSecond ?? "--"}/s · 峰值 ${g.peakTokensPerSecond ?? "--"}/s`
                : `Avg ${g.avgTokensPerSecond ?? "--"}/s · Peak ${g.peakTokensPerSecond ?? "--"}/s`
              : "--"}
          </div>
        </div>

        <div className="optical-exec-card p-3.5">
          <div className="text-xs text-muted-foreground">
            {zh ? "全局缓存命中率" : "Overall Cache Hit"}
          </div>
          <div
            className="mt-1 text-xl font-semibold tabular-nums"
            style={{ color: "var(--optical-pill-cache-fg)" }}
          >
            {g ? fmtPct(g.overallCacheHitRate) : "--"}
          </div>
          <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {g
              ? zh
                ? `命中 ${fmtTokens(g.cachedInputTokens)} · 异常 ${g.anomalyCount} 次`
                : `Cached ${fmtTokens(g.cachedInputTokens)} · ${g.anomalyCount} anomalies`
              : "--"}
          </div>
        </div>

        <div className="optical-exec-card p-3.5">
          <div className="text-xs text-muted-foreground">
            {zh ? "子代理 Token 分摊" : "Subagent Token Split"}
          </div>
          <div
            className="mt-1 text-xl font-semibold tabular-nums"
            style={{ color: "var(--optical-pill-context-fg)" }}
          >
            {g ? fmtPct(g.subagentShare) : "--"}
          </div>
          <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {g
              ? zh
                ? `主线程 ${fmtTokens(g.mainTokens)} · 子代理 ${fmtTokens(g.subagentTokens)}`
                : `Main ${fmtTokens(g.mainTokens)} · Sub ${fmtTokens(g.subagentTokens)}`
              : "--"}
          </div>
        </div>

        <div className="optical-exec-card p-3.5">
          <div className="text-xs text-muted-foreground">
            {zh ? "统计回合数" : "Recorded Turns"}
          </div>
          <div
            className="mt-1 text-xl font-semibold tabular-nums"
            style={{ color: "var(--optical-pill-speed-fg)" }}
          >
            {g ? g.totalTurns.toLocaleString() : "--"}
          </div>
          <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {g
              ? zh
                ? `输出 ${fmtTokens(g.outputTokens)} Token`
                : `Output ${fmtTokens(g.outputTokens)} tokens`
              : "--"}
          </div>
        </div>
      </div>

      {/* 53-week gapless heatmap */}
      <div className="optical-exec-card p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            {zh ? "53 周活跃热力图" : "53-Week Activity Heatmap"}
          </span>
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <span>{zh ? "少" : "Less"}</span>
            {HEATMAP_CELL_COLORS.map((cls, i) => (
              <span key={i} className={cn("inline-block size-2.5 rounded-[2px]", cls)} />
            ))}
            <span>{zh ? "多" : "More"}</span>
          </div>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-[3px]">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-[3px]">
                {week.map((day) => {
                  const lvl = heatmapLevel(day.totalTokens, maxDayTokens);
                  return (
                    <Tooltip key={day.day}>
                      <TooltipTrigger
                        render={
                          <span
                            className={cn(
                              "block size-[11px] rounded-[2px] transition-opacity hover:opacity-80",
                              HEATMAP_CELL_COLORS[lvl],
                            )}
                          />
                        }
                      />
                      <TooltipPopup side="top" className="text-xs tabular-nums">
                        <div className="font-medium">{day.day}</div>
                        <div className="text-muted-foreground">
                          {day.turns} {zh ? "回合" : "turns"} · {fmtTokens(day.totalTokens)} tok
                          {day.cacheHitRate !== null
                            ? ` · ${zh ? "缓存" : "Cache"} ${fmtPct(day.cacheHitRate)}`
                            : ""}
                        </div>
                      </TooltipPopup>
                    </Tooltip>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 24-hour stacked hourly trend + subagent thread split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="optical-exec-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              {zh ? "最近 24 小时用量分布（主线程 / 子代理）" : "Last 24h Distribution (Main / Subagent)"}
            </span>
          </div>
          <div className="flex h-28 items-end gap-1">
            {(g?.hourly24h ?? []).map((bucket) => {
              const total = bucket.mainTokens + bucket.subagentTokens;
              const mainH = Math.round((bucket.mainTokens / maxHourTokens) * 100);
              const subH = Math.round((bucket.subagentTokens / maxHourTokens) * 100);
              return (
                <Tooltip key={bucket.hourKey}>
                  <TooltipTrigger
                    render={
                      <div className="flex h-full flex-1 flex-col justify-end gap-px">
                        {subH > 0 ? (
                          <div
                            className="w-full rounded-t-[2px]"
                            style={{
                              height: `${Math.max(4, subH)}%`,
                              background: "var(--optical-pill-context-fg)",
                            }}
                          />
                        ) : null}
                        <div
                          className={cn("w-full", subH === 0 && "rounded-t-[2px]")}
                          style={{
                            height: total > 0 ? `${Math.max(4, mainH)}%` : "2px",
                            background:
                              total > 0
                                ? "var(--optical-pill-speed-fg)"
                                : "var(--optical-card-border)",
                          }}
                        />
                      </div>
                    }
                  />
                  <TooltipPopup side="top" className="text-xs tabular-nums">
                    <div className="font-medium">{bucket.hourLabel}</div>
                    <div className="text-muted-foreground">
                      {zh ? "主线程" : "Main"} {fmtTokens(bucket.mainTokens)} ·{" "}
                      {zh ? "子代理" : "Sub"} {fmtTokens(bucket.subagentTokens)} ({bucket.turns})
                    </div>
                  </TooltipPopup>
                </Tooltip>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-muted-foreground">
            <span>{g?.hourly24h[0]?.hourLabel ?? ""}</span>
            <span>{g?.hourly24h[12]?.hourLabel ?? ""}</span>
            <span>{g?.hourly24h.at(-1)?.hourLabel ?? ""}</span>
          </div>
        </div>

        {/* Subagent attribution ranking */}
        <div className="optical-exec-card p-4">
          <div className="mb-2.5 text-xs font-semibold text-foreground">
            {zh ? "会话缓存命中与子代理分摊排行" : "Thread Cache Hit & Subagent Split"}
          </div>
          {g && g.subagentThreads.length > 0 ? (
            <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
              {g.subagentThreads.slice(0, 6).map((t) => {
                const subPct = Math.round((t.subagentShare ?? 0) * 100);
                return (
                  <div key={t.threadId} className="space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-foreground/90">{t.title}</span>
                      <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
                        {fmtTokens(t.mainTokens + t.subagentTokens)} ·{" "}
                        {zh ? "缓存" : "Cache"} {fmtPct(t.cacheHitRate)}
                      </span>
                    </div>
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                      <div
                        className="h-full"
                        style={{
                          width: `${100 - subPct}%`,
                          background: "var(--optical-pill-cache-fg)",
                        }}
                      />
                      <div
                        className="h-full"
                        style={{
                          width: `${subPct}%`,
                          background: "var(--optical-pill-context-fg)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {zh ? "暂无可汇总的会话记录" : "No thread telemetry recorded yet"}
            </div>
          )}
        </div>
      </div>

      {/* Model throughput & cache table + Recent turns anomaly log */}
      {g && g.modelStats.length > 0 ? (
        <div className="optical-exec-card overflow-hidden">
          <div
            className="px-4 py-2.5 text-xs font-semibold text-foreground"
            style={{ borderBottom: "1px solid var(--optical-card-divider)" }}
          >
            {zh ? "模型吞吐与缓存命中对比" : "Per-Model Throughput & Cache Comparison"}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr
                  className="text-muted-foreground"
                  style={{ borderBottom: "1px solid var(--optical-card-divider)" }}
                >
                  <th className="px-4 py-2 font-medium">{zh ? "模型" : "Model"}</th>
                  <th className="px-3 py-2 font-medium">{zh ? "回合" : "Turns"}</th>
                  <th className="px-3 py-2 font-medium">{zh ? "总 Token" : "Tokens"}</th>
                  <th className="px-3 py-2 font-medium">{zh ? "缓存命中" : "Cache Hit"}</th>
                  <th className="px-3 py-2 font-medium">{zh ? "均速 / 峰值" : "Avg / Peak"}</th>
                </tr>
              </thead>
              <tbody>
                {g.modelStats.slice(0, 8).map((row) => (
                  <tr
                    key={`${row.provider}:${row.model}`}
                    className="optical-exec-row"
                    style={{ borderBottom: "1px solid var(--optical-card-divider)" }}
                  >
                    <td className="px-4 py-2 font-medium text-foreground">{row.model}</td>
                    <td className="px-3 py-2 text-muted-foreground">{row.turns}</td>
                    <td className="px-3 py-2 text-foreground">{fmtTokens(row.totalTokens)}</td>
                    <td
                      className="px-3 py-2 font-medium"
                      style={{ color: "var(--optical-pill-cache-fg)" }}
                    >
                      {fmtPct(row.cacheHitRate)}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {row.avgTokensPerSecond !== null ? `${row.avgTokensPerSecond}/s` : "--"} /{" "}
                      {row.peakTokensPerSecond !== null ? `${row.peakTokensPerSecond}/s` : "--"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
});
