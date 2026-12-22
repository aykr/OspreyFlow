/**
 * The Analyse panel's words (FC2; R96, R97; the governing prototype's `graph` screen, its Analyse panel), as the prototype says them
 * where the build does the same; where it does not, the build's own words, said plainly.
 */
export const ANALYSE_WORDS = {
  title: "Analyse",
  tabsLabel: "Analyse",
  tabs: { connected: "How are these connected?", query: "Query", metrics: "Metrics" },
  from: "From",
  /** 082: a drop-down's first option, as the radios' none chosen (nothing is picked for the person). */
  choose: "Choose an item",
  to: "To",
  // The prototype's "Up to [6] steps" (082: a small select, v9's): its label, and the word after it.
  upTo: "Up to",
  stepsWord: "steps",
  find: "Find the connection",
  /** The steps the paths route takes (`PathRequest.max_hops`, 1 to 8: ADR-033); the prototype's 10 is past its ceiling. */
  stepChoices: [3, 4, 5, 6, 8] as const,
  stepsDefault: 6,
  /** FC3 (C-2108): the label over the tool's answer to a question Ask AI's Try link put. The page wrote the question from the items
   * the answer cited, so the prototype's "put into words by AI" would not be true; AI named the items. */
  viaAi: { lead: "Asked through AI.", rest: "AI named these two items; the route below is worked out by the tool, not the model." },
  found: (steps: number): string => `${steps} step${steps === 1 ? "" : "s"}, shown on the graph:`,
  none: (steps: number, from: string, to: string): string => `No connection within ${steps} steps between ${from} and ${to}.`,
  offGraph: (count: number): string => `${count} of these ${count === 1 ? "isn't" : "aren't"} on the case's graph yet.`,
  note: "A found path is shown, not stored.",
  // 065 item 2 (p19, p21; v9's `graph.html`): v9's note, actions and what they say, to a person who may save a result (record_assessment
  // and investigate, the Conduit's `POST …/results`); Clear for everyone.
  noteKeep: "A found path is shown, not stored. Save it or cite it to keep it.",
  saveResult: "Save result",
  citeInDossier: "Cite in a dossier",
  clear: "Clear",
  saved: "Saved. It is in this case's saved results, on Dossiers, to cite in a dossier.",
  saveNeedsRight: "You need the rights to record an assessment and to investigate cases to save a result. Nothing was saved.",
  saveFailed: "The result could not be saved just now. Nothing was saved. Try again.",
  citeFailed: "The result was saved, but could not be cited just now. Cite it from the dossier: Cite a saved result.",
  citeDossier: "Dossier",
  citeSide: "For or against the hypothesis",
  citeFor: "For",
  citeAgainst: "Against",
  citeButton: "Cite the result",
  noDossiers: "There is no dossier in this case to cite it in yet. Start one on Dossiers.",
  dossiersUnread: "The case's dossiers could not be read just now. Try again shortly.",
  // 065 item 2 (p20; v9's Query tab): the run's pattern, said as a sentence, its Run, and v9's note under the matches.
  sentenceFind: "Find",
  runQuery: "Run the query",
  queryNote: "A query you save keeps its question and the date it ran, so it can be run again.",
  // FC1 (R96; the conductor's ruling C-0154): the prototype's "Add them to the case" under a found path, and what it says after.
  addPath: "Add them to the case",
  added: (n: number): string => (n === 0 ? "Nothing was added: these items are on the case's graph already." : `${n} item${n === 1 ? "" : "s"} added to the case. Case history records it.`),
  notShown: (n: number): string => ` ${n} of them could not be added.`,
  addNeedsEditor: "You need the Editor level on this case to add to it. Nothing was added.",
  addNeedsRight: "You need the right to investigate cases to add to this case. Nothing was added.",
  addFailed: "The items could not be added just now. Nothing was added. Try again.",
  addNoRoute: "That connection is no longer found, so nothing was added.",
  // The review of FC1 part 3, M1: the route found again is not the one shown.
  addChanged: "That connection has changed. Look at it again. Nothing was added.",
  nothingAdded: "Nothing was added.",
  sameItem: "Choose two different items.",
  chooseSome: "Choose 2 to 25 items on the case's graph.",
  chosen: (count: number, links: number, joined: number): string =>
    // The review of FC2, S3: the prototype's words.
    `${count} items selected (Shift-click on the graph, up to 25). ${links} link${links === 1 ? "" : "s"} ${links === 1 ? "joins" : "join"} ${joined} of them, shown on the graph.`,
  unjoined: (steps: number, names: string[]): string => `Not connected within ${steps} steps: ${names.join(", ")}.`,
  notOnGraph: "Choose items on the case's graph.",
  stepsNotOffered: "Choose up to 3, 4, 5, 6 or 8 steps.",
  unreadable: "The connection could not be found just now. Try again in a moment.",
  // The review of FC2, S2: the paths route's other refusals, each for what it is.
  caseGone: "This case could not be found, or you cannot open it, so nothing was found.",
  notAsked: "The connection could not be asked as chosen. Choose the items and steps again.",
  // S1: the rights unread, as the page's tools say it (`LIVE_WORDS.toolsUnread`), apart from a right not held.
  rightsUnread: "Whether you may analyse this graph could not be read just now. Try again in a moment.",
  // M3: the graph's items unread, or past the cap (after the cap's own sentence): never said as an empty graph.
  itemsUnread: "The items on this case's graph could not be read just now, so there is nothing to analyse. Try again in a moment.",
  overCap: "The case's graph holds more than you can open at once, so it cannot be analysed here. Take some items off the graph first.",
  // S4: Metrics with items on the graph but no link between them.
  noLinks: "No item on this case's graph is linked to another yet.",
  noItems: "Nothing is on this case's graph yet, so there is nothing to analyse.",
  needsRight: "You need the right to investigate cases to analyse this graph.",
  queryLede: "Find a pattern of items and links in this case, such as a person held at a place who used a device.",
  queryLink: "Build a query",
  mostTitle: "Most connected",
  links: (n: number): string => `${n} link${n === 1 ? "" : "s"}`,
  // S3: the prototype's note.
  mostNote: "Counts only what is in this case. A missing record changes the answer.",
  // 028 (v9's `graph.html`): the side column's heading over the panel, its hint, and what the module says in place.
  panelHeading: "Analyse panel",
  shiftHint: "Or Shift-click 2 to 25 items on the graph.",
  filled: "From and To filled in from the 2 items chosen on the graph.",
  selected: (n: number): string => `${n} items selected (Shift-click on the graph, up to 25).`,
  showOnGraph: "Show on the graph",
  shownOnGraph: (n: number): string => `${n} most connected ${n === 1 ? "item is" : "items are"} lit on the graph.`,
  // The pages of their own, kept as deep links and the no-script way round (028, item 2).
  pagesLede: "Or on a page of its own:",
  connectionsPage: "Find connections by name",
  pathsPage: "Find paths, more than one route",
  queryPart: "Find a part",
  // 028 slice b: the query builder's matches brought to Query (v9: "1 match, shown on the graph:"), and Metrics' Links between groups.
  matched: (n: number): string => `${n} match${n === 1 ? "" : "es"} from the query builder, shown on the graph:`,
  matchesBad: "These matches could not be shown. Run the pattern again on the query builder's page.",
  betweenTitle: "Links between groups",
  betweenNone: "No item joins two groups that are otherwise apart.",
  betweenNote: "Each of these is the only way between two groups of items on this case's graph.",
  betweenMore: (n: number): string => `And ${n} more.`,
} as const;
