/**
 * The words of the case map's seven side-column tabs (0.7.5 group 3; the binding prototype `…_2026-12-12_timeline.html`, "Case map": Throw-overs,
 * Places, Trail, Hotspots, Boundary, Layers, Keys). British English. Each pane keeps the heading and the words the part it holds already says;
 * what is new here is the tabs themselves, the Throw-overs pane's four steps, and the Keys pane's table of the mouse and keyboard.
 */

export const TAB_KEYS = ["throwovers", "places", "trail", "hotspots", "boundary", "layers", "keys"] as const;
export type TabKey = (typeof TAB_KEYS)[number];

export const MAP_TABS_WORDS = {
  navLabel: "Side column views",
  tabs: {
    throwovers: "Throw-overs",
    places: "Places",
    trail: "Trail",
    hotspots: "Hotspots",
    boundary: "Boundary",
    layers: "Layers",
    keys: "Keys",
  } satisfies Record<TabKey, string>,
  /** A pane's heading, where it is not the part's own. */
  headings: { throwovers: "Throw-overs", layers: "Layers", keys: "Mouse and keyboard" },
  throwovers: {
    // 073 (v9's Throw-overs: "Four steps, each a button; the map follows."): the steps are buttons, numbered, with no prose of their own.
    lede: "Four steps, each a button; the map follows.",
    step: (n: number, name: string): string => `${n}. ${name}`,
    steps: [
      { name: "Where and when", says: "Which places have the most events, and when the events fall.", tab: "hotspots" },
      { name: "Who was near", says: "Draw a boundary round a road or a wall and ask which vehicles were read inside it close in time to an event.", tab: "boundary" },
      { name: "Play one morning", says: "Play where a subject was seen, in time order, from camera and number-plate reads.", tab: "trail" },
      { name: "Who is behind it", says: "Take the people, numbers and vehicles found to the case's graph.", tab: "graph" },
    ],
    /** The throw-overs on the case's graph, by place (step 1, "Where and when"); counted from the items the page already read. */
    empty: "The case's graph holds no throw-over incidents, so there is nothing to count here. The steps above still work on any events the case has.",
    total: (n: number): string => (n === 1 ? "1 throw-over on the case's graph." : `${n.toLocaleString("en-GB")} throw-overs on the case's graph.`),
    caption: "Throw-overs by place",
    headers: { place: "Place", count: "Throw-overs" },
    elsewhere: (n: number): string => (n === 1 ? "1 throw-over has no place on this map." : `${n.toLocaleString("en-GB")} throw-overs have no place on this map.`),
    inferred: "The people and vehicles found this way are inferred from where and when they were read. They are a lead, not a finding.",
  },
  /** The Places tab's Filter (the prototype's "name or type"): script-only, it narrows the table the page already holds. */
  filter: {
    label: "Filter",
    hint: "By name or type.",
    said: "Showing {shown} of {total} places.",
    empty: "No place matches.",
  },
  /** With scripts off the map is not drawn, so the layer switches and the key have nothing to act on. */
  needsScript: "This works on the map, which needs a script.",
  /** The site plan is a layer of its own (the prototype's Layers tab): drawn over the map on its own page, from a site's three points. */
  sitePlan: {
    heading: "Site plan",
    says: "A site plan is a layer too: the plan of a site, placed over the map by the three points it was pinned with. Choose a site to see it.",
    link: "Choose a site plan",
    /** A pinned site is on the case: the layer, the plan's own page, and the others to choose between. */
    drawn: (label: string): string => `The plan of ${label}, placed over the map by the three points it was pinned with. Switch it on or off under Layers.`,
    page: "See the plan on its own page",
    others: "Another site plan",
  },
  /** 073: v9's Keys tab says this under its table; the keyboard help under the map is now here. */
  keysSay: "Every action also has a button. Dragging is never the only way.",
  keysTable: {
    caption: "Mouse and keyboard on the map",
    headers: { to: "To", mouse: "Mouse", keyboard: "Keyboard, on the map" },
    rows: [
      { to: "Move", mouse: "Drag", keyboard: "Arrow keys" },
      { to: "Zoom", mouse: "Scroll, or double press", keyboard: "+ and -" },
      { to: "Turn", mouse: "Ctrl or right button, drag sideways", keyboard: "Shift with left or right" },
      { to: "Tilt", mouse: "Ctrl or right button, drag up or down", keyboard: "Shift with up or down" },
      { to: "Next place", mouse: "Press it", keyboard: "] and [" },
      { to: "Flat, north up", mouse: "The N ↑ button", keyboard: "The N ↑ button" },
    ],
  },
} as const;
