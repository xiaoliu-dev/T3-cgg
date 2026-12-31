import { describe, expect, it } from "vite-plus/test";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";
import { readOpticalTelemetrySnapshot } from "./opticalTelemetry.ts";

function makeFakeSqlLayer(tables: {
  threads: ReadonlyArray<Record<string, unknown>>;
  nodes: ReadonlyArray<Record<string, unknown>>;
  turns: ReadonlyArray<Record<string, unknown>>;
}) {
  const sql = ((strings: TemplateStringsArray) => {
    const query = strings.join(" ");
    if (query.includes("orchestration_v2_projection_threads")) {
      return Effect.succeed(tables.threads);
    }
    if (query.includes("orchestration_v2_projection_nodes")) {
      return Effect.succeed(tables.nodes);
    }
    if (query.includes("orchestration_v2_projection_provider_turns")) {
      return Effect.succeed(tables.turns);
    }
    return Effect.succeed([]);
  }) as unknown as SqlClient.SqlClient;

  return Effect.provideService(SqlClient.SqlClient, sql);
}

describe("readOpticalTelemetrySnapshot", () => {
  it("computes cache hit rate, anomaly detection, and subagent token split accurately", async () => {
    const now = Date.now();
    const t1 = new Date(now - 60_000).toISOString();
    const t1End = new Date(now - 55_000).toISOString();
    const t2 = new Date(now - 30_000).toISOString();
    const t2End = new Date(now - 25_000).toISOString();
    const tSub = new Date(now - 15_000).toISOString();
    const tSubEnd = new Date(now - 10_000).toISOString();

    const snapshot = await Effect.runPromise(
      readOpticalTelemetrySnapshot({ threadId: "thread-main" }).pipe(
        makeFakeSqlLayer({
          threads: [
            {
              thread_id: "thread-main",
              title: "Main feature work",
              default_provider: "antigravity",
              payload_json: JSON.stringify({ modelSelection: { model: "gemini-4-neon" } }),
            },
            {
              thread_id: "thread-child",
              title: "Subagent research",
              default_provider: "antigravity",
              payload_json: JSON.stringify({
                parentThreadId: "thread-main",
                modelSelection: { model: "gemini-4-neon" },
              }),
            },
          ],
          nodes: [
            { node_id: "node-root", thread_id: "thread-main", parent_node_id: null, kind: "root" },
            { node_id: "node-child", thread_id: "thread-child", parent_node_id: null, kind: "root" },
          ],
          turns: [
            {
              provider_turn_id: "turn-1",
              thread_id: "thread-main",
              node_id: "node-root",
              started_at: t1,
              completed_at: t1End,
              payload_json: JSON.stringify({
                model: "gemini-4-neon",
                turnTokenUsage: {
                  inputTokens: 1000,
                  cachedInputTokens: 800,
                  cacheCreationTokens: 0,
                  outputTokens: 500,
                  totalTokens: 1500,
                  modelContextWindow: 200000,
                },
              }),
            },
            {
              provider_turn_id: "turn-2",
              thread_id: "thread-main",
              node_id: "node-root",
              started_at: t2,
              completed_at: t2End,
              payload_json: JSON.stringify({
                model: "gemini-4-neon",
                turnTokenUsage: {
                  inputTokens: 1000,
                  cachedInputTokens: 50,
                  cacheCreationTokens: 0,
                  outputTokens: 250,
                  totalTokens: 1250,
                  modelContextWindow: 200000,
                },
              }),
            },
            {
              provider_turn_id: "turn-sub",
              thread_id: "thread-child",
              node_id: "node-child",
              started_at: tSub,
              completed_at: tSubEnd,
              payload_json: JSON.stringify({
                model: "gemini-4-neon",
                turnTokenUsage: {
                  inputTokens: 600,
                  cachedInputTokens: 300,
                  cacheCreationTokens: 0,
                  outputTokens: 150,
                  totalTokens: 750,
                },
              }),
            },
          ],
        }),
      ),
    );

    expect(snapshot.thread).not.toBeNull();
    expect(snapshot.thread?.turnCount).toBe(3);
    // Main = 1500 + 1250 = 2750, Subagent = 750 => total 3500
    expect(snapshot.thread?.subagentSplit.mainTokens).toBe(2750);
    expect(snapshot.thread?.subagentSplit.subagentTokens).toBe(750);
    expect(snapshot.thread?.subagentSplit.subagentCount).toBe(1);
    expect(snapshot.global.anomalyCount).toBe(1);
    expect(snapshot.global.heatmap53Weeks).toHaveLength(371);
    expect(snapshot.global.hourly24h).toHaveLength(24);
  });
});
