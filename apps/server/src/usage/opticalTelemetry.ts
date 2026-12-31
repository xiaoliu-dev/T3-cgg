import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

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

interface RawThreadRow {
  readonly thread_id: string;
  readonly title: string;
  readonly default_provider: string;
  readonly payload_json: string;
}

interface RawNodeRow {
  readonly node_id: string;
  readonly thread_id: string;
  readonly parent_node_id: string | null;
  readonly kind: string;
}

interface RawTurnRow {
  readonly provider_turn_id: string;
  readonly thread_id: string;
  readonly node_id: string;
  readonly started_at: string | null;
  readonly completed_at: string | null;
  readonly payload_json: string;
}

interface ParsedTurnMetrics {
  readonly id: string;
  readonly threadId: string;
  readonly rootThreadId: string;
  readonly threadTitle: string;
  readonly isSubagent: boolean;
  readonly subagentSourceKey: string | null;
  readonly provider: string;
  readonly model: string;
  readonly startedAtMs: number;
  readonly durationMs: number | null;
  readonly uncachedInput: number;
  readonly cachedInput: number;
  readonly cacheCreation: number;
  readonly output: number;
  readonly reasoning: number;
  readonly total: number;
  readonly contextUsed: number | null;
  readonly contextMax: number | null;
  readonly cacheHitRate: number | null;
  readonly tokensPerSecond: number | null;
}

function asNonNegativeInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

function asOptionalPositiveInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

function computeCacheHitRate(
  cachedInput: number,
  uncachedInput: number,
  cacheCreation: number,
): number | null {
  const denom = cachedInput + uncachedInput + cacheCreation;
  if (denom <= 0) return null;
  return Math.min(1, Math.max(0, cachedInput / denom));
}

function detectCacheAnomaly(
  previousRate: number | null,
  currentRate: number | null,
): CacheAnomalyKind {
  if (currentRate === null) return "unknown";
  if (previousRate === null) return "healthy";
  if (previousRate >= 0.5 && currentRate < 0.1) return "reset";
  if (previousRate - currentRate >= 0.25) return "dropped";
  return "healthy";
}

function safeJsonParse(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function formatDayIso(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatHourKey(ms: number): { key: string; label: string } {
  const d = new Date(ms);
  const day = formatDayIso(ms);
  const h = String(d.getHours()).padStart(2, "0");
  return { key: `${day}T${h}`, label: `${h}:00` };
}

function parseTurnRow(
  row: RawTurnRow,
  threadMetaById: ReadonlyMap<
    string,
    { title: string; provider: string; parentThreadId: string | null; defaultModel: string }
  >,
  subagentNodeIds: ReadonlySet<string>,
): ParsedTurnMetrics | null {
  const payload = safeJsonParse(row.payload_json);
  if (!payload) return null;

  const turnUsage =
    payload.turnTokenUsage && typeof payload.turnTokenUsage === "object"
      ? (payload.turnTokenUsage as Record<string, unknown>)
      : null;
  const tokenUsage =
    payload.tokenUsage && typeof payload.tokenUsage === "object"
      ? (payload.tokenUsage as Record<string, unknown>)
      : null;

  const usage = turnUsage ?? tokenUsage;
  if (!usage) return null;

  const rawInput = asNonNegativeInt(usage.inputTokens);
  const cachedInput = asNonNegativeInt(
    usage.cachedInputTokens ?? tokenUsage?.cachedInputTokens ?? 0,
  );
  const cacheCreation = asNonNegativeInt(
    usage.cacheCreationTokens ?? tokenUsage?.cacheCreationTokens ?? 0,
  );
  const uncachedInput =
    rawInput >= cachedInput ? rawInput - cachedInput : rawInput;
  const output = asNonNegativeInt(usage.outputTokens ?? tokenUsage?.outputTokens ?? 0);
  const reasoning = asNonNegativeInt(usage.reasoningTokens ?? tokenUsage?.reasoningTokens ?? 0);
  const total = Math.max(
    asNonNegativeInt(usage.totalTokens ?? tokenUsage?.totalTokens ?? 0),
    uncachedInput + cachedInput + cacheCreation + output,
  );

  if (total <= 0) return null;

  const contextUsed =
    asOptionalPositiveInt(tokenUsage?.usedTokens) ??
    asOptionalPositiveInt(tokenUsage?.totalTokens) ??
    (uncachedInput + cachedInput + cacheCreation > 0
      ? uncachedInput + cachedInput + cacheCreation
      : null);
  const contextMax =
    asOptionalPositiveInt(tokenUsage?.maxTokens) ??
    asOptionalPositiveInt(tokenUsage?.modelContextWindow) ??
    asOptionalPositiveInt(usage.modelContextWindow);

  const startedAtMs = row.started_at ? Date.parse(row.started_at) : Number.NaN;
  const completedAtMs = row.completed_at ? Date.parse(row.completed_at) : Number.NaN;
  const effectiveStartMs = Number.isFinite(startedAtMs)
    ? startedAtMs
    : Number.isFinite(completedAtMs)
      ? completedAtMs
      : Date.now();
  const durationMs =
    Number.isFinite(startedAtMs) &&
    Number.isFinite(completedAtMs) &&
    completedAtMs > startedAtMs
      ? completedAtMs - startedAtMs
      : null;

  const tokensPerSecond =
    output >= 12 && durationMs !== null && durationMs >= 200
      ? Math.round((output / (durationMs / 1000)) * 10) / 10
      : null;

  const threadMeta = threadMetaById.get(row.thread_id);
  const parentThreadId = threadMeta?.parentThreadId ?? null;
  const rootThreadId = parentThreadId ?? row.thread_id;
  const rootMeta = threadMetaById.get(rootThreadId);
  const isSubagent = parentThreadId !== null || subagentNodeIds.has(row.node_id);
  const subagentSourceKey = parentThreadId !== null
    ? `thread:${row.thread_id}`
    : subagentNodeIds.has(row.node_id)
      ? `node:${row.node_id}`
      : null;

  const modelFromPayload =
    typeof payload.model === "string" && payload.model.trim()
      ? payload.model.trim()
      : threadMeta?.defaultModel || "unknown";

  return {
    id: row.provider_turn_id,
    threadId: row.thread_id,
    rootThreadId,
    threadTitle: rootMeta?.title ?? threadMeta?.title ?? row.thread_id,
    isSubagent,
    subagentSourceKey,
    provider: threadMeta?.provider ?? "unknown",
    model: modelFromPayload,
    startedAtMs: effectiveStartMs,
    durationMs,
    uncachedInput,
    cachedInput,
    cacheCreation,
    output,
    reasoning,
    total,
    contextUsed,
    contextMax,
    cacheHitRate: computeCacheHitRate(cachedInput, uncachedInput, cacheCreation),
    tokensPerSecond,
  };
}

export const readOpticalTelemetrySnapshot = Effect.fn("readOpticalTelemetrySnapshot")(function* (
  options?: {
    readonly threadId?: string | null;
  },
) {
  const sql = yield* SqlClient.SqlClient;
  const nowMs = Date.now();
  const since371DaysIso = new Date(nowMs - 371 * 24 * 60 * 60 * 1000).toISOString();

  const [threadRows, nodeRows, turnRows] = yield* Effect.all([
    sql<RawThreadRow>`
      SELECT thread_id, title, default_provider, payload_json
      FROM orchestration_v2_projection_threads
      WHERE deleted_at IS NULL
    `.pipe(Effect.catch(() => Effect.succeed([] as ReadonlyArray<RawThreadRow>))),
    sql<RawNodeRow>`
      SELECT node_id, thread_id, parent_node_id, kind
      FROM orchestration_v2_projection_nodes
    `.pipe(Effect.catch(() => Effect.succeed([] as ReadonlyArray<RawNodeRow>))),
    sql<RawTurnRow>`
      SELECT provider_turn_id, thread_id, node_id, started_at, completed_at, payload_json
      FROM orchestration_v2_projection_provider_turns
      WHERE COALESCE(started_at, completed_at, '') >= ${since371DaysIso}
      ORDER BY COALESCE(started_at, completed_at, '') ASC
      LIMIT 15000
    `.pipe(Effect.catch(() => Effect.succeed([] as ReadonlyArray<RawTurnRow>))),
  ]);

  const threadMetaById = new Map<
    string,
    { title: string; provider: string; parentThreadId: string | null; defaultModel: string }
  >();
  for (const row of threadRows) {
    const payload = safeJsonParse(row.payload_json);
    const parentThreadId =
      typeof payload?.parentThreadId === "string" && payload.parentThreadId.trim()
        ? payload.parentThreadId.trim()
        : null;
    const modelSelection =
      payload?.modelSelection && typeof payload.modelSelection === "object"
        ? (payload.modelSelection as Record<string, unknown>)
        : null;
    const defaultModel =
      typeof modelSelection?.model === "string" && modelSelection.model.trim()
        ? modelSelection.model.trim()
        : row.default_provider;
    threadMetaById.set(row.thread_id, {
      title: row.title || row.thread_id,
      provider: row.default_provider || "unknown",
      parentThreadId,
      defaultModel,
    });
  }

  const subagentNodeIds = new Set<string>();
  for (const node of nodeRows) {
    if (
      node.parent_node_id !== null ||
      /subagent|child|delegate/i.test(node.kind)
    ) {
      subagentNodeIds.add(node.node_id);
    }
  }

  const parsedTurns: Array<ParsedTurnMetrics> = [];
  for (const row of turnRows) {
    const parsed = parseTurnRow(row, threadMetaById, subagentNodeIds);
    if (parsed) parsedTurns.push(parsed);
  }

  // Track per-thread cache anomaly history
  const prevRateByThread = new Map<string, number | null>();
  const anomalyByTurnId = new Map<string, CacheAnomalyKind>();
  let anomalyCount = 0;

  for (const turn of parsedTurns) {
    const prev = prevRateByThread.get(turn.threadId) ?? null;
    const anomaly = detectCacheAnomaly(prev, turn.cacheHitRate);
    anomalyByTurnId.set(turn.id, anomaly);
    if (anomaly === "dropped" || anomaly === "reset") anomalyCount += 1;
    if (turn.cacheHitRate !== null) prevRateByThread.set(turn.threadId, turn.cacheHitRate);
  }

  // Global aggregations
  let totalTokens = 0;
  let cachedInputTokens = 0;
  let uncachedInputTokens = 0;
  let cacheCreationTokens = 0;
  let outputTokens = 0;
  let mainTokens = 0;
  let subagentTokens = 0;
  let speedSum = 0;
  let speedCount = 0;
  let peakTokensPerSecond: number | null = null;

  const dayMap = new Map<
    string,
    { turns: number; totalTokens: number; cached: number; uncached: number; creation: number }
  >();
  const hourMap = new Map<
    string,
    { label: string; mainTokens: number; subagentTokens: number; cachedTokens: number; turns: number }
  >();
  const modelMap = new Map<
    string,
    {
      model: string;
      provider: string;
      turns: number;
      totalTokens: number;
      cached: number;
      uncached: number;
      creation: number;
      speedSum: number;
      speedCount: number;
      peakSpeed: number | null;
    }
  >();
  const rootThreadMap = new Map<
    string,
    {
      threadId: string;
      title: string;
      mainTokens: number;
      subagentTokens: number;
      cached: number;
      uncached: number;
      creation: number;
      turns: number;
    }
  >();

  // Pre-seed 24-hour buckets
  const nowHourStart = Math.floor(nowMs / 3_600_000) * 3_600_000;
  for (let i = 23; i >= 0; i -= 1) {
    const bucketMs = nowHourStart - i * 3_600_000;
    const { key, label } = formatHourKey(bucketMs);
    hourMap.set(key, { label, mainTokens: 0, subagentTokens: 0, cachedTokens: 0, turns: 0 });
  }

  for (const turn of parsedTurns) {
    totalTokens += turn.total;
    cachedInputTokens += turn.cachedInput;
    uncachedInputTokens += turn.uncachedInput;
    cacheCreationTokens += turn.cacheCreation;
    outputTokens += turn.output;
    if (turn.isSubagent) subagentTokens += turn.total;
    else mainTokens += turn.total;

    if (turn.tokensPerSecond !== null) {
      speedSum += turn.tokensPerSecond;
      speedCount += 1;
      if (peakTokensPerSecond === null || turn.tokensPerSecond > peakTokensPerSecond) {
        peakTokensPerSecond = turn.tokensPerSecond;
      }
    }

    const day = formatDayIso(turn.startedAtMs);
    const dayBucket = dayMap.get(day) ?? {
      turns: 0,
      totalTokens: 0,
      cached: 0,
      uncached: 0,
      creation: 0,
    };
    dayBucket.turns += 1;
    dayBucket.totalTokens += turn.total;
    dayBucket.cached += turn.cachedInput;
    dayBucket.uncached += turn.uncachedInput;
    dayBucket.creation += turn.cacheCreation;
    dayMap.set(day, dayBucket);

    const { key: hourKey } = formatHourKey(turn.startedAtMs);
    const hourBucket = hourMap.get(hourKey);
    if (hourBucket) {
      hourBucket.turns += 1;
      hourBucket.cachedTokens += turn.cachedInput;
      if (turn.isSubagent) hourBucket.subagentTokens += turn.total;
      else hourBucket.mainTokens += turn.total;
    }

    const modelKey = `${turn.provider}::${turn.model}`;
    const modelBucket = modelMap.get(modelKey) ?? {
      model: turn.model,
      provider: turn.provider,
      turns: 0,
      totalTokens: 0,
      cached: 0,
      uncached: 0,
      creation: 0,
      speedSum: 0,
      speedCount: 0,
      peakSpeed: null,
    };
    modelBucket.turns += 1;
    modelBucket.totalTokens += turn.total;
    modelBucket.cached += turn.cachedInput;
    modelBucket.uncached += turn.uncachedInput;
    modelBucket.creation += turn.cacheCreation;
    if (turn.tokensPerSecond !== null) {
      modelBucket.speedSum += turn.tokensPerSecond;
      modelBucket.speedCount += 1;
      if (modelBucket.peakSpeed === null || turn.tokensPerSecond > modelBucket.peakSpeed) {
        modelBucket.peakSpeed = turn.tokensPerSecond;
      }
    }
    modelMap.set(modelKey, modelBucket);

    const rootBucket = rootThreadMap.get(turn.rootThreadId) ?? {
      threadId: turn.rootThreadId,
      title: turn.threadTitle,
      mainTokens: 0,
      subagentTokens: 0,
      cached: 0,
      uncached: 0,
      creation: 0,
      turns: 0,
    };
    rootBucket.turns += 1;
    rootBucket.cached += turn.cachedInput;
    rootBucket.uncached += turn.uncachedInput;
    rootBucket.creation += turn.cacheCreation;
    if (turn.isSubagent) rootBucket.subagentTokens += turn.total;
    else rootBucket.mainTokens += turn.total;
    rootThreadMap.set(turn.rootThreadId, rootBucket);
  }

  // Build 53-week (371-day) gapless heatmap
  const heatmap53Weeks: Array<OpticalHeatmapDay> = [];
  const todayStart = new Date(nowMs);
  todayStart.setHours(0, 0, 0, 0);
  const todayMs = todayStart.getTime();
  for (let offset = 370; offset >= 0; offset -= 1) {
    const day = formatDayIso(todayMs - offset * 86_400_000);
    const b = dayMap.get(day);
    heatmap53Weeks.push({
      day,
      turns: b?.turns ?? 0,
      totalTokens: b?.totalTokens ?? 0,
      cachedTokens: b?.cached ?? 0,
      cacheHitRate: b ? computeCacheHitRate(b.cached, b.uncached, b.creation) : null,
    });
  }

  const hourly24h: Array<OpticalHourlyBucket> = [...hourMap.entries()].map(([hourKey, b]) => ({
    hourKey,
    hourLabel: b.label,
    mainTokens: b.mainTokens,
    subagentTokens: b.subagentTokens,
    cachedTokens: b.cachedTokens,
    turns: b.turns,
  }));

  const modelStats: Array<OpticalModelTelemetryStat> = [...modelMap.values()]
    .sort((a, b) => b.totalTokens - a.totalTokens)
    .slice(0, 20)
    .map((m) => ({
      model: m.model,
      provider: m.provider,
      turns: m.turns,
      totalTokens: m.totalTokens,
      cacheHitRate: computeCacheHitRate(m.cached, m.uncached, m.creation),
      avgTokensPerSecond:
        m.speedCount > 0 ? Math.round((m.speedSum / m.speedCount) * 10) / 10 : null,
      peakTokensPerSecond: m.peakSpeed,
    }));

  const subagentThreads: Array<OpticalSubagentThreadStat> = [...rootThreadMap.values()]
    .sort((a, b) => b.mainTokens + b.subagentTokens - (a.mainTokens + a.subagentTokens))
    .slice(0, 12)
    .map((t) => {
      const sum = t.mainTokens + t.subagentTokens;
      return {
        threadId: t.threadId,
        title: t.title,
        mainTokens: t.mainTokens,
        subagentTokens: t.subagentTokens,
        subagentShare: sum > 0 ? t.subagentTokens / sum : null,
        cacheHitRate: computeCacheHitRate(t.cached, t.uncached, t.creation),
        turns: t.turns,
      };
    });

  const recentTurns: Array<OpticalRecentTurnLog> = parsedTurns
    .slice(-40)
    .reverse()
    .map((turn) => ({
      id: turn.id,
      threadId: turn.threadId,
      threadTitle: turn.threadTitle,
      role: turn.isSubagent ? "subagent" : "main",
      model: turn.model,
      startedAtMs: turn.startedAtMs,
      inputTokens: turn.uncachedInput + turn.cachedInput,
      cachedInputTokens: turn.cachedInput,
      outputTokens: turn.output,
      cacheHitRate: turn.cacheHitRate,
      tokensPerSecond: turn.tokensPerSecond,
      anomaly: anomalyByTurnId.get(turn.id) ?? "unknown",
    }));

  // Per-thread telemetry (including its child subagent threads)
  let threadTelemetry: OpticalThreadTelemetry | null = null;
  const requestedThreadId = options?.threadId?.trim() || null;
  if (requestedThreadId) {
    const threadTurns = parsedTurns.filter(
      (t) => t.threadId === requestedThreadId || t.rootThreadId === requestedThreadId,
    );
    let tUncached = 0;
    let tCached = 0;
    let tCreation = 0;
    let tOutput = 0;
    let tReasoning = 0;
    let tTotal = 0;
    let tMainTokens = 0;
    let tSubTokens = 0;
    let tMainCached = 0;
    let tMainUncached = 0;
    let tMainCreation = 0;
    let tSubCached = 0;
    let tSubUncached = 0;
    let tSubCreation = 0;
    let tSpeedSum = 0;
    let tSpeedCount = 0;
    const subagentSources = new Set<string>();

    for (const turn of threadTurns) {
      tUncached += turn.uncachedInput;
      tCached += turn.cachedInput;
      tCreation += turn.cacheCreation;
      tOutput += turn.output;
      tReasoning += turn.reasoning;
      tTotal += turn.total;
      if (turn.isSubagent) {
        tSubTokens += turn.total;
        tSubCached += turn.cachedInput;
        tSubUncached += turn.uncachedInput;
        tSubCreation += turn.cacheCreation;
        if (turn.subagentSourceKey) subagentSources.add(turn.subagentSourceKey);
      } else {
        tMainTokens += turn.total;
        tMainCached += turn.cachedInput;
        tMainUncached += turn.uncachedInput;
        tMainCreation += turn.cacheCreation;
      }
      if (turn.tokensPerSecond !== null) {
        tSpeedSum += turn.tokensPerSecond;
        tSpeedCount += 1;
      }
    }

    const latestMainTurn =
      threadTurns.findLast((t) => !t.isSubagent) ?? threadTurns.at(-1) ?? null;
    const latestTurn = threadTurns.at(-1) ?? null;
    const usedTokens = latestMainTurn?.contextUsed ?? null;
    const maxTokens = latestMainTurn?.contextMax ?? null;
    const contextPercent =
      usedTokens !== null && maxTokens !== null && maxTokens > 0
        ? Math.min(100, Math.round((usedTokens / maxTokens) * 100))
        : null;
    const freeTokens =
      usedTokens !== null && maxTokens !== null ? Math.max(0, maxTokens - usedTokens) : null;

    threadTelemetry = {
      threadId: requestedThreadId,
      turnCount: threadTurns.length,
      cacheHitRate: computeCacheHitRate(tCached, tUncached, tCreation),
      latestTurnCacheHitRate: latestTurn?.cacheHitRate ?? null,
      cacheAnomaly: latestTurn ? (anomalyByTurnId.get(latestTurn.id) ?? "unknown") : "unknown",
      tokens: {
        uncachedInput: tUncached,
        cachedInput: tCached,
        cacheCreation: tCreation,
        output: tOutput,
        reasoning: tReasoning,
        total: tTotal,
      },
      subagentSplit: {
        mainTokens: tMainTokens,
        subagentTokens: tSubTokens,
        subagentShare: tMainTokens + tSubTokens > 0 ? tSubTokens / (tMainTokens + tSubTokens) : null,
        mainCacheHitRate: computeCacheHitRate(tMainCached, tMainUncached, tMainCreation),
        subagentCacheHitRate: computeCacheHitRate(tSubCached, tSubUncached, tSubCreation),
        subagentCount: subagentSources.size,
      },
      contextBreakdown: {
        usedTokens,
        maxTokens,
        percent: contextPercent,
        cachedTokens: latestMainTurn?.cachedInput ?? 0,
        uncachedInputTokens: latestMainTurn?.uncachedInput ?? 0,
        outputTokens: (latestMainTurn?.output ?? 0) + (latestMainTurn?.reasoning ?? 0),
        freeTokens,
      },
      throughput: {
        avgTokensPerSecond:
          tSpeedCount > 0 ? Math.round((tSpeedSum / tSpeedCount) * 10) / 10 : null,
        latestTokensPerSecond: latestTurn?.tokensPerSecond ?? null,
      },
    };
  }

  return {
    updatedAtMs: nowMs,
    thread: threadTelemetry,
    global: {
      totalTurns: parsedTurns.length,
      totalTokens,
      cachedInputTokens,
      uncachedInputTokens,
      cacheCreationTokens,
      outputTokens,
      overallCacheHitRate: computeCacheHitRate(
        cachedInputTokens,
        uncachedInputTokens,
        cacheCreationTokens,
      ),
      mainTokens,
      subagentTokens,
      subagentShare: mainTokens + subagentTokens > 0 ? subagentTokens / (mainTokens + subagentTokens) : null,
      anomalyCount,
      avgTokensPerSecond:
        speedCount > 0 ? Math.round((speedSum / speedCount) * 10) / 10 : null,
      peakTokensPerSecond,
      heatmap53Weeks,
      hourly24h,
      modelStats,
      subagentThreads,
      recentTurns,
    },
  } satisfies OpticalTelemetrySnapshot;
});
