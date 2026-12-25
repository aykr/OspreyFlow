// The live graph's match panel, with no DOM in it (W1, 0.7.7; M1, D-376; the approved prototype's graph screen, `ofWhy`): *Why these
// records are probably the same person*, opened on a same-as link, and *Explain the cluster*. Its calls, the reading of each answer, the
// rows it draws and its words. `liveMatchUi.ts` wires these to the DOM.
//
// Every read is the person's own, through the page service's `/v1` forwarder (same origin, the page's `X-CSRF-Token`, no credential):
//  - `GET …/links/{link}/match` (P.B): how sure, each field compared with its weight, and with what. **Never either record's value**:
//    the values the *Where* table shows beside each field are the page's own, read from the items it already draws (as the reader may
//    see them), so the panel shows nothing the graph did not already hold;
//  - `GET …/resolution/threshold`: the case's own setting, said once;
//  - `GET …/matches/decisions`: what this reader's case decided before: "You said: …" for the reader's own alone, and another
//    analyst's with their name (008: never someone else's reason as the reader's own);
//  - `GET …/clusters/{cluster}/explained` (S.5): the cluster's records, where each came from and how sure, and the Conduit's plain words;
//  - `POST …/clusters/{cluster}/explained/ai`: the AI line, only to a holder of `ask_model`, marked "Suggested by AI";
//  - `POST …/matches/confirm` and `…/matches/not-the-same` (M1's kept routes): *Confirm* is one press and goes to Submitted data for a
//    second analyst; *Not the same* asks why.
// A refusal is said in words and nothing else is drawn. No id of an item, a link or a cluster is ever written into the page.
import { rightName } from "@ospreyflow/glass-shared";
import type { WorkingSetGraph } from "@ospreyflow/glass-shared";

export const MATCH_WORDS = {
  menuEntry: "Why we think so",
  title: "Why these records are probably the same person",
  pair: (a: string, b: string): string => `${a} and ${b}`,
  tag: "Probably the same person",
  howSure: "How sure",
  likely: " likely to be the same person.",
  shownFrom: (percent: number): string => ` This case shows matches from ${percent}%.`,
  noScore: "This link was made by a person, so it has no score.",
  where: "Where",
  whereHint: "Each field compared, side by side, and how much each pushed the score up or down.",
  fieldHeader: "Field",
  weightHeader: "Match weight",
  notHeld: "Not held",
  agreed: { exactly: "Exactly the same", partly: "Partly the same", not: "Different", "no value": "Not in both records, so not compared", "not recorded": "Not recorded when it was made" } as Record<string, string>,
  startingPoint: "Starting point",
  startingHint: "How often two records in these sources are the same person, before any field is compared",
  total: "Total",
  totalIs: (weight: string, percent: number): string => `${weight}, which is ${percent}%`,
  notRecorded: "The fields it compared were not recorded when it was made.",
  withWhat: "With what",
  matchedBy: "Matched by",
  rules: "Rules",
  weights: "Weights",
  defaultWeights: "Default weights",
  trained: (version: string): string => `Trained weights, version ${version}`,
  foundIn: "Found in",
  same: "Are they the same person?",
  youSaid: "You said:",
  theySaid: (name: string): string => `${name} said:`,
  anotherSaid: "Another analyst said:",
  saidNotSame: (reason: string): string => `Not the same: ${reason}`,
  nothingMerged: "Nothing is merged either way. Confirming sends a Same as to Submitted data, for another analyst to verify. The records always stay separate.",
  confirm: "Confirm, the same person",
  notSame: "Not the same",
  explainCluster: "Explain the cluster",
  recordedHint: "Your answer is recorded with your reason. If a later run changes the score, the match is shown to you again.",
  sent: "Sent to Submitted data as Added.",
  sentRest: " Another analyst verifies it. ",
  openSubmitted: "Open Submitted data",
  whyLabel: "Why are they not the same person?",
  whyHint: "Seen by others who look at this match.",
  recordIt: "Record it",
  enterReason: "Enter a reason",
  tooLong: "Say why in 1,000 characters or fewer.",
  recorded: "Recorded.",
  recordedKept: " It is shown again if a later run changes the score.",
  clusterTitle: (count: number): string => `The cluster: ${count} ${count === 1 ? "record" : "records"}`,
  recordHeader: "Record",
  fromHeader: "From",
  sureHeader: "How sure",
  // A record with no score is joined to the others by an analyst's link alone (`ClusterRecord.score`).
  byPerson: "Linked by a person",
  plainWords: "In plain words.",
  aiMark: "AI",
  aiSuggested: "Suggested by AI.",
  reading: "Reading why…",
  failed: "This could not be read just now. Nothing is shown. Try again in a few minutes.",
  gone: "This is no longer shown. The graph has changed since.",
  groupGone: "These are no longer shown as one. The graph has changed since.",
  // S1-P: the match read asks the graph's part, the strictness and the decisions the matches' (`work_graph`, `work_matches`): the
  // refusal's own right, named as Admin names it.
  noRight: (right: string): string => `You need the right “${rightName(right)}” to see why records are matched.`,
  notDone: "It could not be done.",
  close: "Close",
} as const;

/** The routes' own limit on a reason (`NotTheSameInput.reason`, 1 to 1,000 characters). */
export const MAX_REASON = 1_000;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const orNull = <T>(value: unknown, is: (v: unknown) => v is T): value is T | null => value === null || value === undefined || is(value);

export interface MatchedField {
  name: string;
  agreed: string;
  weight: number | null;
}
export interface Match {
  where: string;
  whereWords: string;
  score: number | null;
  fields: MatchedField[];
  library: string | null;
  weights: "default" | "trained" | null;
  trainedVersion: string | null;
  rules: string | null;
}
export interface ClusterRecord {
  number: number;
  nodeId: string;
  name: string;
  sources: string[];
  score: number | null;
}
export interface Cluster {
  records: ClusterRecord[];
  plainWords: string;
}
export type Read<T> = { ok: T } | { refused: string };

/** `MatchProvenance`, read strictly; `undefined` when the body is not the route's answer for that link. */
export function matchOf(body: unknown, linkId: string): Match | undefined {
  if (!isObject(body) || body["link_id"] !== linkId || !isText(body["where"]) || !isText(body["where_words"])) return undefined;
  const fields = body["fields"];
  if (!orNull(body["score"], isNumber) || !Array.isArray(fields)) return undefined;
  const read: MatchedField[] = [];
  for (const f of fields) {
    if (!isObject(f) || !isText(f["name"]) || !isText(f["agreed"]) || !orNull(f["weight"], isNumber)) return undefined;
    read.push({ name: f["name"], agreed: f["agreed"], weight: (f["weight"] as number | null | undefined) ?? null });
  }
  const weights = body["weights"];
  return {
    where: body["where"],
    whereWords: body["where_words"],
    score: (body["score"] as number | null | undefined) ?? null,
    fields: read,
    library: isText(body["library"]) ? body["library"] : null,
    weights: weights === "default" || weights === "trained" ? weights : null,
    trainedVersion: isText(body["trained_version"]) ? body["trained_version"] : null,
    rules: isText(body["rules"]) ? body["rules"] : null,
  };
}

/** `ClusterExplained`, read strictly, for the cluster asked about. */
export function clusterOf(body: unknown, clusterId: string): Cluster | undefined {
  if (!isObject(body) || body["cluster_id"] !== clusterId || !isText(body["plain_words"]) || !Array.isArray(body["records"])) return undefined;
  const records: ClusterRecord[] = [];
  for (const r of body["records"]) {
    if (!isObject(r) || !isNumber(r["number"]) || !isText(r["node_id"]) || !isText(r["name"]) || !Array.isArray(r["sources"]) || !r["sources"].every(isText)) return undefined;
    if (!orNull(r["score"], isNumber)) return undefined;
    records.push({ number: r["number"], nodeId: r["node_id"], name: r["name"], sources: r["sources"] as string[], score: (r["score"] as number | null | undefined) ?? null });
  }
  return { records, plainWords: body["plain_words"] };
}

/** The AI line's words (`ClusterAIExplanation.words`), for the cluster asked about. */
export function aiLineOf(body: unknown, clusterId: string): string | undefined {
  return isObject(body) && body["cluster_id"] === clusterId && isText(body["words"]) && body["words"] !== "" ? body["words"] : undefined;
}

/** What this reader's case decided about the pair before: the latest *Not the same* in force, who said it and its reason; `null` for
 * none. "You said:" only when the Conduit says it is the reader's own (`yours`); anyone else's is named (`decided_by_name`), or said as
 * another analyst's where no name came (008 point 1). */
export function saidBefore(body: unknown, a: string, b: string): { who: string; words: string } | null {
  if (!isObject(body) || !Array.isArray(body["decisions"])) return null;
  for (const d of body["decisions"]) {
    if (!isObject(d) || !isText(d["reason"])) continue;
    const pair = [d["node_a"], d["node_b"]];
    if (!pair.includes(a) || !pair.includes(b) || d["score_changed"] === true) continue;
    const name = d["decided_by_name"];
    const who = d["yours"] === true ? MATCH_WORDS.youSaid : isText(name) && name.trim() !== "" ? MATCH_WORDS.theySaid(name) : MATCH_WORDS.anotherSaid;
    return { who, words: MATCH_WORDS.saidNotSame(d["reason"]) };
  }
  return null;
}

/** A score as the panel says it: a whole percentage. */
export const percent = (score: number): number => Math.round(score * 100);

/** A weight as the panel says it: signed, one decimal place ("+4.1", "-1.2", "0.0"). */
export const weightSaid = (weight: number): string => `${weight > 0 ? "+" : ""}${weight.toFixed(1)}`;

/** A field's key in words: its underscores made spaces, its first letter a capital ("date_of_birth" is "Date of birth"). */
export function fieldName(key: string): string {
  const spaced = key.replace(/_+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** The total match weight a score is (log2 of its odds), and the starting point: the total less every field's weight. Only when the score
 * and every field's weight were recorded; otherwise `null`, and the panel draws no starting point (it never guesses one). */
export function weightsOf(match: Match): { total: number; start: number } | null {
  if (match.score === null || match.score <= 0 || match.score >= 1 || match.fields.length === 0) return null;
  if (match.fields.some((f) => f.weight === null)) return null;
  const total = Math.log2(match.score / (1 - match.score));
  const fields = match.fields.reduce((sum, f) => sum + (f.weight ?? 0), 0);
  return { total, start: total - fields };
}

/** A field's value on one item as the page already holds it (its properties, as the reader may see them); "Not held" otherwise. */
export function valueOn(graph: WorkingSetGraph | undefined, nodeId: string, field: string): string {
  if (!graph || !graph.hasNode(nodeId)) return MATCH_WORDS.notHeld;
  const properties = (graph.getNodeAttribute(nodeId, "data") as { properties?: Record<string, unknown> }).properties ?? {};
  const value = properties[field];
  return value === undefined || value === null || value === "" ? MATCH_WORDS.notHeld : String(value);
}

/** What is wrong with a reason before anything is sent, or `null`. */
export function reasonProblem(typed: string): string | null {
  const trimmed = typed.trim();
  if (trimmed === "") return MATCH_WORDS.enterReason;
  if (trimmed.length > MAX_REASON) return MATCH_WORDS.tooLong;
  return null;
}

function refusalOf(status: number, body: unknown): string {
  const detail = isObject(body) && isObject(body["detail"]) ? body["detail"] : undefined;
  if (status === 403 && detail?.["error"] === "right_required") return MATCH_WORDS.noRight(typeof detail["right"] === "string" ? detail["right"] : "work_matches");
  if (status === 404) return MATCH_WORDS.gone;
  return MATCH_WORDS.failed;
}

export function matchCalls(caseId: string, csrf: string, fetcher: Fetcher = (url, init) => fetch(url, init)) {
  const base = `/v1/investigations/${encodeURIComponent(caseId)}`;
  const call = async (path: string, init: { method: "GET" | "POST"; json?: unknown }): Promise<{ status: number; body: unknown } | null> => {
    try {
      const answer = await fetcher(`${base}/${path}`, {
        method: init.method,
        credentials: "same-origin",
        headers: { Accept: "application/json", "X-CSRF-Token": csrf, ...(init.json === undefined ? {} : { "Content-Type": "application/json" }) },
        ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
      });
      let body: unknown;
      try {
        body = await answer.json();
      } catch {
        body = undefined;
      }
      return { status: answer.status, body };
    } catch {
      return null;
    }
  };
  const read = async <T>(path: string, reader: (body: unknown) => T | undefined): Promise<Read<T>> => {
    const answer = await call(path, { method: "GET" });
    if (answer === null) return { refused: MATCH_WORDS.failed };
    if (answer.status !== 200) return { refused: refusalOf(answer.status, answer.body) };
    const ok = reader(answer.body);
    return ok === undefined ? { refused: MATCH_WORDS.failed } : { ok };
  };
  return {
    match: (linkId: string) => read(`links/${encodeURIComponent(linkId)}/match`, (body) => matchOf(body, linkId)),
    threshold: () => read("resolution/threshold", (body) => (isObject(body) && isNumber(body["threshold"]) ? body["threshold"] : undefined)),
    said: async (a: string, b: string): Promise<{ who: string; words: string } | null> => {
      const answer = await call("matches/decisions", { method: "GET" });
      return answer?.status === 200 ? saidBefore(answer.body, a, b) : null;
    },
    cluster: (clusterId: string) => read(`clusters/${encodeURIComponent(clusterId)}/explained`, (body) => clusterOf(body, clusterId)),
    /** The AI line, or `null` when it could not be had: the panel then leaves it out, and says nothing of a model. */
    ai: async (clusterId: string): Promise<string | null> => {
      const answer = await call(`clusters/${encodeURIComponent(clusterId)}/explained/ai`, { method: "POST", json: {} });
      return answer?.status === 200 ? (aiLineOf(answer.body, clusterId) ?? null) : null;
    },
    /** One press: `null` when sent, or the refusal in words. */
    confirm: async (a: string, b: string): Promise<string | null> => {
      const answer = await call("matches/confirm", { method: "POST", json: { node_a: a, node_b: b } });
      return answer?.status === 201 ? null : MATCH_WORDS.notDone;
    },
    /** With its reason: whether a decision is kept (so the match is shown again when a run changes its score), or the refusal. */
    notTheSame: async (a: string, b: string, reason: string): Promise<{ kept: boolean } | { refused: string }> => {
      const answer = await call("matches/not-the-same", { method: "POST", json: { node_a: a, node_b: b, reason: reason.trim() } });
      if (answer?.status !== 201) return { refused: MATCH_WORDS.notDone };
      return { kept: isObject(answer.body) && answer.body["kept"] === true };
    },
  };
}
