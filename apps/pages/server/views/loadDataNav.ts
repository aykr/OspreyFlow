/**
 * Load data's way round (FE9; the prototype of 5 December 2026, `loaddata`): the seven-section strip, "Load data, in order:", and the side
 * navigation of the pages this tree serves, grouped as the prototype groups them. Both are drawn by the frame (`views/studio/frame.njk`)
 * on every Load data page with a dataset open, each link on that dataset.
 *
 * **Presentation only, never a gate.** Each page's route asks its own right and the Conduit authorises every read (rules 3 and 4); a
 * page that refuses a person says so in words. A leaf is drawn when its page is served in this tree (`pagePathsById`), as Rules and
 * alerts' tree draws its leaves (`rulesAndAlertsNav.ts`); a step links to the first of its pages that is served, and is words alone
 * while none is (step 5, the Provenance report, until FC15 serves it). The pages the prototype draws that this tree has no page for are
 * not drawn: the owner rules on them leaf by leaf (`~/v075-reports/2026-12-06_0401_b4-FE9-scope.md`).
 */

export interface Step {
  n: number;
  caption: string;
  label: string;
  /** The FUNCTIONS ids of the step's pages: the first served is where the step goes. */
  pages: readonly string[];
  /** The side navigation's groups the step is: a leaf of any of them open marks the step. */
  groups: readonly string[];
}

export interface LeafGroup {
  heading: string;
  /** `tool`: a canvas or tool page (the dataset map, the pipeline editor). Not marked ↗ any more (uxf 029 item 2): the arrow reads as a link out of the product. */
  /** `view`: a view of the page the leaf opens (`&view=…`), as the Model page's reference lists (`view=lists`). */
  leaves: readonly { id: string; text: string; tool?: true; view?: string; hidden?: true }[];
}

export const LOAD_DATA_NAV_WORDS = {
  stepsLabel: "Load data, in order",
  stepsTitle: "Load data, in order:",
  pagesLabel: "Load data's pages",
  menuTitle: "Load data",
  datasetHint: "Your unit's datasets. Load data works on a dataset directly, not through a case.",
  datasetLabel: "Dataset",
  changeDataset: "Change dataset",
  access: "Who can work on it",
  tabsLabel: "Data mappings",
  tabs: { map: "Dataset map", editor: "Pipeline editor" },
} as const;

/**
 * The side menu is the strip's second level (ADR-140 Amendment 29, 13 December 2026): the seven sections in the strip's order and
 * words, the current section's leaves under its heading and the other six headings alone, each a link to its section. A leaf is a page
 * of its section (Data sources' six are the prototype's, hand-off 060, which restores "A source and its settings" and "Profile of a
 * source" that the 13 December amendment had taken off the menu); "Who can work on it" and "Change dataset" are reached from the dataset line. The prototype's "Patterns" group is not navigation and is not here.
 */
export const GROUPS: readonly LeafGroup[] = [
  // 0.7.6 item P.B p (D-194): Probable-match rules, under the Domain model whose types they match.
  {
    heading: "Domain model",
    leaves: [
      { id: "studio-model-text", text: "The model" },
      { id: "studio-model-proposals", text: "Proposals and versions" },
      { id: "studio-model-probable-matches", text: "Probable-match rules" },
    ],
  },
  {
    heading: "Data sources",
    leaves: [
      { id: "studio-sources", text: "Sources" },
      { id: "studio-connect", text: "Connect a source" },
      { id: "studio-cloud-storage", text: "Cloud storage and other services" },
      // R125 (B4), and the owner's word on p46 (14 December 2026, hand-off 060): the prototype's three source views are leaves again, in its
      // order. Each is a view of the Sources page (`&view=…`); with no source chosen each lists the dataset's sources to choose from.
      { id: "studio-sources", text: "A source and its settings", view: "settings" },
      { id: "studio-sources", text: "Profile of a source", view: "profile" },
      { id: "studio-sources", text: "Markings and handling codes", view: "markings" },
    ],
  },
  {
    heading: "Data mappings",
    leaves: [
      { id: "studio-dataset-map", text: "Dataset map", tool: true },
      { id: "studio-pipelines-place", text: "Pipeline editor", tool: true },
      { id: "studio-verify", text: "Test before loading" },
      { id: "studio-checks", text: "Load rules" },
    ],
  },
  { heading: "Lists", leaves: [{ id: "studio-model-text", text: "Reference lists", view: "lists" }, { id: "studio-screening-lists", text: "Screening lists" }] },
  {
    heading: "Runs and schedules",
    leaves: [
      { id: "studio-runs", text: "Runs" },
      // The prototype's "One run, and undoing it": the Runs page's `view=run`, which lists the runs to choose one from.
      { id: "studio-runs", text: "One run, and undoing it", view: "run" },
      { id: "studio-publish", text: "Run now and schedules" },
      { id: "studio-releases", text: "Releases" },
      // Hand-off 058 part 1 (v9's "Promote to live", between Releases and Publish and export): the import on the live install.
      { id: "studio-publish-export", text: "Promote to live", view: "promote" },
      { id: "studio-publish-export", text: "Publish and export" },
      // Held rows is no leaf of the prototype (owner, 14 December): a run that held rows links to it; kept so its page opens the step.
      { id: "studio-runs-held", text: "Held rows", hidden: true },
    ],
  },
  {
    heading: "Data submissions",
    // The section's own link opens its first leaf, so Review submitted data is first: the page the link names (0.7.5 group 1).
    leaves: [{ id: "studio-review-submitted", text: "Review submitted data" }, { id: "studio-runs-promotions", text: "Promotions from cases" }, { id: "studio-runs-drawn-merge", text: "Drawn merges" }],
  },
  // The seventh section is a page and no list: its heading is its link.
  // The seventh section has its one leaf, like every other (izi 060): the provenance report.
  { heading: "Provenance reports", leaves: [{ id: "studio-provenance", text: "Provenance report" }] },
];

const ids = (...headings: string[]): string[] => [
  ...new Set(GROUPS.filter((g) => headings.includes(g.heading)).flatMap((g) => g.leaves.filter((l) => l.view === undefined).map((l) => l.id))),
];

export const STEPS: readonly Step[] = [
  { n: 1, caption: "What a dataset holds", label: "Domain model", pages: ids("Domain model"), groups: ["Domain model"] },
  { n: 2, caption: "Where data comes from", label: "Data sources", pages: ids("Data sources"), groups: ["Data sources"] },
  { n: 3, caption: "Map, test and set rules", label: "Data mappings", pages: ids("Data mappings"), groups: ["Data mappings"] },
  { n: 4, caption: "Reference and screening", label: "Lists", pages: ids("Lists"), groups: ["Lists"] },
  { n: 5, caption: "Load, undo, release", label: "Runs and schedules", pages: ids("Runs and schedules"), groups: ["Runs and schedules"] },
  { n: 6, caption: "From analysts' cases", label: "Data submissions", pages: ids("Data submissions"), groups: ["Data submissions"] },
  // FC15's page; words alone until this tree serves it.
  { n: 7, caption: "Where it all came from", label: "Provenance reports", pages: ["studio-provenance"], groups: ["Provenance reports"] },
];

export interface DrawnStep {
  n: number;
  caption: string;
  label: string;
  href: string | null;
  current: boolean;
  /** R208 item 4 (SF6): where the step stands, in words, from what the page read; absent for steps 4 and 5, which carry none. */
  status?: StepStatus;
}

/** R208 item 4 (the visual sweep's F09; SF6): a step's status, in words. */
export const STEP_STATUS = {
  done: "Done",
  notStarted: "Not started",
  notKnown: "Not known",
  seeded: "Loaded by the demo seed",
} as const;
export type StepStatus = (typeof STEP_STATUS)[keyof typeof STEP_STATUS];

/** What the frame read that says where steps 1 to 3 stand; `null` for a read refused, failed or not made (said as Not known). */
export interface StepFacts {
  /** A live domain model: whether the dataset has one. */
  modelLive: boolean | null;
  /** How many of the dataset's pipelines are deployed. */
  deployed: number | null;
  /** How many runs the deployed pipelines have between them. */
  runs: number | null;
  /** Whether the demo seed's load is on record (R208 B5 (a)); `null` when the loads were not read. */
  seeded: boolean | null;
}

/**
 * Each step's status (R208 item 4; SF6): step 1 Done for a live model; step 2 Done for a deployed pipeline; step 3 Done for a run.
 * What was read and found none is Not started, or, for steps 2 and 3 with the demo seed's load on record, "Loaded by the demo seed";
 * what was not read is Not known, never Not started (rule 2). Steps 4 and 5 are a queue and a report, with nothing to be done: none.
 */
export function stepStatuses(facts: StepFacts): (StepStatus | undefined)[] {
  // Steps 2 and 3 with nothing of their own are Not started only when the loads were read and hold no seed's: a loads read that
  // failed leaves it unknown whether the seed loaded the dataset.
  const of = (held: boolean | null, seedable: boolean): StepStatus =>
    held === null
      ? STEP_STATUS.notKnown
      : held
        ? STEP_STATUS.done
        : !seedable
          ? STEP_STATUS.notStarted
          : facts.seeded === null
            ? STEP_STATUS.notKnown
            : facts.seeded
              ? STEP_STATUS.seeded
              : STEP_STATUS.notStarted;
  return [
    of(facts.modelLive, false),
    undefined,
    of(facts.deployed === null ? null : facts.deployed > 0, true),
    undefined,
    of(facts.runs === null ? null : facts.runs > 0, true),
    undefined,
    undefined,
  ];
}

export interface DrawnNav {
  steps: DrawnStep[];
  /** The pack's `sideNav` parameters: one group for each step, the open step's with its leaves and the others a link to the step. */
  side: { label: string; words: { title: string }; groups: { heading: string; href?: string; current?: boolean; items: { text: string; href?: string; current?: boolean; mark?: string }[] }[] };
  /** Data mappings' two tabs, Dataset map and Pipeline editor (both canvases), on the pages of either; `null` on every other page. */
  tabs: { text: string; href: string; current: boolean }[] | null;
  /** "Who can work on it", beside Change dataset in the dataset line: Load data's own page (`&view=access`); `current` when it is the open page. */
  access: { text: string; href: string; current: boolean } | null;
}

/**
 * The strip and the side navigation for a dataset, from the pages this tree serves (`pathsById`, FUNCTIONS id to path) and the open
 * page's path (`openPath`: the frame alone, `/studio`, is none of them). Asks the Conduit nothing; the same for everyone.
 */
export function loadDataNav(pathsById: ReadonlyMap<string, string>, datasetId: string, openPath: string, openView?: string): DrawnNav {
  const on = (path: string, view?: string): string =>
    `${path}?dataset=${encodeURIComponent(datasetId)}${view === undefined ? "" : `&view=${encodeURIComponent(view)}`}`;
  // The open leaf: of the leaves whose page is open, the one of the open view, else the page's own (a view no leaf names is the page's).
  const placed = GROUPS.flatMap((g) => g.leaves.map((leaf) => ({ leaf, group: g.heading }))).filter(({ leaf }) => pathsById.get(leaf.id) === openPath);
  const open = placed.find(({ leaf }) => leaf.view !== undefined && leaf.view === openView) ?? placed.find(({ leaf }) => leaf.view === undefined);
  // The open step, found once: the strip marks it and the menu opens it, so they cannot disagree. By its groups' leaf, or by its own page
  // where that page is no leaf (step 5, the provenance report).
  const stepOpen = (step: Step): boolean =>
    open !== undefined ? step.groups.includes(open.group) : open === undefined && step.pages.some((id) => pathsById.get(id) === openPath);
  const steps = STEPS.map((step) => {
    const first = step.pages.map((id) => pathsById.get(id)).find((path): path is string => path !== undefined);
    return { n: step.n, caption: step.caption, label: step.label, href: first === undefined ? null : on(first), current: stepOpen(step) };
  });
  const groups = STEPS.map((step, i) => {
    const group = GROUPS.find((g) => step.groups.includes(g.heading)) as LeafGroup;
    const here = steps[i] as DrawnStep;
    const items = !here.current
      ? []
      : group.leaves.filter((leaf) => leaf.hidden !== true).flatMap((leaf) => {
          const path = pathsById.get(leaf.id);
          if (path === undefined) return [];
          // No count here: the waiting proposals are said by the frame's Needs-you inset, which a refused page never draws (MP9).
          return [open?.leaf === leaf ? { text: leaf.text, current: true } : { text: leaf.text, href: on(path, leaf.view) }];
        });
    // Numbered as the strip is (izi 060): the prototype's menu says 1 to 7.
    return { heading: `${step.n} ${step.label}`, ...(here.current ? { current: true } : here.href === null ? {} : { href: here.href }), items };
  });
  // Data mappings has two tabs, the dataset map and the pipeline editor (ADR-140 Amendment 29), drawn on the page of either.
  const tabIds = ["studio-dataset-map", "studio-pipelines-place"] as const;
  const onTab = open !== undefined && (tabIds as readonly string[]).includes(open.leaf.id);
  const tabs =
    onTab && tabIds.every((id) => pathsById.has(id))
      ? tabIds.map((id) => ({ text: id === "studio-dataset-map" ? LOAD_DATA_NAV_WORDS.tabs.map : LOAD_DATA_NAV_WORDS.tabs.editor, href: on(pathsById.get(id) as string), current: open?.leaf.id === id }))
      : null;
  const frame = pathsById.get("studio-frame");
  const access = frame === undefined ? null : { text: LOAD_DATA_NAV_WORDS.access, href: on(frame, "access"), current: openPath === frame && openView === "access" };
  // The menu is headed Load data, as the prototype's is (izi 060); the hide control says the same.
  return { steps, side: { label: LOAD_DATA_NAV_WORDS.pagesLabel, words: { title: LOAD_DATA_NAV_WORDS.menuTitle }, groups }, tabs, access };
}
