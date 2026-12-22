/**
 * The Conduit's Ask watch routes as a pure function (0.7.6 item 4.1), for Admin › Ask safeguards' tests: the network-free views test
 * (`admin-ask-safeguards-views.test.ts`) calls it as the section's Conduit, and the HTTP fixture (`adminAskSafeguardsConduit.ts`) serves
 * it on a port. It RECORDS every call and REFUSES what the real routes refuse, in their order (rule 15), as `services/api/app.py` and
 * `services/api/ask_watch.py` do:
 *  - a path it has not is 404 `{"detail": "Not Found"}`, a method a path does not serve 405, for anyone;
 *  - no bearer, or one it does not know, 401; `GET /v1/me/rights` and `GET /v1/handling-scheme` (the frame's reads) take the principal alone;
 *  - every `/v1/admin/ask-watch/…` route asks `watch_ask` first (`require_right`, and the store's own `holder`): 403
 *    `{"detail": {"error": "right_required", "right": "watch_ask"}}` and nothing else, whatever other right the reader holds;
 *  - `POST …/alerts/{id}/close`: a reason of 1 to 500 characters (422 in FastAPI's words), then none by that id 404 `alert_not_found`, one
 *    about the caller 403 `alert_about_yourself`, one closed 409 `alert_already_closed`, each `{"detail": {"error", "message"}}`;
 *  - `PUT …/watches/{watch}`: a watch the enum has not 422; a threshold outside 0 to 100,000 422;
 *  - `POST …/words`: no letter or digit 422 `watch_value_refused`, listed already 409 `word_already_listed`; kept folded, spaces made one;
 *  - `POST …/words/remove`: not listed 404 `word_not_listed`;
 *  - `GET …/assurance-report`: a period backwards 422 `watch_value_refused`; the people only with `names=true`.
 * Synthetic throughout (rule 9): made-up people, cases and words.
 */
export const WATCH_ASK = "watch_ask";
export const REFUSAL = { detail: { error: "right_required", right: WATCH_ASK } };
export const WATCHES = ["volume", "breadth", "refusals", "flagged_material", "listed_word", "hosted_use"] as const;
const SAYS: Record<string, [number, number, string]> = {
  volume: [1, 30, "A person's Ask questions in an hour pass the threshold"],
  breadth: [24, 5, "A person asks whole-case questions in more cases than the threshold in a day"],
  refusals: [1, 5, "A person meets more refusals than the threshold in an hour"],
  flagged_material: [24, 0, "A question read something flagged as planted instructions"],
  listed_word: [24, 0, "A word on the list is in a question or an answer"],
  hosted_use: [24, 0, "A question is answered by a hosted engine"],
};

export interface Reader {
  token: string;
  id: string;
  rights: string[];
}
export interface AlertWorld {
  id: string;
  raised_at: string;
  watch: string;
  person: string;
  person_name: string | null;
  figure: number;
  threshold: number;
  case_ids: string[];
  word?: string | null;
  found_in?: "question" | "answer" | null;
  closed_at?: string | null;
  closed_by?: string | null;
  close_reason?: string | null;
}
export interface WatchWorld {
  readers: Reader[];
  alerts: AlertWorld[];
  on?: Partial<Record<string, number>>;
  words?: string[];
  names?: Record<string, string>;
  /** Every route answers 503 (the store unreachable). */
  down?: boolean;
}
export interface Recorded {
  method: string;
  url: string;
  body?: string;
}
export interface Answer {
  status: number;
  json: unknown;
}

const NOW = "2026-12-19T10:00:00Z";

export interface WatchModel {
  calls: Recorded[];
  answer(method: string, url: string, token: string | undefined, body: string): Answer;
}

export function watchModel(world: WatchWorld): WatchModel {
  const calls: Recorded[] = [];
  const alerts = world.alerts.map((a) => structuredClone(a));
  const settings = new Map<string, { active: boolean; threshold: number; changed_by: string | null; changed_at: string | null }>(
    WATCHES.map((w) => [w, world.on?.[w] !== undefined ? { active: true, threshold: world.on[w] as number, changed_by: "holder-0", changed_at: NOW } : { active: false, threshold: (SAYS[w] as [number, number, string])[1], changed_by: null, changed_at: null }]),
  );
  const words = new Map<string, { added_by: string; added_at: string }>((world.words ?? []).map((w) => [w, { added_by: "holder-0", added_at: NOW }]));
  const changes: Record<string, unknown>[] = [];
  const name = (id: string | null | undefined): string | null => (id ? (world.names?.[id] ?? null) : null);
  const refused = (status: number, error: string, message: string): Answer => ({ status, json: { detail: { error, message } } });
  const alertJson = (a: AlertWorld): Record<string, unknown> => ({
    id: a.id, raised_at: a.raised_at, watch: a.watch, person: a.person, person_name: a.person_name, figure: a.figure, threshold: a.threshold,
    window_hours: (SAYS[a.watch] as [number, number, string])[0], case_ids: a.case_ids, word: a.word ?? null, found_in: a.found_in ?? null,
    question_id: a.word ? "q-1" : null, closed_at: a.closed_at ?? null, closed_by: a.closed_by ?? null, closed_by_name: name(a.closed_by), close_reason: a.close_reason ?? null,
  });
  const watchJson = (w: string): Record<string, unknown> => {
    const s = settings.get(w) as { active: boolean; threshold: number; changed_by: string | null; changed_at: string | null };
    const [hours, , says] = SAYS[w] as [number, number, string];
    return { watch: w, active: s.active, threshold: s.threshold, window_hours: hours, says, changed_by: s.changed_by, changed_at: s.changed_at };
  };
  const wordsJson = (): Record<string, unknown> => ({ words: [...words.keys()].sort().map((w) => ({ word: w, ...(words.get(w) as object) })) });
  const kept = (w: string): string => w.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).join(" ");

  function answer(method: string, url: string, token: string | undefined, text: string): Answer {
    calls.push({ method, url, ...(text ? { body: text } : {}) });
    const [path = "", search = ""] = url.split("?");
    const query = new URLSearchParams(search);
    const close = /^\/v1\/admin\/ask-watch\/alerts\/([^/]+)\/close$/.exec(path);
    const oneWatch = /^\/v1\/admin\/ask-watch\/watches\/([^/]+)$/.exec(path);
    const served =
      path === "/v1/me/rights" || path === "/v1/handling-scheme" || path === "/v1/admin/ask-watch/alerts" || path === "/v1/admin/ask-watch/watches" || path === "/v1/admin/ask-watch/changes" || path === "/v1/admin/ask-watch/assurance-report"
        ? ["GET"]
        : path === "/v1/admin/ask-watch/words"
          ? ["GET", "POST"]
          : path === "/v1/admin/ask-watch/words/remove" || close
            ? ["POST"]
            : oneWatch
              ? ["PUT"]
              : undefined;
    if (!served) return { status: 404, json: { detail: "Not Found" } };
    if (!served.includes(method)) return { status: 405, json: { detail: "Method Not Allowed" } };
    const reader = world.readers.find((r) => r.token === token);
    if (!reader) return { status: 401, json: { detail: "Not authenticated" } };
    if (path === "/v1/me/rights") return { status: 200, json: { rights: [...reader.rights].sort() } };
    // The frame's marking strip (`FRAME_READS`): the scheme, open to every signed-in person.
    if (path === "/v1/handling-scheme") return { status: 200, json: { classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"], handling_codes: [] } };
    if (!reader.rights.includes(WATCH_ASK)) return { status: 403, json: REFUSAL };
    if (world.down) return { status: 503, json: { error: "ask_watch_unavailable", detail: "The Ask watch could not be reached." } };
    let body: Record<string, unknown> = {};
    try {
      body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      return { status: 422, json: { detail: [{ type: "json_invalid" }] } };
    }
    if (path === "/v1/admin/ask-watch/alerts") return { status: 200, json: { alerts: [...alerts].reverse().map(alertJson) } };
    if (close) {
      const reason = body["reason"];
      if (typeof reason !== "string" || reason.length < 1 || reason.length > 500) return { status: 422, json: { detail: [{ type: "string_too_short", loc: ["body", "reason"] }] } };
      const a = alerts.find((x) => x.id === decodeURIComponent(close[1] as string));
      if (!a) return refused(404, "alert_not_found", "No alert by that id");
      if (a.person === reader.id) return refused(403, "alert_about_yourself", "You cannot close an alert about yourself: another holder of the Ask watch must close it");
      if (a.closed_at) return refused(409, "alert_already_closed", "That alert is already closed");
      Object.assign(a, { closed_at: NOW, closed_by: reader.id, close_reason: reason.trim() });
      return { status: 200, json: alertJson(a) };
    }
    if (path === "/v1/admin/ask-watch/watches") return { status: 200, json: { watches: WATCHES.map(watchJson) } };
    if (oneWatch) {
      const w = oneWatch[1] as string;
      if (!(WATCHES as readonly string[]).includes(w)) return { status: 422, json: { detail: [{ type: "enum", loc: ["path", "watch"] }] } };
      const active = body["active"];
      const threshold = body["threshold"];
      if ((active === undefined && threshold === undefined) || (threshold !== undefined && (typeof threshold !== "number" || !Number.isInteger(threshold) || threshold < 0 || threshold > 100_000))) {
        return { status: 422, json: { detail: [{ type: "value_error", loc: ["body"] }] } };
      }
      const s = settings.get(w) as { active: boolean; threshold: number; changed_by: string | null; changed_at: string | null };
      if (typeof active === "boolean" && active !== s.active) changes.unshift({ changed_at: NOW, changed_by: reader.id, changed_by_name: name(reader.id), watch: w, field: "active", before: s.active, after: active });
      if (typeof threshold === "number" && threshold !== s.threshold) changes.unshift({ changed_at: NOW, changed_by: reader.id, changed_by_name: name(reader.id), watch: w, field: "threshold", before: s.threshold, after: threshold });
      settings.set(w, { active: typeof active === "boolean" ? active : s.active, threshold: typeof threshold === "number" ? threshold : s.threshold, changed_by: reader.id, changed_at: NOW });
      return { status: 200, json: watchJson(w) };
    }
    if (path === "/v1/admin/ask-watch/words" && method === "GET") return { status: 200, json: wordsJson() };
    if (path === "/v1/admin/ask-watch/words") {
      const w = typeof body["word"] === "string" ? kept(body["word"]) : "";
      if (!/[\p{L}\p{N}]/u.test(w)) return refused(422, "watch_value_refused", "A listed word needs at least one letter or digit");
      if (w.length > 100) return refused(422, "watch_value_refused", "A listed word is at most 100 characters");
      if (words.has(w)) return refused(409, "word_already_listed", `${w} is already on the list`);
      words.set(w, { added_by: reader.id, added_at: NOW });
      changes.unshift({ changed_at: NOW, changed_by: reader.id, changed_by_name: name(reader.id), watch: null, field: "word_added", before: null, after: w });
      return { status: 200, json: { word: w, added_by: reader.id, added_at: NOW } };
    }
    if (path === "/v1/admin/ask-watch/words/remove") {
      const w = typeof body["word"] === "string" ? kept(body["word"]) : "";
      if (!words.delete(w)) return refused(404, "word_not_listed", `${w} is not on the list`);
      changes.unshift({ changed_at: NOW, changed_by: reader.id, changed_by_name: name(reader.id), watch: null, field: "word_removed", before: w, after: null });
      return { status: 200, json: wordsJson() };
    }
    if (path === "/v1/admin/ask-watch/changes") return { status: 200, json: { changes } };
    // The assurance report (`ask_assurance.make_report`).
    const end = query.get("end") ?? "2026-12-19";
    const start = query.get("start") ?? "2026-11-20";
    if (start > end) return refused(422, "watch_value_refused", "The period's first day must be on or before its last day.");
    const names = query.get("names") === "true";
    const on = WATCHES.filter((w) => settings.get(w)?.active);
    const byWatch = WATCHES.map((w) => {
      const raised = alerts.filter((a) => a.watch === w).length;
      const closedN = alerts.filter((a) => a.watch === w && a.closed_at).length;
      return { watch: w, raised, closed: closedN, open: raised - closedN };
    });
    const people = [...new Set(alerts.map((a) => a.person))].sort().map((p) => ({ person: p, name: name(p), alerts: WATCHES.filter((w) => alerts.some((a) => a.person === p && a.watch === w)).map((w) => ({ watch: w, alerts: alerts.filter((a) => a.person === p && a.watch === w).length })) }));
    return {
      status: 200,
      json: {
        start, end, made_at: NOW, names,
        safeguards: [
          { id: "AS-01", name: "Reader's eyes only", statement: "The model is sent only what the person asking may see.", state: { fixed: true, says: "Always on." } },
          { id: "AS-12", name: "Material is data", statement: "Documents are passed inside a marked fence and checked for planted instructions.", state: { fixed: false, says: "On. A question that reads a flagged document is answered with a notice naming it.", policy: "notice" } },
          { id: "AS-15", name: "Ask watch", statement: "Watches read the audit rows and the word list's matches and raise an alert in Admin when a threshold is passed.", state: { fixed: false, says: on.length ? `${on.length} of 6 watches on.` : "No watch is on (0 of 6).", watches_on: on } },
          { id: "AS-16", name: "The watch is itself controlled", statement: "Only a holder of the Ask watch right sees alerts and per-person counts; nobody closes an alert about themselves.", state: { fixed: false, says: "The Ask watch right is held.", held: true } },
        ],
        activity: { ask_answered: 12, ask_refused: 2, flagged_answered: 1, flagged_refused: 1, revisions: 3, hosted_answers: 4, words_in_questions: 1, words_in_answers: 2 },
        models: [{ engine: "local", model: "m-1", answered: 8 }, { engine: "hosted-a", model: "h-2", answered: 4 }],
        alerts: byWatch,
        people: names ? people : null,
        does_not_do: [{ title: "They do not make an answer correct.", words: "The reader still checks the source." }],
      },
    };
  }
  return { calls, answer };
}

/** Two synthetic alerts: one open about a person, one closed about another (a holder closed it). */
export const ALERTS: AlertWorld[] = [
  { id: "al-1", raised_at: "2026-12-18T09:00:00Z", watch: "volume", person: "acct-hollis", person_name: "R. Hollis", figure: 34, threshold: 30, case_ids: ["case-alder"], closed_at: "2026-12-18T11:00:00Z", closed_by: "holder-2", close_reason: "A training day." },
  { id: "al-2", raised_at: "2026-12-19T08:30:00Z", watch: "listed_word", person: "acct-marsh", person_name: null, figure: 1, threshold: 0, case_ids: ["case-birch", "case-cedar"], word: "kestrel run", found_in: "answer" },
];
export const NAMES: Record<string, string> = { "holder-1": "A. Holder", "holder-2": "B. Second", "acct-hollis": "R. Hollis" };
