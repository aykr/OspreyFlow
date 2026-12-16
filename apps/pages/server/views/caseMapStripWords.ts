/**
 * The case map's date strip's words (0.7.5 item 8, F04c; the binding prototype `…_mapsidecolumn.html`'s `dsDraw`): the strip under the map
 * and its side column. Plain words, British English. The dates are the graph's own (`from` and `to`), so the strip says the graph uses them.
 */
export const MAP_STRIP_WORDS = {
  heading: "Timeline",
  /** The prototype's "N dated events · 1 March to 30 April 2026", from the case's own first and last day. */
  says: (events: number, first: string, last: string): string => `${events.toLocaleString("en-GB")} dated ${events === 1 ? "event" : "events"} · ${first} to ${last}`,
  none: "The case has no dated events.",
  shown: "Shown:",
  allDates: "all dates",
  range: (from: string, to: string): string => `${from} to ${to}`,
  clear: "Clear",
  from: "From",
  to: "To",
  hint: "A day, for example 2026-03-08",
  button: "Show these dates",
  /** Under the bars: how the dates chosen reach the rest of the page. */
  noDates: "No dates are chosen, so every place is shown. The graph uses the same dates.",
  chosen: "Places without events in these dates are dimmed. The graph uses the same dates.",
  /** Said by the strip's script, never by the page without one. */
  drag: "With a mouse, drag across the bars to choose dates.",
  barsLabel: "Events by day",
  bar: (day: string, count: number): string => `${day}: ${count.toLocaleString("en-GB")} ${count === 1 ? "event" : "events"}`,
  failed: "The events by day could not be read just now, so the bars are not drawn. You can still choose dates in the boxes.",
  rightNeeded: (right: string): string => `You need the right “${right}” to see the events by day, so the bars are not drawn. You can still choose dates in the boxes.`,
  tooWide: "The case's events run over more than seven years, so the bars are not drawn. Choose dates in the boxes.",
  /** A case over a year is drawn a bar a week (the owner's ruling of 12 December 2026), as the graph's dock draws a long case. */
  barWeek: (day: string, count: number): string => `The week from ${day}: ${count.toLocaleString("en-GB")} ${count === 1 ? "event" : "events"}`,
  chartTitleWeek: (from: string, to: string): string => `Dated events by the week, ${from} to ${to}`,
  chartDescWeek: "Each bar is one week, taller for more events. The dates chosen are the darker bars, outlined.",
  notYet: "The events by day are not read yet, so the bars are not drawn. You can still choose dates in the boxes.",
  // The last UX round (item 2): the strip is the timeline dock, as under the graph.
  what: "at places on the map",
  chartTitle: (from: string, to: string): string => `Dated events by the day, ${from} to ${to}`,
  chartDesc: "Each bar is one day, taller for more events. The dates chosen are the darker bars, outlined.",
  weekFailed: "The events by day of the week and hour could not be read just now, so the grid is not drawn.",
  weekOnGraph: "To choose days and hours, use the graph's timeline: the map shows dates alone.",
  weekOnGraphLink: "Choose days and hours on the graph",
  datesPanel: "Choose dates",
  // The map dock's Play and Select what is shown (the owner's ruling of 12 December 2026).
  playback: "Playback",
  playNeedsDates: "Play asks for dates: it steps a window of days through the case.",
  playFailed: "The places for these dates could not be read just now, so Play stopped. Try again in a few minutes.",
  playAt: (from: string, to: string): string => `Showing ${from} to ${to}.`,
  playEnd: "Play reached the case's last day.",
  selected: (n: number): string => (n === 0 ? "No places are lit by these dates, so none is selected." : `${n.toLocaleString("en-GB")} ${n === 1 ? "place lit by the timeline is" : "places lit by the timeline are"} now selected on the map.`),
  selectedNames: (names: string): string => `Selected: ${names}.`,
} as const;

/** The most days the strip draws a bar a day for: a year and a day, so a leap year's span is whole. Past it the strip draws a bar a week. */
export const MOST_STRIP_DAYS = 366;
/** The most weeks the strip draws: seven years. Past it no bars are drawn (`tooWide`). */
export const MOST_STRIP_WEEKS = 366;
