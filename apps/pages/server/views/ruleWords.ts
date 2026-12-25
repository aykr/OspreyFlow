/**
 * The words of one rule's page and of *Changes*, the case's rule audit, and their strict readers (slice RM2a2; ADR-146 decisions 3, 5
 * and 6; ADR-109 ruling 1; FUNCTIONS row `alert-rules`; scenario RU from RU14). React's words: a rule's parameters and sentence
 * (`apps/workspace/src/alerts/RulesPanel.tsx`, `describeParams`, `runsWords`, `statusWords`; `apps/workspace/src/alerts/sentence.ts`,
 * `sentenceSummary`, `scheduleWords`), its versions, schedule and runs (`apps/workspace/src/alerts/RuleChanges.tsx`) and the audit's
 * entries (`apps/workspace/src/alerts/RuleAuditPanel.tsx`). They are carried here as plain functions over the bodies the routes send:
 * the page cannot import React's files, and the rule's sentence is read from the rule the list sent (the sentence route reads a drawn
 * pattern back, not a rule). People are named by the names the routes send, "someone" otherwise, never by an id (rule 7). Times are the
 * pages' own (`whenOf`: "22 November 2026, 06:00 UTC"). Nothing here is a call or a right. Plain words, British English.
 */
import { whenOf } from "./alertQueueWords.js";
import { isDay, isList, isNumber, isObject, isText, oneOf, optional } from "./packTrendsWords.js";

type Fields = Record<string, unknown>;

/** `glass-shared`'s `money` (`packages/glass-shared/src/alerts/names.ts`), carried: the page service's build reads the package's published entry, which does not
 * export it. */
const MONEY = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const money = (amount: number): string => MONEY.format(amount);

export const RULE_WORDS = {
  summaryCaption: "About this rule",
  looksFor: "What it looks for",
  whenItRuns: "When it runs",
  state: "Draft or live",
  /** RULE-ED (R113): the way to a waiting draft. */
  openDraft: "Open the draft: preview, test and deploy",
  dataset: "Dataset",
  made: "Made",
  whose: "Whose alerts",
  justMe: "Its alerts are for its author alone.",
  versionsTitle: "Versions",
  versionsLabel: (name: string): string => `Versions of ${name}`,
  noVersions: "It has no versions yet.",
  scheduleTitle: "Schedule and runs",
  runsLabel: (name: string): string => `Runs of ${name}`,
  runs: (schedule: string): string => `Runs ${schedule}`,
  nextRun: (when: string | undefined): string => `Next run ${when ?? "not yet known"}.`,
  notRunYet: "It has not run yet.",
  /** 0.7.7 item 0.19: the last run failed because its owner, who it runs as, cannot read its drawn pattern. */
  cannotReadPattern: "This rule can't run: its owner can't read the pattern it uses",
  filesTitle: "The rule's files",
  filesLede: "The rule as the standards write it: BPMN 2.0 for the steps, DMN for the decision.",
  download: (kind: string): string => `Download as ${kind.toUpperCase()}`,
  recorded: "Each download is recorded in the export ledger, with who downloaded it and when.",
  noFiles: "Only a rule written as a sentence, for one dataset, has BPMN and DMN files.",
  openedFrom: (title: string): string => `Opened from alert “${title}”, which this rule raised.`,
  backToAlert: "← Back to the alert",
  showAlerts: "Show its alerts",
  changesLink: "Changes to this case's rules",
  backToRules: "Back to all alert rules",
  none: "—",
  someone: "someone",
  changesTitle: "Changes to this case's rules",
  changesLede:
    "Every rule made live and stopped, every run, alert raised and failure, and every hold, release and rejection, newest first. " +
    "An entry about something you cannot see is not shown, and is not counted.",
  showing: (first: number, last: number, total: number): string =>
    total === 0
      ? "There are no entries yet."
      : last < first
        ? `There are no entries after the first ${first - 1} of ${total}.`
        : `Showing ${first} to ${last} of ${total} entr${total === 1 ? "y" : "ies"}.`,
  auditCaption: "Rule audit",
  auditColumns: ["When", "Who", "What", "Detail"],
  showMore: "Show more",
  unreadable: "The rule could not be read just now. Nothing is shown. Try again in a few minutes.",
  auditUnreadable: "The changes could not be read just now. Nothing is shown. Try again in a few minutes.",
  // W14 (ADR-146 Amendment 14; the 0.7.7 drawing's rule page): stopping a rule, asking to stop one for every case, deciding or withdrawing
  // that request, and starting a paused private rule again. On screen the word is "Stopped", never "retired".
  stopButton: "Stop this rule",
  stopTitle: (name: string): string => `Stop “${name}”?`,
  stopPoints: [
    "It raises no more alerts, for anyone in this case.",
    "Its open alerts stay open, and still need closing.",
    "It can't be started again. To run it again, write a new rule.",
  ],
  keepRunning: "Keep it running",
  everyCase: "This rule covers every case. Only an administrator can ask to stop it, and a second one approves.",
  askButton: "Ask to stop this rule",
  youAsked: "You asked to stop this rule. It keeps running until a second administrator approves.",
  withdrawButton: "Withdraw the request",
  /** The reason `…/reject` is sent when the person who asked withdraws (the route asks for one). */
  withdrawReason: "Withdrawn by the administrator who asked.",
  askedOfYou: "An administrator asked to stop this rule. It keeps running until you decide.",
  approveButton: "Approve: stop the rule",
  turnDownButton: "Turn down",
  whyLabel: "Why are you turning it down?",
  whyHint: "The person who asked sees this.",
  whyMissing: "Enter why you are turning it down",
  whyTooLong: "Why you are turning it down must be 1,000 characters or fewer",
  back: "Back",
  paused: "An administrator paused this rule. It raises no alerts while it is paused.",
  startAgainButton: "Start it again",
  successTitle: "Success",
  done: {
    stopped: "The rule is stopped. It raises no more alerts.",
    asked: "Your request to stop this rule is with a second administrator.",
    withdrawn: "Request withdrawn. The rule keeps running.",
    approved: "The rule is stopped in every case. Alerts already open stay open.",
    "turned-down": "Turned down. The rule keeps running.",
    "started-again": "The rule is running again, for you alone.",
  } as Record<string, string>,
  refusedNow: "That could not be done: the rule may have changed since you opened it. It is shown as it is now.",
  actFailed: "That could not be done just now. Nothing was changed. Try again in a few minutes.",
} as const;

// ------------------------------------------------------------------------------------------------ React's words, carried

const WEEKDAY_WORDS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** `sentence.ts`'s `scheduleWords`. */
function scheduleWords(schedule: unknown): string {
  if (!isObject(schedule)) return "on a schedule";
  const at = `at ${String(isNumber(schedule["hour"]) ? schedule["hour"] : 6).padStart(2, "0")}:00`;
  if (schedule["every"] === "weekly") {
    const day = isNumber(schedule["weekday"]) ? schedule["weekday"] : 1;
    return `every ${WEEKDAY_WORDS[day - 1] ?? "Monday"} ${at}`;
  }
  return `every day ${at}`;
}

const OP_WORDS: Record<string, string> = {
  equals: "is",
  one_of: "is one of",
  above: "is above",
  below: "is below",
  within_area: "is within a drawn area",
  within_time: "is within a time window",
};

const a = (noun: string): string => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
const areaName = (area: unknown): string => (isObject(area) && isText(area["name"]) ? area["name"] : "a drawn area");

/** `sentence.ts`'s `sentenceSummary`: a deployed sentence in short words. */
export function sentenceWords(sentence: Fields): string {
  const subject = String(sentence["subject"]);
  const parts = [`When ${a(subject)}`];
  const conditions = isList(sentence["conditions"]) ? (sentence["conditions"] as Fields[]) : [];
  if (conditions.length) {
    parts[0] +=
      " whose " +
      conditions
        .map((c) => {
          const name = String(c["property"]).replace(/_/g, " ");
          if (c["op"] === "one_of") return `${name} is one of ${(isList(c["values"]) ? c["values"] : []).map(String).join(", ")}`;
          if (c["op"] === "within_area") return `${name} is within ${areaName(c["area"])}`;
          if (c["op"] === "within_time") return `${name} is within a time window`;
          return `${name} ${OP_WORDS[String(c["op"])] ?? String(c["op"])} ${String(c["value"])}`;
        })
        .join(" and ");
  }
  const r = isObject(sentence["relationship"]) ? sentence["relationship"] : undefined;
  if (r?.["kind"] === "linked") parts.push(`is linked by ${String(r["link_type"])}${isText(r["other_type"]) ? ` to ${a(r["other_type"])}` : ""}`);
  if (r?.["kind"] === "within_steps") parts.push(`is within ${String(r["steps"])} step(s) of ${a(String(r["other_type"]))}`);
  if (r?.["kind"] === "at_location") parts.push(`is at a location within ${areaName(r["area"])}`);
  if (r?.["kind"] === "on_hotlist") parts.push("is on one of its author's hotlists");
  if (r?.["kind"] === "on_screening_list") parts.push("is on a screening list");
  const f = isObject(sentence["frequency"]) ? sentence["frequency"] : undefined;
  if (f?.["kind"] === "count") parts.push(`${String(f["at_least"])} or more times by ${String(f["link_type"])} within ${String(f["within_days"])} day(s)`);
  if (f?.["kind"] === "amount") {
    parts.push(`a total ${String(f["amount_property"])} over ${String(f["over"])} by ${String(f["link_type"])} within ${String(f["within_days"])} day(s)`);
  }
  if (f?.["kind"] === "first_time") parts.push(`for the first time ever by ${String(f["link_type"])}`);
  const st = isObject(sentence["strength"]) ? sentence["strength"] : undefined;
  if (st?.["kind"] === "connection_strength") {
    parts.push(
      `the connection strength with ${isText(st["other_type"]) ? a(st["other_type"]) : "anything"}${isText(st["link_type"]) ? ` by ${st["link_type"]}` : ""} reaches ${String(st["reaches"])}${st["scale"] === "client" ? " on the raw-sum scale" : ""}`,
    );
  }
  if (st?.["kind"] === "shared_attribute_rarity") parts.push(`the shared-attribute rarity with another ${subject} reaches ${String(st["reaches"])}`);
  const team = sentence["team"];
  const scope = isText(sentence["scope"]) ? sentence["scope"] : "this_case";
  const whom =
    scope === "just_me"
      ? "its author alone"
      : scope === "deployment"
        ? "every case's team"
        : team === "my_team"
          ? "its author's team"
          : team === "team"
            ? "its team alone"
            : "the case team";
  const scheduled = sentence["runs"] === "schedule" ? `, ${scheduleWords(sentence["schedule"])}` : "";
  const severity = isText(sentence["severity"]) ? sentence["severity"] : "medium";
  return `${parts.join(", ")}: a ${severity}-severity alert for ${whom}${scheduled}${sentence["on_hit"] === "hold" ? ", its rows held for review" : ""}.`;
}

/** `RulesPanel.tsx`'s `describeParams`, the rule's parameters in words (a saved pattern by its place, as React says it without a name). */
export function paramsWords(params: Fields): string {
  const n = (key: string): number => (isNumber(params[key]) ? params[key] : 0);
  const texts = (key: string): string[] => (isList(params[key]) ? (params[key] as unknown[]).map(String) : []);
  switch (params["typology"]) {
    case "structuring":
      return `${n("minimum_count")}+ movements each under ${money(n("threshold"))}, summing past it, within ${n("window_days")} day(s)`;
    case "rapid_movement":
      return `${Math.round(n("keep_fraction") * 100)}% or more leaving within ${n("within_hours")} hour(s) of arriving`;
    case "kyc_screening": {
      const owners = params["screen_owners"] !== false;
      return `new customers' names${owners ? `, and owners holding ${n("owner_threshold")}% or more,` : ""} screened at ${n("min_score")} or closer`;
    }
    case "shared_attributes":
      return `a new customer's ${texts("kinds").join(", ")} already used by ${n("min_others")} or more other customers`;
    case "document_verification":
      return "a new customer with no valid verifying document (none, expired or marked fraudulent); checked again daily as documents lapse";
    case "high_risk_jurisdiction":
      return `a payment to or from an account held in ${texts("jurisdictions").join(", ")} (its IBAN country code)`;
    case "large_cash": {
      const words = texts("cash_types").map((k) => (k === "CASH_IN" ? "paid in" : "drawn out")).join(" or ");
      return `cash ${words} of ${money(n("threshold"))} or more in one movement`;
    }
    case "dormant_reactivated":
      return `an account moving money again after ${n("dormant_days")} days or more without a movement; runs after each load commits`;
    case "velocity_rise": {
      const measure = params["measure"] === "amount" ? "amount moved" : "movements";
      return `an account's ${measure} over the last ${n("recent_days")} day(s) at ${n("factor")} times or more its own daily rate over the ${n("baseline_days")} days before, with ${n("min_recent")} or more movements; runs after each load commits`;
    }
    case "sentence":
      return sentenceWords(params["sentence"] as Fields);
    case "pattern":
      // Its severity, as a sentence rule's (the S4 review's S2): medium where unsaid, as its alerts were raised.
      return `matches of the drawn pattern (a pattern saved in the Query builder), up to ${n("max_matches")} items: a ${isText(params["severity"]) ? params["severity"] : "medium"}-severity alert`;
    default:
      return `value back where it started in ${n("max_hops")} movements or fewer, within ${n("window_days")} day(s)`;
  }
}

/** `RulesPanel.tsx`'s `runsWords`. */
function runsWords(rule: Fields): string {
  if (rule["trigger"] === "schedule") {
    const params = rule["params"] as Fields;
    const schedule = isObject(params["sentence"]) ? params["sentence"]["schedule"] : undefined;
    return `Runs on a schedule, ${scheduleWords(schedule)} (Europe/London), as its author`;
  }
  if (rule["trigger"] === "list_refresh") return "Runs when its screening list refreshes, as its author";
  if (rule["trigger"] === "pre_commit") {
    const budget = isNumber(rule["budget_ms"]) ? rule["budget_ms"] : 5000;
    return `Judges each load before it commits (budget ${budget.toLocaleString("en-GB")} ms; held if it cannot judge)`;
  }
  // R117 (ADR-146 Amendment 9): a pattern rule runs after each load is saved, in the draft's own words, and has no schedule.
  if ((rule["params"] as Fields | undefined)?.["typology"] === "pattern") return "After each load is saved";
  return "Runs after each load commits";
}

const sentenceCase = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** `RulesPanel.tsx`'s `statusWords`, its first letter a capital. W14: a retired rule reads "Stopped" (the owner's word on screen). */
function statusWords(rule: Fields): string {
  if (rule["status"] === "retired") return sentenceCase(`stopped ${isText(rule["retired_at"]) ? (whenOf(rule["retired_at"])?.words ?? "") : ""}`.trim());
  if (rule["status"] === "paused") return "Paused by an administrator: it raises no alerts until it is started again";
  if (rule["status"] === "pending") return "Not running: waiting for a second person's approval";
  if (rule["status"] === "draft") return isText(rule["pending_action"]) ? "A draft, waiting for a second person's approval to go live" : "A draft: not live";
  const version = isNumber(rule["version"]) ? rule["version"] : 1;
  return `Active${version > 1 ? `, version ${version}` : ""}`;
}

const PENDING_WORDS: Record<string, string> = { deploy: "deploying it", change: "a change to it", retire: "stopping it" };

/** `RuleChanges.tsx`'s `pendingWords`: the proposer by the name the list sends, "someone" otherwise (never the id). */
function pendingWords(rule: Fields): string | undefined {
  const action = rule["pending_action"];
  if (!isText(action)) return undefined;
  const who = isText(rule["pending_by_name"]) ? rule["pending_by_name"] : RULE_WORDS.someone;
  return `Waiting for a second person's approval: ${PENDING_WORDS[action] ?? action}, proposed by ${who}.`;
}

const VERSION_STATUS: Record<string, string> = {
  draft: "a draft",
  pending: "waiting for a second person",
  approved: "approved",
  rejected: "rejected",
  applied: "applied",
};
const ACTION_DONE: Record<string, string> = { deploy: "deployed", change: "changed", retire: "stopped" };

/** `RuleChanges.tsx`'s `RuleHistory` line for one version. */
function versionWords(v: Fields): string {
  const by = isText(v["proposed_by_name"]) ? v["proposed_by_name"] : RULE_WORDS.someone;
  const at = whenOf(v["proposed_at"])?.words ?? "";
  const decided = isText(v["decided_by_name"]) && v["status"] !== "applied" ? ` by ${v["decided_by_name"]}` : "";
  return `Version ${String(v["version"])}: ${ACTION_DONE[String(v["action"])] as string} by ${by} ${at} · ${VERSION_STATUS[String(v["status"])] as string}${decided}${isText(v["words"]) && v["words"] ? ` — ${v["words"]}` : ""}`;
}

const AUDIT_ACTION_WORDS: Record<string, string> = {
  rule_deployed: "Rule deployed",
  rule_retired: "Rule stopped",
  rule_evaluated: "Rule ran",
  rule_fired: "Rule raised an alert",
  rule_failed: "Rule could not run",
  rows_held: "Rows held",
  rows_released: "Held rows released",
  rows_rejected: "Held rows rejected",
  alert_node_withheld: "Alert node withheld",
};

/** `RuleAuditPanel.tsx`'s `describeEntry`. */
function entryDetail(detail: Fields): string {
  const parts: string[] = [];
  if (isText(detail["words"])) parts.push(detail["words"]);
  if (isText(detail["reason"]) && detail["reason"]) parts.push(`because ${detail["reason"]}`);
  if (isNumber(detail["findings"])) parts.push(`${detail["findings"]} finding(s)`);
  if (isText(detail["trigger"])) parts.push(detail["trigger"] === "pre_commit" ? "before commit" : "after commit");
  if (isList(detail["rows"])) parts.push(`${detail["rows"].length} row(s)`);
  return parts.join(" · ");
}

// ------------------------------------------------------------------------------------------------ the strict readers

const TRIGGERS = ["pre_commit", "post_commit", "schedule", "list_refresh"];

function isSentence(s: unknown): boolean {
  return isObject(s) && isText(s["subject"]) && optional(s, "conditions", isList);
}

function isParams(p: unknown): boolean {
  return isObject(p) && isText(p["typology"]) && (p["typology"] !== "sentence" || isSentence(p["sentence"]));
}

function isRule(r: unknown): r is Fields {
  return (
    isObject(r) &&
    isText(r["name"]) &&
    isParams(r["params"]) &&
    optional(r, "trigger", oneOf(...TRIGGERS)) &&
    optional(r, "budget_ms", isNumber) &&
    optional(r, "just_me", (v) => typeof v === "boolean") &&
    isText(r["id"]) &&
    isText(r["investigation_id"]) &&
    isText(r["owner_id"]) &&
    optional(r, "status", oneOf("draft", "pending", "active", "retired", "paused")) &&
    isDay(r["created_at"]) &&
    optional(r, "retired_at", isDay, true) &&
    optional(r, "dataset_id", isText, true) &&
    optional(r, "version", isNumber) &&
    optional(r, "pending_action", oneOf("deploy", "change", "retire"), true) &&
    optional(r, "pending_by", isText, true) &&
    optional(r, "pending_version", isNumber, true) &&
    optional(r, "pending_make_live", (v) => typeof v === "boolean") &&
    optional(r, "pending_asked_by", isText, true) &&
    optional(r, "pending_by_name", isText, true) &&
    CONTROLS.every((key) => optional(r, key, (v) => typeof v === "boolean", true))
  );
}

/** W14: what the list says this reader may do with each rule (`TypologyRule`'s `may_…`), each a yes or no, `null` or absent. */
const CONTROLS = ["may_stop", "may_approve", "may_turn_down", "may_withdraw", "may_start_again"] as const;

/** `GET …/rules`'s `list[TypologyRule]`, strictly; `undefined` when it is not one. */
export function readRules(body: unknown): Fields[] | undefined {
  return isList(body) && body.every(isRule) ? (body as Fields[]) : undefined;
}

function isVersion(v: unknown): boolean {
  return (
    isObject(v) &&
    isText(v["rule_id"]) &&
    isNumber(v["version"]) &&
    oneOf("deploy", "change", "retire")(v["action"]) &&
    isText(v["name"]) &&
    isParams(v["params"]) &&
    oneOf(...TRIGGERS)(v["trigger"]) &&
    isNumber(v["budget_ms"]) &&
    isText(v["proposed_by"]) &&
    isDay(v["proposed_at"]) &&
    oneOf("draft", "pending", "approved", "rejected", "applied")(v["status"]) &&
    optional(v, "decided_by", isText, true) &&
    optional(v, "decided_at", isDay, true) &&
    optional(v, "words", isText, true) &&
    optional(v, "tested_at", isDay, true) &&
    optional(v, "tested_by", isText, true) &&
    optional(v, "tested_days", isNumber, true) &&
    optional(v, "would_raise", isNumber, true) &&
    optional(v, "proposed_by_name", isText, true) &&
    optional(v, "decided_by_name", isText, true)
  );
}

/** `GET …/rules/{id}/versions`, strictly, as its lines; `undefined` when it is not one. */
export function readVersions(body: unknown): string[] | undefined {
  return isList(body) && body.every(isVersion) ? (body as Fields[]).map(versionWords) : undefined;
}

const OUTCOMES = ["ran", "refused", "missed", "failed"];

function isRun(r: unknown): boolean {
  return (
    isObject(r) &&
    isText(r["id"]) &&
    isText(r["rule_id"]) &&
    isNumber(r["rule_version"]) &&
    isDay(r["slot"]) &&
    isDay(r["ran_at"]) &&
    isText(r["run_as"]) &&
    oneOf(...OUTCOMES)(r["outcome"]) &&
    optional(r, "alerts", isNumber) &&
    isText(r["words"])
  );
}

export interface ScheduleView {
  schedule: string;
  state: string | undefined;
  runs: string[];
  /** 0.7.7 item 0.19: said when the last run failed for want of its pattern (`cannotReadPattern`). */
  cannotRun: string | undefined;
}

/**
 * The failure a run records when its owner cannot read its drawn pattern: `pattern_rules.judge_pattern`'s and `sentence_rules._context`'s
 * own words, as `rule_schedule._record` keeps them ("Failed: …").
 */
const PATTERN_UNREADABLE = /drawn pattern is no longer its (deployer|author)'s to read; the rule cannot run/;

/** Whether the newest run (the route sends them newest first) failed for want of its pattern. */
function lastRunCannotReadPattern(runs: Fields[]): boolean {
  const last = runs[0];
  return last !== undefined && last["outcome"] === "failed" && PATTERN_UNREADABLE.test(String(last["words"]));
}

/** `GET …/rules/{id}/runs`'s `RuleScheduleView`, strictly, as `RuleSchedule` draws it; `undefined` when it is not one. */
export function readSchedule(body: unknown): ScheduleView | undefined {
  if (
    !isObject(body) ||
    !isText(body["rule_id"]) ||
    !isText(body["schedule"]) ||
    !oneOf("draft", "scheduled", "stopped", "waiting_for_approval")(body["state"]) ||
    !optional(body, "words", isText, true) ||
    !optional(body, "next_run", isDay, true) ||
    !optional(body, "runs", (runs) => isList(runs) && runs.every(isRun))
  ) {
    return undefined;
  }
  const next = isText(body["next_run"]) ? whenOf(body["next_run"])?.words : undefined;
  const runs = (body["runs"] as Fields[] | undefined) ?? [];
  return {
    schedule: RULE_WORDS.runs(body["schedule"]),
    state: body["state"] === "scheduled" ? RULE_WORDS.nextRun(next) : isText(body["words"]) ? body["words"] : undefined,
    runs: runs.map((run) => `${whenOf(run["slot"])?.words ?? ""}: ${String(run["outcome"])} — ${String(run["words"])}`),
    cannotRun: lastRunCannotReadPattern(runs) ? RULE_WORDS.cannotReadPattern : undefined,
  };
}

/** One rule as its page draws it. */
export interface RuleView {
  name: string;
  rows: { key: string; value: string }[];
  pending: string | undefined;
  scheduled: boolean;
  /** Whether the route keeps BPMN and DMN files for it: a rule written as a sentence, naming one dataset (`export_rule_file`). */
  hasFiles: boolean;
  fileName: (kind: string) => string;
}

/** The route's own file name (`rule_standards_routes._file_name`), so the attachment is named as the route names it. */
export function fileName(name: string, kind: string): string {
  const slug = name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "rule";
  return `${slug.slice(0, 60)}.${kind}`;
}

export function ruleView(rule: Fields): RuleView {
  const params = rule["params"] as Fields;
  const rows = [
    { key: RULE_WORDS.looksFor, value: paramsWords(params) },
    { key: RULE_WORDS.whenItRuns, value: runsWords(rule) },
    { key: RULE_WORDS.state, value: statusWords(rule) },
    { key: RULE_WORDS.dataset, value: isText(rule["dataset_id"]) ? rule["dataset_id"] : RULE_WORDS.none },
    { key: RULE_WORDS.made, value: whenOf(rule["created_at"])?.words ?? RULE_WORDS.none },
    ...(rule["just_me"] === true ? [{ key: RULE_WORDS.whose, value: RULE_WORDS.justMe }] : []),
  ];
  const name = rule["name"] as string;
  return {
    name,
    rows,
    pending: pendingWords(rule),
    scheduled: rule["trigger"] === "schedule" || rule["trigger"] === "list_refresh",
    hasFiles: params["typology"] === "sentence" && isText(rule["dataset_id"]),
    fileName: (kind) => fileName(name, kind),
  };
}

function isEntry(e: unknown): boolean {
  return (
    isObject(e) &&
    isDay(e["recorded_at"]) &&
    isText(e["principal_id"]) &&
    optional(e, "principal_name", isText, true) &&
    isText(e["action"]) &&
    optional(e, "detail", isObject) &&
    optional(e, "result_cardinality", isNumber, true)
  );
}

export interface AuditView {
  rows: string[][];
  total: number;
}

/** `GET …/rules/audit`'s `RuleAuditPage`, strictly, as its table's rows; `undefined` when it is not one. */
export function readAudit(body: unknown): AuditView | undefined {
  if (!isObject(body) || !isNumber(body["total"]) || !optional(body, "entries", (list) => isList(list) && list.every(isEntry))) return undefined;
  const rows = ((body["entries"] as Fields[] | undefined) ?? []).map((e) => [
    whenOf(e["recorded_at"])?.words ?? "",
    isText(e["principal_name"]) ? e["principal_name"] : RULE_WORDS.someone,
    AUDIT_ACTION_WORDS[e["action"] as string] ?? (e["action"] as string).replace(/_/g, " "),
    entryDetail(isObject(e["detail"]) ? e["detail"] : {}),
  ]);
  return { rows, total: body["total"] };
}

/**
 * W14 (ADR-146 Amendment 14; the 0.7.7 drawing, "All alert rules", then a rule): the controls a rule's page draws for this reader. Each is
 * drawn only on the list's own yes for it (`may_stop`, `may_approve`, `may_turn_down`, `may_withdraw`, `may_start_again`: the Conduit's
 * answer from the routes' own checks), so a control is offered only to someone the route would let through; the route still decides.
 * As drawn: a case rule running is stopped after a confirmation; a rule for every case is asked to stop by one administrator, and a
 * second approves or turns it down with a reason, the first may withdraw; a private rule an administrator paused is started again by its
 * owner. A stopped rule has none, and a private rule running has none (the drawing gives it none).
 */
export interface RuleControls {
  /** Stop this rule: offered as a link to its confirmation, or (`confirming`) the confirmation itself. */
  stop: { confirming: boolean } | undefined;
  ask: boolean;
  /** The inset that says where a request or a pause stands, or why no one here may ask. */
  note: string | undefined;
  withdraw: boolean;
  approve: boolean;
  /** Turn down: offered, or (`open`) its reason asked for. */
  turnDown: { open: boolean } | undefined;
  startAgain: boolean;
}

const yes = (rule: Fields, key: (typeof CONTROLS)[number]): boolean => rule[key] === true;

export function ruleControls(rule: Fields, asked: { stop: boolean; turnDown: boolean }): RuleControls {
  const none: RuleControls = { stop: undefined, ask: false, note: undefined, withdraw: false, approve: false, turnDown: undefined, startAgain: false };
  const params = rule["params"] as Fields;
  const scope = isObject(params["sentence"]) ? params["sentence"]["scope"] : undefined;
  const status = rule["status"] ?? "active";
  if (status === "retired") return none;
  if (rule["just_me"] === true || scope === "just_me") {
    return status === "paused" && yes(rule, "may_start_again") ? { ...none, note: RULE_WORDS.paused, startAgain: true } : none;
  }
  if (scope === "deployment") {
    if (rule["pending_action"] === "retire") {
      if (yes(rule, "may_withdraw")) return { ...none, note: RULE_WORDS.youAsked, withdraw: true };
      const approve = yes(rule, "may_approve");
      const turnDown = yes(rule, "may_turn_down");
      if (!approve && !turnDown) return none;
      return { ...none, note: RULE_WORDS.askedOfYou, approve, turnDown: turnDown ? { open: asked.turnDown } : undefined };
    }
    if (status !== "active" || isText(rule["pending_action"])) return none;
    return yes(rule, "may_stop") ? { ...none, ask: true } : { ...none, note: RULE_WORDS.everyCase };
  }
  return status === "active" && yes(rule, "may_stop") ? { ...none, stop: { confirming: asked.stop } } : none;
}
