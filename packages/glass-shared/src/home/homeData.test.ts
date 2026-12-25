// S1-P (0.7.7; seat 1's 027): Home's per-case figures read the case's counts (`GET …/explore/counts`) only for a holder of the part of
// `investigate` that route asks (`work_graph`), and a holder of the whole holds it (`withParts`, as the Conduit reads it).
//
// Which test fails if it is broken (rule 12):
//  - the counts asked of a holder of another part alone (the route would refuse them), or not asked of a holder of the graph's part or
//    of the whole                                                                                                                   -> HD1
import { describe, expect, it } from "vitest";

import { loadHome } from "./homeData";

async function countsAsked(rights: string[]): Promise<boolean> {
  const asked: string[] = [];
  const fetcher = (async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    asked.push(url);
    const body = url.endsWith("/v1/investigations") ? [{ id: "c1", name: "Quay", level: "viewer", dataset_ids: [] }] : url.endsWith("/explore/counts") ? { nodes: {} } : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  await loadHome({ apiBaseUrl: "", bearerToken: "t", rights: new Set(rights), me: "acct-1", lastCaseId: null, fetcher });
  return asked.some((url) => url.endsWith("/v1/investigations/c1/explore/counts"));
}

describe("Home's case figures by the parts of investigate (S1-P)", () => {
  it("HD1: the counts are asked of a holder of work_graph, or of the whole, and of no holder of another part alone", async () => {
    expect(await countsAsked(["work_graph"])).toBe(true);
    expect(await countsAsked(["investigate"])).toBe(true);
    for (const part of ["search_records", "work_boards", "work_dossiers", "write_case_reports", "read_documents", "work_brief", "watch_in_case", "work_matches"]) {
      expect(await countsAsked([part]), part).toBe(false);
    }
  });
});
