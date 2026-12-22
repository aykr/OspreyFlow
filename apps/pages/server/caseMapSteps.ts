/**
 * The case map's Play in one read (0.7.6 item 6.2; ADR-087 Amendment 1, proposed; the frozen v8 prototype's `OFTL` Play): which of this
 * render's places have events in each step of the span Play will play, read once for the whole span, never once a step (rule 10).
 *
 * `POST /v1/analytics/time-steps` with `{filter: {investigation_scope, node_ids, window}, step_seconds}`, as the person: the filter is the
 * case and this render's own items (as `caseMapDates.ts` asks), the window `intervalOf`'s (the first day's start to the start of the day
 * after the last), the step a day, or a week where the strip draws weeks. The route is behind `investigate` and its adapter filters in its
 * own `WHERE` before anything is counted (rule 3), so a hidden event lights no place in any step. The answer the page gets is each step's
 * lit places, as indices into the places it draws: no node id and no count leaves the server (rule 7).
 *
 * A span past the read's ceiling is refused whole by the read (409 `limit_exceeded`); its sentence is said whole, and nothing is played
 * (rule 2: Play is never cut to the steps that fit). A read that fails, or is refused for want of a right, plays nothing and says so.
 */
import { v1 } from "./conduit.js";
import type { Call, Reply } from "./conduit.js";
import { MAP_STRIP_WORDS } from "./views/caseMapStripWords.js";
import { rightName } from "./views/helpWords.js";
import { intervalOf } from "./views/timelineWords.js";
import type { DateWindow } from "./views/timelineWords.js";

const DAY_SECONDS = 86_400;

/** What the page answers Play: each step's lit places, in order, from `from`, a step being `step` days. */
export interface StepsAnswer {
  from: string;
  step: number;
  places: number;
  steps: number[][];
}

export type StepsReply = { status: number; body: StepsAnswer | { problem: string } };

function rightOf(reply: Reply): string | undefined {
  const detail = (reply.json as { detail?: { error?: unknown; right?: unknown } } | null)?.detail;
  return reply.status === 403 && typeof detail === "object" && detail !== null && detail.error === "right_required" && typeof detail.right === "string" && /^[a-z][a-z_]*$/.test(detail.right)
    ? detail.right
    : undefined;
}

/** The read's steps, each its ids with more than no events; `undefined` when the answer is not the route's shape. */
function stepsOf(json: unknown): Record<string, unknown>[] | undefined {
  const steps = (json as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps)) return undefined;
  const out: Record<string, unknown>[] = [];
  for (const s of steps) {
    const counts = (s as { counts?: unknown } | null)?.counts;
    if (typeof counts !== "object" || counts === null || Array.isArray(counts)) return undefined;
    out.push(counts as Record<string, unknown>);
  }
  return out;
}

/** Play's steps over `window`, a step being `stepDays` days, read once as the person. */
export async function stepsPart(
  call: (what: Call) => Promise<Reply>,
  caseId: string,
  nodeIds: readonly string[],
  places: number,
  indexOf: ReadonlyMap<string, number>,
  window: DateWindow,
  stepDays: number,
  ended: () => never,
): Promise<StepsReply> {
  const ids = [...new Set(nodeIds)].sort();
  if (ids.length === 0) return { status: 400, body: { problem: MAP_STRIP_WORDS.playNoItems } };
  const reply = await call({
    method: "POST",
    path: v1("analytics", "time-steps"),
    json: { filter: { investigation_scope: caseId, node_ids: ids, window: intervalOf(window) }, step_seconds: stepDays * DAY_SECONDS },
  });
  if (reply.status === 401) ended();
  if (reply.status === 409) {
    const refusal = reply.json as { error?: unknown; detail?: unknown } | null;
    if (refusal?.error === "limit_exceeded" && typeof refusal.detail === "string" && refusal.detail.trim() !== "") return { status: 409, body: { problem: MAP_STRIP_WORDS.playRefused(refusal.detail) } };
  }
  const read = reply.status === 200 ? stepsOf(reply.json) : undefined;
  if (read === undefined) {
    const right = rightOf(reply);
    return right === undefined ? { status: 502, body: { problem: MAP_STRIP_WORDS.playFailed } } : { status: 403, body: { problem: MAP_STRIP_WORDS.playRightNeeded(rightName(right)) } };
  }
  const steps = read.map((counts) => {
    const lit = new Set<number>();
    for (const [id, n] of Object.entries(counts)) {
      const index = indexOf.get(id);
      if (index !== undefined && index < places && typeof n === "number" && n > 0) lit.add(index);
    }
    return [...lit].sort((a, b) => a - b);
  });
  return { status: 200, body: { from: window.from, step: stepDays, places, steps } };
}
