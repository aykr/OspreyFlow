// UX09e (v9's Live graph, screen 9): Find on the graph's words, v9's own. Here, under `server/views/`, so the pages server
// (`liveGraphWords.ts`) and the browser module (`modules/graph/liveActions.ts`, which bundles it) both read them; a server file
// never imports from `modules/` (INT's UX09e_red.md: the server's `dist` carries no `@ospreyflow/glass-shared`).
export const FIND_WORDS = {
  open: "Find on the graph",
  label: "Find an item on this graph",
  placeholder: "Find a name, number or place on this graph",
  find: "Find",
  close: "Close",
  empty: "Type a name, number, registration or place.",
  found: (label: string): string => `Found in this case: ${label}.`,
  several: (count: number, label: string): string => `${count} items in this case match. Showing ${label}.`,
  none: (typed: string): string => `Nothing on the graph matches “${typed}”. To look further, use Search this case at the top.`,
} as const;
