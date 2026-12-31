import { ProviderDriverKind, type ServerProvider } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { resolveOpticalQuotaGroups } from "./opticalQuotaGroups";

function makeProvider(overrides: Partial<ServerProvider>): ServerProvider {
  return {
    instanceId: "antigravity" as ServerProvider["instanceId"],
    driver: ProviderDriverKind.make("antigravity"),
    displayName: "Antigravity",
    enabled: true,
    installed: true,
    version: "1.0.0",
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-12-31T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
    ...overrides,
  };
}

describe("resolveOpticalQuotaGroups", () => {
  it("splits Antigravity windows into Gemini Models and Claude and GPT models tabs", () => {
    const ag = makeProvider({
      usageLimits: {
        checkedAt: "2026-12-31T00:00:00.000Z",
        windows: [
          {
            id: "gemini-weekly",
            kind: "weekly",
            label: "Gemini · Weekly",
            usedPercent: 38,
            resetsAt: "2026-12-31T08:00:00.000Z",
            windowDurationMins: 10080,
          },
          {
            id: "gemini-5h",
            kind: "session",
            label: "Gemini · 5-hour",
            usedPercent: 14,
            resetsAt: "2026-12-31T04:24:00.000Z",
            windowDurationMins: 300,
          },
          {
            id: "3p-5h",
            kind: "session",
            label: "Claude & GPT · 5-hour",
            usedPercent: 20,
            resetsAt: "2026-12-31T05:00:00.000Z",
            windowDurationMins: 300,
          },
          {
            id: "3p-weekly",
            kind: "weekly",
            label: "Claude & GPT · Weekly",
            usedPercent: 45,
            resetsAt: "2027-01-04T00:00:00.000Z",
            windowDurationMins: 10080,
          },
        ],
      },
    });

    const result = resolveOpticalQuotaGroups({
      providers: [ag],
      selectedProvider: ag,
      model: "gemini-4-neon",
    });

    expect(result.groups.map((g) => g.label)).toEqual([
      "Gemini Models",
      "Claude and GPT models",
    ]);
    expect(result.defaultGroupId).toBe("ag-gemini");
    // 5h session window is sorted before weekly window
    expect(result.groups[0]!.windows.map((w) => w.id)).toEqual(["gemini-5h", "gemini-weekly"]);
    expect(result.groups[1]!.windows.map((w) => w.id)).toEqual(["3p-5h", "3p-weekly"]);
  });

  it("falls back to sibling enabled providers when selected provider has no quota windows", () => {
    const customAcp = makeProvider({
      instanceId: "acpRegistry_custom" as ServerProvider["instanceId"],
      driver: ProviderDriverKind.make("acpRegistry"),
      displayName: "A大",
      usageLimits: undefined,
    });
    const nativeAg = makeProvider({
      instanceId: "antigravity" as ServerProvider["instanceId"],
      driver: ProviderDriverKind.make("antigravity"),
      usageLimits: {
        checkedAt: "2026-12-31T00:00:00.000Z",
        windows: [
          {
            id: "gemini-5h",
            kind: "session",
            label: "Gemini · 5-hour",
            usedPercent: 14,
            windowDurationMins: 300,
          },
        ],
      },
    });

    const result = resolveOpticalQuotaGroups({
      providers: [customAcp, nativeAg],
      selectedProvider: customAcp,
      model: "neon-high",
    });

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]!.label).toBe("Gemini Models");
    expect(result.groups[0]!.windows[0]!.id).toBe("gemini-5h");
  });
});
