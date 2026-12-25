/**
 * The Analyse panel's words (FC2; R96, R97; the governing prototype's `graph` screen, its Analyse panel), as the prototype says them
 * where the build does the same; where it does not, the build's own words, said plainly.
 */
import { rightName } from "@ospreyflow/glass-shared";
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
  // and work_graph, the Conduit's `POST …/results`; Cite in a dossier work_dossiers too); Clear for everyone.
  noteKeep: "A found path is shown, not stored. Save it or cite it to keep it.",
  saveResult: "Save result",
  citeInDossier: "Cite in a dossier",
  clear: "Clear",
  saved: "Saved. It is in this case's saved results, on Dossiers, to cite in a dossier.",
  // S1-P: the parts the routes ask, named as Admin names them (`rightName`).
  saveNeedsRight: `You need the rights to record an assessment and “${rightName("work_graph")}” to save a result. Nothing was saved.`,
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
  addNeedsRight: `You need the right “${rightName("work_graph")}” to add to this case. Nothing was added.`,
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
  needsRight: `You need the right “${rightName("work_graph")}” to analyse this graph.`,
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
  // 0.7.7 W7 (the drawing approved in 0.7.6): *Submit a direct link…* under a found route, `POST …/boards/{b}/analysis-links`. Every
  // refusal the route can give is said here in its own words.
  submitLink: "Submit a direct link…",
  submitTitle: "Submit a direct link",
  submitLede: (from: string, to: string): string => `From ${from} to ${to}. It starts as Added in Submitted data. Another analyst verifies it before a data engineer can merge it.`,
  submitSource: "Its source is this analysis, How are these connected?, run by you today. The path is attached as its evidence.",
  submitBoard: "Which of your sketches should it go on?",
  submitType: "Kind of link",
  submitSameAs: "Same as",
  submitMarking: "Handling marking",
  submitMarkingHint: "At least the path's own: its strictest item or link. You can raise it, not lower it.",
  submitGrade: (scheme: string): string => (scheme === "" ? "Grade" : `Grade, in ${scheme}`),
  submitButton: "Submit the link",
  submitCancel: "Cancel",
  submitNoSketch: "You have no sketch of your own in this case to put it on. Make one in Field intelligence, then come back.",
  submitNoMarking: "None of the handling markings you may use is one this sketch offers, so you can't submit a link from here. Nothing was submitted.",
  submitUnread: "The sketches, kinds of link and markings could not be read just now. Nothing was submitted. Try again.",
  submitted: "Submitted. It is in Submitted data as Added, with this analysis as its source, and the two ends are on your sketch. Case history records it.",
  submitNeeds: "Choose a sketch, a kind of link, a marking and a grade. Nothing was submitted.",
  submitNeedsEditor: "You need the Editor level on this case to submit a link. Ask the case's Author to give it to you. Nothing was submitted.",
  submitNotYours: "Only the person who made a sketch can put things on it. Choose one of your own. Nothing was submitted.",
  submitSketchGone: "That sketch is no longer there, or it is not yours. Nothing was submitted.",
  submitPathGone: "An item or link on this path is no longer there, or you may not see it. Find the connection again. Nothing was submitted.",
  submitNotAPath: "The links found no longer join these items in order. Find the connection again. Nothing was submitted.",
  submitChanged: "The connection found now is not the one that was shown. Find it again. Nothing was submitted.",
  submitNotInModel: "That kind of link is not one this case's model has. Choose another. Nothing was submitted.",
  submitWrongEnds: "That kind of link cannot join these two kinds of item. Choose another. Nothing was submitted.",
  submitBelowPath: "The link must be marked as high as the path it comes from, or higher. Choose a higher marking. Nothing was submitted.",
  submitFailed: "The link could not be submitted just now. Nothing was submitted. Try again.",
} as const;
