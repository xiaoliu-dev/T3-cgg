import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import { RefreshCwIcon } from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";
import { localizeQuotaWindowLabel, useIsZhLocale } from "../../localCustomI18n";
import type { LocalComposerTurnSpeed } from "../chat/localComposerSpeed";
import type { LocalCcSwitchMetricsSnapshot } from "../chat/useLocalCcSwitchMetrics";
import { useOpticalTelemetry } from "./useOpticalTelemetry";

type PillKind = "token" | "cache" | "context" | "quota";

const HOVER_DELAY_MS = 220;
const WARM_SWITCH_MS = 350;
const LEAVE_DELAY_MS = 220;
const QUOTA_WIN_KEY = "t3-agy:optical-quota-window:v1";
const CAT_PALETTE = [
  "#60A5FA",
  "#34D399",
  "#C084FC",
  "#FBBF24",
  "#F472B6",
  "#38BDF8",
] as const;

export interface OpticalQuotaGroupView {
  readonly id: string;
  readonly label: string;
  readonly windows: ReadonlyArray<ServerProviderUsageWindow>;
}

function fmtTok(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(n));
}

function fmtEta(resetsAt: string | null | undefined, zh: boolean): string {
  if (!resetsAt) return "";
  const target = Date.parse(resetsAt);
  if (!Number.isFinite(target)) return "";
  const ms = target - Date.now();
  if (ms <= 0) return zh ? "即将刷新" : "Resetting";
  const secs = Math.max(1, Math.round(ms / 1000));
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (d > 0) return `${d}d${h}h`;
  if (h > 0) return `${h}h${m}m`;
  return `${Math.max(1, m)}m`;
}

function PillSvgIcon({ kind, className }: { readonly kind: PillKind; readonly className?: string }) {
  const cls = cn("size-[13px] shrink-0", className);
  if (kind === "token") {
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cls}>
        <path d="M9 1.8L3.6 9h4.1L7 14.2 12.4 7H8.3L9 1.8Z" />
      </svg>
    );
  }
  if (kind === "cache") {
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cls}>
        <ellipse cx="8" cy="4.1" rx="5" ry="2" />
        <path d="M3 4.1v7.8c0 1.4 10 1.4 10 0V4.1" />
        <path d="M3 8c0 1.4 10 1.4 10 0" />
      </svg>
    );
  }
  if (kind === "context") {
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cls}>
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 2.5V8l4.4 2.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cls}>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 4.6v3.5l2.4 1.5" />
    </svg>
  );
}

function readSavedQuotaWindowKey(): string | null {
  try {
    return window.localStorage.getItem(QUOTA_WIN_KEY);
  } catch {
    return null;
  }
}

function saveQuotaWindowKey(key: string): void {
  try {
    window.localStorage.setItem(QUOTA_WIN_KEY, key);
  } catch {}
}

/**
 * 4-item Prism Glass telemetry strip inside the composer footer:
 * 1. ⚡ Throughput (Token 与吞吐速率)
 * 2. 🗄 Cache hit & subagent split (缓存命中与子代理分摊)
 * 3. ◔ Context window breakdown (上下文窗口构成)
 * 4. ◔ 5h & weekly quota pools (五小时与周配额)
 */
function formatQuotaRowLabel(win: ServerProviderUsageWindow, zh: boolean): string {
  const id = win.id.toLowerCase();
  const label = win.label.toLowerCase();
  if (
    win.kind === "session" ||
    win.windowDurationMins === 300 ||
    id.includes("5h") ||
    label.includes("5-hour") ||
    label.includes("5h")
  ) {
    return zh ? "5 小时额度" : "5h Quota";
  }
  if (
    win.kind === "weekly" ||
    win.windowDurationMins === 10080 ||
    id.includes("weekly") ||
    id.includes("7d") ||
    label.includes("weekly")
  ) {
    return zh ? "7 天周额度" : "Weekly Quota";
  }
  return localizeQuotaWindowLabel(win.label, zh);
}

export const OpticalTelemetryBar = memo(function OpticalTelemetryBar({
  threadId,
  modelLabel,
  speed,
  ccSwitchMetrics,
  contextWindow,
  quotaGroups,
  defaultQuotaGroupId,
  quotaUnavailableMessage,
  isRefreshingQuota,
  onRefreshQuota,
  onCompact,
  onOpenLogs,
}: {
  readonly threadId: string | null;
  readonly modelLabel?: string | null;
  readonly speed: LocalComposerTurnSpeed | null;
  readonly ccSwitchMetrics?: LocalCcSwitchMetricsSnapshot | null;
  readonly contextWindow: ContextWindowSnapshot | null;
  readonly quotaGroups: ReadonlyArray<OpticalQuotaGroupView>;
  readonly defaultQuotaGroupId?: string | null;
  readonly quotaUnavailableMessage?: string | null;
  readonly isRefreshingQuota?: boolean;
  readonly onRefreshQuota?: () => void;
  readonly onCompact?: (() => void) | null;
  readonly onOpenLogs?: (() => void) | null;
}) {
  const zh = useIsZhLocale();
  const navigate = useNavigate();
  const { snapshot } = useOpticalTelemetry({ threadId, enabled: true, refreshIntervalMs: 12_000 });

  const [activeCard, setActiveCard] = useState<PillKind | null>(null);
  const [pinnedCard, setPinnedCard] = useState(false);
  const [cardPos, setCardPos] = useState<{ left: number; bottom: number } | null>(null);
  const [selectedQuotaGroupId, setSelectedQuotaGroupId] = useState<string>("");
  const [selectedQuotaWinId, setSelectedQuotaWinId] = useState<string | null>(() =>
    readSavedQuotaWindowKey(),
  );
  const [, setEtaTick] = useState(0);
  const autoRefreshedQuotaRef = useRef(false);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<PillKind, HTMLButtonElement | null>>({
    token: null,
    cache: null,
    context: null,
    quota: null,
  });
  const hoverTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const lastClosedAtRef = useRef<number>(0);

  const clearTimers = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const closeCard = useCallback(() => {
    clearTimers();
    setActiveCard((prev) => {
      if (prev) lastClosedAtRef.current = Date.now();
      return null;
    });
    setPinnedCard(false);
  }, [clearTimers]);

  const computeCardPos = useCallback((kind: PillKind) => {
    const anchor = pillRefs.current[kind] ?? stripRef.current;
    if (!anchor) return null;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const cardW = Math.min(340, vw - 24);
    const left = Math.max(
      12,
      Math.min(vw - cardW - 12, Math.round(rect.left + rect.width / 2 - cardW / 2)),
    );
    const bottom = Math.max(16, Math.round(vh - rect.top + 10));
    return { left, bottom };
  }, []);

  const openCard = useCallback(
    (kind: PillKind, pin: boolean) => {
      clearTimers();
      const pos = computeCardPos(kind);
      if (pos) setCardPos(pos);
      setActiveCard(kind);
      setPinnedCard(pin);
    },
    [clearTimers, computeCardPos],
  );

  const scheduleHoverOpen = useCallback(
    (kind: PillKind) => {
      if (pinnedCard) return;
      if (activeCard === kind) {
        if (leaveTimerRef.current !== null) {
          window.clearTimeout(leaveTimerRef.current);
          leaveTimerRef.current = null;
        }
        return;
      }
      clearTimers();
      const warm = activeCard !== null || Date.now() - lastClosedAtRef.current <= WARM_SWITCH_MS;
      if (warm) {
        openCard(kind, false);
        return;
      }
      hoverTimerRef.current = window.setTimeout(() => {
        hoverTimerRef.current = null;
        openCard(kind, false);
      }, HOVER_DELAY_MS);
    },
    [activeCard, pinnedCard, clearTimers, openCard],
  );

  const scheduleHoverClose = useCallback(() => {
    if (pinnedCard) return;
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      closeCard();
    }, LEAVE_DELAY_MS);
  }, [pinnedCard, closeCard]);

  // Dismiss card on outside click or Escape
  useEffect(() => {
    if (!activeCard) return undefined;
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (stripRef.current?.contains(target) || cardRef.current?.contains(target))) {
        return;
      }
      closeCard();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") closeCard();
    };
    const onResize = () => {
      const pos = computeCardPos(activeCard);
      if (pos) setCardPos(pos);
    };
    document.addEventListener("mousedown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
    };
  }, [activeCard, closeCard, computeCardPos]);

  // Keep quota countdown ETA fresh while quota card is open, and auto-refresh once if empty
  useEffect(() => {
    if (activeCard !== "quota") return undefined;
    if (quotaGroups.length === 0 && !autoRefreshedQuotaRef.current && onRefreshQuota) {
      autoRefreshedQuotaRef.current = true;
      onRefreshQuota();
    }
    const timer = window.setInterval(() => setEtaTick((t) => t + 1), 30_000);
    return () => window.clearInterval(timer);
  }, [activeCard, quotaGroups.length, onRefreshQuota]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // --- Merge real telemetry from all available sources ---
  const threadMetrics = snapshot?.thread ?? null;
  const globalMetrics = snapshot?.global ?? null;
  const ccLatest = ccSwitchMetrics?.available ? ccSwitchMetrics.latest : null;
  const ccToday = ccSwitchMetrics?.available ? ccSwitchMetrics.today : null;

  // 1. Token & Throughput (prefer live current-session metrics before external CC Switch fallback)
  const latestTps =
    speed?.tokensPerSecond ??
    threadMetrics?.throughput.latestTokensPerSecond ??
    ccLatest?.tokensPerSecond ??
    ccLatest?.fallbackSpeedTokPerSec ??
    null;
  const avgTps =
    speed?.tokensPerSecond ??
    threadMetrics?.throughput.avgTokensPerSecond ??
    ccToday?.avgTokensPerSecond ??
    globalMetrics?.avgTokensPerSecond ??
    latestTps;
  const displayTps = avgTps ?? latestTps;

  const ttftMs =
    speed?.ttftMs ??
    ccLatest?.firstTokenMs ??
    ccLatest?.fallbackFirstTokenMs ??
    ccToday?.avgFirstTokenMs ??
    null;
  const ttftStr =
    ttftMs !== null && Number.isFinite(ttftMs)
      ? `${(ttftMs / 1000).toFixed(2)}s`
      : "—";

  const sessionTotalTokens =
    threadMetrics && threadMetrics.tokens.total > 0
      ? threadMetrics.tokens.total
      : (ccToday?.totalTokens ?? (speed?.inputTokens ?? 0) + (speed?.outputTokens ?? 0));

  const tokenPillText =
    displayTps !== null && displayTps > 0
      ? `${Math.round(displayTps)}/s`
      : sessionTotalTokens > 0
        ? fmtTok(sessionTotalTokens)
        : "--/s";

  // 2. Cache hit & subagent split
  const cacheHitFraction =
    threadMetrics?.latestTurnCacheHitRate ??
    threadMetrics?.cacheHitRate ??
    ccLatest?.cacheHitRate ??
    ccToday?.cacheHitRate ??
    globalMetrics?.overallCacheHitRate ??
    null;
  const cacheHitPct =
    cacheHitFraction !== null && Number.isFinite(cacheHitFraction)
      ? Math.max(0, Math.min(100, cacheHitFraction <= 1 ? cacheHitFraction * 100 : cacheHitFraction))
      : null;

  const cacheReadTokens =
    threadMetrics && threadMetrics.tokens.cachedInput > 0
      ? threadMetrics.tokens.cachedInput
      : (ccLatest?.cacheReadTokens ?? globalMetrics?.cachedInputTokens ?? 0);
  const uncachedInputTokens =
    threadMetrics && threadMetrics.tokens.uncachedInput > 0
      ? threadMetrics.tokens.uncachedInput
      : (ccLatest?.newInputTokens ?? globalMetrics?.uncachedInputTokens ?? 0);
  const subagentSplit = threadMetrics?.subagentSplit ?? null;

  const cachePillText = cacheHitPct !== null ? `${Math.round(cacheHitPct)}%` : "—";

  // 3. Context Window
  const contextUsed =
    contextWindow?.usedTokens ?? threadMetrics?.contextBreakdown.usedTokens ?? 0;
  const contextMax =
    contextWindow?.maxTokens ?? threadMetrics?.contextBreakdown.maxTokens ?? 200_000;
  const contextPct =
    contextMax > 0
      ? Math.min(100, Math.max(0, Math.round((contextUsed / contextMax) * 100)))
      : (threadMetrics?.contextBreakdown.percent ?? 0);
  const contextFree = Math.max(0, contextMax - contextUsed);
  const contextPillText =
    contextUsed > 0 || contextWindow !== null ? `${contextPct}%` : "—";

  const ctxCached = threadMetrics?.contextBreakdown.cachedTokens ?? 0;
  const ctxUncached = threadMetrics?.contextBreakdown.uncachedInputTokens ?? 0;
  const ctxOutput = threadMetrics?.contextBreakdown.outputTokens ?? 0;
  const ctxBreakdownSum = ctxCached + ctxUncached + ctxOutput;
  // Multi-step agent turns record cumulative turnTokenUsage across internal calls, which can be
  // several times larger than the live context window; only show the split when totals align.
  const ctxHasBreakdown =
    ctxBreakdownSum > 0 &&
    (contextUsed <= 0 ||
      (ctxBreakdownSum >= contextUsed * 0.5 && ctxBreakdownSum <= contextUsed * 1.15));
  const ctxCategories = ctxHasBreakdown
    ? [
        { label: zh ? "缓存上下文" : "Cached context", tokens: ctxCached },
        { label: zh ? "新增输入" : "New input", tokens: ctxUncached },
        { label: zh ? "模型输出" : "Model output", tokens: ctxOutput },
      ].filter((item) => item.tokens > 0)
    : [{ label: zh ? "上下文已用" : "Context used", tokens: contextUsed }];

  // 4. Quota Pools (group switcher + selectable window row)
  const activeQuotaGroup =
    quotaGroups.find((g) => g.id === selectedQuotaGroupId) ??
    (defaultQuotaGroupId ? quotaGroups.find((g) => g.id === defaultQuotaGroupId) : undefined) ??
    quotaGroups[0] ??
    null;
  const activeGroupWindows = activeQuotaGroup?.windows ?? [];
  const chosenWindow =
    activeGroupWindows.find((w) => w.id === selectedQuotaWinId) ??
    (selectedQuotaWinId === "weekly"
      ? activeGroupWindows.find((w) => w.kind === "weekly")
      : selectedQuotaWinId === "5h"
        ? activeGroupWindows.find((w) => w.kind === "session")
        : undefined) ??
    activeGroupWindows[0] ??
    null;
  const quotaRemPct = chosenWindow ? remainingPercent(chosenWindow) : null;
  const quotaPillText = quotaRemPct !== null ? `${quotaRemPct}%` : "—";

  const openDashboard = () => {
    closeCard();
    void navigate({ to: "/usage" });
  };

  const handleOpenAnomalies = () => {
    closeCard();
    if (onOpenLogs) {
      onOpenLogs();
    } else {
      void navigate({ to: "/usage" });
    }
  };

  const renderCardContent = (kind: PillKind) => {
    if (kind === "token") {
      const badgeLabel = modelLabel || ccLatest?.model || "—";
      return (
        <>
          <div className="opt-card-hd">
            <span className="opt-card-title">
              <PillSvgIcon kind="token" className="text-(--opt-c-token)" />
              <span>{zh ? "Token 与吞吐速率" : "Tokens & Throughput"}</span>
            </span>
            <span className="opt-card-badge" title={badgeLabel}>
              {badgeLabel}
            </span>
          </div>

          <div className="opt-hero">
            <div className="opt-hero-main">
              <span className="opt-hero-val">
                {displayTps !== null && displayTps > 0
                  ? displayTps.toFixed(1)
                  : fmtTok(sessionTotalTokens)}
              </span>
              <span className="opt-hero-unit">
                {displayTps !== null && displayTps > 0 ? "tok/s" : "tokens"}
              </span>
            </div>
            <div className="opt-hero-side">
              <span>{zh ? "本会话总计" : "Session Total"}</span>
              <strong>{fmtTok(sessionTotalTokens)}</strong>
            </div>
          </div>

          <div className="opt-stat-pills">
            <div className="opt-stat-box">
              <span className="opt-stat-lbl">{zh ? "最近速率" : "Latest Rate"}</span>
              <span className="opt-stat-num">
                {latestTps !== null && latestTps > 0 ? `${latestTps.toFixed(1)} tok/s` : "—"}
              </span>
            </div>
            <div className="opt-stat-box">
              <span className="opt-stat-lbl">{zh ? "首字延迟" : "TTFT"}</span>
              <span className="opt-stat-num">{ttftStr}</span>
            </div>
          </div>

          <div className="opt-card-actions">
            <button type="button" className="opt-act-btn" onClick={openDashboard}>
              {zh ? "全屏统计大盘" : "Full Dashboard"}
            </button>
          </div>
        </>
      );
    }

    if (kind === "cache") {
      const tone =
        cacheHitPct === null
          ? undefined
          : cacheHitPct >= 60
            ? "ok"
            : cacheHitPct >= 25
              ? "warn"
              : "err";
      const toneText =
        cacheHitPct === null
          ? "—"
          : cacheHitPct >= 60
            ? zh
              ? "充裕"
              : "Healthy"
            : cacheHitPct >= 25
              ? zh
                ? "偏紧"
                : "Tight"
              : zh
                ? "偏低"
                : "Low";
      const hitBarPct = cacheHitPct ?? 0;

      return (
        <>
          <div className="opt-card-hd">
            <span className="opt-card-title">
              <PillSvgIcon kind="cache" className="text-(--opt-c-cache)" />
              <span>{zh ? "缓存命中与子代理分摊" : "Cache Hit & Subagent Split"}</span>
            </span>
            <span className="opt-card-badge" data-tone={tone}>
              {toneText}
            </span>
          </div>

          <div className="opt-hero">
            <div className="opt-hero-main">
              <span className="opt-hero-val">
                {cacheHitPct !== null ? `${cacheHitPct.toFixed(1)}%` : "—"}
              </span>
              <span className="opt-hero-unit">{zh ? "缓存命中率" : "Cache Hit Rate"}</span>
            </div>
            <div className="opt-hero-side">
              <span>{zh ? "缓存读取" : "Cache Read"}</span>
              <strong>{fmtTok(cacheReadTokens)}</strong>
            </div>
          </div>

          <div className="opt-bar-track">
            <div
              className="opt-bar-seg"
              style={{ width: `${hitBarPct}%`, background: "var(--opt-c-cache)" }}
            />
            <div
              className="opt-bar-seg"
              style={{
                width: `${Math.max(0, 100 - hitBarPct)}%`,
                background: "rgba(148, 163, 184, 0.34)",
              }}
            />
          </div>

          <div className="opt-kv-grid">
            <span className="opt-kv-k">{zh ? "缓存读取" : "Cache Read"}</span>
            <span className="opt-kv-v">{fmtTok(cacheReadTokens)}</span>
            <span className="opt-kv-k">{zh ? "未缓存输入" : "Uncached Input"}</span>
            <span className="opt-kv-v">{fmtTok(uncachedInputTokens)}</span>
            {subagentSplit && subagentSplit.subagentCount > 0 ? (
              <>
                <span className="opt-kv-k">{zh ? "主会话 / 子代理" : "Main / Subagents"}</span>
                <span className="opt-kv-v">
                  {fmtTok(subagentSplit.mainTokens)} / {fmtTok(subagentSplit.subagentTokens)} (
                  {subagentSplit.subagentCount})
                </span>
              </>
            ) : null}
          </div>

          <div className="opt-card-actions">
            <button type="button" className="opt-act-btn" onClick={handleOpenAnomalies}>
              {zh ? "缓存异常日志" : "Cache Anomaly Logs"}
            </button>
          </div>
        </>
      );
    }

    if (kind === "context") {
      const tone = contextPct >= 85 ? "err" : contextPct >= 70 ? "warn" : "ok";
      const safeMax = Math.max(1, contextMax);

      return (
        <>
          <div className="opt-card-hd">
            <span className="opt-card-title">
              <PillSvgIcon kind="context" className="text-(--opt-c-context)" />
              <span>{zh ? "上下文窗口构成" : "Context Window Breakdown"}</span>
            </span>
            <span className="opt-card-badge" data-tone={tone}>
              {contextPct}%
            </span>
          </div>

          <div className="opt-hero">
            <div className="opt-hero-main">
              <span className="opt-hero-val">{contextPct}%</span>
              <span className="opt-hero-unit">
                {fmtTok(contextUsed)} / {fmtTok(contextMax)}
              </span>
            </div>
            <div className="opt-hero-side">
              <span>{zh ? "剩余空间" : "Remaining"}</span>
              <strong>{fmtTok(contextFree)}</strong>
            </div>
          </div>

          <div className="opt-bar-track">
            {ctxCategories.map((cat, idx) => (
              <div
                key={cat.label}
                className="opt-bar-seg"
                style={{
                  width: `${Math.max(0, Math.min(100, (cat.tokens / safeMax) * 100)).toFixed(2)}%`,
                  background: CAT_PALETTE[idx % CAT_PALETTE.length],
                }}
              />
            ))}
          </div>

          <div className="opt-cat-list">
            {ctxCategories.map((cat, idx) => (
              <div key={cat.label} className="opt-cat-row">
                <span className="opt-cat-left">
                  <span
                    className="opt-cat-dot"
                    style={{ background: CAT_PALETTE[idx % CAT_PALETTE.length] }}
                  />
                  <span>{cat.label}</span>
                </span>
                <span className="opt-kv-v">{fmtTok(cat.tokens)}</span>
              </div>
            ))}
          </div>

          <div className="opt-card-actions">
            {contextPct >= 80 && onCompact ? (
              <button
                type="button"
                className="opt-act-btn"
                onClick={() => {
                  closeCard();
                  onCompact();
                }}
              >
                {zh ? "填入 /compact" : "Run /compact"}
              </button>
            ) : null}
            <button type="button" className="opt-act-btn" onClick={openDashboard}>
              {zh ? "全屏统计大盘" : "Full Dashboard"}
            </button>
          </div>
        </>
      );
    }

    // kind === "quota"
    const tone =
      quotaRemPct === null
        ? undefined
        : quotaRemPct <= 15
          ? "err"
          : quotaRemPct <= 35
            ? "warn"
            : "ok";
    const toneText =
      quotaRemPct === null
        ? "—"
        : quotaRemPct <= 15
          ? zh
            ? "偏低"
            : "Low"
          : quotaRemPct <= 35
            ? zh
              ? "偏紧"
              : "Tight"
            : zh
              ? "充裕"
              : "Healthy";

    return (
      <>
        <div className="opt-card-hd">
          <span className="opt-card-title">
            <PillSvgIcon kind="quota" className="text-(--opt-c-quota)" />
            <span>{zh ? "五小时与周配额" : "5-Hour & Weekly Quota"}</span>
          </span>
          <div className="flex items-center gap-1.5">
            {onRefreshQuota ? (
              <button
                type="button"
                disabled={isRefreshingQuota}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onRefreshQuota();
                }}
                title={zh ? "刷新配额" : "Refresh quota"}
                className="inline-flex size-5 cursor-pointer items-center justify-center rounded-md text-(--opt-muted) hover:bg-(--opt-pill-hv) hover:text-(--opt-fg) disabled:opacity-50"
              >
                <RefreshCwIcon
                  aria-hidden="true"
                  className={cn("size-3", isRefreshingQuota && "animate-spin")}
                />
              </button>
            ) : null}
            <span className="opt-card-badge" data-tone={tone}>
              {toneText}
            </span>
          </div>
        </div>

        {quotaGroups.length > 1 ? (
          <div className="opt-tabs">
            {quotaGroups.map((grp) => (
              <button
                key={grp.id}
                type="button"
                className="opt-tab-btn"
                aria-pressed={grp.id === activeQuotaGroup?.id}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setSelectedQuotaGroupId(grp.id);
                }}
              >
                {grp.label}
              </button>
            ))}
          </div>
        ) : null}

        {activeGroupWindows.length > 0 ? (
          activeGroupWindows.map((win) => {
            const rem = remainingPercent(win);
            const eta = fmtEta(win.resetsAt, zh);
            const isSelected = chosenWindow?.id === win.id;
            const winLabel = formatQuotaRowLabel(win, zh);
            const barColor =
              rem <= 15 ? "#EF4444" : rem <= 35 ? "#F59E0B" : "var(--opt-c-quota)";
            return (
              <button
                key={win.id}
                type="button"
                className="opt-q-row"
                aria-pressed={isSelected}
                onClick={(ev) => {
                  ev.stopPropagation();
                  const prefKey = win.kind === "weekly" ? "weekly" : win.kind === "session" ? "5h" : win.id;
                  setSelectedQuotaWinId(prefKey);
                  saveQuotaWindowKey(prefKey);
                }}
              >
                <div className="opt-q-meta">
                  <span className="opt-q-lbl">
                    <span className="opt-q-dot" />
                    <span className="opt-kv-k">{winLabel}</span>
                  </span>
                  <span className="opt-kv-v">
                    {rem}%{eta ? ` · ${eta}` : ""}
                  </span>
                </div>
                <div className="opt-bar-track">
                  <div
                    className="opt-bar-seg"
                    style={{ width: `${rem}%`, background: barColor }}
                  />
                </div>
              </button>
            );
          })
        ) : (
          <div className="space-y-2 py-2 text-center text-[11.5px] text-(--opt-muted)">
            <div>
              {quotaUnavailableMessage ||
                (zh
                  ? "暂未获取到配额数据，点击下方刷新或检查账号登录状态"
                  : "No quota data yet. Refresh or check provider sign-in.")}
            </div>
            {onRefreshQuota ? (
              <button
                type="button"
                disabled={isRefreshingQuota}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onRefreshQuota();
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-(--opt-bd) bg-(--opt-pill-bg) px-2.5 py-1 text-[11px] font-medium text-(--opt-fg) hover:bg-(--opt-pill-hv) disabled:opacity-50"
              >
                <RefreshCwIcon
                  aria-hidden="true"
                  className={cn("size-3", isRefreshingQuota && "animate-spin")}
                />
                <span>{zh ? "立即刷新配额" : "Refresh Quota"}</span>
              </button>
            ) : null}
          </div>
        )}

        <div className="opt-card-actions">
          <button type="button" className="opt-act-btn" onClick={openDashboard}>
            {zh ? "全屏统计大盘" : "Full Dashboard"}
          </button>
        </div>
      </>
    );
  };

  const pillDefs: ReadonlyArray<{
    readonly kind: PillKind;
    readonly text: string;
    readonly label: string;
  }> = [
    {
      kind: "token",
      text: tokenPillText,
      label: zh ? `吞吐速率 ${tokenPillText}` : `Throughput ${tokenPillText}`,
    },
    {
      kind: "cache",
      text: cachePillText,
      label: zh ? `缓存命中率 ${cachePillText}` : `Cache hit rate ${cachePillText}`,
    },
    {
      kind: "context",
      text: contextPillText,
      label: zh ? `上下文占用 ${contextPillText}` : `Context window ${contextPillText}`,
    },
    {
      kind: "quota",
      text: quotaPillText,
      label: zh ? `剩余额度 ${quotaPillText}` : `Remaining quota ${quotaPillText}`,
    },
  ];

  const ctxDeg = Math.round((contextPct / 100) * 360);

  return (
    <div ref={stripRef} data-optical-telemetry-bar="true" className="opt-strip">
      {pillDefs.map((p) => (
        <button
          key={p.kind}
          ref={(el) => {
            pillRefs.current[p.kind] = el;
          }}
          type="button"
          className="opt-pill"
          data-pill={p.kind}
          aria-expanded={activeCard === p.kind}
          aria-label={p.label}
          onPointerEnter={() => scheduleHoverOpen(p.kind)}
          onPointerLeave={scheduleHoverClose}
          onClick={(ev) => {
            ev.stopPropagation();
            if (activeCard === p.kind && pinnedCard) {
              closeCard();
            } else {
              openCard(p.kind, true);
            }
          }}
        >
          {p.kind === "context" ? (
            <span
              className="opt-ctx-ring"
              style={{ "--ctx-deg": `${ctxDeg}deg` } as CSSProperties}
              aria-hidden="true"
            />
          ) : (
            <PillSvgIcon kind={p.kind} />
          )}
          <span>{p.text}</span>
        </button>
      ))}

      {activeCard && cardPos && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={cardRef}
              className="opt-card"
              data-card-kind={activeCard}
              style={{ left: `${cardPos.left}px`, bottom: `${cardPos.bottom}px` }}
              onPointerEnter={() => {
                if (leaveTimerRef.current !== null) {
                  window.clearTimeout(leaveTimerRef.current);
                  leaveTimerRef.current = null;
                }
              }}
              onPointerLeave={scheduleHoverClose}
            >
              {renderCardContent(activeCard)}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
});
