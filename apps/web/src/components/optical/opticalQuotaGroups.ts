import type {
  ServerProvider,
  ServerProviderUsageWindow,
  UsageLimitSourceSnapshots,
} from "@t3tools/contracts";
import type { OpticalQuotaGroupView } from "./OpticalTelemetryBar";

function isAntigravityLike(provider: ServerProvider): boolean {
  if (provider.driver === "antigravity") return true;
  if (provider.driver === "acpRegistry") {
    const id = provider.instanceId.toLowerCase();
    const name = (provider.displayName ?? "").toLowerCase();
    return id.includes("agy") || id.includes("antigravity") || name.includes("antigravity");
  }
  return false;
}

function windowRank(win: ServerProviderUsageWindow): number {
  const id = win.id.toLowerCase();
  const label = win.label.toLowerCase();
  if (win.kind === "session" || win.windowDurationMins === 300 || id.includes("5h") || label.includes("5-hour") || label.includes("5h")) {
    return 0;
  }
  if (win.kind === "weekly" || win.windowDurationMins === 10080 || id.includes("weekly") || id.includes("7d") || label.includes("weekly")) {
    return 1;
  }
  return 2;
}

function sortWindows(windows: readonly ServerProviderUsageWindow[]): ServerProviderUsageWindow[] {
  return [...windows].sort((a, b) => windowRank(a) - windowRank(b));
}

function dedupeWindows(windows: readonly ServerProviderUsageWindow[]): ServerProviderUsageWindow[] {
  const map = new Map<string, ServerProviderUsageWindow>();
  for (const w of windows) {
    const existing = map.get(w.id);
    if (!existing || w.usedPercent > existing.usedPercent) {
      map.set(w.id, w);
    }
  }
  return sortWindows([...map.values()]);
}

function splitAntigravityWindows(
  windows: readonly ServerProviderUsageWindow[],
): {
  readonly gemini: ServerProviderUsageWindow[];
  readonly geminiCarbon: ServerProviderUsageWindow[];
  readonly geminiArgon: ServerProviderUsageWindow[];
  readonly thirdParty: ServerProviderUsageWindow[];
} {
  const gemini: ServerProviderUsageWindow[] = [];
  const geminiCarbon: ServerProviderUsageWindow[] = [];
  const geminiArgon: ServerProviderUsageWindow[] = [];
  const thirdParty: ServerProviderUsageWindow[] = [];

  for (const w of windows) {
    const id = w.id.toLowerCase();
    const label = w.label.toLowerCase();
    if (id.startsWith("gemini-carbon") || label.includes("carbon")) {
      geminiCarbon.push(w);
    } else if (id.startsWith("gemini-argon") || label.includes("argon")) {
      geminiArgon.push(w);
    } else if (id.startsWith("gemini") || label.includes("gemini")) {
      gemini.push(w);
    } else if (
      id.startsWith("3p") ||
      id.startsWith("claude") ||
      id.startsWith("gpt") ||
      label.includes("claude") ||
      label.includes("gpt")
    ) {
      thirdParty.push(w);
    } else {
      gemini.push(w);
    }
  }

  return {
    gemini: dedupeWindows(gemini),
    geminiCarbon: dedupeWindows(geminiCarbon),
    geminiArgon: dedupeWindows(geminiArgon),
    thirdParty: dedupeWindows(thirdParty),
  };
}

export interface ResolvedOpticalQuota {
  readonly groups: ReadonlyArray<OpticalQuotaGroupView>;
  readonly defaultGroupId: string | null;
  readonly unavailableMessage: string | null;
}

/**
 * Collects quota pools from the selected provider, sibling enabled providers, and CLI Proxy /
 * usageLimitSources hubs, grouping Antigravity pools cleanly into "Gemini Models" and
 * "Claude and GPT models" tabs (plus Codex / Claude / Cursor pools when available).
 */
export function resolveOpticalQuotaGroups(input: {
  readonly providers: readonly ServerProvider[];
  readonly selectedProvider: ServerProvider | null;
  readonly usageLimitSources?: UsageLimitSourceSnapshots | undefined;
  readonly model: string | null;
}): ResolvedOpticalQuota {
  const { providers, selectedProvider, usageLimitSources, model } = input;

  // Order candidate providers so the selected provider's readings always come first.
  const orderedProviders: ServerProvider[] = [];
  const seenProviderIds = new Set<string>();
  if (selectedProvider?.enabled) {
    orderedProviders.push(selectedProvider);
    seenProviderIds.add(selectedProvider.instanceId);
  }
  for (const p of providers) {
    if (!p.enabled || seenProviderIds.has(p.instanceId)) continue;
    orderedProviders.push(p);
    seenProviderIds.add(p.instanceId);
  }

  const agWindows: ServerProviderUsageWindow[] = [];
  const otherGroups: OpticalQuotaGroupView[] = [];
  let unavailableMessage: string | null = null;

  for (const provider of orderedProviders) {
    const limits = provider.usageLimits;
    if (!limits) continue;
    if (limits.unavailable || limits.windows.length === 0) {
      if (!unavailableMessage && limits.unavailable?.message && provider === selectedProvider) {
        unavailableMessage = limits.unavailable.message;
      }
      continue;
    }

    if (isAntigravityLike(provider)) {
      if (agWindows.length === 0) {
        agWindows.push(...limits.windows);
      }
    } else if (provider.driver === "codex") {
      if (!otherGroups.some((g) => g.id === "codex")) {
        otherGroups.push({
          id: "codex",
          label: "Codex (GPT)",
          windows: dedupeWindows(limits.windows),
        });
      }
    } else if (provider.driver === "claudeAgent") {
      if (!otherGroups.some((g) => g.id === "claude")) {
        otherGroups.push({
          id: "claude",
          label: "Claude",
          windows: dedupeWindows(limits.windows),
        });
      }
    } else {
      const label = provider.displayName?.trim() || String(provider.driver);
      if (!otherGroups.some((g) => g.id === provider.instanceId)) {
        otherGroups.push({
          id: provider.instanceId,
          label,
          windows: dedupeWindows(limits.windows),
        });
      }
    }
  }

  // Fallback / supplement from configured usageLimitSources (CLI Proxy / Antigravity Hubs).
  if (usageLimitSources && usageLimitSources.length > 0) {
    for (const source of usageLimitSources) {
      for (const account of source.accounts) {
        const limits = account.usageLimits;
        if (limits.unavailable || limits.windows.length === 0) continue;
        if (account.driver === "antigravity" && agWindows.length === 0) {
          agWindows.push(...limits.windows);
        } else if (account.driver === "codex" && !otherGroups.some((g) => g.id === "codex")) {
          otherGroups.push({
            id: "codex",
            label: "Codex (GPT)",
            windows: dedupeWindows(limits.windows),
          });
        } else if (
          account.driver === "claudeAgent" &&
          !otherGroups.some((g) => g.id === "claude")
        ) {
          otherGroups.push({
            id: "claude",
            label: "Claude",
            windows: dedupeWindows(limits.windows),
          });
        }
      }
    }
  }

  const groups: OpticalQuotaGroupView[] = [];
  if (agWindows.length > 0) {
    const split = splitAntigravityWindows(agWindows);
    const primaryGemini =
      split.gemini.length > 0
        ? split.gemini
        : split.geminiCarbon.length > 0
          ? split.geminiCarbon
          : split.geminiArgon;
    if (primaryGemini.length > 0) {
      groups.push({
        id: "ag-gemini",
        label: "Gemini Models",
        windows: primaryGemini,
      });
    }
    if (split.gemini.length > 0 && split.geminiCarbon.length > 0) {
      groups.push({
        id: "ag-gemini-carbon",
        label: "Gemini Carbon",
        windows: split.geminiCarbon,
      });
    }
    if (split.gemini.length > 0 && split.geminiArgon.length > 0) {
      groups.push({
        id: "ag-gemini-argon",
        label: "Gemini Argon",
        windows: split.geminiArgon,
      });
    }
    if (split.thirdParty.length > 0) {
      groups.push({
        id: "ag-3p",
        label: "Claude and GPT models",
        windows: split.thirdParty,
      });
    }
  }

  for (const g of otherGroups) {
    groups.push(g);
  }

  // Pick the most relevant default tab for the active model/provider.
  const lowerModel = (model ?? "").toLowerCase();
  let defaultGroupId: string | null = groups[0]?.id ?? null;
  if (selectedProvider?.driver === "codex" && groups.some((g) => g.id === "codex")) {
    defaultGroupId = "codex";
  } else if (selectedProvider?.driver === "claudeAgent" && groups.some((g) => g.id === "claude")) {
    defaultGroupId = "claude";
  } else if (
    (lowerModel.includes("claude") || lowerModel.includes("gpt") || lowerModel.includes("o3") || lowerModel.includes("o4")) &&
    groups.some((g) => g.id === "ag-3p")
  ) {
    defaultGroupId = "ag-3p";
  } else if (lowerModel.includes("carbon") && groups.some((g) => g.id === "ag-gemini-carbon")) {
    defaultGroupId = "ag-gemini-carbon";
  } else if (lowerModel.includes("argon") && groups.some((g) => g.id === "ag-gemini-argon")) {
    defaultGroupId = "ag-gemini-argon";
  } else if (groups.some((g) => g.id === "ag-gemini")) {
    defaultGroupId = "ag-gemini";
  }

  return {
    groups,
    defaultGroupId,
    unavailableMessage: groups.length === 0 ? unavailableMessage : null,
  };
}
