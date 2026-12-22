/**
 * A trace as the Conduit keeps it with an answer (AS-17, `AnswerTrace`, `services/api/ask_trace.py`), as the route sends it: synthetic, for
 * the tests of the Ask page redesigned (0.7.6 P1) that draw "How this was answered" and the checklist. The world's own answers were kept
 * before AS-17 and carry none, as the real route sends them; a test that needs one sets this on its answer.
 */
export function traceOf(over: { flagged?: boolean; unsourced?: number; used?: number; carried?: number } = {}): Record<string, unknown> {
  return {
    changed_by_you: null,
    asked: { rights: ["ask_model", "investigate"], case_level: "editor" },
    read: { read_from: "graph", documents: 2, documents_without_text: 0, items: 3, links: 1, events: 0, selected: 0, first_selected: null, found: 0, passages: 0, limited_reason: null, counts_exact: true, more: false },
    said: [],
    carried_forward: over.carried ?? 0,
    checks: [
      { check: "size", result: "passed", used: 900, limit: 8000, found: null },
      { check: "planted_instructions", result: over.flagged ? "warned" : "passed", used: null, limit: null, found: over.flagged ? 1 : 0 },
      { check: "personal_limit", result: "passed", used: over.used ?? 6, limit: 40, found: null },
    ],
    routed: { asked_for: null, engine: "local", engine_label: "The deployment’s own model", model: "granite4-test", unusable: [{ name: "gemini", label: "Gemini Flash", reason: "a dataset does not allow it" }] },
    model_called: { engine: "local", model: "granite4-test", seconds: 192 },
    after: { documents_cited: 2, graph_facts_cited: 0, sources_cited: 0, citations_dropped: 0, proposals_waiting: 3, proposals_unplaced: 0, sentences_unsourced: over.unsourced ?? 0 },
    marks: [
      { step: "asked", result: "passed" },
      { step: "read_from", result: "passed" },
      ...((over.carried ?? 0) > 0 ? [{ step: "carried_forward", result: "passed" }] : []),
      { step: "checks", result: over.flagged ? "warned" : "passed" },
      { step: "routed", result: "passed" },
      { step: "model_called", result: "passed" },
      { step: "after", result: (over.unsourced ?? 0) > 0 ? "warned" : "passed" },
    ],
  };
}
