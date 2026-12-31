import { describe, expect, it } from "vite-plus/test";
import { RunId } from "@t3tools/contracts";
import { deriveMessagesTimelineRows } from "../chat/MessagesTimeline.logic";
import type { TimelineEntry, WorkLogEntry } from "../../session-logic";

function makeWorkEntry(
  id: string,
  overrides: Partial<WorkLogEntry> & { createdAt: string },
): TimelineEntry {
  return {
    id,
    kind: "work",
    createdAt: overrides.createdAt,
    entry: {
      id,
      createdAt: overrides.createdAt,
      label: overrides.label ?? id,
      tone: overrides.tone ?? "tool",
      runId: overrides.runId ?? RunId.make("run-1"),
      itemType: overrides.itemType ?? "command_execution",
      toolLifecycleStatus: overrides.toolLifecycleStatus ?? "completed",
      ...(overrides.command !== undefined ? { command: overrides.command } : {}),
      ...(overrides.detail !== undefined ? { detail: overrides.detail } : {}),
    },
  };
}

describe("Optical Execution Card timeline merging", () => {
  it("merges consecutive command, search, and read work entries in one run into a single opticalCard row", () => {
    const entries: TimelineEntry[] = [
      makeWorkEntry("w1", {
        createdAt: "2026-12-31T01:00:00.000Z",
        itemType: "command_execution",
        command: "Invoke-RestMethod https://api.github.com/repos/FTLLOVE/T3-ClaudeCode",
      }),
      makeWorkEntry("w2", {
        createdAt: "2026-12-31T01:00:12.000Z",
        itemType: "web_search",
        label: 'Searched "FTLLOVE/T3-ClaudeCode" github',
      }),
      makeWorkEntry("w3", {
        createdAt: "2026-12-31T01:00:35.000Z",
        itemType: "command_execution",
        command: "Get-Content output.txt",
      }),
    ];

    const rows = deriveMessagesTimelineRows({
      timelineEntries: entries,
      isWorking: false,
      turnDiffSummaries: [],
      supportsConversationRollback: false,
      toolCallVisibility: "showAll",
      opticalExecutionCard: true,
    });

    const workRows = rows.filter((row) => row.kind === "work");
    expect(workRows).toHaveLength(1);
    expect(workRows[0]?.groupedEntries).toHaveLength(3);
    expect(workRows[0]?.opticalCard?.active).toBe(false);
    expect(workRows[0]?.opticalCard?.startedAt).toBe("2026-12-31T01:00:00.000Z");
    expect(workRows[0]?.opticalCard?.finishedAt).toBe("2026-12-31T01:00:35.000Z");
    expect(workRows[0]?.opticalCard?.expanded).toBe(true);
  });

  it("keeps active in-progress work expanded inside a single live opticalCard", () => {
    const entries: TimelineEntry[] = [
      makeWorkEntry("w1", {
        createdAt: "2026-12-31T01:00:00.000Z",
        itemType: "command_execution",
        command: "git status",
        toolLifecycleStatus: "completed",
      }),
      makeWorkEntry("w2", {
        createdAt: "2026-12-31T01:00:05.000Z",
        itemType: "command_execution",
        command: "vp test run",
        toolLifecycleStatus: "inProgress",
      }),
    ];

    const rows = deriveMessagesTimelineRows({
      timelineEntries: entries,
      isWorking: true,
      runningRunId: RunId.make("run-1"),
      turnDiffSummaries: [],
      supportsConversationRollback: false,
      toolCallVisibility: "showAll",
      opticalExecutionCard: true,
    });

    const workRows = rows.filter((row) => row.kind === "work");
    expect(workRows).toHaveLength(1);
    expect(workRows[0]?.opticalCard?.active).toBe(true);
    expect(workRows[0]?.opticalCard?.expanded).toBe(true);
  });
});
