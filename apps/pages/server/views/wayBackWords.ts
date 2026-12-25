/**
 * The way back from a case's page for a reader who does not hold the parts a way leads to (the owner's R151 and R153; the conductor's R155
 * and R162; S1-P). The case's live graph answers a reader without `work_graph`, and the case's own page (About this case) one without
 * `work_brief` and `work_graph`, the 404 page, so a link to either is a dead end: in About's place a holder of the graph's part is offered
 * the case's graph; in the graph's, a holder of `read_reports` the case's published reports, and any other reader Home.
 */
export const WAY_BACK_WORDS = {
  toGraph: "Back to the case's graph",
  toPublished: "Back to the case's published reports",
  home: "Home",
} as const;
