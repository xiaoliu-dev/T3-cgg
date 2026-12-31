import { useEffect, useState } from "react";
import { readDesktopPrimaryBearerToken } from "../../environments/primary/desktopAuth";
import { resolvePrimaryEnvironmentHttpUrl } from "../../environments/primary/target";
import { subscribeVisibleInterval } from "../../lib/documentActivity";

export type CacheAnomalyKind = "healthy" | "dropped" | "reset" | "unknown";

export interface OpticalTokenChannels {
  readonly uncachedInput: number;
  readonly cachedInput: number;
  readonly cacheCreation: number;
  readonly output: number;
  readonly reasoning: number;
  readonly total: number;
}

export interface OpticalThreadTelemetry {
  readonly threadId: string;
  readonly turnCount: number;
  readonly cacheHitRate: number | null;
  readonly latestTurnCacheHitRate: number | null;
  readonly cacheAnomaly: CacheAnomalyKind;
  readonly tokens: OpticalTokenChannels;
  readonly subagentSplit: {
    readonly mainTokens: number;
    readonly subagentTokens: number;
    readonly subagentShare: number | null;
    readonly mainCacheHitRate: number | null;
    readonly subagentCacheHitRate: number | null;
    readonly subagentCount: number;
  };
  readonly contextBreakdown: {
    readonly usedTokens: number | null;
    readonly maxTokens: number | null;
    readonly percent: number | null;
    readonly cachedTokens: number;
    readonly uncachedInputTokens: number;
    readonly outputTokens: number;
    readonly freeTokens: number | null;
  };
  readonly throughput: {
    readonly avgTokensPerSecond: number | null;
    readonly latestTokensPerSecond: number | null;
  };
}

export interface OpticalHeatmapDay {
  readonly day: string;
  readonly turns: number;
  readonly totalTokens: number;
  readonly cachedTokens: number;
  readonly cacheHitRate: number | null;
}

export interface OpticalHourlyBucket {
  readonly hourKey: string;
  readonly hourLabel: string;
  readonly mainTokens: number;
  readonly subagentTokens: number;
  readonly cachedTokens: number;
  readonly turns: number;
}

export interface OpticalModelTelemetryStat {
  readonly model: string;
  readonly provider: string;
  readonly turns: number;
  readonly totalTokens: number;
  readonly cacheHitRate: number | null;
  readonly avgTokensPerSecond: number | null;
  readonly peakTokensPerSecond: number | null;
}

export interface OpticalSubagentThreadStat {
  readonly threadId: string;
  readonly title: string;
  readonly mainTokens: number;
  readonly subagentTokens: number;
  readonly subagentShare: number | null;
  readonly cacheHitRate: number | null;
  readonly turns: number;
}

export interface OpticalRecentTurnLog {
  readonly id: string;
  readonly threadId: string;
  readonly threadTitle: string;
  readonly role: "main" | "subagent";
  readonly model: string;
  readonly startedAtMs: number;
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
  readonly cacheHitRate: number | null;
  readonly tokensPerSecond: number | null;
  readonly anomaly: CacheAnomalyKind;
}

export interface OpticalTelemetrySnapshot {
  readonly updatedAtMs: number;
  readonly thread: OpticalThreadTelemetry | null;
  readonly global: {
    readonly totalTurns: number;
    readonly totalTokens: number;
    readonly cachedInputTokens: number;
    readonly uncachedInputTokens: number;
    readonly cacheCreationTokens: number;
    readonly outputTokens: number;
    readonly overallCacheHitRate: number | null;
    readonly mainTokens: number;
    readonly subagentTokens: number;
    readonly subagentShare: number | null;
    readonly anomalyCount: number;
    readonly avgTokensPerSecond: number | null;
    readonly peakTokensPerSecond: number | null;
    readonly heatmap53Weeks: ReadonlyArray<OpticalHeatmapDay>;
    readonly hourly24h: ReadonlyArray<OpticalHourlyBucket>;
    readonly modelStats: ReadonlyArray<OpticalModelTelemetryStat>;
    readonly subagentThreads: ReadonlyArray<OpticalSubagentThreadStat>;
    readonly recentTurns: ReadonlyArray<OpticalRecentTurnLog>;
  };
}

function isSameOriginBrowserPrimary(): boolean {
  if (
    typeof window === "undefined" ||
    window.desktopBridge !== undefined ||
    !window.location.origin.startsWith("http")
  ) {
    return false;
  }
  try {
    return new URL(resolvePrimaryEnvironmentHttpUrl("/")).origin === window.location.origin;
  } catch {
    return false;
  }
}

async function fetchOpticalTelemetry(
  threadId: string | null,
  signal: AbortSignal,
): Promise<OpticalTelemetrySnapshot | null> {
  const query = threadId ? `?threadId=${encodeURIComponent(threadId)}` : "";
  const url = resolvePrimaryEnvironmentHttpUrl(`/api/local-custom/optical-telemetry${query}`);
  const headers: Record<string, string> = {};
  const bearer = await readDesktopPrimaryBearerToken();
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const response = await fetch(url, {
    method: "GET",
    headers,
    credentials: isSameOriginBrowserPrimary() ? "include" : "omit",
    signal,
  });
  if (!response.ok) return null;
  return (await response.json()) as OpticalTelemetrySnapshot;
}

export function useOpticalTelemetry(options: {
  readonly threadId?: string | null;
  readonly enabled?: boolean;
  readonly refreshIntervalMs?: number;
}): {
  readonly snapshot: OpticalTelemetrySnapshot | null;
  readonly loading: boolean;
  readonly refresh: () => void;
} {
  const enabled = options.enabled !== false;
  const threadId = options.threadId ?? null;
  const intervalMs = options.refreshIntervalMs ?? 20_000;
  const [snapshot, setSnapshot] = useState<OpticalTelemetrySnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    let controller = new AbortController();

    const load = async () => {
      controller.abort();
      controller = new AbortController();
      if (active) setLoading(true);
      try {
        const next = await fetchOpticalTelemetry(threadId, controller.signal);
        if (active && next) setSnapshot(next);
      } catch {
        // Ignore aborted or offline requests; keep last valid snapshot.
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    const unsubscribe = subscribeVisibleInterval(() => {
      void load();
    }, intervalMs);

    return () => {
      active = false;
      controller.abort();
      unsubscribe();
    };
  }, [enabled, threadId, intervalMs, nonce]);

  return {
    snapshot,
    loading,
    refresh: () => setNonce((n) => n + 1),
  };
}
