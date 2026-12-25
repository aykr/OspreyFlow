/**
 * S1 (0.7.7; ADR-112 Amendment 19): no hand-written page-test fixture gives a person the retired right `investigate`. Since
 * 44068b614 the real `GET /v1/me/rights` answers `rights_for(roles)` (`packages/schemas/rights.py`), which gives the nine parts and
 * never the whole, and every route refuses in its part's name; a fixture that still answers the whole tests the pages against a
 * Conduit that no longer exists (rule 15's second example: a fixture must answer and refuse as the real dependency does).
 *
 * The rule, the simplest sound one: under `test/`, in every `.ts` and `.json` file but the goldens (`test/goldens/`, recordings a
 * script writes, held separately), the retired right's code in quotes (`"…"`, `'…'` or backticks) outside a comment fails, unless
 * its file and line are in `ALLOWED` with the reason the test keeps it there. A person who held the whole is written with
 * `INVESTIGATE_PARTS` (`test/support/rights.ts`), which is held here to the pages' copy of the split (`splitRights.json`).
 *
 * Which test fails if it is broken (rule 12):
 *  - a rights list, a `rights:` option, a `/v1/me/rights` answer or a refusal that names the whole                    -> RR1
 *  - the check blind to it, in the shapes the fixtures write (rule 15: shown red on a planted file)                    -> RR2
 *  - an allowed line that no longer names it (a stale entry), or a file not yet swept that no longer does             -> RR3
 *  - `INVESTIGATE_PARTS` not the split's nine parts                                                                   -> RR4
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import split from "../../../../packages/glass-shared/src/admin/splitRights.json" with { type: "json" };
import { INVESTIGATE_PARTS } from "../support/rights.js";

const TEST_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The retired whole, built so that this file's own code never names it in quotes. */
const WHOLE = ["invest", "igate"].join("");
const QUOTED = new RegExp(`(["'\`])${WHOLE}\\1`);

/** Where the retired right is kept on purpose, by `test/`-relative path and line, each with its reason. */
const ALLOWED: readonly { file: string; line: number; reason: string }[] = [
  // The roles routes, as `custom_roles.py` (`role_refusal`) does, still know the whole: a stored role may name it, a body naming it is refused.
  { file: "govuk/adminRolesConduit.ts", line: 120, reason: "the roles routes still know the retired right (a body naming it is retired_right, not unknown_right)" },
  { file: "govuk/adminRolesConduit.ts", line: 124, reason: "with_parts for a role stored before the split: the stored whole read as its parts" },
  { file: "govuk/adminRolesConduit.ts", line: 284, reason: "the roles route refuses a body naming the retired right (409 retired_right)" },
  { file: "govuk/adminRolesConduit.ts", line: 285, reason: "the retired_right refusal names the right it refuses, as custom_roles.py does" },
  { file: "govuk/admin-roles.test.ts", line: 367, reason: "a role's rights as stored before the split, read by the roles route as the parts" },
  { file: "govuk/admin-roles.test.ts", line: 368, reason: "a custom role stored before the split, read by the roles route as the parts" },
  { file: "govuk/admin-roles.test.ts", line: 381, reason: "asserts the Roles form never offers the retired right as a box" },
  { file: "govuk/admin-roles.test.ts", line: 399, reason: "asserts no Roles page offers the retired right as a box" },
  // Words a page must never show: the code is kept so that a refusal's code leaking onto the page is still caught.
  { file: "govuk/boards.test.ts", line: 324, reason: "a word the page must never show" },
  { file: "govuk/boards-write.test.ts", line: 266, reason: "a word the page must never show" },
  { file: "govuk/cases.test.ts", line: 340, reason: "a word the page must never show" },
  { file: "govuk/timeline.test.ts", line: 354, reason: "a word the page must never show" },
  // The Welcome's rule as it was before S1-P, compared with today's on the rights each role held then (WE7).
  { file: "b2/welcome.test.ts", line: 145, reason: "the pre-split Welcome rule, kept to show no role's Welcome changed" },
  { file: "b2/welcome.test.ts", line: 147, reason: "the pre-split Welcome rule, kept to show no role's Welcome changed" },
];

/**
 * Files outside the 0.7.7 sweep of the hand-written `/v1/me/rights` answers (seat 1's list of 89) that still name the whole, each
 * to be swept and removed from here; RR3 fails for one that no longer does, so the list only shrinks.
 */
const NOT_YET_SWEPT: readonly string[] = [
  "b2/welcomeHolders.json", "batch6/map-heat.test.ts", "batch7/graph-map.test.ts", "batch7/map-dates.test.ts", "batch7/map-links.test.ts",
  "batch7/map-play.test.ts", "batch7/map-strip.test.ts", "batch7/near-page.test.ts", "batch7/support/nearWorld.ts",
  "batch7/support/trailWorld.ts", "batch8/graph-timeline.test.ts", "csp/board-picture.spec.ts", "govuk/analyse-connected-v9.spec.ts",
  "govuk/analyse-query-v9.spec.ts", "govuk/analyse.test.ts", "govuk/ask-revise.test.ts", "govuk/askServer.ts", "govuk/askTrace.ts",
  "govuk/askWorld.json", "govuk/ask-wrong.test.ts", "govuk/batchConduit.ts", "govuk/batch-expansion.test.ts",
  "govuk/board-columns.test.ts", "govuk/board-module.test.ts", "govuk/board-panels.test.ts", "govuk/board-picture.test.ts",
  "govuk/board-scripts-off.test.ts", "govuk/boards-every-page.test.ts", "govuk/boards-fc8.test.ts", "govuk/boards-fc9.test.ts",
  "govuk/boards-fe3.test.ts", "govuk/boards-matches.test.ts", "govuk/boards-new.test.ts", "govuk/boards-new-type.test.ts",
  "govuk/boards-pictures.test.ts", "govuk/boards-promote.test.ts", "govuk/boards-rights.test.ts", "govuk/boardsServer.ts",
  "govuk/board-stands.test.ts", "govuk/boards-withdraw-asked.test.ts", "govuk/boards-words.test.ts", "govuk/board-tab.test.ts",
  "govuk/cap-links.test.ts", "govuk/case-bar-about.test.ts", "govuk/case-here-rights.test.ts", "govuk/case-history.test.ts",
  "govuk/case-map-graph.test.ts", "govuk/case-map-legend.test.ts", "govuk/case-map-provenance.test.ts", "govuk/caseMapServer.ts",
  "govuk/case-map-site-plan.test.ts", "govuk/case-nav-p3.spec.ts", "govuk/casesServer.ts", "govuk/connection-strength.test.ts",
  "govuk/document-designate.test.ts", "govuk/document-findings.test.ts", "govuk/documentServer.ts", "govuk/document-summary.test.ts",
  "govuk/document.test.ts", "govuk/dossiers-comment-result.test.ts", "govuk/expandConduit.ts", "govuk/exploreServer.ts",
  "govuk/explore.test.ts", "govuk/exploreWorld.ts", "govuk/f060-offers.test.ts", "govuk/fakes-r90-levels.test.ts",
  "govuk/frame-v9.test.ts", "govuk/graph-empty-compact.test.ts", "govuk/graph-gaps.spec.ts", "govuk/graph-investigate.spec.ts",
  "govuk/graph-layout.spec.ts", "govuk/graph-map-073.spec.ts", "govuk/graph-map-090.spec.ts", "govuk/graph-map-101.spec.ts",
  "govuk/graph-seed.test.ts", "govuk/graph-since-visit.test.ts", "govuk/help-index.test.ts", "govuk/help.test.ts",
  "govuk/home-cards.test.ts", "govuk/home-even-cards.spec.ts", "govuk/how-links.test.ts", "govuk/inspector.test.ts",
  "govuk/inspector-writes.test.ts", "govuk/inspector-write.test.ts", "govuk/keyboard/case-nav-p3.spec.ts",
  "govuk/keyboard/graph-ask-beside.spec.ts", "govuk/keyboard/graph-batch8.spec.ts", "govuk/keyboard/graph-toolbar-v9.spec.ts",
  "govuk/keyboard/inspector.spec.ts", "govuk/keyboard/live-graph.spec.ts", "govuk/keyboard/saved-view.spec.ts",
  "govuk/keyboard/studio-sol027.spec.ts", "govuk/keyboard/watches.spec.ts", "govuk/live-graph-actions.test.ts",
  "govuk/live-graph-empty.test.ts", "govuk/live-graph-expand.spec.ts", "govuk/live-graph-over-cap.spec.ts", "govuk/liveGraphServer.ts",
  "govuk/live-graph-suppression.spec.ts", "govuk/live-inspector.spec.ts", "govuk/live-inspector-write.spec.ts",
  "govuk/live-marking-choice.test.ts", "govuk/live-pictures.spec.ts", "govuk/live-pictures.test.ts", "govuk/live-resolution.spec.ts",
  "govuk/live-strength-reread.test.ts", "govuk/marking-strip.test.ts", "govuk/matchPanelConduit.ts", "govuk/match-panel-fake.test.ts",
  "govuk/person-bring.test.ts", "govuk/personServer.ts", "govuk/person.test.ts",
  "govuk/picturesConduit.ts", "govuk/removedLayersConduit.ts", "govuk/ruleAreaServer.ts",
  "govuk/scripts-off/case-nav-p3.spec.ts", "govuk/scripts-off/graph-ask-beside.spec.ts", "govuk/scripts-off/graph-batch8.spec.ts",
  "govuk/scripts-off/graph-gaps.spec.ts", "govuk/scripts-off/watches.spec.ts", "govuk/search-page.test.ts",
  "govuk/search-prototype.test.ts", "govuk/searchServer.ts", "govuk/search.test.ts", "govuk/search-v9.test.ts", "govuk/signed-out.spec.ts",
  "govuk/single-marking-choosers.test.ts", "govuk/sitesServer.ts", "govuk/studioPromotionsWalk.ts", "govuk/studio-removed-layers.test.ts",
  "govuk/submittedServer.ts", "govuk/timelineServer.ts", "govuk/viewer-sweep.test.ts", "govuk/view-first-seen.test.ts",
  "govuk/viewOverCapConduit.ts", "govuk/view-over-cap.test.ts", "govuk/walkthroughServer.ts", "govuk/walkthrough.test.ts",
  "govuk/welcome-v9.spec.ts", "kit/nav-sections.test.ts", "server/csrf-form-upload.test.ts", "support/caseParts.ts"
];

/** The text with every comment blanked (strings, template literals and regular expressions kept), so line numbers stay. */
export function withoutComments(text: string): string {
  let out = "";
  let i = 0;
  let last = ""; // the last code character outside a string or comment, for telling a regular expression from a division
  while (i < text.length) {
    const c = text[i] as string;
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") (out += " "), i++;
      continue;
    }
    if (c === "/" && next === "*") {
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) (out += text[i] === "\n" ? "\n" : " "), i++;
      out += "  ";
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`" || (c === "/" && (last === "" || /[(,=:[!&|?{};+\-*%<>~^]/.test(last)))) {
      const close = c;
      out += c;
      i++;
      let inClass = false;
      while (i < text.length) {
        const d = text[i] as string;
        out += d;
        i++;
        if (d === "\\") {
          out += text[i] ?? "";
          i++;
          continue;
        }
        if (close === "/" && d === "[") inClass = true;
        else if (close === "/" && d === "]") inClass = false;
        else if (d === close && !inClass) break;
        else if (d === "\n" && close !== "`") break;
      }
      last = close;
      continue;
    }
    out += c;
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return out;
}

/** Each `test/`-relative `file:line` under `root` whose code names the retired right in quotes, the goldens left out. */
export function retiredRightFindings(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const rel = relative(root, path).split(sep).join("/");
      if (entry.isDirectory()) {
        if (rel !== "goldens" && entry.name !== "node_modules") walk(path);
        continue;
      }
      if (!entry.name.endsWith(".ts") && !entry.name.endsWith(".json")) continue;
      const raw = readFileSync(path, "utf8");
      const code = entry.name.endsWith(".ts") ? withoutComments(raw) : raw;
      code.split("\n").forEach((line, n) => {
        if (QUOTED.test(line)) found.push(`${rel}:${n + 1}`);
      });
    }
  };
  walk(root);
  return found.sort();
}

/** The findings the allow-list and the not-yet-swept list do not account for. */
function unaccounted(found: readonly string[]): string[] {
  const allowed = new Set(ALLOWED.map((a) => `${a.file}:${a.line}`));
  return found.filter((f) => !allowed.has(f) && !NOT_YET_SWEPT.includes(f.slice(0, f.lastIndexOf(":"))));
}

describe("no hand-written page fixture gives a person the retired right (S1; rules 12 and 15)", () => {
  it("RR1: under test/, but the goldens, the retired right is named in quotes only where the allow-list says why", () => {
    expect(unaccounted(retiredRightFindings(TEST_DIR))).toEqual([]);
  });

  it("RR2: the check is red for a planted fixture in the shapes the fixtures write, and blind to comments and the goldens", () => {
    const root = mkdtempSync(join(tmpdir(), "retired-right-"));
    try {
      mkdirSync(join(root, "govuk"));
      mkdirSync(join(root, "goldens"));
      const q = (s: string): string => `"${s}"`;
      writeFileSync(
        join(root, "govuk", "plantedConduit.ts"),
        [
          "/** A reader holding `" + WHOLE + "` (a comment: not a finding). */",
          `const reader = { token: "t", rights: [${q(WHOLE)}, "work_graph"], levels: {} };`,
          `const world = await casesConduit({ readers: [{ ...reader, ...{ rights: [${q(WHOLE)}] } }] });`,
          `// rights: [${q(WHOLE)}] in a line comment is not a finding`,
          `const tag = \`${WHOLE}\`; const single = '${WHOLE}'; // two shapes more, on one line`,
          `if (/^\\/v1\\/x"$/.test(path)) return send(403, { detail: { error: "right_required", right: ${q(WHOLE)} } });`,
        ].join("\n"),
      );
      writeFileSync(join(root, "govuk", "planted.json"), JSON.stringify({ answers: [{ request: "GET /v1/me/rights", status: 200, body: { rights: [WHOLE] } }] }, null, 1));
      writeFileSync(join(root, "goldens", "recorded.json"), JSON.stringify({ body: { rights: [WHOLE] } }));
      expect(retiredRightFindings(root)).toEqual(["govuk/planted.json:8", "govuk/plantedConduit.ts:2", "govuk/plantedConduit.ts:3", "govuk/plantedConduit.ts:5", "govuk/plantedConduit.ts:6"]);
      // And the gate itself goes red for them: none is allowed.
      expect(unaccounted(retiredRightFindings(root))).toHaveLength(5);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("RR3: every allowed line still names the retired right, and every file not yet swept still does", () => {
    const found = retiredRightFindings(TEST_DIR);
    for (const a of ALLOWED) expect(found, `${a.file}:${a.line} (${a.reason})`).toContain(`${a.file}:${a.line}`);
    for (const file of NOT_YET_SWEPT) expect(found.some((f) => f.startsWith(`${file}:`)), file).toBe(true);
  });

  it("RR4: INVESTIGATE_PARTS is the split's nine parts of the retired right", () => {
    expect([...INVESTIGATE_PARTS].sort()).toEqual([...(split.parts as Record<string, string[]>)[WHOLE]!].sort());
    expect(INVESTIGATE_PARTS).toHaveLength(9);
  });
});
