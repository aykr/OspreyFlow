/**
 * uxf 016 (the owner's word of 14 December 2026): "no page builds its own". One guard for each pattern of the UX foundations: a scan over every
 * page template (`views/` and `tree-govuk/`, never the pack's own `ui/`) that fails when a page draws by hand what a pattern draws.
 *
 * Each guard carries an ALLOW-LIST of today's offenders, by file, each line naming its owner and instruction. The list may only shrink:
 *   - a file that offends and is not on the list fails the guard (a new offender),
 *   - a file on the list that no longer offends fails the guard too (take it off: the list is not a place to forget things).
 * Each guard is shown red on a planted template (what the scan really meets: a Nunjucks page with the pattern's markup written by hand), and
 * the list's own two rules are shown red on a planted file.
 *
 *   pattern 1/2  case header and tabs           -> PG1     pattern 3   side menu              -> PG2
 *   pattern 4    table frame (listTableFrame)   -> PG3     pattern 5   canvas frame           -> PG4
 *   pattern 6    timeline dock and its Speed    -> PG5     pattern 7   section menu (sideNav) -> PG2
 *   pattern 8    empty state, short id          -> PG6     pattern 9   segmented choice       -> PG7, filters panel -> PG8
 *   Load data frame and step strip              -> PG9     the list's own rules               -> PG10
 *   pattern 4    column widths (hand-off 059)  -> PG11 (a page table drawing its own resize handle or Reset)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ROOTS = ["views", "tree-govuk"];

interface Template {
  file: string;
  text: string;
}

function templatesUnder(dir: string): Template[] {
  const out: Template[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...templatesUnder(path));
    else if (name.endsWith(".njk")) out.push({ file: relative(PAGES, path), text: readFileSync(path, "utf8") });
  }
  return out;
}

const TEMPLATES: Template[] = ROOTS.flatMap((root) => templatesUnder(join(PAGES, root)));

/** The class tokens a page writes by hand, in a `class="…"` attribute (a word of the attribute, or a modifier or part of it). */
function drawsClass(text: string, tokens: string[]): string[] {
  const found: string[] = [];
  for (const attr of text.matchAll(/class="([^"]*)"/g)) {
    for (const word of (attr[1] ?? "").split(/\s+/)) {
      if (tokens.some((token) => word === token || word.startsWith(`${token}__`) || word.startsWith(`${token}--`))) found.push(word);
    }
  }
  return found;
}

interface Guard {
  /** What a page that draws the pattern by hand shows: the lines of its markup that do. */
  offences(text: string): string[];
  /** Today's offenders, by file: the owner and the instruction that moves each. */
  allow: Record<string, string>;
  /** A planted page that offends, shown red. */
  planted: string;
}

const lines = (text: string, test: RegExp): string[] => text.split("\n").filter((line) => test.test(line)).map((line) => line.trim().slice(0, 80));

const GUARDS: Record<string, Guard> = {
  PG1: {
    // Case header and tabs (patterns 1 and 2): the header, the case's tabs and its menu come from `caseHeaderTabs`, and no page makes a tab strip of its own.
    offences: (text) => [
      ...drawsClass(text, ["app-case-header", "app-case-tabs", "app-case-menu", "govuk-tabs"]),
      ...lines(text, /<nav[^>]*class="[^"]*tabs/),
    ],
    allow: {
      "views/case-map-strip.njk": "izi 021: the canvas and dock pages move to the pattern's parts (the dock's view tabs)",
      "views/case-map.njk": "izi 021: the canvas and dock pages move to the pattern's parts (the case map's own tabs)",
      "views/maps-sites.njk": "izi (case map, site plan): the site plan's own tabs, izi 021",
      "views/cases.njk": "the integrator (Cowork): the case list's and the search results' sub-tabs, which are not the case header's tabs",
      "views/admin/ask-safeguards.njk": "seat 3 (0.7.6 item 4.1): Admin > Ask safeguards' six sub-tabs (`app-sub-tabs`, as the case list's), a page's own sections, not the case header's tabs",
      "views/search.njk": "the integrator (Cowork): the search results' tabs, as for the case list",
      "views/search-everything.njk": "W15 (0.7.7): the everything search's two tabs (this case, or across your cases), plain links with the current one as bold text, as the frozen v9 prototype draws them (D-151, hand-off 052) and as `search.njk`'s; `tabs` is a tab strip with panels, a different look and behaviour",
      "views/admin/api-reference.njk": "seat 2 (0.7.7 API-6): the API register's four views (every route, ways in for other systems, what changed, routes no page uses) as the approved prototype draws them, a page's own views, not the case header's tabs",
      "tree-govuk/graph-timeline.njk": "izi 021: the canvas and dock pages move to the pattern's parts (the dock's view tabs)",
    },
    planted: '<nav class="my-tabs" aria-label="x"><ul><li>One</li></ul></nav>',
  },
  PG2: {
    // Section menu (pattern 7): a left menu is `sideNav`.
    offences: (text) => drawsClass(text, ["app-side-nav"]),
    allow: {},
    planted: '<nav class="app-side-nav"><a href="/x">One</a></nav>',
  },
  PG3: {
    // Table frame (pattern 4): every `<table>` sits in `listTableFrame`, and no page draws the frame's own classes.
    offences: (text) => {
      const tables = (text.match(/<table/g) ?? []).length;
      const frames = (text.match(/listTableFrame\(/g) ?? []).length;
      return [...(tables > frames ? [`${tables} tables in ${frames} frames`] : []), ...drawsClass(text, ["app-list-table"])];
    },
    allow: {},
    planted: '<table class="t"><tr><td>x</td></tr></table>',
  },
  PG4: {
    // Canvas frame (pattern 5): the one zoom row is the frame's.
    offences: (text) => drawsClass(text, ["canvas-zoom"]),
    allow: {},
    planted: '<div class="canvas-zoom"><button>+</button></div>',
  },
  PG5: {
    // Timeline dock (pattern 6) and its Speed control: the dock's parts are the pattern's.
    offences: (text) => drawsClass(text, ["timeline-dock"]),
    allow: {
      "views/case-map-strip.njk": "izi 021: the canvas and dock pages move to the pattern's parts",
      "views/timeline.njk": "izi 021: the canvas and dock pages move to the pattern's parts",
      "tree-govuk/graph-timeline.njk": "izi 021: the canvas and dock pages move to the pattern's parts",
      "tree-govuk/live-graph.njk": "izi 021: the canvas and dock pages move to the pattern's parts",
    },
    planted: '<fieldset class="timeline-dock__speed"></fieldset>',
  },
  PG6: {
    // Empty state and short id (pattern 8): said by the pattern, not by a bare paragraph or a hand-cut id.
    offences: (text) => drawsClass(text, ["app-empty", "app-short-id"]),
    allow: {
      "views/needs-you.njk":
        "seat 2 (079, INT 184): the empty state is drawn by hand at 16 px; the shared pattern's `govuk-body` is 19 px on a phone and wraps the sentence to five lines (before and after pictures at 1280 and 390 in the seat 2 outbox, pg6/); a visible change, so the owner decides in 0.8.0 (`seat2/ci6-pg6` is the page change, unmerged)",
    },
    planted: '<p class="app-empty">Nothing here.</p>',
  },
  PG7: {
    // Segmented choice (pattern 9; uxf 019): for a choice that changes WHAT IS SHOWN (a view, a period, a scale, what to count). A question in a form that
    // is answered and submitted (Severity, How to match it, Who sees its alerts, Close this alert, a schedule's Daily or Weekly) stays GOV.UK radios,
    // inline or not. The markup cannot tell the two apart, so the by-file list says for each line which it is: 'form question (stays)' or
    // 'view choice (must move)' with who moves it (the test below holds each line to that).
    offences: (text) => [...drawsClass(text, ["app-segmented", "govuk-radios--inline"]), ...lines(text, /\{\{\s*radios\(.*inline:/)],
    allow: {
      "views/admin/ask-safeguards.njk": "form question (stays): Admin > Ask safeguards, a watch's Active or Inactive is answered and saved with its threshold, not a choice that changes what is shown (seat 3, 0.7.6 item 4.1)",
      "views/boards/forms.njk": "form question (stays): sol 016, the board's form fields, inline chosen by length at the call site (fewer than seven), with hints",
      "views/trends.njk": "view choice (must move): izi 024, Reports > Trends: What to count, By and Split as the segmented choice (the refrozen prototype)",
    },
    planted: '{{ radios({ name: "x", legend: "Pick", items: items, inline: true }) }}',
  },
  PG8: {
    // Filters panel (pattern 9): a filter block is `filtersPanel`. A page that calls it may hold its form inside; a page's own filter block or class is the offence.
    offences: (text) =>
      /filtersPanel\(/.test(text)
        ? []
        : [...drawsClass(text, ["app-filters"]), ...lines(text, /<(form|details|div|section|fieldset)[^>]*class="[^"]*filter/)],
    allow: {
      "views/search.njk":
        "adviser hand-off 052 (the frozen v9 prototype's Search results, D-151): the filters stand open beside the results with no fold, Show and Where from the library's own checkboxes and select",
      "views/search-everything.njk":
        "W15 (0.7.7): the everything search's filters stand open beside the results with no fold, as the frozen v9 prototype draws them (D-151, hand-off 052), as `search.njk`'s do; `filtersPanel` is a closed fold",
      "views/admin/api-reference.njk":
        "seat 2 (0.7.7 API-6): the API register's Area, Right and search form beside the map and the list, as the approved prototype draws it, and it works with scripts off as a plain GET form",
    },
    planted: '<form method="get" class="my-filters"><input name="q"></form>',
  },
  PG9: {
    // Load data frame and step strip: the dataset bar and the steps are `loadDataFrame`'s.
    offences: (text) => drawsClass(text, ["app-dataset-bar", "app-steps"]),
    allow: {},
    planted: '<div class="app-dataset-bar"><span class="app-dataset-bar__label">Dataset</span></div>',
  },
  PG11: {
    // Column widths (pattern 4, hand-off 059, D-239): a table's resize handles and its Reset are the pattern's (`listTable`, `listTableFrame`, drawn by
    // `modules/list-table-columns.ts`); no page draws a resize handle, a `separator`, the frame's column data or a Reset of its own.
    offences: (text) => [
      ...drawsClass(text, ["app-list-table__sash", "app-list-table__reset"]),
      ...lines(text, /role="separator"|data-column-widths|col-resize|Resize column|Reset column widths/),
    ],
    allow: {},
    planted: '{% call listTableFrame("People") %}<table class="govuk-table"><thead><tr><th scope="col">Name<span class="my-col-grip" role="separator" tabindex="0" aria-label="Resize column Name"></span></th></tr></thead></table>{% endcall %}',
  },
};

/** The files that offend, and the files named on the list that do not (the list may only shrink). */
function judge(guard: Guard, templates: Template[]): { unlisted: string[]; stale: string[] } {
  const offenders = templates.filter((t) => guard.offences(t.text).length > 0).map((t) => t.file);
  return {
    unlisted: offenders.filter((file) => !(file in guard.allow)),
    stale: Object.keys(guard.allow).filter((file) => !offenders.includes(file)),
  };
}

describe("every pattern has a guard: no page builds its own (uxf 016)", () => {
  for (const [id, guard] of Object.entries(GUARDS)) {
    it(`${id}: no template outside the allow-list draws by hand what the pattern draws, and every line on the list still does`, () => {
      expect(TEMPLATES.length).toBeGreaterThan(50);
      const { unlisted, stale } = judge(guard, TEMPLATES);
      expect({ unlisted, stale }, "unlisted: a new offender; stale: take it off the list: " + JSON.stringify({ unlisted, stale })).toEqual({ unlisted: [], stale: [] });
    });

    it(`${id}: the scan is red on a planted page`, () => {
      expect(guard.offences(guard.planted), id).not.toEqual([]);
      const { unlisted } = judge({ ...guard, allow: {} }, [{ file: "views/planted.njk", text: guard.planted }]);
      expect(unlisted).toEqual(["views/planted.njk"]);
    });
  }

  it("PG7 (uxf 019): every line of its allow-list says whether the inline radios are a form question (stays GOV.UK radios) or a view choice (must move), and names who moves it", () => {
    const lines = Object.entries((GUARDS["PG7"] as Guard).allow);
    expect(lines.length).toBeGreaterThan(0);
    const unsaid = lines.filter(([, why]) => !/^(form question \(stays\)|view choice \(must move\)): \S/.test(why)).map(([file]) => file);
    expect(unsaid, "each line starts 'form question (stays): ...' or 'view choice (must move): <owner> ...'").toEqual([]);
    const unowned = lines.filter(([, why]) => why.startsWith("view choice") && !/\b(izi|sol|uxf|the integrator)\b/.test(why)).map(([file]) => file);
    expect(unowned).toEqual([]);
    // The check is red on a line that does not say it.
    expect(/^(form question \(stays\)|view choice \(must move\)): \S/.test("kept by design: a filter's field")).toBe(false);
  });

  it("PG10: the list's own rules are red: an unlisted offender and a stale line each fail", () => {
    const guard = GUARDS["PG7"] as Guard;
    const real = judge({ ...guard, allow: { "views/not-an-offender.njk": "x" } }, [{ file: "views/clean.njk", text: "<p>Nothing.</p>" }]);
    expect(real.stale).toEqual(["views/not-an-offender.njk"]);
    const offender = judge({ ...guard, allow: {} }, [{ file: "views/new.njk", text: guard.planted }]);
    expect(offender.unlisted).toEqual(["views/new.njk"]);
    // A file that offends and is listed passes, and the pack's own `ui/` is not scanned.
    expect(judge({ ...guard, allow: { "views/new.njk": "owner: why" } }, [{ file: "views/new.njk", text: guard.planted }])).toEqual({ unlisted: [], stale: [] });
    expect(TEMPLATES.some((t) => t.file.includes("/ui/") || t.file.startsWith("ui/"))).toBe(false);
  });
});
