/**
 * The live Matrix's connection strength re-read as the working set changes (0.7.6 item 8.9; tracker p37; the owner's ruling D-151 of
 * 18 December 2026: "connection strength re-reads as the working set changes, on the scripted pages, through the existing change stream;
 * the scripts-off page updates on reload. No new control, prompt or wait.").
 *
 * The module's parts run here as they are (`modules/graph/liveMatrix.ts`'s `sortController` and `strengthReread`, over the sort's own call
 * in `sortClient.ts`) against a working-set store fed by deltas and a fixture forwarder that answers `POST …/connection-strength` for the
 * links it is asked about, as the route does, and refuses as it does. The page's own wiring to the stream is
 * `live-strength.spec.ts`'s, in a browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkingSet } from "@ospreyflow/glass-shared";

import { LIVE_ACTION_WORDS } from "../../modules/graph/liveActions.js";
import { STRENGTH_REREAD_LONGEST_MS, STRENGTH_REREAD_QUIET_MS, matrixOf, sortController, strengthReread } from "../../modules/graph/liveMatrix.js";

const at = "2026-01-01T00:00:00Z";
const node = (id: string) => ({
  id, type: "Person", properties: { name: `Item ${id}` },
  provenance: { state: "asserted" as const, sources: [], first_seen: at },
  handling: { classification: "OFFICIAL", handling_code: "P", originator: "u", owning_unit: "u" },
  audit: { created_at: at, created_by: "loader" },
});
const edge = (id: string, source: string, target: string) => ({
  id, type: "KNOWS", source, target,
  provenance: { state: "asserted" as const, sources: [], first_seen: at },
  handling: { classification: "OFFICIAL", handling_code: "P", originator: "u", owning_unit: "u" },
  audit: { created_at: at, created_by: "loader" },
});

/** Three items in a line (links e0, e1); `seq` carries on from the snapshot. */
function line() {
  const ws = createWorkingSet();
  ws.store.getState().applyDelta({ seq: 1, op: "snapshot", withheld: false, nodes: [node("a"), node("b"), node("c")], edges: [edge("e0", "a", "b"), edge("e1", "b", "c")] } as never);
  let seq = 1;
  const delta = (frame: Record<string, unknown>): void => {
    seq += 1;
    ws.store.getState().applyDelta({ seq, ...frame } as never);
  };
  return { ws, delta };
}

type Mode = "answer" | "fail" | "unreachable" | "refuse";
/** The forwarder's strength route: each link it is asked about that it knows, at its figure now; or a failure, or a refusal. */
function forwarder(strengths: Record<string, number>) {
  const asked: string[][] = [];
  const state: { mode: Mode; strengths: Record<string, number> } = { mode: "answer", strengths };
  globalThis.fetch = (async (_input: string | URL | Request, init: RequestInit = {}) => {
    const body = JSON.parse(String(init.body)) as { edge_ids: string[] };
    asked.push([...body.edge_ids].sort());
    const json = (status: number, value: unknown) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
    if (state.mode === "unreachable") throw new TypeError("Failed to fetch");
    if (state.mode === "fail") return json(502, { detail: "The Conduit could not be reached." });
    if (state.mode === "refuse") return json(403, { detail: { error: "right_required", right: "investigate" } });
    const links = body.edge_ids.filter((id) => state.strengths[id] !== undefined).map((id) => ({ edge_id: id, edge_type: "KNOWS", base_weight: 1, strength: state.strengths[id] }));
    return json(200, { links, legend: {} });
  }) as typeof fetch;
  return { asked, state };
}

const realFetch = globalThis.fetch;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  globalThis.fetch = realFetch;
});

/** The strength column as the Matrix draws it now, by link id. */
const shown = (ws: ReturnType<typeof createWorkingSet>, sorts: ReturnType<typeof sortController>): Record<string, string> =>
  Object.fromEntries(matrixOf(ws.graph, { linkSort: "strength", linkOrder: "descending" }, sorts.values()).links.rows.map((r) => [r.id, r.cells.at(-1) as string]));

async function sortedByStrength(strengths: Record<string, number>) {
  const fixture = forwarder(strengths);
  const { ws, delta } = line();
  const sorts = sortController("c-harbour", { csrf: "csrf-of-the-page" });
  await sorts.ask("strength", ws.graph);
  const told: { refused?: string; kept: boolean }[] = [];
  const again = strengthReread({ sorts, graph: () => ws.graph, shown: ({ answer, kept }) => told.push({ ...("refused" in answer ? { refused: answer.refused } : {}), kept }) });
  return { ...fixture, ws, delta, sorts, again, told };
}

describe("connection strength re-read as the working set changes (item 8.9; D-151)", () => {
  it("SR1: a link arrives and its strength is shown, read again for the links held now, with nothing pressed", async () => {
    const { asked, state, ws, delta, sorts, again } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
    expect(shown(ws, sorts)).toEqual({ e0: "0.5", e1: "0.4" });
    state.strengths = { e0: 0.7, e1: 0.4, e2: 0.9 };
    delta({ op: "add", nodes: [node("d")], edges: [edge("e2", "c", "d")] });
    again.changed();
    // Nothing until the working set has settled: no read for each delta.
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
    expect(asked).toEqual([["e0", "e1"], ["e0", "e1", "e2"]]);
    expect(shown(ws, sorts)).toEqual({ e0: "0.7", e1: "0.4", e2: "0.9" });
  });

  it("SR2: a burst of many deltas makes one read, never one for each", async () => {
    const { asked, ws, delta, sorts, again } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
    for (let i = 0; i < 40; i += 1) {
      delta({ op: "add", nodes: [node(`late${i}`)], edges: [edge(`late-e${i}`, "a", `late${i}`)] });
      again.changed();
      await vi.advanceTimersByTimeAsync(5);
    }
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toHaveLength(42);
    expect(Object.keys(shown(ws, sorts))).toHaveLength(42);
  });

  it("SR3: a steady stream of changes still reads within the longest wait, and a change during a read makes one more after it", async () => {
    const { asked, delta, again } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
    for (let i = 0; i * 100 < STRENGTH_REREAD_LONGEST_MS; i += 1) {
      delta({ op: "add", nodes: [node(`s${i}`)], edges: [edge(`s-e${i}`, "a", `s${i}`)] });
      again.changed();
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(asked).toHaveLength(2);
  });

  it("SR4: the read names the links held when it is sent, never a list kept from before: a link gone is not asked for, a new one is", async () => {
    const { asked, state, ws, delta, sorts, again } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
    state.strengths = { e0: 0.5, e1: 0.4, e2: 0.6 };
    delta({ op: "add", nodes: [node("d")], edges: [edge("e2", "c", "d")] });
    again.changed();
    delta({ op: "remove", node_ids: [], edge_ids: ["e0"] });
    again.changed();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
    expect(asked.at(-1)).toEqual(["e1", "e2"]);
    expect(shown(ws, sorts)).toEqual({ e1: "0.4", e2: "0.6" });
    expect(sorts.values().strength).toEqual({ e1: 0.4, e2: 0.6 });
  });

  it("SR5: a read that fails keeps the last figures and says the sort's own words for it; the next change asks again", async () => {
    for (const mode of ["fail", "unreachable"] as const) {
      const { asked, state, ws, delta, sorts, again, told } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
      state.mode = mode;
      delta({ op: "add", nodes: [node("d")], edges: [edge("e2", "c", "d")] });
      again.changed();
      await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
      expect(told).toEqual([{ refused: LIVE_ACTION_WORDS.sortFailed, kept: true }]);
      // The last figures kept; the new link has no figure, never a zero.
      expect(shown(ws, sorts)).toEqual({ e0: "0.5", e1: "0.4", e2: LIVE_ACTION_WORDS.noFigure });
      state.mode = "answer";
      state.strengths = { e0: 0.5, e1: 0.4, e2: 0.6, e3: 0.2 };
      delta({ op: "add", nodes: [node("e")], edges: [edge("e3", "d", "e")] });
      again.changed();
      await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
      expect(asked).toHaveLength(3);
      expect(shown(ws, sorts)).toEqual({ e0: "0.5", e1: "0.4", e2: "0.6", e3: "0.2" });
    }
  });

  it("SR6: a refusal takes the figures away, as a refused sort does, and nothing more is asked by itself", async () => {
    const { asked, state, delta, sorts, again, told } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
    state.mode = "refuse";
    delta({ op: "add", nodes: [node("d")], edges: [edge("e2", "c", "d")] });
    again.changed();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
    expect(told).toEqual([{ refused: LIVE_ACTION_WORDS.sortRefused, kept: false }]);
    expect(sorts.values().strength).toBeUndefined();
    delta({ op: "add", nodes: [node("e")], edges: [edge("e3", "d", "e")] });
    again.changed();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS * 4);
    expect(asked).toHaveLength(2);
  });

  it("SR7: nothing is asked while no strength is shown, nor when the links are those the figures were read for", async () => {
    const { asked, state } = forwarder({ e0: 0.5 });
    const { ws, delta } = line();
    const sorts = sortController("c-harbour", { csrf: "csrf-of-the-page" });
    const again = strengthReread({ sorts, graph: () => ws.graph, shown: () => undefined });
    delta({ op: "add", nodes: [node("d")], edges: [edge("e2", "c", "d")] });
    again.changed();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS * 4);
    expect(asked).toHaveLength(0);
    await sorts.ask("strength", ws.graph);
    // An item with no link, and a change to an item's own fields: the links are the same, so the figures stand and nothing is asked.
    delta({ op: "add", nodes: [node("lonely")], edges: [] });
    again.changed();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS * 4);
    expect(asked).toHaveLength(1);
    expect(state.mode).toBe("answer");
  });

  it("SR8: a sort asked while a re-read is on its way is the one kept; the earlier answer is not drawn over it", async () => {
    const { state, ws, delta, sorts, again } = await sortedByStrength({ e0: 0.5, e1: 0.4 });
    let release: () => void = () => undefined;
    const slow = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      await new Promise<void>((done) => (release = done));
      return slow(input, init);
    }) as typeof fetch;
    delta({ op: "add", nodes: [node("d")], edges: [edge("e2", "c", "d")] });
    again.changed();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS);
    const first = release;
    globalThis.fetch = slow;
    state.strengths = { e0: 0.1, e1: 0.2, e2: 0.3 };
    await sorts.ask("strength", ws.graph);
    state.strengths = { e0: 0.9, e1: 0.9, e2: 0.9 };
    first();
    await vi.advanceTimersByTimeAsync(STRENGTH_REREAD_QUIET_MS * 4);
    expect(shown(ws, sorts)).toEqual({ e0: "0.1", e1: "0.2", e2: "0.3" });
  });
});
