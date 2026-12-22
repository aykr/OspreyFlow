/**
 * The case bar's words (0.7.5 batch 8; the owner's ruling R50 B and F; the approved sketch, `graph_page_sketch_v0.3.html`, key B): the
 * search box at the top of every case page, and Ask beside it. Plain words, British English. Drawn by `views/case-bar.njk`.
 */
export const CASE_BAR_WORDS = {
  /** The bar's search landmark's name. */
  landmark: "This case",
  label: "Search this case",
  /** A hint, read by a screen reader as the box's description. */
  hint: "People, numbers, places, documents",
  /** The box's placeholder (UX foundations 3.0.0: the frozen v9 prototype's joined control, adviser 046): the case's search finds the case's
   * items and the help guides (S.7 draws the guides on Search results), as v9 says. Its label is for a screen reader alone. */
  placeholder: "Search this case or the help",
  search: "Search",
  ask: "Ask AI about this case",
  /** The case's own page (R54): opening a case opens its graph, and this is the way to its brief, history, saved views and settings. */
  about: "About this case",
  suggested: "Answers are suggested by AI. Check them against the case before you rely on them.",
} as const;
