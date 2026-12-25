/**
 * The proposed link types of the Studio's Model step, as a page of the GOV.UK tree (slice IS2d; ADR-143 decision 9, ADR-090
 * Amendment 4; ADR-152 decisions 6, 7 and 12; FUNCTIONS row `studio-model-proposals`; scenario MP). The route, and what it draws:
 *
 *   GET  /studio/model/proposals?dataset=<dataset>                                 the dataset's proposals, a summary card each
 *   GET  /studio/model/proposals?dataset=<dataset>&proposal=<id>&decide=<accept|decline>   the same, with that proposal's decision form
 *   POST /studio/model/proposals                                              a decision: `dataset`, `proposal`, `decide`, `basis`, `reason`
 *
 * In the Studio's frame, with Model as the open place. Every read and write is made as the person (`conduit.ts`) and the Conduit
 * authorises each (rules 3 and 4): the list is read behind the right to accept types and the dataset's gate, and a decision is
 * always posted, never skipped on a guess of the person's rights, so the Conduit refuses what it refuses. A refusal of the list or of
 * a decision by the right or the dataset's gate is the one sentence (`refusalWords`), alike for both, with nothing of the list drawn.
 *
 * A decision sends exactly `{basis, reason}` (accept) or `{reason}` (decline), never the anti-forgery token or the case. No basis is
 * chosen for the person (rule 5: accepting is their act). A decision missing its basis or its reason is said, with what was typed
 * kept, and nothing is sent. A decision carried out is said once in a banner held in the session for the list's next view, never in
 * the address, so no link can make the page say something was decided. A list the page cannot read whole is said in words and never
 * drawn in part (rule 2).
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { POLE_CLASSES, PROPOSAL_WORDS, classSaid, decidable, endsOf, offered, readProposals, statusOf, titleOf } from "./views/modelProposalsWords.js";
import type { Basis, Decision, Proposal } from "./views/modelProposalsWords.js";
import { PLACES, refusalWords } from "./views/studioWords.js";
import { LIVE_WORDS } from "./views/modelLiveWords.js";
import { readVersions } from "./views/modelImpact.js";
import { personWords } from "./views/modelPageWords.js";
import { whenWords } from "./views/modelWords.js";

declare module "express-session" {
  interface SessionData {
    /** A decision just carried out: the list says so once, at its next view of that dataset (slice IS2d); or, for one going on
     * to Make live (0.7.6 item 8.18, `live`), the Make live page says it once instead. */
    proposalDecided?: { datasetId: string; words: string; live?: boolean };
  }
}

const PATH = "/studio/model/proposals";
const MAX_ID_CHARS = 200;
const MAX_REASON_CHARS = 2000;

/** The decision form open on one card: what was typed is kept, and which field the problem is about. */
interface OpenForm {
  id: string;
  decision: Decision;
  reason: string;
  basis: Basis | "";
  wrong: "basis" | "reason" | "class" | null;
  /** ET-S (0.7.7): an entity type's acceptance, with the class the data engineer chose (the proposer's until changed). */
  kind?: "link" | "entity";
  poleClass?: string;
  /** 0.7.6 item 8.18: an accept that goes on to the existing Make live page (v9's "Make version N live"). */
  live?: boolean;
}

interface CardView {
  anchor: string | null;
  title: string;
  name: string | null;
  status: { words: string; tag: string } | null;
  lines: string[];
  /** The From and Impact cells (izi 053): who proposed it and when; what it adds, in the proposal's own ends. */
  from: string;
  impact: string;
  /** 0.7.6 item 8.18p: the link's ends, in the Proposal cell (they were the Impact column's before 8.18's read). */
  ends: string | null;
  actions: { text: string; href: string; label: string }[];
  form: (OpenForm & { verb: string; cancel: string }) | null;
}

interface PageView {
  kind: "none" | "refused" | "unreadable" | "list";
  heading: string;
  intro: string;
  cards: CardView[];
  empty: boolean;
  banner: string | null;
  problem: string | null;
  /** The field the problem is about, for the error summary's link. */
  problemHref: string | null;
  back: string;
  /** The Versions box: the rows, or why there are none to draw. */
  versions: { kind: "rows"; rows: { name: string; live: boolean; made: string; changed: string }[] } | { kind: "refused" } | { kind: "none" };
  makeLive: { text: string; href: string } | null;
}

const listHref = (datasetId: string): string => `${PATH}?dataset=${encodeURIComponent(datasetId)}`;

async function ask(conduit: Conduit, call: Parameters<Conduit>[0]): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

/**
 * 0.7.6 item 8.18p: each shown proposal's impact if made live, through 8.18r's read as the person (the count of its links the reader can
 * see and the deployed pipelines they may see that would need attention). A withheld proposal is not asked; a read that fails, or an
 * answer that withholds, is said in one sentence, never a count.
 */
async function impactsOf(conduit: Conduit, datasetId: string, list: readonly Proposal[]): Promise<Map<string, string>> {
  const said = new Map<string, string>();
  for (const p of list) {
    if (p.withheld) continue;
    const reply = await ask(conduit, { path: v1("datasets", datasetId, "model", "proposals", p.id, "impact") });
    const body = reply?.status === 200 ? (reply.json as { words?: unknown; withheld?: unknown } | undefined) : undefined;
    said.set(p.id, body !== undefined && body.withheld !== true && typeof body.words === "string" && body.words !== "" ? body.words : PROPOSAL_WORDS.impactUnread);
  }
  return said;
}

function cardsOf(list: Proposal[], datasetId: string, form: OpenForm | null, readOnly: boolean, makeLive: PageView["makeLive"], impacts: ReadonlyMap<string, string>): CardView[] {
  return list.map((p) => {
    if (p.withheld) {
      // That it exists and is above the reader's clearance, and nothing else: no id, no word, no action.
      return { anchor: null, title: PROPOSAL_WORDS.withheldTitle, name: null, status: null, lines: [PROPOSAL_WORDS.withheldWhy], ends: null, from: "", impact: "", actions: [], form: null };
    }
    const title = p.kind === "entity" ? PROPOSAL_WORDS.newTypeTitle(titleOf(p)) : titleOf(p);
    const href = (decision: Decision): string =>
      `${PATH}?${new URLSearchParams({ dataset: datasetId, proposal: p.id, decide: decision }).toString()}`;
    // 0.7.6 item 8.18p: the link's ends describe the proposal; v8's Impact column is the read's words; From its submission when it has one.
    // ET-S (0.7.7): an entity type has no ends: the class it sits under, and why it was proposed (the prototype v1.5's From cell).
    const entity = p.kind === "entity" && p.pole_class !== null;
    const lines = [entity ? PROPOSAL_WORDS.whyNew(p.reason) : PROPOSAL_WORDS.means(p.reason)];
    const ends = entity ? PROPOSAL_WORDS.sitsUnder(classSaid(p.pole_class as string)) : `${endsOf(p)}.`;
    const from = p.submission !== null ? PROPOSAL_WORDS.fromSubmission(p.submission.added_by, p.submission.verified_by) : PROPOSAL_WORDS.proposedBy(p.proposed_by, (p.proposed_at ?? "").slice(0, 10));
    const impact = impacts.get(p.id) ?? PROPOSAL_WORDS.impactUnread;
    if (p.decision_reason && p.status !== "pending") lines.push(PROPOSAL_WORDS.decided(p.decided_by, p.decision_reason));
    const open = form !== null && form.id === p.id && !readOnly ? form : null;
    const actions: CardView["actions"] = [];
    if (!readOnly && open === null && decidable(p)) {
      // 0.7.6 item 8.18 (D-190, reading 1): v9's one button, Make version N live, for a person Make live is offered to: the accept form,
      // then the existing Make live page with that version. Accepting stays the person's act (rule 5); Make live keeps its gates.
      if (makeLive !== null && p.status !== "accepted") actions.push({ text: makeLive.text, href: `${href("accept")}&then=live`, label: PROPOSAL_WORDS.liveLink(makeLive.text, title) });
      else actions.push({ text: PROPOSAL_WORDS.addText(p.status === "accepted"), href: href("accept"), label: PROPOSAL_WORDS.addLink(title, p.status === "accepted") });
      if (offered(p, "decline")) actions.push({ text: PROPOSAL_WORDS.turnDownText, href: href("decline"), label: PROPOSAL_WORDS.declineLink(title) });
    }
    // An accepted type waiting in the draft: the way on is the existing Make live page, naming the version it would make.
    if (!readOnly && open === null && p.status === "accepted" && p.in_model === "draft" && makeLive !== null) actions.push({ ...makeLive, label: makeLive.text });
    return {
      anchor: `proposal-${p.id}`,
      title,
      name: p.name,
      status: statusOf(p),
      lines,
      ends,
      from,
      impact,
      actions,
      form:
        open === null
          ? null
          : {
              ...open,
              verb: open.live === true ? PROPOSAL_WORDS.liveVerb : PROPOSAL_WORDS.verb[open.decision],
              cancel: `${listHref(datasetId)}#proposal-${p.id}`,
              // ET-S (0.7.7): Sits under, the proposer's class chosen until the data engineer changes it, said with who chose it.
              entity: entity
                ? {
                    legend: PROPOSAL_WORDS.sitsUnderLegend(p.name),
                    hint: p.submission === null
                      ? PROPOSAL_WORDS.choseItUnnamed(classSaid(p.pole_class as string))
                      : PROPOSAL_WORDS.choseIt(p.submission.added_by, classSaid(p.pole_class as string)),
                    classes: POLE_CLASSES.map((value) => ({ value, text: classSaid(value), checked: (open.poleClass || p.pole_class) === value })),
                  }
                : null,
            },
    };
  });
}

/**
 * A refused page says nothing of what waits in the dataset: the frame's count of proposals (the Model tab's label, the opening note)
 * is taken off, whatever Needs you answered (the real route counts only for a holder of the right, but the page does not lean on it).
 */
function withoutCounts(frame: Frame): Frame {
  return {
    ...frame,
    proposed: 0,
    openingNote: null,
    reminder: null,
    tabs: frame.tabs.map((tab) => ({ ...tab, label: PLACES.find((place) => place.id === tab.id)?.label ?? tab.label })),
  };
}

function render(req: Request, res: Response, frame: Frame, view: PageView, status = 200): void {
  if (view.kind === "refused") frame = withoutCounts(frame);
  res.status(status).render("studio/model-proposals", context(req, frame, { title: PROPOSAL_WORDS.title, heading: PROPOSAL_WORDS.pageHeading, pv: view, pw: PROPOSAL_WORDS }));
}

function bare(frame: Frame, kind: PageView["kind"], problem: string | null = null): PageView {
  return {
    kind,
    heading: PROPOSAL_WORDS.heading(0),
    intro: PROPOSAL_WORDS.intro(frame.datasetName),
    cards: [],
    empty: false,
    banner: null,
    problem,
    problemHref: null,
    back: `/studio/model?dataset=${encodeURIComponent(frame.datasetId ?? "")}`,
    versions: { kind: "none" },
    makeLive: null,
  };
}

/**
 * Reads the list once and draws the page: the cards, a form open on one of them, a problem above them, the banner of a decision just
 * made. A refused or unreadable list draws none of it.
 */
async function show(
  req: Request,
  res: Response,
  frame: Frame,
  over: { form?: OpenForm | null; problem?: string | null; readOnly?: boolean; status?: number; problemHref?: string | null } = {},
): Promise<void> {
  if (frame.datasetId === null || frame.conduit === undefined) {
    render(req, res, frame, bare(frame, "none"));
    return;
  }
  const reply = await ask(frame.conduit, { path: v1("datasets", frame.datasetId, "model", "proposals") });
  if (reply?.status === 401 || reply?.status === 403 || reply?.status === 404) {
    const words = refusalWords(reply.status, undefined, PROPOSAL_WORDS.refusedWhat);
    render(req, res, frame, bare(frame, "refused", words), reply.status);
    return;
  }
  const list = reply?.status === 200 ? readProposals(reply.json) : undefined;
  const versions = await versionsBox(frame);
  if (list === undefined) {
    render(req, res, frame, bare(frame, "unreadable", PROPOSAL_WORDS.unreadable), 502);
    return;
  }
  // The banner is the session's, once, and only for the dataset it was decided in.
  // One going on to Make live (8.18) is Make live's to say, not the list's.
  const held = req.session.proposalDecided?.live === true ? undefined : req.session.proposalDecided;
  if (held !== undefined) delete req.session.proposalDecided;
  const banner = held !== undefined && held.datasetId === frame.datasetId ? held.words : null;
  let form = over.form ?? null;
  let problem = over.problem ?? null;
  if (form !== null && !list.some((p) => p.id === form?.id && offered(p, form.decision))) {
    // A form asked for a proposal the list does not offer for that decision: there is nothing to decide.
    form = null;
    problem = problem ?? PROPOSAL_WORDS.gone;
  }
  render(
    req,
    res,
    frame,
    {
      kind: "list",
      heading: PROPOSAL_WORDS.heading(list.filter(decidable).length),
      intro: PROPOSAL_WORDS.intro(frame.datasetName),
      cards: cardsOf(list, frame.datasetId, form, over.readOnly === true, versions.makeLive, await impactsOf(frame.conduit, frame.datasetId, list)),
      empty: list.length === 0,
      banner,
      problem,
      problemHref: problem !== null && form !== null ? (over.problemHref ?? null) : null,
      back: `/studio/model?dataset=${encodeURIComponent(frame.datasetId)}`,
      versions: versions.box,
      makeLive: null,
    },
    over.status ?? 200,
  );
}

/**
 * The Versions box (izi 053): `GET …/model/versions` as the person, read behind the right to edit the model as it always is. Refused, the box
 * says so and draws no row; a version list the page cannot read whole is not drawn in part (rule 2). With a draft open, a link to the
 * existing Make live page names the version it would make.
 */
async function versionsBox(frame: Frame): Promise<{ box: PageView["versions"]; makeLive: PageView["makeLive"] }> {
  const none = { box: { kind: "none" } as PageView["versions"], makeLive: null };
  if (frame.datasetId === null || frame.conduit === undefined) return none;
  if (frame.rights !== null && !frame.rights.has("edit_target_model")) return { box: { kind: "refused" }, makeLive: null };
  const reply = await ask(frame.conduit, { path: v1("datasets", frame.datasetId, "model", "versions") });
  if (reply !== undefined && [401, 403, 404].includes(reply.status)) return { box: { kind: "refused" }, makeLive: null };
  const versions = reply?.status === 200 ? readVersions(reply.json) : undefined;
  if (versions === undefined) return none;
  const newest = versions.reduce((n, v) => Math.max(n, v.version), 0);
  return {
    box: {
      kind: "rows",
      rows: versions.map((v) => ({
        name: LIVE_WORDS.versionName(v.version),
        live: v.state === "live",
        made: [personWords(v.made_live_by, frame.meId, v.made_live_by_name), v.made_live_at === null ? null : whenWords(v.made_live_at)].filter((x) => x !== null && x !== "").join(" · "),
        changed: LIVE_WORDS.holds(v.packs, v.extensions, v.reverted_from),
      })),
    },
    makeLive: { text: PROPOSAL_WORDS.makeLiveText(newest + 1), href: `/studio/model?${new URLSearchParams({ dataset: frame.datasetId, view: "make-live" }).toString()}` },
  };
}

const asDecision = (value: string | undefined): Decision | null => (value === "accept" || value === "decline" ? value : null);
const asBasis = (value: string | undefined): Basis | "" => (value === "direct" || value === "probabilistic" ? value : "");
const plainId = (value: string | undefined): string | null =>
  value !== undefined && value !== "" && value.length <= MAX_ID_CHARS && /^[A-Za-z0-9._:-]+$/.test(value) && !/^\.+$/.test(value) ? value : null;

async function proposalsGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, {
    path: PATH,
    place: "model",
    dataset: one(req.query["dataset"]),
  });
  if (frame === "sent") return;
  const decision = asDecision(one(req.query["decide"]));
  const id = plainId(one(req.query["proposal"]));
  const live = decision === "accept" && one(req.query["then"]) === "live";
  const form: OpenForm | null = decision !== null && id !== null ? { id, decision, reason: "", basis: "", wrong: null, live } : null;
  // A form asked for with a proposal id the page cannot use is a proposal not there to decide.
  const askedOdd = one(req.query["decide"]) !== undefined && form === null;
  await show(req, res, frame, { form, ...(askedOdd ? { problem: PROPOSAL_WORDS.gone } : {}) });
}

function fieldsOf(req: Request): Record<string, string> {
  const fields: Record<string, string> = {};
  const body: unknown = req.body;
  if (typeof body === "object" && body !== null) {
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) if (typeof value === "string") fields[key] = value;
  }
  return fields;
}

async function proposalsPost(req: Request, res: Response): Promise<void> {
  const fields = fieldsOf(req);
  const frame = await loadFrame(req, res, { path: PATH, place: "model", dataset: fields["dataset"] });
  if (frame === "sent") return;
  const decision = asDecision(fields["decide"]);
  const id = plainId(fields["proposal"]);
  if (decision === null || id === null) {
    res.status(400);
    await show(req, res, frame, { problem: PROPOSAL_WORDS.gone, status: 400 });
    return;
  }
  const reason = (fields["reason"] ?? "").slice(0, MAX_REASON_CHARS + 1);
  const basis = asBasis(fields["basis"]);
  // ET-S (0.7.7): an entity type's acceptance takes its class, not a basis (the Conduit refuses a link type sent without one).
  const kind = fields["kind"] === "entity" ? "entity" : "link";
  const poleClass = POLE_CLASSES.includes(fields["pole_class"] ?? "") ? (fields["pole_class"] as string) : "";
  // 0.7.6 item 8.18: on to Make live after the accept, for a person Make live is offered to (the right to edit the model).
  const live = decision === "accept" && fields["then"] === "live";
  const typed: OpenForm = { id, decision, reason, basis, wrong: null, live, kind, poleClass };
  // The page's own checks, in the screen's order: the basis (an entity type's class), then the reason. Nothing is sent until both are.
  if (decision === "accept" && kind === "entity" && poleClass === "") {
    await show(req, res, frame, { form: { ...typed, wrong: "class" }, problem: PROPOSAL_WORDS.noClass, problemHref: "#decision-class-person", status: 422 });
    return;
  }
  if (decision === "accept" && kind === "link" && basis === "") {
    await show(req, res, frame, { form: { ...typed, wrong: "basis" }, problem: PROPOSAL_WORDS.noBasis, problemHref: "#decision-basis-direct", status: 422 });
    return;
  }
  if (reason.trim() === "") {
    await show(req, res, frame, { form: { ...typed, wrong: "reason" }, problem: PROPOSAL_WORDS.noReason, problemHref: "#decision-reason", status: 422 });
    return;
  }
  if (frame.datasetId === null || frame.conduit === undefined) {
    await show(req, res, frame);
    return;
  }
  const body = decision !== "accept" ? { reason: reason.trim() } : kind === "entity" ? { reason: reason.trim(), pole_class: poleClass } : { basis, reason: reason.trim() };
  const reply = await ask(frame.conduit, {
    method: "POST",
    path: v1("datasets", frame.datasetId, "model", "proposals", id, decision),
    json: body,
  });
  const said = reply?.json as { error?: unknown; detail?: unknown; name?: unknown; label?: unknown } | undefined;
  if (reply?.status === 200) {
    const title = typeof said?.label === "string" && said.label.trim() !== "" ? said.label.trim() : typeof said?.name === "string" ? said.name : "The proposed link type";
    const onToMakeLive = live && (frame.rights === null || frame.rights.has("edit_target_model"));
    req.session.proposalDecided = { datasetId: frame.datasetId, words: decision === "accept" ? PROPOSAL_WORDS.added(title) : PROPOSAL_WORDS.declined(title), ...(onToMakeLive ? { live: true } : {}) };
    res.redirect(303, onToMakeLive ? `/studio/model?${new URLSearchParams({ dataset: frame.datasetId, view: "make-live" }).toString()}` : listHref(frame.datasetId));
    return;
  }
  const detail = typeof said?.detail === "string" && said.detail.trim() !== "" ? said.detail : null;
  if (reply?.status === 401 || reply?.status === 403 || (reply?.status === 404 && said?.error !== "proposal_not_found")) {
    // The right, or the dataset's gate: the list's own refusal, and nothing of the list.
    const words = refusalWords(reply.status, undefined, PROPOSAL_WORDS.refusedWhat);
    render(req, res, frame, bare(frame, "refused", words), reply.status);
    return;
  }
  if (reply?.status === 404) {
    await show(req, res, frame, { problem: PROPOSAL_WORDS.gone, status: 404 });
    return;
  }
  // ET-S (0.7.7): the draft's own refusal, in its words (a type retired with another class, INT 036 B2), the form kept as typed.
  if (reply?.status === 409 && said?.error === "model_refused" && detail !== null) {
    await show(req, res, frame, { form: typed, problem: detail, problemHref: "#decision-reason", status: 409 });
    return;
  }
  if (reply?.status === 409 && said?.error === "composite_read_only" && detail !== null) {
    await show(req, res, frame, { problem: detail, readOnly: true, status: 409 });
    return;
  }
  if (reply?.status === 422 && said?.error === "proposal_refused" && detail !== null) {
    await show(req, res, frame, { problem: detail, status: 422 });
    return;
  }
  // A Conduit that failed, or an answer the page cannot read: nothing was decided, and what was typed is kept.
  await show(req, res, frame, { form: typed, problem: PROPOSAL_WORDS.failed, problemHref: "#decision-reason", status: reply === undefined || reply.status >= 500 ? 502 : reply.status });
}

export const modelProposals: PageModule = {
  id: "studio-model-proposals",
  path: "/studio/model/proposals",
  methods: ["GET", "POST"],
  // The GOV.UK tree's alone (slice IS2d; the Default twin is owed for 0.7.5). Under Model, and not a place of its own: Model is.
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await proposalsPost(req, res);
    else await proposalsGet(req, res);
  },
};
